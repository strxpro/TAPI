/**
 * Who may be in which world. Guest is open to everybody. Business: a person who runs a venue, waits for a
 * decision about one or is just adding one; the admin may look into any venue. Admin: only the admin.
 * This only decides what to show: every call is checked again by the database.
 */
import type { Api, BizVenueRef, Id, Session, Locale } from '../api/contract';
import { SAMPLE_OWNER } from '../config/login';
import type { Gate } from './gate';
import type { Point, Router } from './router';
import { worldOf, type Place, type Tab, type World } from './routes';

/** Small things kept on the phone (`storage` of the bridge). */
export interface Memory {
  get(key: string): string | null;
  set(key: string, value: string | null): unknown;
}

/**
 *  open      come in
 *  start     only `biz.start`: this person runs no venue yet
 *  account   sign in (or accept the terms) first; before that the business world shows only what it gives (`biz.start`)
 *  closed    not for this person
 *  unknown   the session has not been read yet
 */
export type Access = 'open' | 'start' | 'account' | 'closed' | 'unknown';
export type Entered = 'entered' | 'dismissed' | 'refused';

const WORLD_KEY = 'shell.world';
const VENUE_KEY = 'shell.venue';
/** Without a connection the session may never come. */
const PATIENCE_MS = 10_000;

/** Where the app starts: in the world it was left in. Taken back as soon as the session says otherwise. */
export function lastWorld(memory: Memory): World {
  const saved = memory.get(WORLD_KEY);
  return saved === 'biz' || saved === 'admin' ? saved : 'guest';
}

export class Worlds {
  #session: Session | undefined;
  #person: Id | null | undefined;
  #venueId: Id | null;
  /** Is adding a venue without running any. */
  #starting = false;
  #listeners = new Set<() => void>();
  #onLeft = new Set<() => void>();

  constructor(
    private readonly router: Router,
    private readonly gate: Gate,
    private readonly memory: Memory,
  ) {
    this.#venueId = memory.get(VENUE_KEY);
    this.#starting = router.world === 'biz' && this.#startIsOpen();
    let world = router.world;
    router.subscribe(() => {
      if (router.world !== world) {
        world = router.world;
        memory.set(WORLD_KEY, world === 'guest' ? null : world);
      }
      this.#leaveUnfinished();
    });
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };
  /** Somebody signed out or changed the account: forget what belonged to the previous person. */
  onPersonLeft(listener: () => void): () => void {
    this.#onLeft.add(listener);
    return () => void this.#onLeft.delete(listener);
  }

  /** The result of `session.get`, every time it is read. `undefined` = not known. */
  readonly setSession = (session: Session | undefined): void => {
    if (session === this.#session) return;
    this.#session = session;
    this.gate.setSession(session);
    if (session) {
      const before = this.#person;
      this.#person = session.me?.id ?? null;
      if (before && before !== this.#person) {
        this.#starting = false;
        this.setVenue(null);
        this.router.reset('guest');
        this.#onLeft.forEach((listener) => listener());
      }
      this.#enforce();
    }
    this.#emit();
  };

  readonly access = (world: World): Access => {
    if (world === 'guest') return 'open';
    const session = this.#session;
    if (!session) return 'unknown';
    const { me } = session;
    if (!me || !me.termsAccepted) return 'account';
    if (me.blocked) return 'closed';
    if (world === 'admin') return me.isAdmin ? 'open' : 'closed';
    if (session.hasVenues || (me.isAdmin && this.#venueId)) return 'open';
    return session.flags.biz_signup ? 'start' : 'closed';
  };

  /** In the business world without a venue: draw no bottom bar, there is nothing behind it. */
  readonly starting = (): boolean => this.#starting;

  /** Resolves when the session has been read, or after ten seconds without it. */
  readonly known = (): Promise<boolean> => this.#until((session) => session !== undefined);

  /** Resolves when this person may walk in, or after ten seconds without that. */
  readonly whenOpen = (world: World): Promise<boolean> => this.#until(() => this.access(world) === 'open');

  /** The way a person changes the world. `origin`: the point they touched, the colour floods from there. */
  enter(world: World, options: { origin?: Point | null; venueId?: Id } = {}): Promise<Entered> {
    return this.#into(world, null, options);
  }

  /** Opens a place in any world, for links and notifications. */
  open(place: Place, options: { tab?: Tab; origin?: Point | null; venueId?: Id; animate?: false } = {}): Promise<Entered> {
    return this.#into(worldOf(place.name), place, options);
  }

  async #into(world: World, place: Place | null, options: { tab?: Tab; origin?: Point | null; venueId?: Id; animate?: false }): Promise<Entered> {
    const { venueId, ...how } = options;
    if (world !== 'guest') {
      if (!(await this.known()) && this.router.world !== world) return 'refused';
      const meets = world === 'biz' && (!place || place.name === 'biz.start') && Boolean(this.#session?.flags.biz_signup);
      if (this.access(world) === 'account' && meets) return this.#meet(how.origin ?? null);
      if (this.access(world) === 'account') {
        if (!(await this.gate.ask(world === 'biz' ? 'venue' : 'panel'))) return 'dismissed';
        // The sheet is done, the new session is still on its way.
        await this.#until((session) => Boolean(session?.me?.termsAccepted));
      }
    }
    const visiting = world === 'biz' && venueId !== undefined && Boolean(this.#session?.me?.isAdmin);
    const access = visiting && !this.#session?.me?.blocked ? 'open' : this.access(world);
    if (access === 'closed' || access === 'account') return 'refused';
    if (access === 'start') return this.#meet(how.origin ?? null);
    if (venueId) this.setVenue(venueId);
    if (place) this.router.open(place, how);
    else this.router.enter(world, how.origin ?? null);
    return 'entered';
  }

  #meet(origin: Point | null): Entered {
    this.#starting = true;
    this.router.open({ name: 'biz.start', params: {} }, { origin });
    this.#emit();
    return 'entered';
  }

  /* ─── the venue the business world is about ─── */

  readonly venueId = (): Id | null => this.#venueId;
  setVenue(venueId: Id | null): void {
    if (venueId === this.#venueId) return;
    if (this.#venueId) this.router.forgetScroll('biz');
    this.#venueId = venueId;
    this.memory.set(VENUE_KEY, venueId);
    this.#emit();
  }
  /** With every read of `biz.venues.mine`: picks a venue when none is chosen or the chosen one is gone. */
  keepVenue(mine: readonly BizVenueRef[]): void {
    if (mine.some(({ id }) => id === this.#venueId)) return;
    if (this.#venueId && this.#session?.me?.isAdmin) return;
    this.setVenue((mine.find(({ access }) => access === 'active') ?? mine[0])?.id ?? null);
  }

  /* ─── inside ─── */

  #startIsOpen(): boolean {
    return Object.values(this.router.nav.stacks).some((stack) => stack.some(({ name }) => name === 'biz.start'));
  }

  /** Went back from adding a venue: there is nothing else in the business world for this person. */
  #leaveUnfinished(): void {
    if (!this.#starting || this.#startIsOpen()) return;
    this.#starting = false;
    if (this.access('biz') !== 'open') this.router.enter('guest');
    this.#emit();
  }

  #enforce(): void {
    const { world } = this.router;
    const access = this.access(world);
    if (access === 'open') {
      this.#starting = false;
    } else if (!((access === 'start' || access === 'account') && this.#starting) && access !== 'unknown') {
      this.#starting = false;
      this.router.clearWorld(world);
      this.router.enter('guest');
    }
  }

  #until(test: (session: Session | undefined) => boolean): Promise<boolean> {
    if (test(this.#session)) return Promise.resolve(true);
    return new Promise((resolve) => {
      const done = (found: boolean) => {
        clearTimeout(timer);
        stop();
        resolve(found);
      };
      const timer = setTimeout(() => done(false), PATIENCE_MS);
      const stop = this.subscribe(() => test(this.#session) && done(true));
    });
  }

  #emit(): void {
    [...this.#listeners].forEach((listener) => listener());
  }
}

/* ─────────────────────────────────────────────────────── people in the demo ── */

export interface DemoPerson {
  email: string;
  name: string;
  /** The sample account runs venues and is the admin, the others are guests. */
  role: 'owner' | 'guest';
}

/** Used until somebody of that role has signed in here with an address of their own. */
const SAMPLE: Record<DemoPerson['role'], DemoPerson> = {
  owner: { email: SAMPLE_OWNER, name: 'Ola', role: 'owner' },
  guest: { email: 'gosc@tapi.app', name: 'Kuba', role: 'guest' },
};
const PEOPLE_KEY = 'shell.demo.people';

/** Changes the person with one touch, only with sample data. In the live app it does not exist (`null`). */
export class DemoPeople {
  #known: DemoPerson[];

  static of(api: Api, memory: Memory): DemoPeople | null {
    return api.mode === 'demo' ? new DemoPeople(api, memory) : null;
  }

  private constructor(
    private readonly api: Api,
    private readonly memory: Memory,
  ) {
    try {
      this.#known = JSON.parse(memory.get(PEOPLE_KEY) ?? '[]') as DemoPerson[];
    } catch {
      this.#known = [];
    }
  }

  /** Call with every session, so the list knows who was here. */
  notice(session: Session | undefined): void {
    const me = session?.me;
    if (!me) return;
    const person: DemoPerson = { email: me.email, name: me.name, role: me.isAdmin ? 'owner' : 'guest' };
    this.#known = [...this.#known.filter(({ email }) => email !== me.email), person];
    this.memory.set(PEOPLE_KEY, JSON.stringify(this.#known));
  }

  list(): DemoPerson[] {
    const missing = (['owner', 'guest'] as const).filter((role) => !this.#known.some((person) => person.role === role));
    return [...this.#known, ...missing.map((role) => SAMPLE[role])];
  }

  async switchTo(person: DemoPerson, locale: Locale = 'pl'): Promise<void> {
    await this.#signIn(person, locale);
  }

  /** After `api.demo.reset()`. */
  forget(): void {
    this.#known = [];
    this.memory.set(PEOPLE_KEY, null);
  }

  /** The person who can open all three worlds. */
  owner(): DemoPerson {
    return this.#known.find(({ role }) => role === 'owner') ?? SAMPLE.owner;
  }

  async #signIn({ email, name, role }: DemoPerson, locale: Locale): Promise<void> {
    await this.api.auth.signOut();
    const { shownCode } = await this.api.auth.sendCode(email, locale);
    if (!shownCode) throw new Error('the demo has shown no code');
    await this.api.auth.verifyCode(email, shownCode);
    const session = await this.api.call('session.get');
    // The invented person has already said yes. Somebody who typed their own address is asked as in the real app.
    const ready = session.me?.termsAccepted || email !== SAMPLE[role].email;
    this.notice(ready ? session : await this.api.call('profile.acceptTerms', { version: session.terms.guest, name, age16: true, offersConsent: false, locale }));
  }
}
