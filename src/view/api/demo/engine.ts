/**
 * The demo engine: the whole product in the memory of this phone. Same methods, same rules and same refusals as
 * the database, on sample data. No imports from the bridge: `index.ts` connects the phone, tests use memory.
 */
import { TERMS } from '../../config/business';
import { SAMPLE_OWNER } from '../../config/login';
import {
  ApiError, METHODS, isApiError, methodInfo,
  type Api, type ArgsOf, type AuthClient, type CallArgs, type DemoTools, type Id, type Locale, type MethodName, type Provider, type ResultOf, type SignInWay,
} from '../contract';
import { underConstruction } from '../building';
import { CODE_LIFE_MS, RESEND_MS, cleanDigits, cleanEmail } from '../session';
import { BUILDING } from './building';
import { tick } from './clock';
import { Live, WrongCode, count, fail, notAllowed, type Ctx, type UserCtx } from './context';
import { faultFor, firstIsSample } from './faults';
import { FILE_KEY, createDemoMedia, type ShrinkPhoto } from './media';
import { handlers, openPanel } from './registry';
import { AGAIN } from './methods/talks';
import { notify } from './rules/notify';
import { memberOf, roleIn } from './rules/people';
import { keepSample } from './rules/rooms';
import { isPublic, nextTapAt, tapHours, venueRef } from './rules/venues';
import type { PersonRow } from './schema';
import { FIRST_PERSON, seed, seedInBreaks, seedPart, welcomeFirst, type Part } from './seed';
import { faceOf } from './seed/faces';
import { PACKS, PACK_IDS, packsFor, type PackId } from './seed/packs';
import { Store, type DemoStorage, type Overlay } from './store';
import { DAY, MINUTE, dateOf, iso } from './time';
import { loadTowns, needsTowns, townsIn } from './towns';

const STATE_KEY = 'demo.state';
/**
 * Raise it when the shape of the rows changes, and teach `upgrade` to lift the older ones: what a person did in the demo
 * must survive a new version of the app. 2: conversations.
 */
const STATE_VERSION = 2;
/** Five wrong digits and a new code is needed, as in the live app. */
const CODE_TRIES = 5;

export interface DemoOptions {
  storage: DemoStorage;
  now?: () => number;
  random?: (bytes: number) => Uint8Array;
  /** Tests have no canvas. */
  shrink?: ShrinkPhoto;
}
export interface DemoApi extends Api {
  mode: 'demo';
  demo: DemoTools;
}

const randomBytes = (length: number): Uint8Array => crypto.getRandomValues(new Uint8Array(length));
/** What would travel through the network: no shared objects, no `undefined`. */
const wire = <T>(value: T): T => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T));

interface State {
  version: number;
  overlay: Overlay;
  /** Read before on this phone, so what the person saved there is still there. */
  packs?: string[];
}
async function readState(storage: DemoStorage): Promise<State> {
  const none: State = { version: STATE_VERSION, overlay: {} };
  const text = await storage.get(STATE_KEY);
  if (!text) return none;
  try {
    const state = JSON.parse(text) as State;
    const known = Number.isInteger(state.version) && state.version >= 1 && state.version <= STATE_VERSION;
    return known && typeof state.overlay === 'object' && state.overlay !== null ? state : none;
  } catch {
    return none;
  }
}

/** Every new field of version 2 may be missing, so the rows stay as they are. Only the moments need a hand. */
function upgrade(ctx: Ctx, from: number): void {
  // Sample messages used to be always „from yesterday”, also those above an answer written a week ago.
  if (from < 2) for (const room of ctx.db.all('rooms')) if (ctx.db.by('roomMessages', 'roomId', room.id).some(({ demo }) => !demo)) keepSample(ctx, room.id);
}

export async function createEngine({ storage, now = Date.now, random = randomBytes, shrink }: DemoOptions): Promise<DemoApi> {
  let day = dateOf(now());
  const { version, overlay, packs = [] } = await readState(storage);
  const packed = new Map<PackId, Part>();
  for (const id of PACK_IDS) if (packs.includes(id)) packed.set(id, await PACKS[id].read());
  const more = (): Part[] => [...packed.values()];
  const db = new Store(await seedInBreaks(now(), more()), overlay);
  const live = new Live(random);
  const listeners = new Set<(personId: Id | null) => void>();
  let locale: Locale = 'pl';
  const files = new Set(db.all('uploads').map((row) => row.id));
  /** Writes one after another, so the last state is the one that stays. */
  let writing: Promise<unknown> = Promise.resolve();

  const whoIsIn = (): PersonRow | null => db.get('people', db.get('session', 'me')?.personId ?? '') ?? null;
  let told: Id | null = whoIsIn()?.id ?? null;

  const context = (onceKey: string | null = null): Ctx => {
    const at = now();
    return { db, live, now: at, at: iso(at), me: whoIsIn(), locale, role: null, random, onceKey };
  };

  function save(): void {
    if (!db.dirty) return;
    const touched = db.commit();
    if (touched.has('uploads')) forgetFiles();
    writeState();
  }
  function writeState(): void {
    const text = JSON.stringify({ version: STATE_VERSION, overlay: db.overlay(), ...(packed.size && { packs: [...packed.keys()] }) } satisfies State);
    writing = writing.then(() => storage.set(STATE_KEY, text)).catch((error: unknown) => console.error('demo: the state was not saved', error));
  }

  /** Bytes whose row is gone go too. */
  function forgetFiles(): void {
    for (const ref of files) {
      if (db.get('uploads', ref)) continue;
      files.delete(ref);
      if (ref.startsWith('film/')) void import('./films').then(({ dropFilm }) => dropFilm(ref)).catch(() => {});
      else void Promise.resolve(storage.set(FILE_KEY + ref, null)).catch(() => {});
    }
    for (const row of db.all('uploads')) files.add(row.id);
  }

  /** Everything `work` wrote is kept or, when it throws, undone. */
  function transaction<T>(work: () => T): T {
    try {
      const result = work();
      save();
      return result;
    } catch (error) {
      db.rollback();
      throw error;
    }
  }

  function tellListeners(): void {
    const id = whoIsIn()?.id ?? null;
    if (id === told) return;
    told = id;
    for (const listener of [...listeners]) listener(id);
  }

  /** What time does by itself. A new day brings new sample events, stories and history. */
  function catchUp(): void {
    const today = dateOf(now());
    if (today !== day) {
      day = today;
      db.rebase(seed(now(), more()));
      live.renew();
    }
    transaction(() => {
      const ctx = context();
      tick(ctx);
      if (ctx.me && (ctx.me.lastSeenAt === null || ctx.me.lastSeenAt < iso(ctx.now - 10 * MINUTE))) {
        const me = db.get('people', ctx.me.id);
        if (me) db.patch('people', me.id, { lastSeenAt: ctx.at });
      }
    });
  }

  function admit(ctx: Ctx, method: MethodName, args: Record<string, unknown>): void {
    const info = methodInfo(method);
    if (info.auth === 'public') return;
    const me = ctx.me ?? fail('not_signed_in', {});
    if (!info.always) {
      if (me.blocked) notAllowed('blocked');
      if (me.terms !== TERMS.guest) notAllowed('terms');
    }
    if (info.auth === 'admin' && !me.isAdmin) notAllowed('role');
    if (info.auth === 'biz') {
      const venue = db.get('venues', String(args.venueId));
      const role = venue && venue.removedAt === null ? roleIn(ctx, venue.id) : null;
      ctx.role = venue && venue.removedAt === null && me.isAdmin && !info.staffOnly ? 'owner' : role;
      if (!ctx.role || (info.owner && ctx.role !== 'owner')) notAllowed('role');
    }
  }

  function run<M extends MethodName>(method: M, args: ArgsOf<M>, onceKey: string | null): ResultOf<M> {
    catchUp();
    const handler = handlers[method];
    try {
      return transaction(() => {
        const ctx = context(onceKey);
        admit(ctx, method, args as Record<string, unknown>);
        const info = methodInfo(method);
        const onceId = info.kind === 'write' && info.once && onceKey && ctx.me ? `${ctx.me.id}|${method}|${onceKey}` : null;
        const first = onceId === null ? undefined : db.get('once', onceId);
        const again = AGAIN[method];
        if (first) return (again && ctx.me ? wire(again(ctx as UserCtx, (first.result as { id: Id }).id)) : first.result) as ResultOf<M>;
        if (!handler) throw BUILDING.has(method) ? underConstruction() : new Error(`no handler for ${method}`);
        const result = wire(handler(ctx, args));
        // A refusal inside a success („ok: false”) may be tried again with the same key.
        const refused = typeof result === 'object' && result !== null && 'ok' in result && result.ok === false;
        if (onceId !== null && !refused) db.put('once', { id: onceId, at: ctx.at, result: again ? { id: (result as { id: Id }).id } : result });
        return result;
      });
    } catch (error) {
      if (error instanceof WrongCode) {
        transaction(() => count(context(), error.who, error.what));
        throw error.refusal;
      }
      if (isApiError(error)) throw error;
      console.error(`demo: ${method}`, error);
      throw new ApiError('server', { ref: `demo:${method}` });
    }
  }

  /** Answers come one by one, as over a network: ten in one task would hold a slow phone for a quarter of a second. */
  let answers: Promise<unknown> = Promise.resolve();
  const ownTask = () => (answers = answers.then(() => new Promise((go) => setTimeout(go))));

  async function call<M extends MethodName>(method: M, ...[args, options]: CallArgs<M>): Promise<ResultOf<M>> {
    if (!(method in METHODS)) throw new ApiError('server', { ref: `demo:${String(method)}` });
    await faultFor(method);
    await ownTask();
    const asked = (args ?? {}) as Record<string, unknown>;
    if (needsTowns(method, asked)) await loadTowns();
    await unpack(packsFor(townsIn(asked), asked));
    if (!handlers[method]) await openPanel();
    const result = wire(run(method, wire((args ?? {}) as ArgsOf<M>), options?.onceKey ?? null));
    tellListeners();
    return result;
  }

  async function unpack(ids: PackId[]): Promise<void> {
    for (const id of ids) {
      if (packed.has(id)) continue;
      const part = await PACKS[id].read();
      // Another call may have waited for the same pack.
      if (packed.has(id)) continue;
      catchUp();
      db.extend(seedPart(part, now(), day));
      packed.set(id, part);
      writeState();
    }
  }

  /* ─── signing in ─── */

  /** The sample account (behind the „Pokaz” mark) finds a history, runs sample venues and is the admin. Everybody else starts from nothing. */
  function newPerson(ctx: Ctx, email: string, by: Partial<Pick<PersonRow, 'ways' | 'noCode'>> = {}): PersonRow {
    const first = db.get('session', 'first') === undefined && (email === SAMPLE_OWNER || firstIsSample());
    const id = first ? FIRST_PERSON : [...random(12)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    if (first) db.put('session', { id: 'first', personId: id });
    // The history of the first person is older than the account.
    const createdAt = first ? iso(ctx.now - 40 * DAY) : ctx.at;
    const person = db.put('people', {
      id, email, name: '', ...(first ? faceOf('first') : { avatar: null }), locale, interests: [], createdAt, terms: null, bizTerms: first ? TERMS.biz : null, offersConsent: false,
      privacy: { friendsSeeVisits: false, inFriendsRanking: true }, notify: { bookings: true, points: true, social: true, follows: true, discover: false },
      isAdmin: first, blocked: null, deletion: null, lastSeenAt: ctx.at, ...by,
    });
    if (first) welcomeFirst(ctx);
    return person;
  }

  const sixDigits = (): string => String([...random(4)].reduce((sum, byte) => sum * 256 + byte, 0) % 1_000_000).padStart(6, '0');
  /** Refuses a wrong or an old code and counts the attempt. */
  function checkCode(id: string, code: string): void {
    const sent = db.get('codes', id);
    if (!sent || sent.expiresAt <= iso(now())) return fail('expired', { at: sent?.expiresAt ?? null });
    if (sent.wrong >= CODE_TRIES) return fail('limit', { what: 'code_attempts', max: CODE_TRIES, retryAt: null });
    if (sent.code === code) return;
    transaction(() => db.patch('codes', id, { wrong: sent.wrong + 1 }));
    fail('invalid', { fields: { code: 'unknown' } });
  }

  /** There is no Google and no Apple here: each leads to one sample account, and the screens say so. */
  const PROVIDERS = {
    google: { email: 'ola.google@tapi.app', name: 'Ola', surname: 'Przykładowa' },
    apple: { email: 'ola.apple@tapi.app', name: 'Ola', surname: 'Przykładowa' },
  } satisfies Record<Provider, { email: string; name: string; surname: string }>;
  let trip: { cancelled: boolean } | null = null;
  /** `null` = called off on the way. */
  async function away(onBack?: () => void): Promise<true | null> {
    if (trip) trip.cancelled = true;
    const mine = (trip = { cancelled: false });
    await faultFor('auth.provider');
    await ownTask();
    if (mine.cancelled) return null;
    trip = null;
    onBack?.();
    return true;
  }
  const withWay = (provider: Provider): PersonRow | undefined => db.all('people').find((person) => person.ways?.some((way) => way.provider === provider));
  const waysOf = (person: PersonRow): SignInWay[] => (['google', 'apple'] as const).map((provider) => {
    const way = person.ways?.find((one) => one.provider === provider);
    return {
      provider,
      connected: way ? { email: way.email, hidden: false, since: way.since } : null,
      removable: way !== undefined && (!person.noCode || (person.ways?.length ?? 0) > 1),
    };
  });

  const auth: AuthClient = {
    providers: ['google', 'apple'],
    async signInWith(provider, language, onBack) {
      if (!(await away(onBack))) return null;
      locale = language;
      const personId = transaction(() => {
        const ctx = context();
        const { email } = PROVIDERS[provider];
        const ways = [{ provider, email, since: ctx.at }];
        // Both addresses are sure here, so one that has an account already leads to it, as in the real app.
        const known = withWay(provider) ?? db.by('people', 'email', email)[0];
        if (known && !known.ways?.some((way) => way.provider === provider)) db.patch('people', known.id, { ways: [...(known.ways ?? []), ...ways] });
        const person = known ?? newPerson(ctx, email, { ways, noCode: true });
        db.put('session', { id: 'me', personId: person.id, at: ctx.at });
        return person.id;
      });
      tellListeners();
      return { personId };
    },
    cancelProvider() {
      if (trip) trip.cancelled = true;
      trip = null;
    },
    onProviderEnd: () => () => {},
    suggestedName() {
      const made = whoIsIn()?.ways?.[0];
      return made ? PROVIDERS[made.provider].name : null;
    },
    suggestedSurname() {
      const made = whoIsIn()?.ways?.[0];
      return made ? PROVIDERS[made.provider].surname : null;
    },
    async ways() {
      return waysOf(whoIsIn() ?? fail('not_signed_in', {}));
    },
    async connect(provider, _language, onBack) {
      const before = whoIsIn() ?? fail('not_signed_in', {});
      if (!(await away(onBack))) return null;
      const me = whoIsIn() ?? fail('not_signed_in', {});
      if (me.id !== before.id) return fail('not_signed_in', {});
      const owner = withWay(provider);
      if (owner && owner.id !== me.id) return fail('conflict', { reason: 'taken', id: null });
      if (!owner) transaction(() => db.patch('people', me.id, { ways: [...(me.ways ?? []), { provider, email: PROVIDERS[provider].email, since: iso(now()) }] }));
      return waysOf(whoIsIn() ?? me);
    },
    async disconnect(provider) {
      await faultFor('auth.provider');
      const me = whoIsIn() ?? fail('not_signed_in', {});
      const row = waysOf(me).find((way) => way.provider === provider);
      if (row?.connected && !row.removable) return fail('conflict', { reason: 'last_one', id: null });
      transaction(() => db.patch('people', me.id, { ways: me.ways?.filter((way) => way.provider !== provider) }));
      return waysOf(whoIsIn() ?? me);
    },
    async sendCode(typed, language) {
      const email = cleanEmail(typed);
      await faultFor('auth.sendCode');
      locale = language;
      const code = sixDigits();
      const at = now();
      transaction(() => db.put('codes', { id: email, code, sentAt: iso(at), expiresAt: iso(at + CODE_LIFE_MS), wrong: 0 }));
      return { resendAt: iso(at + RESEND_MS), shownCode: code };
    },
    async verifyCode(typed, digits) {
      const email = cleanEmail(typed);
      const code = cleanDigits(digits);
      await faultFor('auth.verifyCode');
      const ctx = context();
      checkCode(email, code);
      const personId = transaction(() => {
        db.remove('codes', email);
        const person = db.by('people', 'email', email)[0] ?? newPerson(ctx, email);
        db.put('session', { id: 'me', personId: person.id, at: iso(now()) });
        return person.id;
      });
      tellListeners();
      return { personId };
    },
    async changeEmail(typed, language) {
      const email = cleanEmail(typed);
      const me = whoIsIn() ?? fail('not_signed_in', {});
      await faultFor('auth.sendCode');
      locale = language;
      if (email === me.email) return fail('invalid', { fields: { email: 'unknown' } });
      if (db.by('people', 'email', email).length) return fail('conflict', { reason: 'taken', id: null });
      const code = sixDigits();
      const at = now();
      transaction(() => db.put('codes', { id: `${me.id}:${email}`, code, sentAt: iso(at), expiresAt: iso(at + CODE_LIFE_MS), wrong: 0 }));
      return { resendAt: iso(at + RESEND_MS), shownCode: code };
    },
    async confirmEmail(typed, digits) {
      const email = cleanEmail(typed);
      const code = cleanDigits(digits);
      const me = whoIsIn() ?? fail('not_signed_in', {});
      await faultFor('auth.verifyCode');
      checkCode(`${me.id}:${email}`, code);
      // Somebody may have started an account with it while the letter was on its way.
      if (db.by('people', 'email', email).length) return fail('conflict', { reason: 'taken', id: null });
      transaction(() => {
        const ctx = context();
        db.remove('codes', `${me.id}:${email}`);
        db.patch('people', me.id, { email, noCode: false });
        notify(ctx, { to: me.id, kind: 'email_changed', link: { to: 'inbox' }, vars: { text: email } });
      });
      return { email };
    },
    async signOut() {
      transaction(() => db.put('session', { id: 'me', personId: null }));
      tellListeners();
    },
    onChange(listener) {
      listeners.add(listener);
      listener(whoIsIn()?.id ?? null);
      return () => void listeners.delete(listener);
    },
  };

  const media = createDemoMedia({ storage, shrink, context, transaction });

  const demo: DemoTools = {
    async stands() {
      const ctx = context();
      const stands = db.all('stands').flatMap((stand) => {
        const venue = stand.active ? db.get('venues', stand.venueId) : undefined;
        return venue && isPublic(venue) ? [{ code: stand.code, venue, works: tapHours(ctx, venue) && nextTapAt(ctx, venue) === null && !memberOf(ctx, venue.id, ctx.me?.id) }] : [];
      });
      // Those that give points right now come first.
      return stands.sort((a, b) => Number(b.works) - Number(a.works)).map(({ code, venue }) => ({ code, venue: wire(venueRef(venue)) }));
    },
    async reset() {
      packed.clear();
      db.rebase(seed(now()), {});
      day = dateOf(now());
      live.renew();
      live.doing.clear();
      live.seen.clear();
      forgetFiles();
      writing = writing.then(() => storage.set(STATE_KEY, null));
      await writing;
      locale = 'pl';
      tellListeners();
    },
  };

  if (version < STATE_VERSION) transaction(() => upgrade(context(), version));
  catchUp();
  return { mode: 'demo', demo, call, auth, media };
}
