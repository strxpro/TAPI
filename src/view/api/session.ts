/**
 * Who is signed in, and what happens when somebody has to be.
 *
 * `LiveAuth` keeps the session of the live engine: e-mail → 6 digits → tokens in the keychain. It speaks
 * to the five sign-in addresses of Supabase itself instead of using the client from supabase-js, because
 * that one waits up to 30 seconds for a missing network and then refuses for a minute more, and here a
 * phone in a cellar has to hear "no connection" at once and work again the moment it is back.
 */
import { ApiError, isApiError, type AuthClient, type Id, type Iso, type Locale, type MethodName } from './contract';
import type { GateReason } from '../shell/sheets';
import { NOTE, readNote, type Notes, type Vault } from './storage';

/* ═════════════════════════════════════════════════════════════════ the wire ═══ */

export interface Project {
  /** https://….supabase.co, without a slash at the end. */
  url: string;
  /** The publishable key. */
  key: string;
}

export const offline = (): ApiError<'offline'> => new ApiError('offline', {});
export const broken = (ref: string | null = null): ApiError<'server'> => new ApiError('server', { ref });
export const signedOut = (): ApiError<'not_signed_in'> => new ApiError('not_signed_in', {});

/** Works also on http://192.168…, where `crypto.randomUUID` does not exist. */
export function uuid(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x40;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...b].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Only for the log: lets us find the request at Supabase. */
export const requestRef = (headers: Headers): string | null => headers.get('sb-request-id') ?? headers.get('x-request-id') ?? headers.get('cf-ray');

/* ════════════════════════════════════════════════════════════ the live session ═══ */

interface Kept {
  /** A session of another project is worth nothing here. */
  url: string;
  personId: Id;
  access: string;
  refresh: string;
  /** By this phone's clock, counted from the moment of the answer, so a wrong clock does no harm. */
  expiresAt: number;
}
/** The code that was sent last. */
export interface Sent {
  email: string;
  at: number;
  /** The demo sends no letter, it shows the code: so it has to be shown again too. Never set by the real server. */
  shown?: string;
}

const TIMEOUT_MS = 12_000;
/** Refreshed this long before the end, so that no request starts with a dying token. */
const MARGIN_MS = 60_000;
/** Supabase sends one e-mail a minute to an address, and a code works for an hour. */
export const RESEND_MS = 60_000;
export const CODE_LIFE_MS = 3_600_000;

/** Answers after which the session is really over. Everything else is a hiccup: the session stays. */
const DEAD = new Set([
  'refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired', 'user_not_found', 'user_banned', 'bad_jwt', 'invalid_grant',
]);

interface AuthAnswer {
  ok: boolean;
  status: number;
  /** Supabase's name of the error, "" when it gave none. */
  code: string;
  message: string;
  ref: string | null;
  body: Record<string, unknown>;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

export interface LiveAuthOptions extends Project {
  vault: Vault;
  notes: Notes;
  fetch?: typeof fetch;
  now?: () => number;
  /** A moment of this phone's clock by the clock of the server: everything we hand out as `Iso` is. */
  toServer?: (at: number) => number;
}

export class LiveAuth implements AuthClient {
  /** The keychain has been read. */
  readonly ready: Promise<void>;
  #kept: Kept | null = null;
  #known = false;
  #listeners = new Set<(personId: Id | null) => void>();
  #refreshing: Promise<Kept | null> | null = null;
  readonly #now: () => number;
  readonly #fetch: typeof fetch;

  constructor(private readonly options: LiveAuthOptions) {
    this.#now = options.now ?? Date.now;
    this.#fetch = options.fetch ?? ((input, init) => fetch(input, init));
    this.ready = this.#read().then((kept) => {
      // Somebody may have signed in while the keychain was slow.
      this.#kept ??= kept;
      this.#known = true;
      this.#tell();
    });
  }

  #iso(at: number): Iso {
    return new Date(this.options.toServer?.(at) ?? at).toISOString();
  }

  person(): Id | null {
    return this.#kept?.personId ?? null;
  }

  onChange(listener: (personId: Id | null) => void): () => void {
    this.#listeners.add(listener);
    if (this.#known) queueMicrotask(() => this.#listeners.has(listener) && listener(this.person()));
    return () => void this.#listeners.delete(listener);
  }

  /**
   * A token good for the next minute, `null` when nobody is signed in. Rejects with `offline` or `server`
   * when there is a session but no way to renew it now: going on without a token would show the public
   * version of everything as if the person had nothing.
   */
  async token(renew = false): Promise<string | null> {
    await this.ready;
    const kept = this.#kept;
    if (!kept) return null;
    if (!renew && kept.expiresAt - this.#now() > MARGIN_MS) return kept.access;
    return (await this.#renew())?.access ?? null;
  }

  /** The app is back on the screen: renew early, so the first tap does not wait. */
  wake(): void {
    void this.token().catch(() => {});
  }

  /** The server does not know this person any more although the token is fresh: the account is gone. */
  async rejected(): Promise<void> {
    if (this.#kept) await this.#keep(null);
  }

  /* ─── signing in ─── */

  async sendCode(email: string, locale: Locale): Promise<{ resendAt: Iso; shownCode: string | null }> {
    const address = cleanEmail(email);
    const answer = await this.#post('otp', { email: address, create_user: true, data: { locale } });
    if (!answer.ok) throw this.#explain(answer, 'email');
    const at = this.#now();
    void this.options.notes.set(NOTE.code, JSON.stringify({ email: address, at } satisfies Sent));
    return { resendAt: this.#iso(at + RESEND_MS), shownCode: null };
  }

  async verifyCode(email: string, code: string): Promise<{ personId: Id }> {
    const address = cleanEmail(email);
    const digits = cleanDigits(code);
    const answer = await this.#post('verify', { type: 'email', email: address, token: digits });
    if (!answer.ok) throw this.#explain(answer, 'code', address);
    const kept = this.#session(answer.body);
    if (!kept) throw broken(answer.ref);
    void this.options.notes.set(NOTE.code, null);
    await this.#keep(kept);
    return { personId: kept.personId };
  }

  /** The same six digits, sent to the new address. `email_change` is their type for Supabase. */
  async changeEmail(email: string, _locale: Locale): Promise<{ resendAt: Iso; shownCode: string | null }> {
    const address = cleanEmail(email);
    const access = await this.token();
    if (!access) throw signedOut();
    const answer = await this.#send('PUT', 'user', { email: address }, access);
    if (!answer.ok) throw this.#explain(answer, 'email');
    // Supabase answers "done" and sends nothing when the address is the one it has.
    const waiting = text(answer.body.new_email).toLowerCase();
    if (waiting !== address) throw new ApiError('invalid', { fields: { email: 'unknown' } });
    const at = this.#now();
    void this.options.notes.set(NOTE.newEmail, JSON.stringify({ email: address, at } satisfies Sent));
    return { resendAt: this.#iso(at + RESEND_MS), shownCode: null };
  }

  async confirmEmail(email: string, code: string): Promise<{ email: string }> {
    const address = cleanEmail(email);
    const digits = cleanDigits(code);
    const before = this.person();
    if (!before) throw signedOut();
    const answer = await this.#post('verify', { type: 'email_change', email: address, token: digits });
    if (!answer.ok) throw this.#explain(answer, 'code', address, NOTE.newEmail);
    const kept = this.#session(answer.body);
    // The same person with a new address and new tokens. Anybody else would be a mistake nobody may walk into.
    if (!kept || kept.personId !== before) throw broken(answer.ref);
    void this.options.notes.set(NOTE.newEmail, null);
    const old = this.#kept?.access;
    await this.#keep(kept);
    // Confirming opened a second session on this phone: without this the list of devices would show it twice.
    if (old) void this.#post('logout?scope=local', {}, old).catch(() => {});
    return { email: address };
  }

  async signOut(): Promise<void> {
    await this.ready;
    const kept = this.#kept;
    if (!kept) return;
    await this.#keep(null);
    // The phone has already forgotten. The server is told if it can be reached, but nobody waits for long.
    const tell = async () => {
      let access = kept.access;
      if (kept.expiresAt <= this.#now()) {
        const fresh = await this.#post('token?grant_type=refresh_token', { refresh_token: kept.refresh });
        access = this.#session(fresh.body)?.access ?? '';
      }
      if (access) await this.#post('logout?scope=local', {}, access);
    };
    await Promise.race([tell().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 2_500))]);
  }

  /* ─── tokens ─── */

  #renew(): Promise<Kept | null> {
    this.#refreshing ??= this.#exchange().finally(() => {
      this.#refreshing = null;
    });
    return this.#refreshing;
  }

  async #exchange(): Promise<Kept | null> {
    const used = this.#kept;
    if (!used) return null;
    // Another tab of the browser may have renewed it: every refresh token works once.
    const elsewhere = await this.#adopt(used);
    if (elsewhere) return elsewhere;
    let answer: AuthAnswer;
    try {
      answer = await this.#post('token?grant_type=refresh_token', { refresh_token: used.refresh });
    } catch (error) {
      if (this.#kept === used && used.expiresAt > this.#now()) return used;
      throw error;
    }
    // Signed out, or in as somebody else, while we were asking.
    if (this.#kept !== used) return this.#kept;
    const next = answer.ok ? this.#session(answer.body) : null;
    if (next) {
      this.#kept = next;
      await this.#write(next);
      return next;
    }
    if (DEAD.has(answer.code)) {
      const winner = await this.#adopt(used);
      if (winner) return winner;
      await this.#keep(null);
      return null;
    }
    if (used.expiresAt > this.#now()) return used;
    throw broken(answer.ref);
  }

  async #adopt(used: Kept): Promise<Kept | null> {
    const stored = await this.#read();
    if (!stored || stored.refresh === used.refresh || stored.personId !== used.personId || stored.expiresAt - this.#now() <= MARGIN_MS) return null;
    if (this.#kept === used) this.#kept = stored;
    return stored;
  }

  #session(body: Record<string, unknown>): Kept | null {
    const user = isRecord(body.user) ? body.user : {};
    const [access, refresh, personId] = [text(body.access_token), text(body.refresh_token), text(user.id)];
    if (!access || !refresh || !personId) return null;
    const seconds = typeof body.expires_in === 'number' ? body.expires_in : 3600;
    return { url: this.options.url, personId, access, refresh, expiresAt: this.#now() + seconds * 1000 };
  }

  async #keep(kept: Kept | null): Promise<void> {
    const before = this.person();
    this.#kept = kept;
    this.#known = true;
    await this.#write(kept);
    if (before !== this.person()) this.#tell();
  }

  #tell(): void {
    for (const listener of [...this.#listeners]) listener(this.person());
  }

  async #read(): Promise<Kept | null> {
    try {
      const value = JSON.parse((await this.options.vault.get()) ?? 'null') as unknown;
      if (!isRecord(value) || value.url !== this.options.url) return null;
      const { url, personId, access, refresh, expiresAt } = value;
      if (!text(personId) || !text(access) || !text(refresh) || typeof expiresAt !== 'number') return null;
      return { url: text(url), personId: text(personId), access: text(access), refresh: text(refresh), expiresAt };
    } catch {
      // A locked keychain is not a sign-out: nothing is erased, the next start reads it again.
      return null;
    }
  }

  async #write(kept: Kept | null): Promise<void> {
    try {
      await this.options.vault.set(kept && JSON.stringify(kept));
    } catch (error) {
      console.warn('session not saved, it will last until the app is closed', error);
    }
  }

  /* ─── the five addresses ─── */

  #post(path: string, body: Record<string, unknown>, bearer?: string): Promise<AuthAnswer> {
    return this.#send('POST', path, body, bearer);
  }

  async #send(method: 'POST' | 'PUT', path: string, body: Record<string, unknown>, bearer?: string): Promise<AuthAnswer> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await this.#fetch(`${this.options.url}/auth/v1/${path}`, {
        method,
        headers: { apikey: this.options.key, 'content-type': 'application/json', authorization: `Bearer ${bearer ?? this.options.key}` },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const raw = await response.text();
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        // An empty answer, or a page of a gateway.
      }
      const data = isRecord(parsed) ? parsed : {};
      return {
        ok: response.ok,
        status: response.status,
        code: text(data.error_code) || text(data.code) || text(data.error),
        message: text(data.msg) || text(data.message) || text(data.error_description),
        ref: requestRef(response.headers),
        body: data,
      };
    } catch {
      throw offline();
    } finally {
      clearTimeout(timer);
    }
  }

  #explain(answer: AuthAnswer, step: 'email' | 'code', email = '', note: string = NOTE.code): ApiError {
    const { status, code, message } = answer;
    if (status === 429 || code.startsWith('over_')) {
      // "For security purposes, you can only request this after 43 seconds."
      const seconds = /after (\d+) second/.exec(message)?.[1];
      return new ApiError('limit', { what: 'code_attempts', max: 1, retryAt: seconds ? this.#iso(this.#now() + Number(seconds) * 1000) : null });
    }
    if (code === 'user_banned') return new ApiError('not_allowed', { reason: 'blocked' });
    if (code === 'email_exists' || code === 'user_already_exists') return new ApiError('conflict', { reason: 'taken', id: null });
    if (code === 'signup_disabled' || code === 'otp_disabled') return new ApiError('not_allowed', { reason: 'off' });
    if (step === 'email' && (code === 'validation_failed' || code === 'email_address_invalid')) return new ApiError('invalid', { fields: { email: 'format' } });
    if (step === 'code' && (code === 'otp_expired' || code === 'validation_failed' || code === 'invalid_credentials')) {
      // Supabase gives the same answer for a wrong code and for an old one. We know when it was sent.
      const sent = lastCode(this.options.notes, this.#now(), note);
      const endedAt = sent?.email === email ? sent.at + CODE_LIFE_MS : null;
      if (endedAt !== null && endedAt <= this.#now()) return new ApiError('expired', { at: this.#iso(endedAt) });
      return new ApiError('invalid', { fields: { code: 'unknown' } });
    }
    return broken(answer.ref);
  }
}

/** Trims and checks an address. Rejects like the server would, without asking it. */
export function cleanEmail(typed: string): string {
  const email = typed.trim().toLowerCase();
  if (!email) throw new ApiError('invalid', { fields: { email: 'required' } });
  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;.]{2,}$/.test(email) || email.length > 254) throw new ApiError('invalid', { fields: { email: 'format' } });
  return email;
}
export function cleanDigits(typed: string): string {
  const digits = typed.replace(/\D/g, '');
  if (digits.length !== 6) throw new ApiError('invalid', { fields: { code: digits ? 'format' : 'required' } });
  return digits;
}

/** The code we are waiting for, so the sheet can go straight to the six boxes after a restart. */
export function lastCode(notes: Notes, now = Date.now(), note: string = NOTE.code): Sent | null {
  const value = readNote(notes, note);
  if (!isRecord(value) || !text(value.email) || typeof value.at !== 'number') return null;
  // Kept a little longer than the code lives: that is how we know a code is old and not wrong.
  if (now - value.at >= 2 * CODE_LIFE_MS) return null;
  const shown = text(value.shown);
  return { email: text(value.email), at: value.at, ...(shown && { shown }) };
}

/** What the sheet goes on with. A code of the demo means nothing to the real server, and the other way round. */
export function codeToType(notes: Notes, mode: 'demo' | 'live', now = Date.now(), note: string = NOTE.code): (Sent & { waiting: boolean }) | null {
  const sent = lastCode(notes, now, note);
  if (!sent || (mode === 'demo') !== (sent.shown !== undefined)) return null;
  return { ...sent, waiting: now - sent.at < CODE_LIFE_MS };
}

/* ═════════════════════════════════════════════════════════ an account is needed ═══ */

export type Lack = 'session' | 'terms';

/** Told to the shell, which opens the sheet. The shape its `Gate.listen` takes. */
export interface SessionNeed {
  lack: Lack;
  /** Which sentence stands on the sheet. */
  reason?: GateReason;
  /** There is an account now: do it. */
  resume(): void;
  /** The person closed the sheet: do nothing. */
  cancel(): void;
}

/** What is missing, read from an error. */
export function lackIn(error: unknown): Lack | null {
  if (isApiError(error, 'not_signed_in')) return 'session';
  return isApiError(error, 'not_allowed') && error.details.reason === 'terms' ? 'terms' : null;
}

/** The sentence of the sheet for a method called by a hook. */
export function reasonFor(method: MethodName): GateReason {
  const [area = ''] = method.split('.');
  if (area === 'biz') return 'venue';
  if (area === 'admin') return 'panel';
  const reasons: Record<string, GateReason> = {
    tap: 'points', points: 'points', coupons: 'coupon', bookings: 'booking', saves: 'save', friends: 'crew', rooms: 'crew', talks: 'crew', reviews: 'review', plans: 'plan',
  };
  return reasons[area] ?? 'account';
}

export class SessionGate {
  #listeners = new Set<(need: SessionNeed) => void>();

  /** `lack`: what we already know is missing, `null` = nothing, or we cannot tell yet. */
  constructor(private readonly lack: () => Lack | null) {}

  listen(listener: (need: SessionNeed) => void): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }

  #ask(lack: Lack, reason: GateReason): Promise<boolean> {
    // The last one to listen has the screen.
    const listener = [...this.#listeners].at(-1);
    // Nobody can open the sheet. Saying "closed by the person" would leave a button that does nothing.
    if (!listener) return Promise.reject(lack === 'session' ? signedOut() : new ApiError('not_allowed', { reason: 'terms' }));
    return new Promise((resolve) => listener({ lack, reason, resume: () => resolve(true), cancel: () => resolve(false) }));
  }

  /**
   * Does `action` with an account: asks for one first when we know there is none, or after the server
   * refused, and then goes on. `undefined` = the person closed the sheet and nothing happened.
   * `always`: works without the terms. Accepting them is such a method: asked for them first, it would wait for itself.
   */
  async run<T>(action: () => Promise<T> | T, reason: GateReason, always = false): Promise<T | undefined> {
    const lacking = this.lack();
    const known = always && lacking === 'terms' ? null : lacking;
    if (known && !(await this.#ask(known, reason))) return undefined;
    // Signing in can uncover the next gap: new terms. Each is asked for once.
    const asked = new Set<Lack>();
    for (;;) {
      try {
        return await action();
      } catch (error) {
        const lack = lackIn(error);
        if (!lack || asked.has(lack)) throw error;
        asked.add(lack);
        if (!(await this.#ask(lack, reason))) return undefined;
      }
    }
  }
}
