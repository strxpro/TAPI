/**
 * A trip to Google or Apple and back, without the network and the phone: what we take with us, whom we believe on the way
 * back, and what their answers mean. `LiveAuth` (session.ts) makes the trip.
 *
 * Three locks, each for another thief. The word at the end of our return address: only somebody we sent comes back with it,
 * so nobody can slip us a link that signs the phone into their account. The verifier never leaves the phone: whoever catches
 * the code on the way (another app can claim `tapi://` on Android) has nothing to exchange it with. And everything is used
 * once: the trip is forgotten before its code is spent.
 */
import { ApiError, type Id, type Locale, type Provider, type SignInWay } from './contract';
import type { Vault } from './storage';

/** The window of the phone, `login` in feel/bridge.ts. */
export interface LoginWindow {
  /** The buttons this build may show, `providersFor` in config/login.ts. */
  providers: readonly Provider[];
  /** Our return address without its last word, `null` = nobody can be sent back here. */
  back: string | null;
  open(url: string, back: string): Promise<{ status: 'returned' | 'closed' }>;
  close(): void;
  trip: Vault;
  /** Every return, also one that comes twice or from a stranger. */
  onReturn(listener: (url: string) => void): () => void;
}

export interface Trip {
  /** The server it belongs to. */
  url: string;
  provider: Provider;
  intent: 'signIn' | 'connect';
  /** The last word of the return address. */
  word: string;
  verifier: string;
  /** By this phone's clock. */
  at: number;
  /** Who was signed in when it began: nobody else gets the new way in. */
  personId: Id | null;
}

/** Longer than anybody types a password, shorter than a forgotten phone. The server itself waits less. */
export const TRIP_MS = 15 * 60_000;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const isProvider = (value: unknown): value is Provider => value === 'google' || value === 'apple';

/** `null` when there is none, or it is torn, old or of another server. */
export function readTrip(raw: string | null, url: string, now: number): Trip | null {
  let value: unknown;
  try {
    value = JSON.parse(raw ?? 'null');
  } catch {
    return null;
  }
  if (!isRecord(value) || value.url !== url || !isProvider(value.provider) || typeof value.at !== 'number') return null;
  const { provider, at, intent } = value;
  const [word, verifier] = [text(value.word), text(value.verifier)];
  if (!word || !verifier || (intent !== 'signIn' && intent !== 'connect') || Math.abs(now - at) > TRIP_MS) return null;
  return { url, provider, intent, word, verifier, at, personId: text(value.personId) || null };
}

/** "tapi://auth/<word>?code=…", taken apart. */
export function readReturn(url: string): { word: string; answer: URLSearchParams } | null {
  const [, word, answer] = /^tapi:\/\/auth\/([A-Za-z0-9_-]{20,64})(?:\?(.*))?$/.exec(url) ?? [];
  return word ? { word, answer: new URLSearchParams(answer ?? '') } : null;
}

/** The query of both addresses that start a trip. */
export function tripQuery(provider: Provider, back: string, challenge: string, locale: Locale): string {
  const query = new URLSearchParams({ provider, redirect_to: back, code_challenge: challenge, code_challenge_method: 's256' });
  // Handed on to Google: whoever has two accounts there gets to choose. Apple always asks and takes no such word.
  if (provider === 'google') {
    query.set('prompt', 'select_account');
    query.set('hl', locale);
  }
  return query.toString();
}

/** What the server says when somebody comes back empty-handed. `null` = the person changed their mind there. */
export function refusalIn(answer: URLSearchParams): ApiError | null {
  const [error, code] = [answer.get('error') ?? '', answer.get('error_code') ?? ''];
  if (!code && (error === 'access_denied' || error === 'user_cancelled_authorize')) return null;
  // One address in two accounts: the server will not guess whose it is and has no code for that. The letter with six digits knows.
  if (/^multiple accounts with the same email/i.test(answer.get('error_description') ?? '')) return new ApiError('conflict', { reason: 'taken', id: null });
  return explainProvider(code || error, null);
}

/** The names Supabase gives to its refusals, in the words of the contract. */
export function explainProvider(code: string, ref: string | null): ApiError {
  switch (code) {
    case 'user_banned':
      return new ApiError('not_allowed', { reason: 'blocked' });
    case 'signup_disabled':
    case 'provider_disabled':
    case 'oauth_provider_not_supported':
    case 'manual_linking_disabled':
      return new ApiError('not_allowed', { reason: 'off' });
    case 'email_exists':
    case 'identity_already_exists':
    case 'user_already_exists':
    case 'email_conflict_identity_not_deletable':
      return new ApiError('conflict', { reason: 'taken', id: null });
    case 'single_identity_not_deletable':
      return new ApiError('conflict', { reason: 'last_one', id: null });
    case 'provider_email_needs_verification':
      return new ApiError('invalid', { fields: { email: 'unknown' } });
    case 'flow_state_expired':
    case 'flow_state_not_found':
    case 'flow_state_already_used':
    case 'bad_oauth_state':
      return new ApiError('expired', { at: null });
    default:
      return code.startsWith('over_') ? new ApiError('limit', { what: 'code_attempts', max: 1, retryAt: null }) : new ApiError('server', { ref });
  }
}

/** Apple's address that hides the real one. It works for letters, but nobody recognises it as theirs. */
export const isHidden = (email: string): boolean => /@privaterelay\.appleid\.com$/i.test(email);

interface Identity {
  provider: string;
  id: string;
  email: string | null;
  since: string;
}
export function identitiesIn(user: Record<string, unknown>): Identity[] {
  const list = Array.isArray(user.identities) ? user.identities : [];
  return list.filter(isRecord).map((one) => ({
    provider: text(one.provider),
    id: text(one.identity_id),
    email: text(isRecord(one.identity_data) ? one.identity_data.email : '') || null,
    since: text(one.created_at),
  }));
}
export function waysIn(user: Record<string, unknown>, offered: readonly Provider[]): SignInWay[] {
  const identities = identitiesIn(user);
  const kinds = [...offered, ...(['google', 'apple'] as const).filter((provider) => !offered.includes(provider) && identities.some((one) => one.provider === provider))];
  return kinds.map((provider) => {
    const mine = identities.find((one) => one.provider === provider);
    return {
      provider,
      connected: mine ? { email: mine.email, hidden: isHidden(mine.email ?? ''), since: mine.since } : null,
      removable: mine !== undefined && identities.length > 1,
    };
  });
}

/** "Jan Kowalski" → "Jan". A surname is nobody's business until the person writes it themselves. */
export function firstNameIn(user: Record<string, unknown>): string | null {
  const about = isRecord(user.user_metadata) ? user.user_metadata : {};
  const [first = ''] = (text(about.given_name) || text(about.full_name) || text(about.name)).trim().split(/\s+/);
  return first && !first.includes('@') ? first.slice(0, 40) : null;
}
/** The other half, for a field of its own that only this person sees: "Ola Maria Nowak" → "Nowak". */
export function surnameIn(user: Record<string, unknown>): string | null {
  const about = isRecord(user.user_metadata) ? user.user_metadata : {};
  const words = (text(about.full_name) || text(about.name)).trim().split(/\s+/);
  const last = text(about.family_name).trim().replace(/\s+/g, ' ') || (words.length > 1 ? words.at(-1)! : '');
  return last && !last.includes('@') ? last.slice(0, 40) : null;
}
