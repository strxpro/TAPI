/**
 * From an error to a sentence. The words live in `i18n/glossary.ts`; this file adds what the glossary cannot
 * know: the clock of the server, which fields to mark, and whether trying again makes sense.
 */
import type { ButtonKey } from '../i18n/glossary';
import { errorWords, glossary } from '../i18n/glossary';
import { format, locale as chosenLocale, useLocale } from '../i18n/core';
import { isApiError, type InvalidReason, type Iso, type Locale } from './contract';
import { asApiError, isHiccup } from './client';

export interface Problem {
  title: string;
  /** What to do now. */
  body: string;
  /** The next step, as a key of `glossary[locale].buttons`. */
  button: ButtonKey;
  /** The same call can work without changing anything: show the button that sends it again. */
  retry: boolean;
  /** Under which field to say what: `{ email: 'Coś tu się nie zgadza' }`. Empty when no field is to blame. */
  fields: Record<string, string>;
  /** When the refusal ends by itself, for a countdown. */
  until: Iso | null;
}

function endOf(error: unknown): Iso | null {
  if (isApiError(error, 'limit')) return error.details.retryAt;
  if (isApiError(error, 'too_soon')) return error.details.nextAt;
  if (isApiError(error, 'closed')) return error.details.opensAt;
  return null;
}

/** `now`: `data.serverNow()`, so that "dziś" and "jutro" follow the server and not a phone with a wrong clock. */
export function describeError(thrown: unknown, locale: Locale = chosenLocale(), now?: number): Problem {
  const error = asApiError(thrown);
  const words = errorWords(error, locale, (at) => format(locale).moment(at, now === undefined ? {} : { now }));
  const names = glossary[locale].fields;
  const fields: Record<string, string> = {};
  if (isApiError(error, 'invalid')) {
    for (const [field, reason] of Object.entries(error.details.fields)) fields[field] = names[reason as InvalidReason] ?? names.format;
  }
  if (isApiError(error, 'alcohol') && error.details.field) fields[error.details.field] = words.title;
  return { ...words, retry: isHiccup(error) || (isApiError(error, 'not_allowed') && error.details.reason === 'too_far'), fields, until: endOf(error) };
}

/** `null` stays `null`, so `useProblem(mutation.error)` needs no condition around it. */
export function useProblem(error: unknown, now?: number): Problem | null {
  const locale = useLocale();
  return error === null || error === undefined ? null : describeError(error, locale, now);
}
