/**
 * Sends the notifications that wait in the outbox, then reads the receipts of the earlier ones.
 * Called by the clock every minute. Two runs at once are fine: the database hands every message to one
 * of them (`for update skip locked` in `edge_push_take`).
 */
import type { NotificationTopic } from '../_shared/contract.ts';
import { asService, broken, isRecord } from '../_shared/db.ts';
import { forClock } from '../_shared/http.ts';
import { isQuiet, nextAt } from '../_shared/quiet.ts';
import {
  ExpoDown,
  type ExpoMessage,
  isExpoToken,
  RECEIPT_LIMIT,
  receipts,
  send,
  SEND_LIMIT,
  type Verdict,
} from './expo.ts';

export interface PushMessage {
  id: string;
  notificationId: string;
  token: string;
  topic: NotificationTopic;
  title: string;
  body: string;
  link: Record<string, unknown>;
  badge: number | null;
  consent: boolean;
  quiet: { from: string; to: string };
  expiresAt: string | null;
  attempt: number;
  /** Decided by the database: the sound of a conversation has already been, or it is night for this person. */
  silent: boolean;
}

export type PushResult =
  & { id: string }
  & (
    | { outcome: 'sent'; ticket: string }
    | { outcome: 'delivered' }
    | { outcome: 'retry'; afterS: number; error: string }
    | { outcome: 'hold'; until: string }
    | { outcome: 'dead'; error: string }
    | { outcome: 'dropped'; error: 'consent' | 'expired' }
    | { outcome: 'failed'; error: string }
  );

/** One second's worth of messages: Expo accepts 600 a second from the whole project. */
const BATCH = 500;
/** The clock comes back in a minute, and the lease of a message is five. */
const RUN_MS = 45_000;
const MAX_ATTEMPTS = 5;
const TITLE_MAX = 100;
const BODY_MAX = 400;

/**
 * Android channel. The phone knows the first three; one it does not know falls into the system's
 * common one, so the last two may be sent before the app names them.
 */
const CHANNEL: Record<NotificationTopic, string> = {
  bookings: 'bookings',
  'biz.bookings': 'bookings',
  points: 'points',
  social: 'social',
  'biz.reviews': 'social',
  offers: 'offers',
  follows: 'offers',
  discover: 'offers',
  news: 'offers',
  always: 'account',
  'biz.weeklyReport': 'account',
  'biz.taps': 'account',
  'biz.orders': 'account',
};

/** What nobody waits for: silent, never at night, and gone by the next night. Only `offers` are advertising and need that consent too. */
const NEWS: ReadonlySet<NotificationTopic> = new Set<NotificationTopic>(['offers', 'follows', 'discover', 'news']);
/** Since Android 8 the channel makes the sound, not the message. The app names it in src/native/notifications.ts. */
const QUIET_CHANNEL = 'social_quiet';

const isTopic = (value: unknown): value is NotificationTopic => typeof value === 'string' && value in CHANNEL;
const time = /^([01]\d|2[0-3]):[0-5]\d$/;

/** `null` = the database sent something we do not understand. */
export function readMessage(raw: unknown): PushMessage | null {
  if (!isRecord(raw) || !isRecord(raw.quiet) || !isRecord(raw.link)) return null;
  const { id, notificationId, token, topic, title, body, link, badge, consent, quiet, expiresAt, attempt, silent } = raw;
  if (
    typeof id !== 'string' || typeof notificationId !== 'string' || typeof token !== 'string' || !isTopic(topic) ||
    typeof title !== 'string' || typeof body !== 'string' || typeof attempt !== 'number' ||
    typeof quiet.from !== 'string' || typeof quiet.to !== 'string' || !time.test(quiet.from) || !time.test(quiet.to) ||
    (expiresAt !== null && (typeof expiresAt !== 'string' || Number.isNaN(Date.parse(expiresAt))))
  ) return null;
  return {
    id, notificationId, token, topic, title, body, link, attempt, expiresAt,
    quiet: { from: quiet.from, to: quiet.to },
    badge: typeof badge === 'number' && Number.isInteger(badge) && badge >= 0 ? badge : null,
    // Anything but a clear yes is a no.
    consent: consent === true,
    silent: silent === true,
  };
}

/** Reasons not to send now. The database checks the same; an offer at night must need two mistakes, not one. */
export function heldBack(message: PushMessage, now: Date): PushResult | null {
  const { id, topic, quiet, expiresAt } = message;
  const ends = expiresAt ? Date.parse(expiresAt) : Infinity;
  if (ends <= now.getTime()) return { id, outcome: 'dropped', error: 'expired' };
  if (topic === 'offers' && !message.consent) return { id, outcome: 'dropped', error: 'consent' };
  if (NEWS.has(topic)) {
    if (isQuiet(now, quiet.from, quiet.to)) {
      const until = nextAt(now, quiet.to);
      return ends <= until.getTime()
        ? { id, outcome: 'dropped', error: 'expired' }
        : { id, outcome: 'hold', until: until.toISOString() };
    }
  }
  return isExpoToken(message.token) ? null : { id, outcome: 'dead', error: 'bad_token' };
}

const cut = (text: string, max: number): string => {
  const letters = [...text];
  return letters.length <= max ? text : `${letters.slice(0, max - 1).join('').trimEnd()}…`;
};

/** The conversation a message belongs to: an evening links to its room, the others to the talk. */
const talkOf = ({ talkId, roomId }: Record<string, unknown>): string | null =>
  typeof talkId === 'string' ? talkId : typeof roomId === 'string' ? roomId : null;

export function toExpo(message: PushMessage, now: Date): ExpoMessage {
  const news = NEWS.has(message.topic);
  const calm = news || message.silent;
  const talk = talkOf(message.link);
  const ends = [
    message.expiresAt ? Date.parse(message.expiresAt) : Infinity,
    // A phone switched on at two in the morning must not show an offer from the afternoon.
    news ? nextAt(now, message.quiet.from).getTime() : Infinity,
  ];
  const expiration = Math.min(...ends);
  return {
    to: message.token,
    title: cut(message.title, TITLE_MAX),
    body: cut(message.body, BODY_MAX),
    data: { id: message.notificationId, link: message.link },
    channelId: message.silent ? QUIET_CHANNEL : CHANNEL[message.topic],
    priority: calm ? 'normal' : 'high',
    sound: calm ? null : 'default',
    collapseId: message.notificationId,
    tag: message.notificationId,
    ...(message.silent ? { interruptionLevel: 'passive' as const } : {}),
    ...(talk === null ? {} : { threadId: talk }),
    ...(message.badge === null ? {} : { badge: message.badge }),
    ...(expiration === Infinity ? {} : { expiration: Math.floor(expiration / 1000) }),
  };
}

/** 30 s, 2 min, 8 min, 32 min, then it is not news any more. */
export function retryOrFail(message: PushMessage, error: string, retryAfterS: number | null = null): PushResult {
  const { id, attempt } = message;
  if (attempt >= MAX_ATTEMPTS) return { id, outcome: 'failed', error: `gave_up: ${error}` };
  return { id, outcome: 'retry', afterS: Math.max(30 * 4 ** (attempt - 1), retryAfterS ?? 0), error };
}

function settle(message: PushMessage, verdict: Verdict): PushResult {
  const { id } = message;
  if (verdict.is === 'ok') return verdict.ticket ? { id, outcome: 'sent', ticket: verdict.ticket } : { id, outcome: 'delivered' };
  if (verdict.is === 'retry') return retryOrFail(message, verdict.error);
  return { id, outcome: verdict.is, error: verdict.error };
}

const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
export const timing = { pause, reportGapMs: 500 };

/** An unreported message would go out again, so this is worth a second and a third try. */
async function report(results: PushResult[]): Promise<void> {
  if (!results.length) return;
  for (let attempt = 1;; attempt++) {
    try {
      await asService('edge_push_report', { p: { results } });
      return;
    } catch (error) {
      if (attempt === 3) throw error;
      await timing.pause(timing.reportGapMs * attempt);
    }
  }
}

function listOf(answer: unknown, field: string): unknown[] {
  const list = isRecord(answer) ? answer[field] : null;
  if (!Array.isArray(list)) throw broken(`the database gave no list of ${field}`);
  return list;
}

type Tally = Partial<Record<PushResult['outcome'], number>>;
const count = (tally: Tally, results: PushResult[]): void => {
  for (const { outcome } of results) tally[outcome] = (tally[outcome] ?? 0) + 1;
};

async function sendAll(until: number): Promise<{ tally: Tally; stopped: string | null }> {
  const tally: Tally = {};
  const seen = new Set<string>();
  while (Date.now() < until) {
    const started = Date.now();
    const raw = listOf(await asService('edge_push_take', { p: { limit: BATCH } }), 'messages');
    if (!raw.length) break;
    const now = new Date();
    const results: PushResult[] = [];
    const ready: PushMessage[] = [];
    for (const one of raw) {
      const message = readMessage(one);
      if (!message) {
        console.error('an unreadable message in the outbox', isRecord(one) ? one.id : '');
        if (isRecord(one) && typeof one.id === 'string') results.push({ id: one.id, outcome: 'failed', error: 'unreadable' });
        continue;
      }
      // The same attempt handed out twice in one run: better silence than a phone that never stops.
      const attempt = `${message.id}#${message.attempt}`;
      if (seen.has(attempt)) throw broken(`message ${attempt} came back in the same run`);
      seen.add(attempt);
      const held = heldBack(message, now);
      if (held) results.push(held);
      else ready.push(message);
    }

    let stopped: string | null = null;
    const chunks: PushMessage[][] = [];
    for (let i = 0; i < ready.length; i += SEND_LIMIT) chunks.push(ready.slice(i, i + SEND_LIMIT));
    await Promise.all(chunks.map(async (chunk) => {
      try {
        const verdicts = await send(chunk.map((message) => toExpo(message, now)));
        chunk.forEach((message, i) => results.push(settle(message, verdicts[i] ?? { is: 'retry', error: 'no_answer' })));
      } catch (error) {
        if (!(error instanceof ExpoDown)) throw error;
        stopped = error.message;
        chunk.forEach((message) => results.push(retryOrFail(message, error.message, error.retryAfterS)));
      }
    }));
    await report(results);
    count(tally, results);
    if (stopped) {
      console.error('Expo does not take messages now:', stopped);
      return { tally, stopped };
    }
    if (raw.length < BATCH) break;
    await timing.pause(Math.max(0, 1_000 - (Date.now() - started)));
  }
  return { tally, stopped: null };
}

async function readReceipts(until: number): Promise<Tally> {
  const tally: Tally = {};
  const seen = new Set<string>();
  while (Date.now() < until) {
    const rows = listOf(await asService('edge_push_tickets', { p: { limit: RECEIPT_LIMIT } }), 'tickets').flatMap((row) =>
      isRecord(row) && typeof row.id === 'string' && typeof row.ticket === 'string' && !seen.has(row.id)
        ? [{ id: row.id, ticket: row.ticket }]
        : []
    );
    if (!rows.length) break;
    rows.forEach(({ id }) => seen.add(id));
    let found: Map<string, Verdict>;
    try {
      found = await receipts(rows.map(({ ticket }) => ticket));
    } catch (error) {
      if (!(error instanceof ExpoDown)) throw error;
      console.error('Expo gives no receipts now:', error.message);
      break;
    }
    const results = rows.flatMap(({ id, ticket }): PushResult[] => {
      const verdict = found.get(ticket);
      if (!verdict) return [];
      if (verdict.is === 'ok') return [{ id, outcome: 'delivered' }];
      // Half an hour later it is too late to start again.
      if (verdict.is === 'retry') return [{ id, outcome: 'failed', error: verdict.error }];
      return [{ id, outcome: verdict.is, error: verdict.error }];
    });
    await report(results);
    count(tally, results);
    if (rows.length < RECEIPT_LIMIT) break;
  }
  return tally;
}

export default forClock(async () => {
  const until = Date.now() + RUN_MS;
  const { tally, stopped } = await sendAll(until);
  const receiptTally = stopped ? {} : await readReceipts(until);
  return { messages: tally, receipts: receiptTally, stopped };
});
