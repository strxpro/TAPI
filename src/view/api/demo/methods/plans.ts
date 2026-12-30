import type { Plan, PlanCard, PlanPlaceRef } from '../../contract';
import { PLANNER, TEXT } from '../../../config/business';
import { Check, forUsers, newId, newToken, newest, notFound, overLimit, page, strangerName, localeOf, type Ctx, type Handlers, type UserCtx } from '../context';
import type { PlanRow } from '../schema';
import { needFlag } from '../rules/people';
import { allPlaces, checkRequest, dayOf, fit, generate, swaps } from '../rules/planner';

function checkStops(check: Check, stops: readonly PlanPlaceRef[] | undefined, required = false): void {
  if (!Array.isArray(stops)) check.add('stops', 'required');
  else if (stops.length > PLANNER.maxStops) check.add('stops', 'too_big');
  else if (required && !stops.length) check.add('stops', 'required');
  else if (stops.some((stop) => !['venue', 'spot', 'event'].includes(stop?.type) || typeof stop.id !== 'string')) check.add('stops', 'format');
  else if (stops.some(({ stayMin }) => stayMin !== undefined && !(Number.isInteger(stayMin) && stayMin >= PLANNER.stayMin && stayMin <= PLANNER.stayMax))) check.add('stops', 'format');
  else if (new Set(stops.map(({ type, id }) => `${type}:${id}`)).size !== stops.length) check.add('stops', 'format');
}

export function planCard(ctx: Ctx, plan: PlanRow): PlanCard {
  const places = allPlaces(ctx, dayOf(plan.request));
  const alive = plan.stops.flatMap(({ type, id }) => places.get(`${type}:${id}`) ?? []);
  return { id: plan.id, name: plan.name, date: plan.request.date, stops: alive.length, cover: alive.find(({ cover }) => cover)?.cover ?? null, shareCode: plan.shareCode };
}
/** My plan on its way to others: its link has to work, so it switches on by itself. */
export function sharedPlan(ctx: UserCtx, planId: string): PlanRow {
  const plan = ctx.db.get('plans', planId);
  if (plan?.personId !== ctx.me.id) return notFound();
  return plan.shareCode === null ? ctx.db.patch('plans', plan.id, { shareCode: newToken(ctx) }) : plan;
}
const planView = (ctx: Ctx, plan: PlanRow): Plan => ({
  ...planCard(ctx, plan),
  mine: plan.personId === ctx.me?.id,
  author: strangerName(ctx.db.get('people', plan.personId), localeOf(ctx)),
  draft: fit(ctx, plan.request, plan.stops),
});

export const plans: Handlers = {
  'plans.generate'(ctx, request) {
    needFlag(ctx, 'planner');
    const check = new Check();
    checkRequest(check, request, ctx.now, true);
    // The request itself is the whole argument here, so its fields have no prefix.
    const fields = new Check();
    for (const [key, reason] of Object.entries(check.fields)) fields.add(key.replace('request.', ''), reason);
    fields.done();
    const { date, from, to, moods, pace, budgetGrosze, start, seed } = request;
    return generate(ctx, { date, from, to, moods, pace, budgetGrosze, start, seed });
  },
  'plans.swaps'(ctx, { request, stops, index }) {
    needFlag(ctx, 'planner');
    const check = new Check();
    checkRequest(check, request, ctx.now, true);
    checkStops(check, stops, true);
    check.int('index', index, 0, Math.max(0, (stops?.length ?? 1) - 1));
    check.done();
    return swaps(ctx, request, stops, index);
  },
  'plans.fit'(ctx, { request, stops }) {
    const check = new Check();
    checkRequest(check, request, ctx.now, false);
    checkStops(check, stops);
    check.done();
    return fit(ctx, request, stops);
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
      checkStops(check, stops, true);
      const title = check.text('name', name, TEXT.planName, { required: true });
      check.done();
      const old = planId === undefined ? undefined : ctx.db.get('plans', planId);
      if (planId !== undefined && old?.personId !== ctx.me.id) return notFound();
      if (!old && ctx.db.by('plans', 'personId', ctx.me.id).length >= PLANNER.savedPerPerson) return overLimit('plans', PLANNER.savedPerPerson);
      const known = allPlaces(ctx, dayOf(request));
      if (stops.some(({ type, id }) => !known.has(`${type}:${id}`))) return notFound();
      const { date, from, to, moods, pace, budgetGrosze, seed } = request;
      return planView(ctx, ctx.db.put('plans', {
        id: old?.id ?? newId(ctx), personId: ctx.me.id, name: title,
        // Where the day starts is somebody's home: it is never kept.
        request: { date, from, to, moods, pace, budgetGrosze, start: null, seed },
        stops: stops.map(({ type, id, stayMin }) => ({ type, id, ...(stayMin !== undefined && type !== 'event' && { stayMin }) })), shareCode: old?.shareCode ?? null, createdAt: old?.createdAt ?? ctx.at,
      }));
    },
    'plans.mine'(ctx, args) {
      const rows = [...ctx.db.by('plans', 'personId', ctx.me.id)].sort(newest((row) => row.createdAt));
      return page(rows, args, (row) => row.id, (row) => planCard(ctx, row));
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
