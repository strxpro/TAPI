/**
 * Nicer sentences for a plan that is already made. The plan itself (places, hours, distances) comes from
 * the database: the phone sends only which places, so nobody can put words of their own into the question.
 * A longer trip gets its sentences day by day: `day` says which one, 0 = the first.
 *
 * AI is a bonus. Nobody signed in, the limit used up, no key, a slow or strange answer: the plain
 * sentences go out instead, never an error.
 */
import { type Locale, PLAN_STOPS, type PlanFacts, type PlanPlaceRef } from '../_shared/contract.ts';
import { asCaller, asGuest, asService, broken, Failure, failure, isRecord, personOf, tokenOf } from '../_shared/db.ts';
import { ask } from '../_shared/gemini.ts';
import { forApp } from '../_shared/http.ts';
import { factsFor, plainWords, type PlanWords, rulesFor, SCHEMA, toWords } from './words.ts';

/** Paid answers for one person in 24 hours. */
export const PER_DAY = 5;
const WAIT_MS = 8_000;

const isLocale = (value: unknown): value is Locale => value === 'pl' || value === 'en' || value === 'it';
const isRef = (value: unknown): value is PlanPlaceRef =>
  isRecord(value) && (value.type === 'venue' || value.type === 'spot' || value.type === 'event') &&
  typeof value.id === 'string' && value.id.length > 0 && value.id.length <= 80 &&
  [value.day, value.stayMin].every((number) => number === undefined || Number.isInteger(number));

const isText = (value: unknown): boolean =>
  isRecord(value) && typeof value.pl === 'string' && typeof value.en === 'string' && typeof value.it === 'string';
const isPlan = (value: unknown): value is PlanFacts =>
  isRecord(value) && typeof value.walkM === 'number' && Array.isArray(value.stops) &&
  value.stops.every((stop) =>
    isRecord(stop) && isRecord(stop.place) && isText(stop.place.name) && isText(stop.place.note) &&
    typeof stop.arrive === 'string' && typeof stop.leave === 'string' && Array.isArray(stop.why)
  );

async function nicer(plan: PlanFacts, locale: Locale, token: string): Promise<PlanWords | null> {
  const personId = await personOf(token);
  if (!personId) return null;
  const quota = await asService('edge_quota', { p: { personId, what: 'plan_words', max: PER_DAY, hours: 24 } });
  if (!isRecord(quota) || quota.ok !== true) return null;
  const answer = await ask({
    rules: rulesFor(locale),
    parts: [{ text: factsFor(plan, locale) }],
    schema: SCHEMA,
    temperature: 0.7,
    maxOutputTokens: 2_000,
    timeoutMs: WAIT_MS,
  });
  return answer.ok ? toWords(answer.value, plan, locale) : null;
}

export default forApp(async (body, request): Promise<PlanWords> => {
  const { locale, request: wish, stops: all, day } = body;
  if (!isLocale(locale)) throw failure('invalid', { fields: { locale: 'unknown' } });
  if (!isRecord(wish)) throw failure('invalid', { fields: { request: 'required' } });
  if (day !== undefined && !Number.isInteger(day)) throw failure('invalid', { fields: { day: 'format' } });
  if (!Array.isArray(all) || !all.every(isRef)) throw failure('invalid', { fields: { stops: 'format' } });
  const stops = day === undefined ? all : all.filter((stop) => (stop.day ?? 0) === day);
  if (!stops.length) throw failure('invalid', { fields: { stops: 'format' } });
  if (stops.length > PLAN_STOPS) throw failure('invalid', { fields: { stops: 'too_long' } });

  const token = tokenOf(request);
  const refs = stops.map((stop) => ({
    type: stop.type,
    id: stop.id,
    ...(stop.day && { day: stop.day }),
    ...(stop.stayMin !== undefined && { stayMin: stop.stayMin }),
  }));
  const question = { p: { request: wish, stops: refs } };
  const plan = await (token ? asCaller('api_plans_fit', question, token) : asGuest('api_plans_fit', question, request));
  if (!isPlan(plan)) throw broken('plans.fit gave no plan');
  if (!token || !plan.stops.length) return plainWords(plan, locale);
  try {
    return await nicer(plan, locale, token) ?? plainWords(plan, locale);
  } catch (error) {
    if (!(error instanceof Failure)) throw error;
    return plainWords(plan, locale);
  }
});
