/**
 * The words of the product, once, in three languages. The reasons stand in docs/GLOS.md.
 *
 * A word that two screens share comes from here. A sentence that lives on one screen stays in that
 * screen's `copy.ts` and uses the words from here.
 *
 *   import { glossary, counted, errorWords } from '../../i18n/glossary';
 *   const w = glossary[locale];
 *   w.buttons.tap                    "Stuknij"
 *   w.booking.confirmed              "Przyjęta"
 *   counted(locale, 5, 'point')      "5 punktów"
 *   errorWords(error, locale, when)  { title, body, button }
 *
 * The words themselves are in `words/pl.ts`, `en.ts` and `it.ts`; what each of them must hold is in `words/shape.ts`.
 *
 * `{…}` is filled by whoever shows the text. Names of kinds, moods, levels, reasons and the texts of
 * notifications are read from config/business.ts, because the database needs the same ones.
 */

import { isApiError } from '../api/contract';
import type { Iso, Locale } from '../api/contract';
import en from './words/en';
import it from './words/it';
import pl from './words/pl';
import { build, type ErrorText, type Glossary, type WordsWithButton, type Written } from './words/shape';

export type { ButtonKey, HoldKey, TermKey, EmptyKey, DoneKey, AskKey, PermissionKey, Words, WordsWithButton, ErrorText, ErrorTexts, Glossary } from './words/shape';

/**
 * The longest a text may be, in characters, in every language, on a phone 360 px wide.
 * How they were measured: docs/GLOS.md, „Ile się zmieści”.
 */
export const LENGTH = {
  /** The bottom bar, five in a row. */
  tab: 12,
  /** Two buttons side by side. If either is longer, put one above the other. */
  buttonHalf: 14,
  /** A button across the screen. */
  buttonWide: 28,
  /** A status on a card. */
  status: 24,
  /** Heading of a sheet, an error, an empty screen, a push. */
  title: 40,
  /** One or two sentences under it, a push. */
  body: 110,
} as const;

/* ═════════════════════════════════════════════════════════════════ the words ═══ */

/** A language is read when its first word is asked for: a phone that stays with one never reads the other two (tools/build-view.mjs). */
const written: Record<Locale, () => Written> = { pl, en, it };
const ready: Partial<Record<Locale, Glossary>> = {};
const wordsOf = (locale: Locale): Glossary => (ready[locale] ??= build(locale, written[locale]()));

export const glossary: Readonly<Record<Locale, Glossary>> = {
  get pl() {
    return wordsOf('pl');
  },
  get en() {
    return wordsOf('en');
  },
  get it() {
    return wordsOf('it');
  },
};

/* ═════════════════════════════════════════════════════════ numbers with nouns ═══ */

export type Noun =
  | 'point' | 'tap' | 'visit' | 'place' | 'venue' | 'person' | 'guest' | 'coupon' | 'booking' | 'offer' | 'event' | 'review' | 'photo'
  | 'message' | 'seat' | 'stop' | 'week' | 'day' | 'hour' | 'minute';

/** Polish: 1 · 2–4 · 5 and more. English and Italian: 1 · more. */
const NOUNS: Record<Noun, { pl: readonly [string, string, string]; en: readonly [string, string]; it: readonly [string, string] }> = {
  point: { pl: ['punkt', 'punkty', 'punktów'], en: ['point', 'points'], it: ['punto', 'punti'] },
  tap: { pl: ['stuknięcie', 'stuknięcia', 'stuknięć'], en: ['tap', 'taps'], it: ['tocco', 'tocchi'] },
  visit: { pl: ['wizyta', 'wizyty', 'wizyt'], en: ['visit', 'visits'], it: ['visita', 'visite'] },
  place: { pl: ['miejsce', 'miejsca', 'miejsc'], en: ['place', 'places'], it: ['posto', 'posti'] },
  venue: { pl: ['lokal', 'lokale', 'lokali'], en: ['venue', 'venues'], it: ['locale', 'locali'] },
  person: { pl: ['osoba', 'osoby', 'osób'], en: ['person', 'people'], it: ['persona', 'persone'] },
  guest: { pl: ['gość', 'goście', 'gości'], en: ['guest', 'guests'], it: ['ospite', 'ospiti'] },
  coupon: { pl: ['kupon', 'kupony', 'kuponów'], en: ['coupon', 'coupons'], it: ['coupon', 'coupon'] },
  booking: { pl: ['rezerwacja', 'rezerwacje', 'rezerwacji'], en: ['booking', 'bookings'], it: ['prenotazione', 'prenotazioni'] },
  offer: { pl: ['oferta', 'oferty', 'ofert'], en: ['offer', 'offers'], it: ['offerta', 'offerte'] },
  event: { pl: ['wydarzenie', 'wydarzenia', 'wydarzeń'], en: ['event', 'events'], it: ['evento', 'eventi'] },
  review: { pl: ['opinia', 'opinie', 'opinii'], en: ['review', 'reviews'], it: ['recensione', 'recensioni'] },
  photo: { pl: ['zdjęcie', 'zdjęcia', 'zdjęć'], en: ['photo', 'photos'], it: ['foto', 'foto'] },
  message: { pl: ['wiadomość', 'wiadomości', 'wiadomości'], en: ['message', 'messages'], it: ['messaggio', 'messaggi'] },
  seat: { pl: ['miejsce', 'miejsca', 'miejsc'], en: ['seat', 'seats'], it: ['posto', 'posti'] },
  stop: { pl: ['przystanek', 'przystanki', 'przystanków'], en: ['stop', 'stops'], it: ['tappa', 'tappe'] },
  week: { pl: ['tydzień', 'tygodnie', 'tygodni'], en: ['week', 'weeks'], it: ['settimana', 'settimane'] },
  day: { pl: ['dzień', 'dni', 'dni'], en: ['day', 'days'], it: ['giorno', 'giorni'] },
  hour: { pl: ['godzina', 'godziny', 'godzin'], en: ['hour', 'hours'], it: ['ora', 'ore'] },
  minute: { pl: ['minuta', 'minuty', 'minut'], en: ['minute', 'minutes'], it: ['minuto', 'minuti'] },
};

/** The noun alone, for a number drawn apart from it: big "5", small "punktów". Whole numbers only. */
export function noun(locale: Locale, count: number, name: Noun): string {
  const n = Math.abs(count);
  if (locale !== 'pl') return NOUNS[name][locale][n === 1 ? 0 : 1];
  const [one, few, many] = NOUNS[name].pl;
  if (n === 1) return one;
  const tens = n % 100;
  const units = n % 10;
  return units >= 2 && units <= 4 && !(tens >= 12 && tens <= 14) ? few : many;
}

const REGION: Record<Locale, string> = { pl: 'pl-PL', en: 'en-GB', it: 'it-IT' };

/** `counted('pl', 1200, 'point')` → "1200 punktów", with a space that does not break. */
export const counted = (locale: Locale, count: number, name: Noun): string =>
  `${count.toLocaleString(REGION[locale])}\u00A0${noun(locale, count, name)}`;

/* ══════════════════════════════════════════════════════════ from error to words ═══ */

/**
 * What to say about anything caught from `api.call`, `api.auth` or `api.media`.
 *
 * `when` is `useFormat().moment`: "dziś, 18:30", "jutro, 09:00", "5 sty, 18:30". Every text puts it after a
 * colon, so no form needs a preposition. A field error is named under the field: `glossary.fields`.
 */
export function errorWords(error: unknown, locale: Locale, when: (at: Iso) => string): WordsWithButton {
  const texts = glossary[locale].errors;
  const say = (text: ErrorText, values: Record<string, string | number | null> = {}): WordsWithButton => {
    const known = Object.values(values).every((value) => value != null && value !== '');
    const fill = (line: string): string => line.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
    return { title: fill(text.title), body: fill(known ? text.body : (text.bare ?? text.body)), button: text.button };
  };
  const at = (moment: Iso | null): string | null => (moment === null ? null : when(moment));

  if (isApiError(error, 'not_allowed')) return say(texts.not_allowed[error.details.reason]);
  if (isApiError(error, 'conflict')) return say(texts.conflict[error.details.reason]);
  if (isApiError(error, 'limit')) {
    const { what, max, retryAt } = error.details;
    // 0 = the server did not say how many.
    return say(texts.limit[what], { max: max || null, time: at(retryAt) });
  }
  if (isApiError(error, 'too_soon')) return say(texts.too_soon, { time: when(error.details.nextAt) });
  if (isApiError(error, 'expired')) return say(texts.expired, { time: at(error.details.at) });
  if (isApiError(error, 'already_used')) return say(texts.already_used, { time: at(error.details.at) });
  if (isApiError(error, 'closed')) return say(texts.closed, { time: at(error.details.opensAt) });
  if (isApiError(error, 'full')) return say(texts.full, { left: error.details.left > 0 ? error.details.left : null });
  if (isApiError(error, 'no_points')) {
    const { need, have } = error.details;
    return say(texts.no_points, { need, have, missing: need - have });
  }
  if (isApiError(error, 'alcohol')) return say(texts.alcohol, { words: error.details.words.join(', ') });
  if (isApiError(error, 'server')) return say(texts.server, { ref: error.details.ref });
  if (isApiError(error, 'not_signed_in')) return say(texts.not_signed_in);
  if (isApiError(error, 'not_found')) return say(texts.not_found);
  if (isApiError(error, 'invalid')) return say(texts.invalid);
  if (isApiError(error, 'offline')) return say(texts.offline);
  return say(texts.server, { ref: null });
}

/** Every text of a language with its path, for tests: `['buttons.tap', 'Stuknij']`. */
export function everyText(locale: Locale): [path: string, text: string][] {
  const found: [string, string][] = [];
  const walk = (value: unknown, path: string): void => {
    if (typeof value === 'string') found.push([path, value]);
    else if (typeof value === 'object' && value !== null) {
      for (const [key, inner] of Object.entries(value)) walk(inner, path ? `${path}.${key}` : key);
    }
  };
  walk(glossary[locale], '');
  return found;
}
