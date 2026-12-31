/** What every method of the demo gets, and the small tools they share. */
import {
  ApiError, CODE_ALPHABET,
  type ArgsOf, type ErrorDetails, type Id, type InvalidReason, type Iso, type L10n, type LimitName, type Locale, type MethodName, type Page,
  type Paged, type Points, type ResultOf, type TalkDoing, type VenueRole,
} from '../contract';
import type { LocalTime } from './time';
import { iso, toLocal } from './time';
import type { PersonRow } from './schema';
import type { Store } from './store';

/** What an open conversation says every two seconds. Never saved, so asking does not write. The keys are `talk:person`. */
export class Live {
  /** Changes when the numbers of changes stop meaning anything: every cursor of `talks.sync` given before is then unknown. */
  world = '';
  readonly doing = new Map<string, { what: TalkDoing; until: number }>();
  /** When somebody last had the conversation on the screen. */
  readonly seen = new Map<string, number>();

  constructor(private readonly random: (bytes: number) => Uint8Array) {
    this.renew();
  }
  renew(): void {
    this.world = [...this.random(4)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }
}

export interface Ctx {
  db: Store;
  live: Live;
  /** The moment of this call. It does not move while the method runs. */
  now: number;
  at: Iso;
  /** The signed-in person, also in public methods. */
  me: PersonRow | null;
  /** The language to answer in when there is no account. */
  locale: Locale;
  /** In `biz` methods: the role in `args.venueId`. The admin in a foreign venue is `owner`. */
  role: VenueRole | null;
  random(bytes: number): Uint8Array;
  onceKey: string | null;
}
/** Methods for signed-in people. */
export type UserCtx = Ctx & { me: PersonRow };

export type Handlers = {
  [M in MethodName]?: (ctx: Ctx, args: ArgsOf<M>) => ResultOf<M>;
};
export type UserHandlers<M extends MethodName> = { [K in M]: (ctx: UserCtx, args: ArgsOf<K>) => ResultOf<K> };
/** The engine lets nobody without a session into these methods, so `me` is always there. */
export const forUsers = <M extends MethodName>(handlers: UserHandlers<M>): Handlers => handlers as unknown as Handlers;

/* ─────────────────────────────────────────────────────────────── refusals ── */

export const fail = <C extends keyof ErrorDetails>(code: C, details: ErrorDetails[C]): never => {
  throw new ApiError(code, details);
};
export const notFound = (): never => fail('not_found', {});
export const notAllowed = (reason: ErrorDetails['not_allowed']['reason']): never => fail('not_allowed', { reason });
export const overLimit = (what: LimitName, max: number, retryAt: Iso | null = null): never => fail('limit', { what, max, retryAt });

/** A wrong code: the attempt is written down although the rest of the call is undone. */
export class WrongCode extends Error {
  constructor(readonly who: string, readonly what: string, readonly refusal: ApiError) {
    super('wrong code');
  }
}

/** Collects what is wrong with the arguments, so the screen can mark all fields at once. */
export class Check {
  readonly fields: Record<string, InvalidReason> = {};

  add(field: string, reason: InvalidReason): void {
    this.fields[field] ??= reason;
  }
  /** Trims, checks and returns the text. `max` in characters. */
  text(field: string, value: unknown, max: number, options: { required?: boolean; min?: number } = {}): string {
    const text = typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '';
    if (value !== undefined && value !== null && typeof value !== 'string') this.add(field, 'format');
    const length = [...text].length;
    if (options.required && !length) this.add(field, 'required');
    else if (options.min && length < options.min) this.add(field, 'too_short');
    if (length > max) this.add(field, 'too_long');
    return text;
  }
  /** `null` and "" mean "nothing given". */
  optional(field: string, value: unknown, max: number): string | null {
    return this.text(field, value, max) || null;
  }
  l10n(field: string, value: L10n | undefined, max: number, required = false): L10n {
    const text = { pl: '', en: '', it: '' };
    for (const key of ['pl', 'en', 'it'] as const) {
      text[key] = this.text(`${field}.${key}`, value?.[key], max, { required: required && key === 'pl' });
    }
    return text;
  }
  int(field: string, value: unknown, min: number, max: number): number {
    if (typeof value !== 'number' || !Number.isInteger(value)) this.add(field, value === undefined || value === null ? 'required' : 'format');
    else if (value < min) this.add(field, 'too_small');
    else if (value > max) this.add(field, 'too_big');
    return typeof value === 'number' ? value : min;
  }
  oneOf(field: string, value: unknown, allowed: readonly unknown[]): void {
    if (value === undefined || value === null) this.add(field, 'required');
    else if (!allowed.includes(value)) this.add(field, typeof allowed[0] === 'boolean' ? 'format' : 'unknown');
  }
  phone(field: string, value: unknown, required = false): string | null {
    const text = this.text(field, value, 30, { required });
    if (!text) return null;
    if (!/^\+?[\d\s().-]+$/.test(text) || text.replace(/\D/g, '').length < 7 || text.replace(/\D/g, '').length > 15) this.add(field, 'format');
    return text.replace(/\s+/g, ' ');
  }
  done(): void {
    if (Object.keys(this.fields).length) fail('invalid', { fields: this.fields });
  }
}

/** A single wrong argument. */
export const invalid = (field: string, reason: InvalidReason): never => fail('invalid', { fields: { [field]: reason } });

/* ──────────────────────────────────────────────────────────── ids and codes ── */

export const newId = (ctx: Ctx): Id => [...ctx.random(12)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
/** 160 random bits, for links that open something without an account. */
export const newToken = (ctx: Ctx): string => [...ctx.random(20)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

export function newCode(ctx: Ctx, length: number, taken: (code: string) => boolean): string {
  for (;;) {
    let code = '';
    while (code.length < length) {
      for (const byte of ctx.random(length)) {
        // 248 = 8 × 31: higher bytes would make the first letters more likely.
        if (byte < 248 && code.length < length) code += CODE_ALPHABET[byte % 31];
      }
    }
    if (!taken(code)) return code;
  }
}

/* ───────────────────────────────────────────────────────────── lists, words ── */

/** The cursor remembers the last row and its place, in case that row has gone in the meantime. */
export function page<Item, Out>(items: readonly Item[], paged: Paged, idOf: (item: Item) => Id, view: (item: Item) => Out): Page<Out> {
  const limit = pageSize(paged);
  let start = 0;
  if (paged.cursor) {
    const [, place = '', id = ''] = /^(\d+)\.(.*)$/s.exec(paged.cursor) ?? invalid('cursor', 'format');
    const found = items.findIndex((item) => idOf(item) === id);
    start = found >= 0 ? found + 1 : Number(place);
  }
  const part = items.slice(start, start + limit);
  const last = part.at(-1);
  return { items: part.map(view), cursor: last !== undefined && start + limit < items.length ? `${start + part.length - 1}.${idOf(last)}` : null };
}
export const pageSize = ({ limit }: Paged): number => Math.min(50, Math.max(1, Math.floor(Number(limit) || 20)));

/** Small letters without accents: „Żółć” → "zolc". */
export const plain = (text: string): string => text.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{Mn}/gu, '');

/** Newest first, and a steady order for the same moment. */
export const newest = <T extends { id: Id }>(when: (row: T) => string) => (a: T, b: T): number =>
  when(a) === when(b) ? (a.id < b.id ? 1 : -1) : when(a) < when(b) ? 1 : -1;

export const uniq = <T>(items: Iterable<T>): T[] => [...new Set(items)];

const firstWord = (name: string): string => name.trim().split(/\s+/)[0] ?? '';
const SAMPLE: Record<Locale, string> = { pl: 'pokaz', en: 'demo', it: 'demo' };
/** What strangers see: the first name. People from the sample data say that they are not real. */
export const strangerName = (person: { name: string; demo?: true } | undefined, locale: Locale): string =>
  person ? firstWord(person.name) + (person.demo ? ` (${SAMPLE[locale]})` : '') : '';

export const localeOf = (ctx: Ctx): Locale => ctx.me?.locale ?? ctx.locale;
export const localNow = (ctx: Ctx, zone?: string): LocalTime => toLocal(ctx.now, zone);

/* ──────────────────────────────────────────────────────────── counted things ── */

/** Rows of `attempts` younger than `windowMs`, oldest first. */
export const recent = (ctx: Ctx, who: string, what: string, windowMs: number) =>
  ctx.db.by('attempts', 'who', who).filter((row) => row.what === what && row.at > iso(ctx.now - windowMs)).sort((a, b) => (a.at < b.at ? -1 : 1));

/** Refuses the call number `max + 1` inside the window. Does not count this one, see `count`. */
export function ensureBelow(ctx: Ctx, who: string, what: string, windowMs: number, limit: LimitName, max: number): void {
  const rows = recent(ctx, who, what, windowMs);
  const oldest = rows[rows.length - max];
  if (oldest) overLimit(limit, max, iso(Date.parse(oldest.at) + windowMs));
}
export const count = (ctx: Ctx, who: string, what: string): void => {
  ctx.db.put('attempts', { id: newId(ctx), who, what, at: ctx.at });
};

export const signed = (points: Points): string => (points > 0 ? `+${points}` : `${points}`);
