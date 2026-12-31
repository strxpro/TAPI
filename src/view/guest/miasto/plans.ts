import { useRef } from 'react';
import { data, requireSession } from '../../api';
import type { DateKey, EventCard, PlanDraft, PlanPlaceRef, PlanRequest, Town } from '../../api/contract';
import { dateKey } from '../../i18n/core';
import { useAct, type Act } from '../../kit';
import { router } from '../../shell/app';
import { shortsOf } from '../plan/days';
import { anchored, refOf } from '../plan/times';

/** What the screen of an unsaved plan needs. The floor of the city must not carry the whole planner, so this stands apart from it. */
export const draftOf = (draft: PlanDraft, name: string) => ({ request: anchored(draft), stops: draft.stops.map(({ place }) => refOf(place)), name, shorts: shortsOf(draft) });

const DAY_MS = 86_400_000;
const noon = (day: DateKey) => Date.parse(`${day}T12:00:00Z`);

/**
 * An event joins the plan I have for that day. Without one a plan of that day begins with it. The plan of today is known to the
 * server; for another day the newest plan that covers it is looked for among mine.
 */
export function useToPlan(event: EventCard, town: Town, words: { name: string; done: string }): { act: Act; open(): void } {
  const made = useRef<string | null>(null);
  const act = useAct(async () => {
    const zone = event.timezone ?? town.timezone;
    const day = dateKey(Math.max(Date.parse(event.startsAt), data.serverNow()), zone);
    const mine = await requireSession(() => data.call('plans.mine', { limit: 20 }), 'plan');
    if (mine === undefined) return false;
    const card = mine.items.find(({ date, days = 1 }) => noon(day) >= noon(date) && noon(day) < noon(date) + days * DAY_MS);
    const plan = card ? await data.call('plans.get', { planId: card.id }) : null;
    const start = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(event.startsAt));
    const request: PlanRequest = plan?.draft.request ?? { date: day, from: start < '10:00' ? start : '10:00', to: '23:30', moods: [], pace: 'normal', budgetGrosze: null, start: null, seed: 1, town: event.town?.id ?? town.id };
    const stops: PlanPlaceRef[] = (plan?.draft.stops ?? []).map(({ place }) => refOf(place));
    if (stops.some(({ type, id }) => type === 'event' && id === event.id)) {
      made.current = plan?.id ?? null;
      return true;
    }
    const index = Math.max(0, Math.round((noon(day) - noon(request.date)) / DAY_MS));
    const before = stops.filter((stop) => (stop.day ?? 0) <= index);
    const after = stops.filter((stop) => (stop.day ?? 0) > index);
    const done = await data.write('plans.save', { ...(plan && { planId: plan.id }), name: plan?.name ?? words.name, request, stops: [...before, { type: 'event', id: event.id, ...(index && { day: index }) }, ...after] }, { reason: 'plan' });
    if (done.ok) made.current = done.value.id;
    return done;
  }, { done: words.done, back: false });
  return { act, open: () => { if (made.current) router.push('guest.plan', { planId: made.current }); } };
}
