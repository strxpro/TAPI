/**
 * What the data client keeps on the phone. No imports from the bridge: `index.ts` connects the real
 * phone (keychain and storage through the bridge, localStorage in a browser), tests use memory.
 */
import { CONTRACT_VERSION, type ArgsOf, type Id, type ReadName, type ResultOf } from './contract';

/** Small texts readable at once. Not for secrets. */
export interface Notes {
  get(key: string): string | null;
  /** `null` removes. */
  set(key: string, value: string | null): Promise<unknown> | void;
}
/** One secret: the session, or a trip to Google or Apple under way. */
export interface Vault {
  get(): Promise<string | null>;
  set(value: string | null): Promise<unknown>;
}

export function memoryNotes(start: Record<string, string> = {}): Notes & { all: Map<string, string> } {
  const all = new Map(Object.entries(start));
  return {
    all,
    get: (key) => all.get(key) ?? null,
    set: (key, value) => void (value === null ? all.delete(key) : all.set(key, value)),
  };
}
export function memoryVault(value: string | null = null): Vault & { value: string | null } {
  const vault = {
    value,
    get: async () => vault.value,
    set: async (next: string | null) => void (vault.value = next),
  };
  return vault;
}

/** Every key the data client uses in `Notes`. */
export const NOTE = {
  /** "demo" = the person asked for the demo. */
  engine: 'api.engine',
  /** Address of the project this phone has already talked to. */
  seen: 'api.seen',
  /** A sign-in code on its way: the person may leave for the mail app and the system may kill the view. */
  code: 'api.code',
  /** The same for a new address of the account. */
  newEmail: 'api.newEmail',
  snapshot: 'api.snapshot',
  /** Messages nobody has confirmed yet and half-written ones, of the person who is signed in. Gone with the sign-out. */
  outbox: 'api.outbox',
  /** Venues to be told about when they are close, of one person. Never sent anywhere. Gone with the sign-out. */
  near: 'api.near',
  /** "no" = „Pomagaj ulepszać TAPI” is switched off on this phone: nothing is counted (`usageCounter.ts`). */
  usage: 'api.usage',
  /** The chosen town and the last few of them: like the language, it stays on the phone after the sign-out. Never a position. */
  town: 'api.town',
  /** Venue cards already counted today (`venues.viewed`). Replaced on the next day. */
  views: 'api.views',
} as const;

export function readNote(notes: Notes, key: string): unknown {
  const text = notes.get(key);
  if (text === null) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/* ═══════════════════════════════════════════════════════════════ last good reads ═══ */

/**
 * What may lie on the phone for an instant start and for reading without a connection. Left out on
 * purpose: everything about other people (chats, photos, guests of a venue, the admin's panel).
 */
const KEPT: ReadonlySet<ReadName> = new Set<ReadName>([
  'session.get', 'inbox.list',
  'venues.list', 'venues.pins', 'venues.get', 'venues.nearby', 'venues.menu', 'events.list', 'events.get', 'stories.list', 'saves.list', 'follows.list', 'map.stats',
  'tap.history', 'tap.fog', 'points.get', 'points.ledger', 'coupons.list', 'coupons.mine',
  'bookings.mine', 'bookings.get', 'plans.mine', 'plans.get', 'rooms.mine',
  'biz.venues.mine', 'biz.venue.get', 'biz.menu.get', 'biz.offers.list',
]);

interface Row {
  key: string;
  at: number;
  data: unknown;
}
interface File {
  version: string;
  person: Id | null;
  /** The most recently read last. */
  rows: Row[];
}

const VERSION = `${CONTRACT_VERSION}.1`;
const MAX_ROWS = 60;
/** All of it is put into the document at every start of the app, so it has to stay small. */
const MAX_CHARS = 400_000;
const MAX_AGE_MS = 14 * 86_400_000;
const WRITE_DELAY_MS = 3_000;

/** The place of the guest is not written down, so distances from it would be untrue later. */
function withoutDistance(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutDistance);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, key === 'distanceM' ? null : withoutDistance(inner)]));
}

/** The same question, asked without saying where the guest stands. */
export function placeless<A>(args: A): A {
  if (typeof args !== 'object' || args === null || !('near' in args)) return args;
  const { near: _, ...rest } = args as Record<string, unknown>;
  return rest as A;
}

/** Remembers the last good answers of one person. Another person never sees them. */
export class Snapshot {
  #person: Id | null = null;
  #rows = new Map<string, Row>();
  #timer: ReturnType<typeof setTimeout> | undefined;
  #written = true;

  constructor(
    private readonly notes: Notes,
    private readonly keyOf: (method: ReadName, args: unknown) => string,
    private readonly now: () => number = Date.now,
  ) {}

  /** Opens the file for this person. A file of somebody else is erased. */
  open(person: Id | null): void {
    this.#person = person;
    this.#rows.clear();
    const file = readNote(this.notes, NOTE.snapshot) as Partial<File> | null;
    if (!file) return;
    if (file.version !== VERSION || file.person !== person || !Array.isArray(file.rows)) {
      this.erase();
      return;
    }
    for (const row of file.rows) if (this.now() - row.at < MAX_AGE_MS) this.#rows.set(row.key, row);
  }

  /** The file moves to a person who has just signed in: nobody else has read what is in it. */
  hand(person: Id): void {
    this.#person = person;
    this.#touch();
  }

  read<M extends ReadName>(method: M, args: ArgsOf<M>): { at: number; data: ResultOf<M> } | null {
    const row = this.#rows.get(this.keyOf(method, placeless(args)));
    return row ? { at: row.at, data: row.data as ResultOf<M> } : null;
  }

  write<M extends ReadName>(method: M, args: ArgsOf<M>, data: ResultOf<M>, at: number): void {
    if (!KEPT.has(method)) return;
    const plain = placeless(args);
    const key = this.keyOf(method, plain);
    this.#rows.delete(key);
    this.#rows.set(key, { key, at, data: plain === args ? data : withoutDistance(data) });
    this.#touch();
  }

  forget(method: ReadName, args: unknown): void {
    if (this.#rows.delete(this.keyOf(method, placeless(args)))) this.#touch();
  }

  erase(): void {
    this.#rows.clear();
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#written = true;
    void this.notes.set(NOTE.snapshot, null);
  }

  /** Writes at once. Called when the app goes to the background: the system may not let it come back. */
  flush(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    if (this.#written) return;
    this.#written = true;
    const rows: string[] = [];
    let size = 0;
    for (const row of [...this.#rows.values()].reverse().slice(0, MAX_ROWS)) {
      const text = JSON.stringify(row);
      if (size + text.length > MAX_CHARS) continue;
      size += text.length;
      rows.unshift(text);
    }
    const head = JSON.stringify({ version: VERSION, person: this.#person });
    void this.notes.set(NOTE.snapshot, `${head.slice(0, -1)},"rows":[${rows.join(',')}]}`);
  }

  #touch(): void {
    this.#written = false;
    this.#timer ??= setTimeout(() => this.flush(), WRITE_DELAY_MS);
  }
}
