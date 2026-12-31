/**
 * Who is signed in, and what happens when somebody has to be.
 *
 * `LiveAuth` keeps the session of the live engine: e-mail → 6 digits, or a trip to Google or Apple (trip.ts) → tokens in
 * the keychain. It speaks to the sign-in addresses of Supabase itself instead of using the client from supabase-js, because
 * that one waits up to 30 seconds for a missing network and then refuses for a minute more, and here a
 * phone in a cellar has to hear "no connection" at once and work again the moment it is back.
 */
import { ApiError, isApiError, type AuthClient, type Id, type Iso, type Locale, type MethodName, type Provider, type ProviderEnd, type SignInWay } from './contract';
import type { GateReason } from '../shell/sheets';
import { challengeOf, newSecret } from './pkce';
import { NOTE, readNote, type Notes, type Vault } from './storage';
import { explainProvider, firstNameIn, identitiesIn, surnameIn, readReturn, readTrip, refusalIn, tripQuery, waysIn, type LoginWindow, type Trip } from './trip';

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
  /** Lets us take the permission back at Apple when the way is disconnected or the account deleted. Never leaves the phone otherwise. */
  apple?: string;
  /** The first name Google or Apple gave, for the field of the first form, and the surname for its own. */
  hint?: string;
  surname?: string;
}
/** Somebody is at Google or Apple right now, and this view waits for them. */
interface Flight {
  trip: Trip;
  land(answer: URLSearchParams | null): void;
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
/** Android says "closed" and "here is where it ended" in any order: this long the second one is waited for. */
const CLOSED_MS = 700;
const RETURNED_MS = 5_000;
/** The phone may have no connection for a moment after the switch from the browser. The code is good for a few minutes. */
const SPEND_AGAIN_MS = [1_000, 2_000];
/** A trip that ended unheard is worth telling about only just after. */
const LATE_MS = 60_000;
const REVOKE_MS = 4_000;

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
  /** Left out = no Google and no Apple. */
  login?: LoginWindow;
}

export class LiveAuth implements AuthClient {
  /** The keychain has been read. */
  readonly ready: Promise<void>;
  #kept: Kept | null = null;
  #known = false;
  #listeners = new Set<(personId: Id | null) => void>();
  #refreshing: Promise<Kept | null> | null = null;
  #flight: Flight | null = null;
  /** What the phone remembers of a trip is written and erased in turn. */
  #packing: Promise<unknown> = Promise.resolve();
  #late: Promise<unknown> = Promise.resolve();
  #ends = new Set<(end: ProviderEnd) => void>();
  #unheard: { end: ProviderEnd; at: number } | null = null;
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
    options.login?.onReturn((url) => this.#returned(url));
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
    await this.#replace(kept);
    return { email: address };
  }

  /** Confirming opened a second session on this phone: without closing the old one the list of devices would show it twice. */
  async #replace(kept: Kept): Promise<void> {
    const old = this.#kept;
    await this.#keep(old?.personId === kept.personId ? carried(old, kept) : kept);
    if (old) void this.#leave(old.access);
  }
  #leave(access: string): Promise<unknown> {
    return this.#post('logout?scope=local', {}, access).catch(() => {});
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

  /* ─── Google and Apple ─── */

  get providers(): readonly Provider[] {
    return this.options.login?.back ? this.options.login.providers : [];
  }

  async signInWith(provider: Provider, locale: Locale, onBack?: () => void): Promise<{ personId: Id } | null> {
    const kept = await this.#travel('signIn', provider, locale, onBack);
    return kept && { personId: kept.personId };
  }

  async connect(provider: Provider, locale: Locale, onBack?: () => void): Promise<SignInWay[] | null> {
    return (await this.#travel('connect', provider, locale, onBack)) && this.ways();
  }

  cancelProvider(): void {
    const flight = this.#flight;
    if (!flight) return;
    this.#flight = null;
    flight.land(null);
    void this.#pack(null);
    this.options.login?.close();
  }

  onProviderEnd(listener: (end: ProviderEnd) => void): () => void {
    this.#ends.add(listener);
    const unheard = this.#unheard;
    this.#unheard = null;
    if (unheard && this.#now() - unheard.at < LATE_MS) queueMicrotask(() => listener(unheard.end));
    return () => void this.#ends.delete(listener);
  }

  suggestedName(): string | null {
    return this.#kept?.hint ?? null;
  }
  suggestedSurname(): string | null {
    return this.#kept?.surname ?? null;
  }

  async ways(): Promise<SignInWay[]> {
    return waysIn(await this.#user(), this.providers);
  }

  async disconnect(provider: Provider): Promise<SignInWay[]> {
    const user = await this.#user();
    const all = identitiesIn(user);
    const one = all.find((identity) => identity.provider === provider);
    if (!one) return waysIn(user, this.providers);
    if (all.length < 2) throw explainProvider('single_identity_not_deletable', null);
    const answer = await this.#send('DELETE', `user/identities/${encodeURIComponent(one.id)}`, null, (await this.token()) ?? undefined);
    if (!answer.ok && answer.code !== 'identity_not_found') throw explainProvider(answer.code, answer.ref);
    if (provider === 'apple') await this.forgetApple();
    return this.ways();
  }

  /**
   * Takes back at Apple the permission the person gave us: Apple asks for it when an account is deleted. Called before the
   * deletion, because afterwards the server knows nobody who could ask. Never in the way: without the key of the owner,
   * the network or the token (signed in here with a code) the person takes it back in the settings of the iPhone.
   */
  async forgetApple(): Promise<void> {
    const token = this.#kept?.apple;
    if (!token) return;
    const access = await this.token().catch(() => null);
    if (!access) return;
    const answer = await this.#post('/functions/v1/apple-revoke', { token }, access, REVOKE_MS).catch(() => null);
    if (!answer?.ok || !this.#kept) return;
    const { apple: _spent, ...rest } = this.#kept;
    this.#kept = rest;
    await this.#write(rest);
  }

  async #user(): Promise<Record<string, unknown>> {
    const access = await this.token();
    if (!access) throw signedOut();
    const answer = await this.#send('GET', 'user', null, access);
    if (!answer.ok) throw DEAD.has(answer.code) ? signedOut() : explainProvider(answer.code, answer.ref);
    return answer.body;
  }

  async #travel(intent: Trip['intent'], provider: Provider, locale: Locale, onBack?: () => void): Promise<Kept | null> {
    const window = this.options.login;
    if (!window?.back || !window.providers.includes(provider)) throw new ApiError('not_allowed', { reason: 'off' });
    this.cancelProvider();
    await this.ready;
    const personId = intent === 'connect' ? this.person() : null;
    if (intent === 'connect' && !personId) throw signedOut();

    const trip: Trip = { url: this.options.url, provider, intent, word: newSecret(), verifier: newSecret(), at: this.#now(), personId };
    const back = window.back + trip.word;
    let land: Flight['land'] = () => {};
    const landed = new Promise<URLSearchParams | null>((resolve) => (land = resolve));
    const flight: Flight = { trip, land };
    this.#flight = flight;
    const gone = () => this.#flight !== flight;
    try {
      const url = await this.#departure(trip, back, locale);
      if (gone()) return null;
      await this.#pack(trip);
      if (gone()) return null;
      const closed = window.open(url, back).then(
        ({ status }) => new Promise<null>((resolve) => setTimeout(resolve, status === 'returned' ? RETURNED_MS : CLOSED_MS, null)),
        () => Promise.reject(broken('login window')),
      );
      const answer = await Promise.race([landed, closed]);
      if (gone() || !answer) return null;
      await this.#pack(null);
      onBack?.();
      return await this.#arrive(trip, answer, gone);
    } finally {
      if (!gone()) {
        this.#flight = null;
        void this.#pack(null);
      }
    }
  }

  /** The first address of the trip. The server is asked first: without a connection the browser would show its own grey page. */
  async #departure(trip: Trip, back: string, locale: Locale): Promise<string> {
    const settings = await this.#send('GET', 'settings', null);
    if (!settings.ok) throw broken(settings.ref);
    if (!isRecord(settings.body.external) || settings.body.external[trip.provider] !== true) throw new ApiError('not_allowed', { reason: 'off' });
    const query = tripQuery(trip.provider, back, challengeOf(trip.verifier), locale);
    if (trip.intent === 'signIn') return `${this.options.url}/auth/v1/authorize?${query}`;
    const access = await this.token();
    if (!access) throw signedOut();
    const answer = await this.#send('GET', `user/identities/authorize?${query}&skip_http_redirect=true`, null, access);
    if (!answer.ok) throw explainProvider(answer.code, answer.ref);
    const url = text(answer.body.url);
    if (!url) throw broken(answer.ref);
    return url;
  }

  #pack(trip: Trip | null): Promise<unknown> {
    return (this.#packing = this.#packing
      .then(() => this.options.login?.trip.set(trip && JSON.stringify(trip)))
      .catch((error) => console.warn('the trip is not saved, it works until the app is closed', error)));
  }

  /** Whoever comes back without our word is a stranger: not a word to them, and the trip under way goes on. */
  #returned(url: string): void {
    const back = readReturn(url);
    if (!back) return;
    if (this.#flight) {
      if (this.#flight.trip.word === back.word) this.#flight.land(back.answer);
      return;
    }
    this.#late = this.#late.then(() => this.#landLate(back.word, back.answer)).catch((error) => console.warn('login', error));
  }

  /** The app was closed under the page of the company: only the keychain remembers the trip. */
  async #landLate(word: string, answer: URLSearchParams): Promise<void> {
    await this.ready;
    const trip = readTrip((await this.options.login?.trip.get()) ?? null, this.options.url, this.#now());
    if (!trip || trip.word !== word) return;
    await this.#pack(null);
    let end: ProviderEnd | null = null;
    const { provider, intent } = trip;
    try {
      if (await this.#arrive(trip, answer, () => this.#flight !== null)) end = { provider, intent, error: null };
    } catch (error) {
      end = { provider, intent, error: isApiError(error) ? error : broken() };
    }
    if (!end) return;
    if (!this.#ends.size) this.#unheard = { end, at: this.#now() };
    for (const listener of [...this.#ends]) listener(end);
  }

  /** `null` = the person changed their mind. */
  async #arrive(trip: Trip, back: URLSearchParams, gone: () => boolean): Promise<Kept | null> {
    const code = back.get('code');
    if (!code) {
      const refusal = refusalIn(back);
      if (refusal) throw refusal;
      return null;
    }
    const connecting = trip.intent === 'connect';
    if (connecting && this.person() !== trip.personId) throw signedOut();
    const answer = await this.#spend(code, trip.verifier);
    if (!answer.ok) throw explainProvider(answer.code, answer.ref);
    const kept = this.#session(answer.body);
    if (!kept) throw broken(answer.ref);
    const user = isRecord(answer.body.user) ? answer.body.user : {};
    const refuse = (error: ApiError): never => {
      void this.#leave(kept.access);
      throw error;
    };
    if (gone()) {
      void this.#leave(kept.access);
      return null;
    }
    if (connecting && kept.personId !== this.person()) return refuse(broken(answer.ref));
    // The address had an account already and the company has not confirmed it: Supabase then makes one without any address.
    if (!connecting && !text(user.email)) return refuse(new ApiError('conflict', { reason: 'taken', id: null }));
    const [hint, surname, apple] = [firstNameIn(user), surnameIn(user), trip.provider === 'apple' ? text(answer.body.provider_refresh_token) : ''];
    void this.options.notes.set(NOTE.code, null);
    await this.#replace({ ...kept, ...(hint && { hint }), ...(surname && { surname }), ...(apple && { apple }) });
    return this.#kept;
  }

  async #spend(code: string, verifier: string): Promise<AuthAnswer> {
    for (const pause of SPEND_AGAIN_MS) {
      try {
        return await this.#post('token?grant_type=pkce', { auth_code: code, code_verifier: verifier });
      } catch {
        await new Promise((resolve) => setTimeout(resolve, pause));
      }
    }
    return this.#post('token?grant_type=pkce', { auth_code: code, code_verifier: verifier });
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
    const fresh = answer.ok ? this.#session(answer.body) : null;
    if (fresh) {
      const next = carried(used, fresh);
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
      const { url, personId, access, refresh, expiresAt, apple, hint, surname } = value;
      if (!text(personId) || !text(access) || !text(refresh) || typeof expiresAt !== 'number') return null;
      return { url: text(url), personId: text(personId), access: text(access), refresh: text(refresh), expiresAt, ...(text(apple) && { apple: text(apple) }), ...(text(hint) && { hint: text(hint) }), ...(text(surname) && { surname: text(surname) }) };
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

  /* ─── the addresses of the sign-in server ─── */

  #post(path: string, body: Record<string, unknown>, bearer?: string, wait?: number): Promise<AuthAnswer> {
    return this.#send('POST', path, body, bearer, wait);
  }

  /** `path` with a slash at the front: an address of the project that is not about signing in. */
  async #send(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body: Record<string, unknown> | null, bearer?: string, wait = TIMEOUT_MS): Promise<AuthAnswer> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), wait);
    try {
      const response = await this.#fetch(`${this.options.url}${path.startsWith('/') ? '' : '/auth/v1/'}${path}`, {
        method,
        headers: { apikey: this.options.key, authorization: `Bearer ${bearer ?? this.options.key}`, ...(body && { 'content-type': 'application/json' }) },
        ...(body && { body: JSON.stringify(body) }),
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

/** What a new pair of tokens does not bring with it. */
const carried = (from: Kept, to: Kept): Kept => ({ ...to, ...(from.apple && !to.apple && { apple: from.apple }), ...(from.hint && !to.hint && { hint: from.hint }), ...(from.surname && !to.surname && { surname: from.surname }) });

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
