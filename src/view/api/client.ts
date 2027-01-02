/**
 * What stands between the screens and an engine (live or demo): remembers answers, asks again when they
 * grow old, shows a change before the server confirms it and takes it back when the server refuses,
 * notices a lost connection and the moment it returns. React is in `hooks.ts`, the choice of the engine
 * and the phone in `index.ts`.
 */
import {
  ApiError,
  isApiError,
  methodInfo,
  type Api,
  type ArgsOf,
  type CallArgs,
  type Id,
  type MethodName,
  type ReadInfo,
  type ReadName,
  type ResultOf,
  type Session,
  type WriteName,
} from './contract';
import { LIMITS } from '../config/business';
import type { GateReason } from '../shell/sheets';
import { SessionGate, broken, lackIn, reasonFor, signedOut, uuid, type Lack } from './session';
import { NOTE, Snapshot, type Notes } from './storage';

/* ═════════════════════════════════════════════════════════════════ small tools ═══ */

/** The same question always gets the same text: sorted keys, nothing that was left out. */
export function keyOf(method: MethodName, args: unknown): string {
  const sorted = (_: string, value: unknown): unknown =>
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).filter(([, inner]) => inner !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value;
  return `${method} ${JSON.stringify(roughly(args) ?? {}, sorted)}`;
}

/** A phone lying on a table moves by a few metres. That is not a new question: about 100 m is. */
function roughly(args: unknown): unknown {
  if (typeof args !== 'object' || args === null || !('near' in args)) return args;
  const near = args.near as { lat: number; lng: number } | undefined;
  return near ? { ...args, near: { lat: Number(near.lat.toFixed(3)), lng: Number(near.lng.toFixed(3)) } } : args;
}

/** Keeps every part of `old` that says the same as `next`, so rows that did not change are not drawn again. */
export function share<T>(old: unknown, next: T): T {
  if (Object.is(old, next)) return next;
  if (typeof old !== 'object' || old === null || typeof next !== 'object' || next === null || Array.isArray(old) !== Array.isArray(next)) return next;
  const [before, after] = [old as Record<string, unknown>, next as Record<string, unknown>];
  const keys = Object.keys(after);
  let same = keys.length === Object.keys(before).length;
  const merged: Record<string, unknown> | unknown[] = Array.isArray(next) ? [] : {};
  for (const key of keys) {
    const value = share(before[key], after[key]);
    (merged as Record<string, unknown>)[key] = value;
    same &&= key in before && Object.is(value, before[key]);
  }
  return (same ? old : merged) as T;
}

/** Whatever was thrown, screens get an `ApiError`. */
export function asApiError(error: unknown): ApiError {
  if (isApiError(error)) return error;
  console.warn('unexpected error', error);
  return broken();
}

/** Nobody answered, so nobody said no. Worth another try, and the only errors a read repeats by itself. */
export const isHiccup = (error: ApiError): boolean => error.code === 'offline' || error.code === 'server';

/** Questions about this very moment: never answered from memory, never repeated by themselves. */
const ONCE_ONLY: ReadonlySet<MethodName> = new Set<MethodName>(['tap.preview', 'invites.preview', 'biz.redeem.preview', 'account.export', 'venues.surprise']);
/** The answer changes only when somebody asks for a new one: returning to the app must not reshuffle a plan. */
const STEADY: ReadonlySet<MethodName> = new Set<MethodName>([...ONCE_ONLY, 'plans.generate', 'plans.swaps', 'plans.fit']);

const FRESH_MS = 30_000;
const RETRY_MS = [1_000, 2_000, 4_000, 8_000, 15_000, 30_000] as const;
/** A server error is shown after this many tries. A missing connection at once. */
const QUIET_TRIES = 2;
/** The server remembers a key for a day. An hour less, so that it never forgets first. */
const UNSURE_MS = (LIMITS.onceHours - 1) * 3_600_000;
const MAX_UNUSED = 120;
const MAX_PAGES_AGAIN = 5;

const delayFor = (tries: number): number => (RETRY_MS[Math.min(tries, RETRY_MS.length) - 1] ?? 1_000) * (0.85 + Math.random() * 0.3);

/* ═══════════════════════════════════════════════════════════════ what a screen sees ═══ */

export type ReadState<T> =
  | { status: 'loading'; data: undefined; error: null; refreshing: true; old: false; at: null }
  /** Nothing to show. `not_signed_in` comes without asking the server. */
  | { status: 'error'; data: undefined; error: ApiError; refreshing: boolean; old: false; at: null }
  | {
      status: 'ready';
      data: T;
      /** The last refresh failed; `data` is from before. */
      error: ApiError | null;
      refreshing: boolean;
      /** From the last visit, or the connection is gone: say that it may be out of date. */
      old: boolean;
      /** When the server said it, by the phone's clock. */
      at: number;
    };

export interface ReadOptions {
  /** Younger answers are not asked for again when the screen opens. Default 30 s. */
  staleMs?: number;
  /** Ask again this often while the screen is visible. Default: `pollMs` of the method. `false` = never. */
  pollMs?: number | false;
}

/** Changes what is on the screen before the server answers. Must give the same when applied twice. */
export type Change = <M extends ReadName>(
  method: M,
  update: (data: ResultOf<M>, args: ArgsOf<M>) => ResultOf<M>,
  /** Left out = every answer of this method we remember. */
  only?: (args: ArgsOf<M>) => boolean,
) => void;

export interface CallMore<M extends MethodName> {
  onceKey?: string;
  optimistic?: ((change: Change, args: ArgsOf<M>) => void) | undefined;
}

/** `error: null` = the person closed the sign-in sheet: nothing happened, say nothing. */
export type Outcome<T> = { ok: true; value: T } | { ok: false; error: ApiError | null };

export interface WriteOptions<M extends WriteName> {
  /** Shows the result before the server confirms it. Taken back when the server refuses. */
  optimistic?: CallMore<M>['optimistic'];
  /** Which sentence stands on the sign-in sheet. Default: chosen by the method. */
  reason?: GateReason | undefined;
}

type AnyArgs = Record<string, unknown>;
type Update = (data: unknown, args: AnyArgs) => unknown;
interface Observer {
  options: ReadOptions;
  notify: () => void;
}
interface Entry {
  key: string;
  method: ReadName;
  args: AnyArgs;
  /** All pages read so far as one list. */
  paged: boolean;
  pages: number;
  has: boolean;
  /** What the server said. */
  said: unknown;
  /** Changes not confirmed yet, by the number of the call. */
  layers: Map<number, Update[]>;
  shown: unknown;
  at: number;
  fromDisk: boolean;
  error: ApiError | null;
  invalid: boolean;
  /** Number of the running request. An older one that comes back late is ignored. */
  run: number;
  running: Promise<void> | null;
  tries: number;
  timer: ReturnType<typeof setTimeout> | undefined;
  observers: Set<Observer>;
  usedAt: number;
  state: ReadState<unknown>;
}

const LOADING: ReadState<never> = { status: 'loading', data: undefined, error: null, refreshing: true, old: false, at: null };

type AnyPage = { items: { id?: unknown }[]; cursor: string | null };

/* ══════════════════════════════════════════════════════════════════ the client ═══ */

export class DataClient {
  readonly gate = new SessionGate(() => this.lack());
  #engine: Api | null = null;
  #detach: (() => void) | null = null;
  /** Where the phone keeps small texts. */
  notes: Notes | null = null;
  #snapshot: Snapshot | null = null;
  #writing = new Map<string, Promise<Outcome<unknown>>>();
  /** Writes nobody answered: their keys, so that asking again cannot do it twice. */
  #unsure = new Map<string, { onceKey: string; at: number }>();
  #person: Id | null = null;
  #entries = new Map<string, Entry>();
  /** Answers to questions asked before the person changed are thrown away. */
  #era = 0;
  #calls = 0;
  #active = true;
  #online = true;
  #pulse: ReturnType<typeof setTimeout> | undefined;
  #pulses = 0;
  /** Server clock minus phone clock. */
  #offset = 0;
  #listeners = new Set<() => void>();
  /** A write has gone through. Only its name: the counters of use need no more. */
  onWritten: ((method: MethodName) => void) | null = null;

  constructor(private readonly now: () => number = Date.now) {}

  /* ─── engine and person ─── */

  /** Connects an engine. Resolves when we know who is signed in. The last good reads are kept only of the live one. */
  use(engine: Api, notes: Notes | null): Promise<void> {
    this.#detach?.();
    this.#snapshot?.flush();
    this.#engine = engine;
    this.notes = notes;
    this.#snapshot = notes && engine.mode === 'live' ? new Snapshot(notes, keyOf, this.now) : null;
    this.#online = true;
    this.#offset = 0;
    this.#stopPulse();
    return new Promise((resolve) => {
      let first = true;
      this.#detach = engine.auth.onChange((person) => {
        if (first) {
          first = false;
          this.#person = person;
          this.#era++;
          this.#snapshot?.open(person);
          for (const entry of this.#entries.values()) this.#reset(entry);
          resolve();
        } else if (person !== this.#person) this.#switch(person);
        this.#changed();
        this.#wakeAll();
      });
    });
  }

  get engine(): Api {
    if (!this.#engine) throw new Error('startApi() has not finished yet');
    return this.#engine;
  }
  get person(): Id | null {
    return this.#person;
  }
  get online(): boolean {
    return this.#online;
  }
  /** False while the app is in the background: nothing asks by itself. */
  get active(): boolean {
    return this.#active;
  }

  #switch(person: Id | null): void {
    const before = this.#person;
    this.#person = person;
    this.#era++;
    if (before !== null) {
      this.#unsure.clear();
      // The next person pressing the same button must not get the answer meant for the last one.
      this.#writing.clear();
      // An address somebody was about to move to is not for the next person on this phone.
      void this.notes?.set(NOTE.newEmail, null);
    }
    if (before === null && person !== null) {
      // What a stranger may see stays on the screen while it is asked for again, now with a name.
      this.#snapshot?.hand(person);
      for (const entry of this.#entries.values()) {
        if (methodInfo(entry.method).auth === 'public' && entry.has) this.#stop(entry, true);
        else this.#reset(entry);
      }
    } else {
      this.#snapshot?.erase();
      this.#snapshot?.open(person);
      for (const entry of this.#entries.values()) this.#reset(entry);
    }
  }

  /** Forgets every answer and asks again for what is on the screen, e.g. after the demo was put back to the start. */
  clear(): void {
    this.#era++;
    this.#unsure.clear();
    this.#snapshot?.erase();
    for (const entry of this.#entries.values()) this.#reset(entry);
    this.#wakeAll();
  }

  /** Something outside of the entries changed: the person, the connection, the engine. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }
  #changed(): void {
    for (const listener of [...this.#listeners]) listener();
  }

  session(): Session | undefined {
    return this.#entries.get(keyOf('session.get', {}))?.shown as Session | undefined;
  }

  /** What is missing for a method that needs an account. `null` = nothing, or the server has to say. */
  lack(): Lack | null {
    if (this.#person === null) return 'session';
    const me = this.session()?.me;
    return me && !me.termsAccepted ? 'terms' : null;
  }

  /** Coupons and codes run out by the clock of the server, not by a phone set five minutes ahead. */
  serverNow(): number {
    return this.toServer(this.now());
  }
  /** A moment of the phone's clock by the clock of the server. */
  toServer(at: number): number {
    return at + this.#offset;
  }

  /* ─── calls ─── */

  /**
   * Asks the engine. A write also refreshes everything it touched. Rejects with `ApiError`.
   * For reads that a screen shows use `useQuery`: this one always goes to the server.
   */
  async call<M extends MethodName>(method: M, args: ArgsOf<M>, more: CallMore<M> = {}): Promise<ResultOf<M>> {
    const info = methodInfo(method);
    if (info.kind === 'read') return this.#ask(method, args);

    const number = ++this.#calls;
    const era = this.#era;
    const patched = new Set<Entry>();
    more.optimistic?.((target, update, only) => {
      for (const entry of this.#entries.values()) {
        if (entry.method !== target || !entry.has || (only && !only(entry.args as never))) continue;
        entry.layers.set(number, [...(entry.layers.get(number) ?? []), update as unknown as Update]);
        patched.add(entry);
        this.#draw(entry);
      }
    }, args);
    const lift = (confirmed: boolean) => {
      for (const entry of patched) {
        const updates = entry.layers.get(number);
        if (!updates) continue;
        entry.layers.delete(number);
        // Confirmed: it stays on the screen until the server is asked again a moment later.
        if (confirmed) entry.said = updates.reduce((data, update) => update(data, entry.args), entry.said);
        this.#draw(entry);
      }
    };
    const touched = [...(info.invalidates as readonly ReadName[])];
    try {
      const result = await this.#ask(method, args, more.onceKey);
      const same = era === this.#era;
      lift(same);
      this.onWritten?.(method);
      // In the demo the guest, the venue and the admin live in one phone and asking costs nothing.
      if (this.#engine?.mode === 'demo') this.refreshAll();
      else if (same) this.#invalidate(touched, patched);
      return result;
    } catch (error) {
      lift(false);
      // It may have been done although no answer came: let the server say how things are.
      if (era === this.#era && isApiError(error) && isHiccup(error)) this.#invalidate(touched, patched);
      throw error;
    }
  }

  /** A question asked by a button. Opens the sign-in sheet when it needs an account. Never rejects. */
  async ask<M extends ReadName>(method: M, args: ArgsOf<M>): Promise<Outcome<ResultOf<M>>> {
    const once = async () => ({ value: await this.#ask(method, args) });
    try {
      const done = methodInfo(method).auth === 'public' ? await once() : await this.gate.run(once, reasonFor(method), methodInfo(method).always);
      return done ? { ok: true, value: done.value } : { ok: false, error: null };
    } catch (error) {
      return { ok: false, error: asApiError(error) };
    }
  }

  /**
   * What a button does: asks for an account when one is needed, sends one call for a double tap, and repeats the
   * same `onceKey` when the person tries again after an answer that never came. Never rejects.
   */
  write<M extends WriteName>(method: M, args: ArgsOf<M>, { optimistic, reason }: WriteOptions<M> = {}): Promise<Outcome<ResultOf<M>>> {
    const key = keyOf(method, args);
    const running = this.#writing.get(key) as Promise<Outcome<ResultOf<M>>> | undefined;
    if (running) return running;
    const info = methodInfo(method);
    const once = info.kind === 'write' && info.once === true;
    const attempt = async (): Promise<ResultOf<M>> => {
      const known = this.#unsure.get(key);
      const onceKey = known && this.now() - known.at < UNSURE_MS ? known.onceKey : uuid();
      const person = this.#person;
      try {
        const value = await this.call(method, args, { optimistic, ...(once ? { onceKey } : {}) });
        this.#unsure.delete(key);
        return value;
      } catch (error) {
        // Somebody else holds the phone now: their list of keys is not ours to change.
        if (person !== this.#person) throw error;
        if (once && isHiccup(asApiError(error))) this.#unsure.set(key, { onceKey, at: known?.at ?? this.now() });
        // "Sign in first" says nothing about the call before it, which may have been done.
        else if (!lackIn(error)) this.#unsure.delete(key);
        throw error;
      }
    };
    const work = (async (): Promise<Outcome<ResultOf<M>>> => {
      try {
        // The engine still has the last word: a stranger may call a public method.
        if (info.auth === 'public') return { ok: true, value: await attempt() };
        const done = await this.gate.run(async () => ({ value: await attempt() }), reason ?? reasonFor(method), info.always);
        return done ? { ok: true, value: done.value } : { ok: false, error: null };
      } catch (error) {
        return { ok: false, error: asApiError(error) };
      }
    })();
    this.#writing.set(key, work);
    void work.then(() => {
      if (this.#writing.get(key) === work) this.#writing.delete(key);
    });
    return work;
  }

  async #ask<M extends MethodName>(method: M, args: ArgsOf<M>, onceKey?: string): Promise<ResultOf<M>> {
    const engine = this.engine;
    const sentAt = this.now();
    try {
      const result = await engine.call(method, ...([args, onceKey === undefined ? undefined : { onceKey }] as unknown as CallArgs<M>));
      if (engine === this.#engine) {
        if (method === 'session.get' || method === 'profile.acceptTerms') {
          this.#offset = Date.parse((result as Session).now) - (sentAt + this.now()) / 2;
        }
        this.#setOnline(true);
      }
      return result;
    } catch (thrown) {
      const error = asApiError(thrown);
      if (engine === this.#engine) this.#setOnline(error.code !== 'offline');
      throw error;
    }
  }

  /* ─── answers in memory ─── */

  #entry(method: ReadName, args: AnyArgs, paged: boolean): Entry {
    const key = keyOf(method, args) + (paged ? ' +' : '');
    const known = this.#entries.get(key);
    if (known) return known;
    this.#clean();
    const entry: Entry = {
      key, method, args, paged, pages: 1, has: false, said: undefined, layers: new Map(), shown: undefined, at: 0, fromDisk: false, error: null,
      invalid: false, run: 0, running: null, tries: 0, timer: undefined, observers: new Set(), usedAt: this.now(), state: LOADING,
    };
    this.#entries.set(key, entry);
    this.#reset(entry);
    return entry;
  }

  /** Back to the beginning, or to what the phone remembers from the last visit. */
  #reset(entry: Entry): void {
    this.#stop(entry, false);
    const saved = STEADY.has(entry.method) ? null : this.#snapshot?.read(entry.method, entry.args as never);
    Object.assign(entry, {
      has: Boolean(saved), said: saved?.data, at: saved?.at ?? 0, fromDisk: Boolean(saved), error: null, pages: 1, tries: 0, layers: new Map(),
    } satisfies Partial<Entry>);
    this.#draw(entry);
  }

  #stop(entry: Entry, invalid: boolean): void {
    clearTimeout(entry.timer);
    entry.timer = undefined;
    entry.run++;
    entry.running = null;
    entry.invalid = invalid;
  }

  #draw(entry: Entry): void {
    let data = entry.said;
    if (entry.has) for (const updates of entry.layers.values()) for (const update of updates) data = update(data, entry.args);
    entry.shown = entry.has ? share(entry.shown, data) : undefined;
    const refreshing = entry.running !== null;
    const before = entry.state;
    if (entry.has) {
      const old = entry.fromDisk || (entry.error !== null && isHiccup(entry.error)) || (!this.#online && this.#engine?.mode === 'live');
      const same = before.status === 'ready' && before.data === entry.shown && before.error === entry.error && before.refreshing === refreshing && before.old === old && before.at === entry.at;
      if (!same) entry.state = { status: 'ready', data: entry.shown, error: entry.error, refreshing, old, at: entry.at };
    } else if (entry.error) {
      if (before.status !== 'error' || before.error !== entry.error || before.refreshing !== refreshing) {
        entry.state = { status: 'error', data: undefined, error: entry.error, refreshing, old: false, at: null };
      }
    } else entry.state = LOADING;
    if (entry.state !== before) for (const observer of [...entry.observers]) observer.notify();
  }

  /** Forgets what no screen shows, the least recently used first. */
  #clean(): void {
    const unused = [...this.#entries.values()].filter((entry) => !entry.observers.size);
    if (unused.length < MAX_UNUSED) return;
    unused.sort((a, b) => a.usedAt - b.usedAt);
    for (const entry of unused.slice(0, unused.length - MAX_UNUSED / 2)) {
      this.#stop(entry, false);
      this.#entries.delete(entry.key);
    }
  }

  peek<M extends ReadName>(method: M, args: ArgsOf<M>, paged = false): ReadState<ResultOf<M>> {
    return this.#entry(method, args as AnyArgs, paged).state as ReadState<ResultOf<M>>;
  }

  /** A screen starts to show an answer. Asks when there is none, or when it is old. */
  watch<M extends ReadName>(method: M, args: ArgsOf<M>, options: ReadOptions, notify: () => void, paged = false): () => void {
    const entry = this.#entry(method, args as AnyArgs, paged);
    const observer: Observer = { options, notify };
    const first = !entry.observers.size;
    entry.observers.add(observer);
    // Nobody watched, so nobody saw the failure: a new visit is a new try.
    if (first) entry.tries = 0;
    if (this.#isDue(entry, options.staleMs) || (first && entry.error)) void this.#load(entry);
    else this.#plan(entry);
    return () => {
      entry.observers.delete(observer);
      entry.usedAt = this.now();
      if (entry.observers.size) return;
      clearTimeout(entry.timer);
      entry.timer = undefined;
      if (ONCE_ONLY.has(entry.method)) {
        // React mounts twice in development; a real goodbye lasts longer than a tick.
        setTimeout(() => {
          if (!entry.observers.size && this.#entries.get(entry.key) === entry) this.#entries.delete(entry.key);
        }, 0);
      }
    };
  }

  #isDue(entry: Entry, staleMs?: number): boolean {
    if (!entry.has) return !entry.error;
    if (entry.invalid) return !STEADY.has(entry.method);
    if (STEADY.has(entry.method)) return false;
    return entry.fromDisk || this.now() - entry.at >= (staleMs ?? FRESH_MS);
  }

  /** Asks again now. Resolves when the answer, or the error, is on the screen. */
  refetch(method: ReadName, args: unknown, paged = false): Promise<void> {
    const entry = this.#entry(method, args as AnyArgs, paged);
    entry.tries = 0;
    return this.#load(entry);
  }

  async loadMore(method: ReadName, args: unknown): Promise<void> {
    const entry = this.#entry(method, args as AnyArgs, true);
    // The top of the list is being read again: its new end is known a moment later.
    while (entry.running) await entry.running;
    const { said, run, pages } = entry;
    const cursor = (said as AnyPage | undefined)?.cursor;
    if (!cursor) return;
    const era = this.#era;
    const next = (await this.#ask(entry.method, { ...entry.args, cursor } as never)) as AnyPage;
    if (era !== this.#era || entry.pages !== pages) return;
    // The list was read again in the meantime: this page may no longer follow its end.
    if (entry.run !== run) {
      while (entry.running) await entry.running;
      if (era !== this.#era || entry.pages !== pages || (entry.said as AnyPage | undefined)?.cursor !== cursor) return;
    }
    entry.pages++;
    entry.said = append(entry.said as AnyPage, next);
    this.#draw(entry);
  }

  /** Puts an answer in by hand, e.g. the booking a write has just returned. */
  set<M extends ReadName>(method: M, args: ArgsOf<M>, data: ResultOf<M>): void {
    const entry = this.#entry(method, args as AnyArgs, false);
    this.#stop(entry, false);
    this.#commit(entry, data);
    this.#plan(entry);
  }

  /** Asks again for everything these methods said. What nobody looks at waits until somebody does. */
  invalidate(methods: readonly ReadName[]): void {
    this.#invalidate(methods, new Set());
  }

  /** Something changed and nobody can say what: a visit in the demo, a job of its clock. */
  refreshAll(): void {
    this.invalidate([...this.#entries.values()].map((entry) => entry.method));
  }

  #invalidate(methods: readonly ReadName[], more: ReadonlySet<Entry>): void {
    const names = new Set(methods);
    for (const entry of [...this.#entries.values()]) {
      if (!names.has(entry.method) && !more.has(entry)) continue;
      entry.invalid = true;
      if (STEADY.has(entry.method)) continue;
      if (entry.observers.size) void this.#load(entry, true);
      // An answer that left the server before the change must not come back as fresh.
      else if (entry.running) this.#stop(entry, true);
    }
  }

  /* ─── asking ─── */

  #load(entry: Entry, again = false): Promise<void> {
    if (entry.running && !again) return entry.running;
    clearTimeout(entry.timer);
    entry.timer = undefined;
    const run = ++entry.run;
    if (!this.#engine) return Promise.resolve();
    if (this.#person === null && methodInfo(entry.method).auth !== 'public') {
      entry.running = null;
      entry.has = false;
      entry.error = isApiError(entry.error, 'not_signed_in') ? entry.error : signedOut();
      this.#draw(entry);
      return Promise.resolve();
    }
    const work = this.#fetch(entry).then(
      (data) => {
        if (entry.run !== run) return;
        entry.running = null;
        this.#commit(entry, data);
        this.#plan(entry);
      },
      (thrown: unknown) => {
        if (entry.run !== run) return;
        entry.running = null;
        this.#fail(entry, asApiError(thrown));
        this.#plan(entry);
      },
    );
    entry.running = work;
    this.#draw(entry);
    return work;
  }

  async #fetch(entry: Entry): Promise<unknown> {
    const ask = (cursor?: string) => this.#ask(entry.method, (cursor === undefined ? entry.args : { ...entry.args, cursor }) as never);
    const first = await ask();
    if (!entry.paged || entry.pages === 1) return first;
    const head = first as AnyPage;
    // Usually only the top of a list has changed. When it still meets the rest, the rest is not read again.
    if (!entry.invalid) {
      const joined = splice(head, entry.said as AnyPage);
      if (joined) return joined;
    }
    let list = head;
    let pages = 1;
    while (list.cursor && pages < Math.min(entry.pages, MAX_PAGES_AGAIN)) {
      list = append(list, (await ask(list.cursor)) as AnyPage);
      pages++;
    }
    entry.pages = pages;
    return list;
  }

  #commit(entry: Entry, data: unknown): void {
    const before = entry.has && entry.method === 'session.get' ? (entry.said as Session) : null;
    Object.assign(entry, { has: true, said: share(entry.said, data), at: this.now(), fromDisk: false, error: null, invalid: false, tries: 0 } satisfies Partial<Entry>);
    if (!entry.paged || entry.pages === 1) this.#snapshot?.write(entry.method, entry.args as never, entry.said as never, entry.at);
    this.#draw(entry);
    if (entry.method === 'session.get') this.#rightsChanged(before?.me ?? null, (data as Session).me);
  }

  /** The terms were accepted, or the account was blocked: every refusal so far may be out of date. */
  #rightsChanged(before: Session['me'], now: Session['me']): void {
    this.#changed();
    if (!now || !before || (now.termsAccepted === before.termsAccepted && Boolean(now.blocked) === Boolean(before.blocked) && now.isAdmin === before.isAdmin)) return;
    for (const entry of this.#entries.values()) {
      if (entry.method === 'session.get' || methodInfo(entry.method).auth === 'public') continue;
      entry.invalid = true;
      entry.tries = 0;
      if (entry.observers.size) void this.#load(entry, true);
      else entry.error = null;
    }
  }

  #fail(entry: Entry, error: ApiError): void {
    entry.tries++;
    if (!isHiccup(error)) {
      // A clear "no" is also an answer: the place is gone, the person may not look. Old data would be a lie.
      entry.has = false;
      entry.said = undefined;
      entry.error = error;
      this.#snapshot?.forget(entry.method, entry.args);
    } else if (error.code === 'offline' || entry.has || entry.tries > QUIET_TRIES || !this.#mayRetry(entry)) entry.error = error;
    this.#draw(entry);
  }

  #mayRetry(entry: Entry): boolean {
    return !ONCE_ONLY.has(entry.method) && methodInfo(entry.method).counted !== true;
  }

  /** When to ask next. One timer per answer, only while a screen shows it. */
  #plan(entry: Entry): void {
    clearTimeout(entry.timer);
    entry.timer = undefined;
    // Without a connection only the pulse asks; everything else waits for it.
    if (!entry.observers.size || !this.#active || !this.#online || entry.running) return;
    const again = (ms: number) => (entry.timer = setTimeout(() => void this.#load(entry), ms));
    if (entry.tries > 0) {
      const waiting = !entry.error || isHiccup(entry.error);
      if (waiting && this.#mayRetry(entry)) again(delayFor(entry.tries));
      return;
    }
    const poll = this.#pollMs(entry);
    if (poll) again(Math.max(0, entry.at + poll - this.now()));
  }

  #pollMs(entry: Entry): number | null {
    const usual = (methodInfo(entry.method) as ReadInfo).pollMs;
    const wanted = [...entry.observers].map(({ options }) => options.pollMs ?? usual ?? false).filter((ms): ms is number => typeof ms === 'number' && ms > 0);
    return wanted.length ? Math.min(...wanted) : null;
  }

  /* ─── the phone goes to sleep, loses the network, comes back ─── */

  setActive(active: boolean): void {
    if (active === this.#active) return;
    this.#active = active;
    if (active) this.#wakeAll();
    else {
      this.#snapshot?.flush();
      this.#stopPulse();
      for (const entry of this.#entries.values()) {
        clearTimeout(entry.timer);
        entry.timer = undefined;
      }
    }
    this.#changed();
  }

  /** The phone says the network is back, or gone. It only knows about the cable, so "back" means: try. */
  networkChanged(connected: boolean): void {
    if (this.#engine?.mode !== 'live') return;
    if (!connected) this.#setOnline(false);
    else {
      this.#pulses = 0;
      if (!this.#online) void this.#beat();
    }
  }

  #wakeAll(): void {
    if (!this.#active) return;
    this.#pulses = 0;
    if (!this.#online) return void this.#beat();
    for (const entry of [...this.#entries.values()]) {
      if (!entry.observers.size) continue;
      const failed = entry.error !== null && isHiccup(entry.error) && this.#mayRetry(entry);
      const strictest = Math.min(...[...entry.observers].map(({ options }) => options.staleMs ?? FRESH_MS), this.#pollMs(entry) ?? Infinity);
      if (failed || this.#isDue(entry, strictest)) void this.#load(entry);
      else this.#plan(entry);
    }
  }

  #setOnline(online: boolean): void {
    if (this.#engine?.mode !== 'live' || online === this.#online) return;
    this.#online = online;
    if (online) {
      this.#stopPulse();
      for (const entry of [...this.#entries.values()]) {
        this.#draw(entry);
        if (!entry.observers.size || entry.running) continue;
        // One slow question can time out again and again while the network is fine: then it waits its turn.
        if (entry.tries > 1) this.#plan(entry);
        else if ((entry.error && isHiccup(entry.error) && this.#mayRetry(entry)) || this.#isDue(entry)) void this.#load(entry);
        else this.#plan(entry);
      }
    } else {
      for (const entry of this.#entries.values()) {
        clearTimeout(entry.timer);
        entry.timer = undefined;
        this.#draw(entry);
      }
      this.#schedulePulse();
    }
    this.#changed();
  }

  /** While there is no connection one small question goes out now and then. Its answer wakes the rest. */
  #schedulePulse(): void {
    clearTimeout(this.#pulse);
    this.#pulse = undefined;
    if (this.#online || !this.#active) return;
    this.#pulse = setTimeout(() => void this.#beat(), delayFor(++this.#pulses));
  }
  async #beat(): Promise<void> {
    clearTimeout(this.#pulse);
    this.#pulse = undefined;
    await this.#load(this.#entry('session.get', {}, false));
    if (!this.#online) this.#schedulePulse();
  }
  #stopPulse(): void {
    clearTimeout(this.#pulse);
    this.#pulse = undefined;
    this.#pulses = 0;
  }

  /** Tests and hot reload: no timer survives. */
  stop(): void {
    this.#detach?.();
    this.#snapshot?.flush();
    this.setActive(false);
    this.#entries.clear();
  }
}

/* ═════════════════════════════════════════════════════════════════ lists by pages ═══ */

const idOf = (item: { id?: unknown }): unknown => item.id;

/** A row can slide from one page to the next while we read: it is shown once. */
function append(list: AnyPage, next: AnyPage): AnyPage {
  const seen = new Set(list.items.map(idOf));
  return { ...list, items: [...list.items, ...next.items.filter((item) => item.id === undefined || !seen.has(item.id))], cursor: next.cursor };
}

/** A fresh first page on top of the older rest. `null` when they do not meet: something is missing between. */
function splice(head: AnyPage, list: AnyPage | undefined): AnyPage | null {
  const last = head.items.at(-1);
  if (!list || !head.cursor || last?.id === undefined) return null;
  const at = list.items.findIndex((item) => item.id === last.id);
  if (at < 0) return null;
  const seen = new Set(head.items.map(idOf));
  return { ...head, items: [...head.items, ...list.items.slice(at + 1).filter((item) => !seen.has(item.id))], cursor: list.cursor };
}

/** Names of writes, for hooks that must not take a read. */
export type { ReadName, WriteName };
