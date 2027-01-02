/**
 * Languages. Every feature keeps its words in its own copy.ts:
 *
 *   export const copy = defineCopy({
 *     pl: { title: 'Rezerwacje', left: { one: 'Zostało {count} miejsce', few: 'Zostały {count} miejsca', many: 'Zostało {count} miejsc' } },
 *     en: { title: 'Bookings',   left: { one: '{count} seat left', other: '{count} seats left' } },
 *     it: { title: 'Prenotazioni', left: { one: '{count} posto rimasto', other: '{count} posti rimasti' } },
 *   });
 *
 *   const t = useT(copy);      t('title')      t('left', { count: 3 })
 *   const f = useFormat();     f.money(9900) → „99 zł”     f.day('2027-01-05')     f.distance(350)
 *
 * Polish is the source: a key missing in another language, an extra one, a nested group or a missing
 * `{value}` in `t()` is a type error. No React component is needed around the app.
 */
import { useSyncExternalStore, type ReactNode } from 'react';
import { COUNTRIES } from '../config/business';
import { pickText, type CountryCode, type Currency, type DateKey, type Grosze, type HHmm, type HoursRange, type Iso, type L10n, type Locale, type OpenState, type Points, type WeekHours, type Weekday } from '../api/contract';

export type { Locale };
export const LOCALES: readonly Locale[] = ['pl', 'en', 'it'];

/* ─────────────────────────────────────────────────────── the chosen language ── */

/** Why the app speaks this language: the person chose it, the phone speaks it, or neither and we had to guess. */
export type LocaleBy = 'chosen' | 'phone' | 'guess';
interface Settings {
  locale: Locale;
  /** Left out at the start = `phone`: then a town never changes the language by itself. */
  by: LocaleBy;
  uses24h: boolean;
  /** The zone of the town, for moments shown without a venue. */
  timeZone: string;
}

const isLocale = (value: unknown): value is Locale => value === 'pl' || value === 'en' || value === 'it';

/**
 * Chosen by hand > the phone (Polish, English or Italian) > the country of the town > English. The bridge has already put the first
 * two together in `boot.locale`, so inside the app it is enough to pass `bridge`.
 */
export function pickLocale(from: { saved?: string | null; bridge?: string | null; navigator?: readonly string[]; country?: CountryCode | null }): Locale {
  if (isLocale(from.saved)) return from.saved;
  if (isLocale(from.bridge)) return from.bridge;
  const spoken = (from.navigator ?? []).map((tag) => tag.slice(0, 2).toLowerCase()).find(isLocale);
  return spoken ?? (from.country ? COUNTRIES[from.country].language : 'en');
}

/**
 * Asked when the town changes. `null`: the app already speaks the language of that country. `offer`: show one button, „Przejdź na
 * włoski” (`setLocale(locale)` does it), and never change it alone. `switch`: the phone speaks none of our languages, so the app
 * follows the town by itself: `setLocale(locale, 'guess')`.
 */
export function localeForTown(country: CountryCode, now: { locale: Locale; by: LocaleBy } = settings): { locale: Locale; how: 'offer' | 'switch' } | null {
  const { language } = COUNTRIES[country];
  return language === now.locale ? null : { locale: language, how: now.by === 'guess' ? 'switch' : 'offer' };
}

let settings: Settings = {
  locale: pickLocale({ navigator: typeof navigator === 'undefined' ? ['pl'] : navigator.languages }),
  by: 'phone',
  uses24h: true,
  timeZone: COUNTRIES.PL.timezone,
};
let remember: (locale: Locale) => void = () => {};
const listeners = new Set<() => void>();
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function apply(change: Partial<Settings>): void {
  settings = { ...settings, ...change };
  if (typeof document !== 'undefined') document.documentElement.lang = settings.locale;
  [...listeners].forEach((listener) => listener());
}

/** Once at the start. `save` writes the choice down, on the phone and in the profile. */
export function startI18n(start: Partial<Settings> & { save?: (locale: Locale) => void }): void {
  const { save, ...known } = start;
  if (save) remember = save;
  apply(known);
}

export const locale = (): Locale => settings.locale;
/** The person has chosen a language. The whole app changes at once. A guess is not written down as a choice. */
export function setLocale(next: Locale, by: 'chosen' | 'guess' = 'chosen'): void {
  if (next === settings.locale && by === settings.by) return;
  apply({ locale: next, by });
  if (by === 'chosen') remember(next);
}
/** `useTown` calls it: „dziś” without a venue is the day of the chosen town. */
export function setTimeZone(timeZone: string): void {
  if (timeZone !== settings.timeZone) apply({ timeZone });
}
const useSettings = (): Settings => useSyncExternalStore(subscribe, () => settings, () => settings);
export const useLocale = (): Locale => useSettings().locale;

/* ───────────────────────────────────────────────────────────────── the words ── */

/** 1 · 2–4, 22–24 · 0, 5–21, 25 … `other` only for fractions („1,5 kilometra”); without it `few` is used. */
export interface PolishForms {
  one: string;
  few: string;
  many: string;
  other?: string;
}
export interface TwoForms {
  one: string;
  other: string;
}
type Words = Record<string, string | PolishForms>;
type Same<P extends Words> = { [K in keyof P]: P[K] extends string ? string : TwoForms };
export interface Copy<P extends Words = Words> {
  pl: P;
  en: Same<P>;
  it: Same<P>;
}

type VarsIn<S> = S extends `${string}{${infer V}}${infer Rest}` ? V | VarsIn<Rest> : never;
type VarsOf<W> = W extends string ? VarsIn<W> : W extends PolishForms ? 'count' | VarsIn<W[keyof W]> : never;
type Value = string | number;
type ArgsOf<W, V> = [VarsOf<W>] extends [never] ? [] : [vars: { [K in VarsOf<W>]: K extends 'count' ? number : V }];

export interface T<P extends Words> {
  <K extends keyof P & string>(key: K, ...vars: ArgsOf<P[K], Value>): string;
  /** The same with elements inside: `t.rich('from', { name: <b>{name}</b> })`. */
  rich<K extends keyof P & string>(key: K, ...vars: ArgsOf<P[K], ReactNode>): ReactNode[];
}

const placeholders = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join(' ');
const formsOf = (word: string | PolishForms | TwoForms): string[] => (typeof word === 'string' ? [word] : Object.values(word));

/** What types cannot see: empty texts and `{values}` that differ between languages. `[]` = fine. */
export function checkCopy(copy: { [L in Locale]: Record<string, string | PolishForms | TwoForms> }): string[] {
  const wrong: string[] = [];
  for (const other of ['en', 'it'] as const) {
    for (const key of Object.keys(copy[other])) if (!(key in copy.pl)) wrong.push(`${other}.${key}: not in pl`);
  }
  for (const [key, source] of Object.entries(copy.pl)) {
    const wanted = placeholders(formsOf(source).join(' '));
    for (const name of LOCALES) {
      const word = copy[name][key];
      if (word === undefined) wrong.push(`${name}.${key}: missing`);
      else if (formsOf(word).some((text) => !text.trim())) wrong.push(`${name}.${key}: empty`);
      else if (placeholders(formsOf(word).join(' ')) !== wanted) wrong.push(`${name}.${key}: has ${placeholders(formsOf(word).join(' ')) || 'no values'}, pl has ${wanted || 'none'}`);
    }
  }
  return wrong;
}

export function defineCopy<const P extends Words>(copy: { pl: P; en: NoInfer<Same<P>>; it: NoInfer<Same<P>> }): Copy<P> {
  if (process.env.NODE_ENV !== 'production') {
    const wrong = checkCopy(copy as Copy);
    if (wrong.length) throw new Error(`copy: ${wrong.join('; ')}`);
  }
  return copy;
}

/** A one-letter word never ends a line (Polish „w”, „z”, „i”, English “a”, Italian “è”, “e”), and a number stays with what it counts. */
export const tie = (text: string): string => text.replace(/(?<=^|[\s(„])([aeèiouwz]) (?=\S)/gi, '$1\u00a0').replace(/(\d) (?=(?:zł|pkt|min|godz|km|m|szt)(?!\p{L}))/gu, '$1\u00a0');

const rules = new Map<Locale, Intl.PluralRules>();
/** `count` → which form of the word. */
export function pluralForm(name: Locale, count: number, forms: PolishForms | TwoForms): string {
  let rule = rules.get(name);
  if (!rule) rules.set(name, (rule = new Intl.PluralRules(name)));
  const found = (forms as Partial<Record<Intl.LDMLPluralRule, string>>)[rule.select(count)];
  // Italian has "many" only for whole millions; Polish fractions sound like the `few` form.
  return found ?? ('other' in forms && forms.other ? forms.other : 'few' in forms ? forms.few : forms.one);
}

export function translator<P extends Words>(copy: Copy<P>, name: Locale): T<P> {
  const words = copy[name] as Record<string, string | PolishForms | TwoForms>;
  const find = (key: string, vars: Record<string, unknown>): string => {
    const word = words[key];
    if (word === undefined) return key;
    const text = typeof word === 'string' ? word : pluralForm(name, Number(vars.count), word);
    return tie(text);
  };
  const show = (value: unknown, slot: string) => (slot === 'count' && typeof value === 'number' ? format(name).number(value) : value);
  const t = (key: string, vars: Record<string, unknown> = {}): string =>
    find(key, vars).replace(/\{(\w+)\}/g, (whole, slot: string) => (slot in vars ? String(show(vars[slot], slot)) : whole));
  const rich = (key: string, vars: Record<string, unknown> = {}): ReactNode[] =>
    find(key, vars)
      .split(/\{(\w+)\}/)
      .map((piece, index) => (index % 2 ? ((show(vars[piece], piece) ?? null) as ReactNode) : piece))
      .filter((piece) => piece !== '');
  return Object.assign(t, { rich }) as unknown as T<P>;
}

const translators = new WeakMap<object, Partial<Record<Locale, unknown>>>();
/** Outside of components, e.g. for a text to share. Inside use `useT`. */
export function tOf<P extends Words>(copy: Copy<P>, name: Locale = settings.locale): T<P> {
  const known = translators.get(copy) ?? {};
  translators.set(copy, known);
  return (known[name] ??= translator(copy, name)) as T<P>;
}
export const useT = <P extends Words>(copy: Copy<P>): T<P> => tOf(copy, useLocale());

/* ──────────────────────────────────────────────────── numbers, dates, places ── */

const OWN = {
  pl: { justNow: 'przed chwilą', soon: 'za chwilę', today: 'dziś', tomorrow: 'jutro', yesterday: 'wczoraj', h: 'godz.', points: ['pkt', 'pkt'], allDay: 'całą dobę', closed: 'zamknięte',
    open: 'Otwarte', openTill: 'Otwarte do {when}', openAlways: 'Otwarte całą dobę', shut: 'Zamknięte', shutToday: 'Dziś zamknięte', opens: 'Zamknięte do {when}', opensTomorrow: 'Zamknięte do jutra, {when}', opensDay: 'Zamknięte do {day} {when}', noHours: 'Godziny nieznane', holiday: 'Święto, zadzwoń', eve: 'Jutro święto, zadzwoń' },
  en: { justNow: 'just now', soon: 'in a moment', today: 'today', tomorrow: 'tomorrow', yesterday: 'yesterday', h: 'h', points: ['pt', 'pts'], allDay: '24 hours', closed: 'closed',
    open: 'Open', openTill: 'Open until {when}', openAlways: 'Open 24 hours', shut: 'Closed', shutToday: 'Closed today', opens: 'Closed until {when}', opensTomorrow: 'Closed until {when} tomorrow', opensDay: 'Closed until {day} {when}', noHours: 'Hours unknown', holiday: 'Holiday, call first', eve: 'Holiday tomorrow, call first' },
  it: { justNow: 'proprio ora', soon: 'tra poco', today: 'oggi', tomorrow: 'domani', yesterday: 'ieri', h: 'h', points: ['punto', 'punti'], allDay: '24 ore su 24', closed: 'chiuso',
    open: 'Aperto', openTill: 'Aperto fino alle {when}', openAlways: 'Aperto 24 ore su 24', shut: 'Chiuso', shutToday: 'Oggi chiuso', opens: 'Chiuso, apre alle {when}', opensTomorrow: 'Chiuso, apre domani alle {when}', opensDay: 'Chiuso, apre {day} alle {when}', noHours: 'Orari sconosciuti', holiday: 'Festivo, chiama prima', eve: 'Domani è festa, chiama prima' },
} as const;

const TAG: Record<Locale, string> = { pl: 'pl-PL', en: 'en-GB', it: 'it-IT' };
const NB = '\u00a0';
const DAY = 86_400_000;
const isDateKey = (value: string): boolean => /^\d{4}-\d\d-\d\d$/.test(value);
const isHHmm = (value: string): boolean => /^\d\d:\d\d$/.test(value);

export interface DateOptions {
  /** Of the venue. Left out = the city. */
  timeZone?: string;
  /** For counting against the server's clock. */
  now?: number;
}

const keyFormats = new Map<string, Intl.DateTimeFormat>();
/** The calendar day of a moment in a zone: `YYYY-MM-DD`. */
export function dateKey(moment: Iso | number | Date, timeZone = settings.timeZone): DateKey {
  let day = keyFormats.get(timeZone);
  if (!day) keyFormats.set(timeZone, (day = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })));
  return day.format(new Date(moment));
}

function makeFormat(name: Locale, uses24h: boolean) {
  const own = OWN[name];
  const tag = TAG[name];
  const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>();
  const numbers = (options: Intl.NumberFormatOptions = {}) => {
    const key = `n${JSON.stringify(options)}`;
    const known = (cache.get(key) as Intl.NumberFormat | undefined) ?? new Intl.NumberFormat(tag, options);
    cache.set(key, known);
    return known;
  };
  const dates = (options: Intl.DateTimeFormatOptions) => {
    const key = `d${JSON.stringify(options)}`;
    const known = (cache.get(key) as Intl.DateTimeFormat | undefined) ?? new Intl.DateTimeFormat(tag, options);
    cache.set(key, known);
    return known;
  };
  const ago = new Intl.RelativeTimeFormat(tag, { numeric: 'auto', style: 'short' });

  const number = (value: number, digits = 1): string => numbers({ maximumFractionDigits: digits }).format(value).replace('-', '−');
  /** A date key is a day on the calendar, the same in every zone. */
  const show = (value: Iso | DateKey, options: Intl.DateTimeFormatOptions, timeZone = settings.timeZone) =>
    isDateKey(value) ? dates({ ...options, timeZone: 'UTC' }).format(new Date(`${value}T12:00:00Z`)) : dates({ ...options, timeZone }).format(new Date(value));
  const keyOf = (value: Iso | DateKey, timeZone?: string): DateKey => (isDateKey(value) ? value : dateKey(value, timeZone));
  /** Whole days from today: 0 today, 1 tomorrow. */
  const daysAway = (value: Iso | DateKey, { timeZone, now = Date.now() }: DateOptions = {}): number =>
    Math.round((Date.parse(keyOf(value, timeZone)) - Date.parse(dateKey(now, timeZone))) / DAY);

  const time = (value: Iso | HHmm, options: DateOptions = {}): string => {
    const hours: Intl.DateTimeFormatOptions = uses24h || name !== 'en' ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : { hour: 'numeric', minute: '2-digit', hour12: true };
    return isHHmm(value) ? dates({ ...hours, timeZone: 'UTC' }).format(new Date(`2000-01-01T${value}:00Z`)) : dates({ ...hours, timeZone: options.timeZone ?? settings.timeZone }).format(new Date(value));
  };
  /** „5 stycznia”, with the year when it is not this one. `short`: „5 sty”. `weekday`: „wtorek, 5 stycznia”. */
  const date = (value: Iso | DateKey, style: 'long' | 'short' | 'weekday' = 'long', options: DateOptions = {}): string => {
    const thisYear = keyOf(value, options.timeZone).slice(0, 4) === dateKey(options.now ?? Date.now(), options.timeZone).slice(0, 4);
    return show(
      value,
      { day: 'numeric', month: style === 'short' ? 'short' : 'long', ...(style === 'weekday' ? { weekday: 'long' } : {}), ...(thisYear ? {} : { year: 'numeric' }) },
      options.timeZone,
    );
  };
  /** „dziś”, „jutro”, „wczoraj”, a weekday within the week, then the date. */
  const day = (value: Iso | DateKey, options: DateOptions = {}): string => {
    const away = daysAway(value, options);
    if (away === 0) return own.today;
    if (away === 1) return own.tomorrow;
    if (away === -1) return own.yesterday;
    return away > 1 && away < 7 ? show(value, { weekday: 'long' }, options.timeZone) : date(value, 'long', options);
  };
  const hours = (range: HoursRange): string => (range.open === range.close ? own.allDay : `${time(range.open)}–${time(range.close)}`);
  // 2024-01-01 was a Monday.
  const weekday = (which: Weekday, style: 'long' | 'short' = 'long'): string => show(`2024-01-0${which}`, { weekday: style });

  return {
    locale: name,
    number,
    percent: (share: number): string => numbers({ style: 'percent', maximumFractionDigits: 0 }).format(share),
    /** Grosze → „99 zł”, „18,50 zł”; cents with `currency: 'EUR'` → „18,50 €”, "€18.50". `sign` adds a plus. */
    money(grosze: Grosze, { sign = false, currency = 'PLN' }: { sign?: boolean; currency?: Currency } = {}): string {
      const digits = grosze % 100 === 0 ? 0 : 2;
      const amount = numbers({ minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.abs(grosze) / 100);
      const shown = currency === 'PLN' ? `${amount}${NB}zł` : name === 'en' ? `€${amount}` : `${amount}${NB}€`;
      return `${grosze < 0 ? '−' : sign && grosze > 0 ? '+' : ''}${shown}`;
    },
    points: (points: Points, { sign = false } = {}): string =>
      `${sign && points > 0 ? '+' : ''}${number(points, 0)}${NB}${own.points[Math.abs(points) === 1 ? 0 : 1]}`,
    time,
    date,
    day,
    daysAway,
    /** „jutro, 19:30” */
    moment: (value: Iso, options: DateOptions = {}): string => `${day(value, options)}, ${time(value, options)}`,
    /** „5 min temu”, „za 2 godz.”, „wczoraj”, later the date. */
    relative(value: Iso, options: DateOptions = {}): string {
      const now = options.now ?? Date.now();
      const seconds = (Date.parse(value) - now) / 1000;
      const size = Math.abs(seconds);
      if (size < 45) return seconds > 0 ? own.soon : own.justNow;
      if (size < 3570) return ago.format(Math.sign(seconds) * Math.max(1, Math.round(size / 60)), 'minute');
      const away = daysAway(value, options);
      if (size < 86_400 && (away === 0 || size < 6 * 3600)) return ago.format(Math.round(seconds / 3600), 'hour');
      return Math.abs(away) < 7 ? ago.format(away, 'day') : date(value, 'long', options);
    },
    /** Straight from metres that were measured. Never call it with a guess. */
    distance(metres: number): string {
      if (metres < 995) return `${Math.max(10, Math.round(metres / 10) * 10)}${NB}m`;
      return `${number(metres / 1000, metres < 9950 ? 1 : 0)}${NB}km`;
    },
    /** Minutes → „45 min”, „1 godz. 20 min”. */
    duration(minutes: number): string {
      const whole = Math.max(0, Math.round(minutes));
      const h = Math.floor(whole / 60);
      const rest = whole % 60;
      return [h ? `${h}${NB}${own.h}` : '', rest || !h ? `${rest}${NB}min` : ''].filter(Boolean).join(' ');
    },
    /** What is left, „9:41”. Never below zero. */
    countdown(ms: number): string {
      const seconds = Math.max(0, Math.ceil(ms / 1000));
      return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    },
    weekday,
    hours,
    /** „12:00–15:00, 18:00–23:00”, „zamknięte” */
    dayHours: (ranges: readonly HoursRange[]): string => (ranges.length ? ranges.map(hours).join(', ') : own.closed),
    /** Neighbouring days with the same hours in one line: „pon.–pt.” · „08:00–20:00”. */
    week(week: WeekHours): { days: string; hours: string; from: Weekday; to: Weekday }[] {
      const lines: { from: Weekday; to: Weekday; hours: string }[] = [];
      for (const which of [1, 2, 3, 4, 5, 6, 7] as const) {
        const text = week[which].length ? week[which].map(hours).join(', ') : own.closed;
        const last = lines.at(-1);
        if (last?.hours === text) last.to = which;
        else lines.push({ from: which, to: which, hours: text });
      }
      return lines.map((line) => ({ ...line, days: line.from === line.to ? weekday(line.from, 'short') : `${weekday(line.from, 'short')}–${weekday(line.to, 'short')}` }));
    },
    /** „Otwarte do 22:00”, „Zamknięte do jutra, 08:00”, „Godziny nieznane” */
    open(state: OpenState, options: DateOptions = {}): string {
      if (state.why === 'no_hours') return own.noHours;
      if (state.why === 'holiday' || state.why === 'eve') return own[state.why];
      if (state.open) return state.closesAt ? own.openTill.replace('{when}', time(state.closesAt, options)) : own.openAlways;
      if (!state.opensAt) return state.why === 'closed_today' ? own.shutToday : own.shut;
      const away = daysAway(state.opensAt, options);
      const text = away <= 0 ? own.opens : away === 1 ? own.opensTomorrow : own.opensDay;
      return text.replace('{when}', time(state.opensAt, options)).replace('{day}', show(state.opensAt, { weekday: 'short' }, options.timeZone));
    },
    /** The same state without the hour, for a pin or a line in a list: „Otwarte”, „Zamknięte”, „Godziny nieznane”, „Święto, zadzwoń”. */
    state({ open, why }: { open: boolean; why?: OpenState['why'] }): string {
      if (open) return own.open;
      return why === 'no_hours' ? own.noHours : why === 'holiday' ? own.holiday : own.shut;
    },
    /** A text from the database in the language of the reader. */
    pick: (text: L10n): string => pickText(text, name),
  };
}

export type Format = ReturnType<typeof makeFormat>;
const formats = new Map<string, Format>();
/** Outside of components. Inside use `useFormat`. */
export function format(name: Locale = settings.locale, uses24h = settings.uses24h): Format {
  const key = `${name}${uses24h}`;
  const known = formats.get(key) ?? makeFormat(name, uses24h);
  formats.set(key, known);
  return known;
}
export function useFormat(): Format {
  const now = useSettings();
  return format(now.locale, now.uses24h);
}
