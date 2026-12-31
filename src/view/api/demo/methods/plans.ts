import type { Plan, PlanCard, PlanPlaceRef, PlanRequest } from '../../contract';
import { PLANNER, TEXT } from '../../../config/business';
import { Check, forUsers, newId, newToken, newest, notFound, overLimit, page, strangerName, localeOf, type Ctx, type Handlers, type UserCtx } from '../context';
import type { PlanRow } from '../schema';
import { needFlag } from '../rules/people';
import { allPlaces, checkRequest, cleanRequest, dayOf, fit, generate, lengthOf, options, swaps } from '../rules/planner';
import { dateOf } from '../time';

const dayIn = ({ day }: PlanPlaceRef): number => day ?? 0;
function checkStops(check: Check, stops: readonly PlanPlaceRef[] | undefined, request: PlanRequest, required = false): void {
  const days = Number.isInteger(request?.days) ? Number(request.days) : 1;
  const whole = (value: unknown, min: number, max: number): boolean => Number.isInteger(value) && Number(value) >= min && Number(value) <= max;
  if (!Array.isArray(stops)) return check.add('stops', 'required');
  if (stops.length > PLANNER.maxStops * Math.max(1, Math.min(PLANNER.maxDays, days))) return check.add('stops', 'too_big');
  if (required && !stops.length) return check.add('stops', 'required');
  const refs = stops as readonly PlanPlaceRef[];
  const wrong = refs.some((stop) => !['venue', 'spot', 'event'].includes(stop?.type) || typeof stop.id !== 'string'
      || (stop.stayMin !== undefined && !whole(stop.stayMin, PLANNER.stayMin, PLANNER.stayMax)) || (stop.day !== undefined && !whole(stop.day, 0, days - 1)))
    // The list goes day by day, and a place is there once.
    || refs.some((stop, index) => index > 0 && dayIn(stop) < dayIn(refs[index - 1] as PlanPlaceRef))
    || new Set(refs.map(({ type, id }) => `${type}:${id}`)).size !== refs.length;
  if (wrong) return check.add('stops', 'format');
  if (refs.some((stop, index) => dayIn(refs[index + PLANNER.maxStops] ?? { ...stop, day: -1 }) === dayIn(stop))) check.add('stops', 'too_big');
}
function checkDay(check: Check, day: number, request: PlanRequest): void {
  check.int('day', day, 0, (Number.isInteger(request?.days) ? lengthOf(request) : 1) - 1);
}

export function planCard(ctx: Ctx, plan: PlanRow): PlanCard {
  const places = allPlaces(ctx, dayOf(plan.request));
  const alive = plan.stops.flatMap(({ type, id }) => places.get(`${type}:${id}`) ?? []);
  const days = lengthOf(plan.request);
  return { id: plan.id, name: plan.name, date: plan.request.date, ...(days > 1 && { days }), stops: alive.length, cover: alive.find(({ cover }) => cover)?.cover ?? null, shareCode: plan.shareCode };
}
/** My plan on its way to others: its link has to work, so it switches on by itself. */
export function sharedPlan(ctx: UserCtx, planId: string): PlanRow {
  const plan = ctx.db.get('plans', planId);
  if (plan?.personId !== ctx.me.id) return notFound();
  return plan.shareCode === null ? ctx.db.patch('plans', plan.id, { shareCode: newToken(ctx) }) : plan;
}
/** Who went, what they like and what they could spend is nobody else's business. */
const forOthers = ({ who: _who, people: _people, interests: _interests, ...request }: PlanRequest): PlanRequest => ({ ...request, budgetGrosze: null });
function planView(ctx: Ctx, plan: PlanRow): Plan {
  const mine = plan.personId === ctx.me?.id;
  return {
    ...planCard(ctx, plan), mine, author: strangerName(ctx.db.get('people', plan.personId), localeOf(ctx)),
    draft: fit(ctx, mine ? plan.request : forOthers(plan.request), plan.stops),
  };
}
/** Only what the contract names, and only what says something. */
const refOf = ({ type, id, stayMin, day }: PlanPlaceRef): PlanPlaceRef => ({ type, id, ...(stayMin !== undefined && type !== 'event' && { stayMin }), ...(day && { day }) });

export const plans: Handlers = {
  'plans.generate'(ctx, request) {
    needFlag(ctx, 'planner');
    const check = new Check();
    checkRequest(check, request, ctx.now, true);
    // The request itself is the whole argument here, so its fields have no prefix.
    const fields = new Check();
    for (const [key, reason] of Object.entries(check.fields)) fields.add(key.replace('request.', ''), reason);
    fields.done();
    return generate(ctx, cleanRequest(request));
  },
  'plans.refill'(ctx, { request, stops, day }) {
    needFlag(ctx, 'planner');
    const check = new Check();
    checkRequest(check, request, ctx.now, true);
    checkStops(check, stops, request);
    checkDay(check, day, request);
    check.done();
    return generate(ctx, cleanRequest(request), stops, day);
  },
  'plans.options'(ctx, { request, stops, day, index, q, types }) {
    needFlag(ctx, 'planner');
    const check = new Check();
    checkRequest(check, request, ctx.now, true);
    checkStops(check, stops, request);
    checkDay(check, day, request);
    if (index !== undefined) check.int('index', index, 0, stops?.length ?? 0);
    const text = check.text('q', q ?? '', TEXT.venueName);
    if (types !== undefined && (!Array.isArray(types) || types.some((type) => !['venue', 'spot', 'event'].includes(type)))) check.add('types', 'unknown');
    check.done();
    return options(ctx, cleanRequest(request), stops, day, index, text, types);
  },
  'plans.swaps'(ctx, { request, stops, index }) {
    needFlag(ctx, 'planner');
    const check = new Check();
    checkRequest(check, request, ctx.now, true);
    checkStops(check, stops, request, true);
    check.int('index', index, 0, Math.max(0, (stops?.length ?? 1) - 1));
    check.done();
    return swaps(ctx, cleanRequest(request), stops, index);
  },
  'plans.fit'(ctx, { request, stops }) {
    const check = new Check();
    checkRequest(check, request, ctx.now, false);
    checkStops(check, stops, request);
    check.done();
    return fit(ctx, cleanRequest(request), stops);
  },
  'plans.get'(ctx, args) {
    const plan = 'planId' in args
      ? ctx.db.by('plans', 'id', args.planId).find((row) => row.personId === ctx.me?.id)
      : args.shareCode ? ctx.db.by('plans', 'shareCode', args.shareCode)[0] : undefined;
    return plan ? planView(ctx, plan) : notFound();
  },

  ...forUsers({
    'plans.save'(ctx, { planId, name, request, stops }) {
      needFlag(ctx, 'planner');
      const check = new Check();
      checkRequest(check, request, ctx.now, planId === undefined);
      checkStops(check, stops, request, true);
      const title = check.text('name', name, TEXT.planName, { required: true });
      check.done();
      const old = planId === undefined ? undefined : ctx.db.get('plans', planId);
      if (planId !== undefined && old?.personId !== ctx.me.id) return notFound();
      if (!old && ctx.db.by('plans', 'personId', ctx.me.id).length >= PLANNER.savedPerPerson) return overLimit('plans', PLANNER.savedPerPerson);
      const known = allPlaces(ctx, dayOf(request));
      if (stops.some(({ type, id }) => !known.has(`${type}:${id}`))) return notFound();
      return planView(ctx, ctx.db.put('plans', {
        id: old?.id ?? newId(ctx), personId: ctx.me.id, name: title,
        // Where the day starts is somebody's home: it is never kept.
        request: { ...cleanRequest(request), start: null }, stops: stops.map(refOf), shareCode: old?.shareCode ?? null, createdAt: old?.createdAt ?? ctx.at,
      }));
    },
    'plans.mine'(ctx, args) {
      const rows = [...ctx.db.by('plans', 'personId', ctx.me.id)].sort(newest((row) => row.createdAt));
      return page(rows, args, (row) => row.id, (row) => planCard(ctx, row));
    },
    'plans.today'(ctx) {
      const today = dateOf(ctx.now);
      const mine = ctx.db.by('plans', 'personId', ctx.me.id).filter(({ request }) => request.date <= today && dayOf(request).end > ctx.now);
      const [plan] = mine.sort(newest((row) => row.createdAt));
      return plan ? planView(ctx, plan) : null;
    },
    'plans.rename'(ctx, { planId, name }) {
      const check = new Check();
      const title = check.text('name', name, TEXT.planName, { required: true });
      check.done();
      if (ctx.db.get('plans', planId)?.personId !== ctx.me.id) return notFound();
      return planCard(ctx, ctx.db.patch('plans', planId, { name: title }));
    },
    'plans.share'(ctx, { planId, on }) {
      const plan = ctx.db.get('plans', planId);
      if (plan?.personId !== ctx.me.id) return notFound();
      if (on === (plan.shareCode !== null)) return planCard(ctx, plan);
      return planCard(ctx, ctx.db.patch('plans', plan.id, { shareCode: on ? newToken(ctx) : null }));
    },
    'plans.remove'(ctx, { planId }) {
      if (ctx.db.get('plans', planId)?.personId === ctx.me.id) ctx.db.remove('plans', planId);
      return { ok: true };
    },
  }),
};
