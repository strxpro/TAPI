/**
 * The Expo push service. Limits as in the official `expo-server-sdk`: 100 messages and 300 receipts
 * in one request; at most 600 messages a second for the whole project (kept by index.ts).
 */
import { isRecord } from '../_shared/db.ts';
import { secret } from '../_shared/secret.ts';

const BASE = 'https://exp.host/--/api/v2/push';
export const SEND_LIMIT = 100;
export const RECEIPT_LIMIT = 300;
const TIMEOUT_MS = 20_000;

export interface ExpoMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  channelId: string;
  priority: 'normal' | 'high';
  sound: 'default' | null;
  badge?: number;
  /** Seconds since 1970. A phone that is off longer never shows it. */
  expiration?: number;
  /** The same message sent twice after a lost answer replaces itself: `collapseId` iPhone, `tag` Android. */
  collapseId: string;
  tag: string;
  /** iPhone puts notifications of one thread into one stack: a message, a mention and an invitation from the same conversation. */
  threadId?: string;
  /** iPhone: on the lock screen without waking it. */
  interruptionLevel?: 'passive';
}

/** What became of one message. */
export type Verdict =
  | { is: 'ok'; ticket: string | null }
  | { is: 'dead' | 'failed' | 'retry'; error: string };

/** The whole request failed. `again`: worth repeating later, `alone`: one of the messages is wrong. */
export class ExpoDown extends Error {
  constructor(message: string, readonly kind: 'again' | 'alone', readonly retryAfterS: number | null = null) {
    super(message);
    this.name = 'ExpoDown';
  }
}

export const isExpoToken = (token: string): boolean => /^(?:ExponentPushToken|ExpoPushToken)\[[^\]\s]+\]$/.test(token);

async function gzip(text: string): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function post(path: string, body: unknown): Promise<unknown> {
  const access = await secret('EXPO_ACCESS_TOKEN');
  let response: Response;
  let answer: unknown;
  try {
    response = await fetch(`${BASE}/${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'Content-Encoding': 'gzip',
        ...(access ? { Authorization: `Bearer ${access}` } : {}),
      },
      body: await gzip(JSON.stringify(body)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    answer = await response.json().catch(() => null);
  } catch (error) {
    throw new ExpoDown(`network: ${error instanceof Error ? error.name : 'unknown'}`, 'again');
  }
  if (response.ok && isRecord(answer) && !answer.errors && answer.data !== undefined) return answer.data;

  const first = isRecord(answer) && Array.isArray(answer.errors) ? answer.errors[0] : null;
  const code = isRecord(first) && typeof first.code === 'string' ? first.code : '';
  const wait = Number(response.headers.get('retry-after'));
  // 401 and 403 are about our own key: every message would be refused, so none of them is to blame.
  const alone = response.status === 400 || response.status === 413 || response.status === 422;
  throw new ExpoDown(
    `http ${response.status} ${code}`.trim(),
    alone ? 'alone' : 'again',
    Number.isFinite(wait) && wait > 0 ? wait : null,
  );
}

const LATER = new Set(['MessageRateExceeded', 'ExpoError', 'ProviderError']);

/** A ticket and a receipt have the same shape. */
export function verdict(answer: unknown): Verdict {
  if (!isRecord(answer)) return { is: 'retry', error: 'no_answer' };
  if (answer.status === 'ok') return { is: 'ok', ticket: typeof answer.id === 'string' ? answer.id : null };
  const details = isRecord(answer.details) ? answer.details : {};
  const error = typeof details.error === 'string' ? details.error : 'unknown';
  if (error === 'DeviceNotRegistered') return { is: 'dead', error };
  if (LATER.has(error)) return { is: 'retry', error };
  // InvalidCredentials, MismatchSenderId, DeveloperError: the keys in EAS are missing or wrong.
  if (error !== 'MessageTooBig') console.error('Expo refused a message:', error, String(answer.message).slice(0, 300));
  return { is: 'failed', error };
}

/** Sends at most SEND_LIMIT messages. When the request is refused because of one of them, finds that one. */
export async function send(messages: ExpoMessage[]): Promise<Verdict[]> {
  if (!messages.length) return [];
  try {
    const answer = await post('send', messages);
    // Fewer or more answers than messages: nobody knows which belongs to which.
    if (!Array.isArray(answer) || answer.length !== messages.length) {
      console.error('Expo gave', Array.isArray(answer) ? answer.length : 'no', 'tickets for', messages.length);
      return messages.map(() => ({ is: 'retry', error: 'ticket_count' }));
    }
    return answer.map(verdict);
  } catch (error) {
    if (!(error instanceof ExpoDown) || error.kind !== 'alone') throw error;
    if (messages.length === 1) return [{ is: 'failed', error: error.message }];
    const half = Math.ceil(messages.length / 2);
    const left = await send(messages.slice(0, half));
    try {
      return [...left, ...(await send(messages.slice(half)))];
    } catch (second) {
      if (!(second instanceof ExpoDown)) throw second;
      // The left half is already out and must not go again.
      return [...left, ...messages.slice(half).map((): Verdict => ({ is: 'retry', error: second.message }))];
    }
  }
}

/** Receipts that are ready. A missing one means „ask later”. */
export async function receipts(tickets: string[]): Promise<Map<string, Verdict>> {
  const answer = await post('getReceipts', { ids: tickets });
  const found = new Map<string, Verdict>();
  if (isRecord(answer)) {
    for (const ticket of tickets) if (ticket in answer) found.set(ticket, verdict(answer[ticket]));
  }
  return found;
}
