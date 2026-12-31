/** The open plan as one thing: what the fingers on the board and the buttons in the sheet both change. */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { PlanDay, PlanDraft, PlanPlaceRef, PlanRequest, PlanStop } from '../../api/contract';
import { data, useQuery, type ApiError } from '../../api';
import { added, carried, dayAdded, dayCarried, dayDropped, dayOf, indexOf, onDay, shortsOf, signOf, tabsOf, type DayTab, type Shorts, type Trip } from './days';
import { askAbout, endOf, keyOf, refOf, slotsOf, stretch, withStays, type Slot, type Stays } from './times';

export interface Bench {
  /** Changes with the number of days: save this one. */
  request: PlanRequest;
  /** All the stops, day by day. */
  refs: readonly PlanPlaceRef[];
  stays: Stays;
  /** The day on the screen. `slots` and every `at` below are about its stops only. */
  day: number;
  setDay(day: number): void;
  days: readonly DayTab[];
  slots: readonly Slot[];
  /** Keys of the stops that are closed when the plan gets there, or come after the end of the day. */
  warnings: ReadonlyMap<string, 'closed' | 'late'>;
  /** The hours are being counted again. */
  counting: boolean;
  status: 'loading' | 'ready' | 'error';
  error: ApiError | null;
  draft: PlanDraft | undefined;
  refetch(): void;
  move(from: number, to: number): void;
  remove(at: number): void;
  /** `false` = nothing else fits there. Rejects never. */
  swap(at: number): Promise<PlanStop | null>;
  stay(at: number, minutes: number): void;
  /** Everything at once, for „cofnij” and for another throw. Without `request` the days stay as they are. */
  put(refs: readonly PlanPlaceRef[], stays: Stays, request?: PlanRequest, shorts?: Shorts): void;
  /** A stop of this day goes to another one, at the end or as the `nth`. */
  carry(at: number, day: number, nth?: number): void;
  /** From `plans.options`, into this day. */
  add(place: PlanPlaceRef, nth?: number): void;
  moveDay(from: number, to: number): void;
  dropDay(day: number): void;
  /** One empty day more at the end, and the screen goes there. */
  addDay(): void;
  /** `plans.refill` for this day. `short` says why there is less than usual, the error is for the screen to say. */
  refill(): Promise<{ ok: true; short: PlanDay['short'] } | { ok: false; error: ApiError | null }>;
}

/* The sheet of a stop lies in another layer, so the open plans can be found by the key of their screen. */
const open = new Map<string, Bench>();
const listeners = new Set<() => void>();
export function useBenchOf(key: string): Bench | undefined {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, () => open.get(key));
}

interface Table extends Trip {
  stays: Stays;
  shorts: Shorts;
  day: number;
}

export function useBench(entryKey: string, asked: PlanRequest, startRefs: readonly PlanPlaceRef[], startStays: Stays = {}, startShorts: Shorts = {}): Bench {
  const [table, setTable] = useState<Table>({ request: asked, refs: startRefs, stays: startStays, shorts: startShorts, day: 0 });
  const { request, refs, stays, shorts, day } = table;
  const plain = useMemo(() => refs.map(refOf), [refs]);
  const fit = useQuery('plans.fit', { request, stops: plain }, { keepPrevious: true, enabled: plain.length > 0 });
  const draft = plain.length ? fit.data : undefined;
  const all = useMemo(() => (draft ? slotsOf(draft) : []), [draft]);
  const order = signOf(plain);
  const counting = all.length > 0 && signOf(draft?.stops.map(({ place }) => place) ?? []) !== order;
  const base = useMemo(() => all.filter((slot) => slot.day === day), [all, day]);
  // While the answer is on its way the stops already stand in their new order, with their old hours.
  const slots = useMemo(() => {
    if (!counting) return withStays(base, stays);
    const old = new Map(withStays(all, stays).map((slot) => [slot.key, slot]));
    return plain.filter((ref) => dayOf(ref) === day).flatMap((ref) => old.get(keyOf(ref)) ?? []);
  }, [all, base, stays, counting, plain, day]);
  const days = useMemo(() => (draft ? tabsOf(draft, shorts) : []), [draft, shorts]);
  const checked = useOpen(request, base, slots, counting);
  const warnings = useMemo(() => {
    const found = new Map<string, 'closed' | 'late'>();
    if (counting) return found;
    const end = endOf(request, day);
    slots.forEach((slot, i) => {
      const same = slot.from === base[i]?.from && slot.to === base[i]?.to;
      const warning = same ? slot.stop.warning : checked.get(spanOf(slot)) === false ? 'closed' : slot.to > end ? 'late' : null;
      if (warning) found.set(slot.key, warning);
    });
    return found;
  }, [slots, base, checked, counting, request, day]);

  const seen = useRef(new Set<string>());
  const now = useRef({ table, plain, slots });
  useEffect(() => {
    now.current = { table, plain, slots };
  });
  const change = useCallback((next: (old: Table) => Partial<Table>) => setTable((old) => ({ ...old, ...next(old) })), []);
  const move = useCallback((from: number, to: number) => change((old) => ({ refs: carried(old.refs, indexOf(old.refs, old.day, from), old.day, to) })), [change]);
  const remove = useCallback((at: number) => change((old) => ({ refs: old.refs.filter((_, i) => i !== indexOf(old.refs, old.day, at)) })), [change]);
  const carry = useCallback((at: number, to: number, nth?: number) => change((old) => ({ refs: carried(old.refs, indexOf(old.refs, old.day, at), to, nth) })), [change]);
  const add = useCallback((place: PlanPlaceRef, nth?: number) => change((old) => ({ refs: added(old.refs, refOf(place), old.day, nth) })), [change]);
  const setDay = useCallback((next: number) => change(() => ({ day: next })), [change]);
  // Whoever moves a day looks at it further on.
  const moveDay = useCallback((from: number, to: number) => change((old) => ({ ...dayCarried(old, from, to), shorts: {}, day: old.day === from ? to : old.day })), [change]);
  const dropDay = useCallback((gone: number) => change((old) => {
    const next = dayDropped(old, gone);
    return next.request === old.request ? {} : { ...next, shorts: {}, day: Math.max(0, old.day > gone || old.day >= (next.request.days ?? 1) ? old.day - 1 : old.day) };
  }), [change]);
  const addDay = useCallback(() => change((old) => {
    const next = dayAdded(old);
    return next.request === old.request ? {} : { ...next, day: (next.request.days ?? 1) - 1 };
  }), [change]);
  const put = useCallback((next: readonly PlanPlaceRef[], times: Stays, wish?: PlanRequest, why: Shorts = {}) =>
    change((old) => ({ refs: next, stays: times, shorts: why, ...(wish && { request: wish, day: Math.min(old.day, (wish.days ?? 1) - 1) }) })), [change]);
  const stay = useCallback((at: number, minutes: number) => change((old) => ({ stays: { ...old.stays, ...stretch(now.current.slots, at, minutes, endOf(old.request, old.day)) } })), [change]);
  const refill = useCallback(async () => {
    const { table: { request: wish, day: which }, plain: stops } = now.current;
    const answer = await data.ask('plans.refill', { request: { ...wish, seed: Math.floor(Math.random() * 1_000_000) }, stops, day: which });
    if (!answer.ok) return { ok: false as const, error: answer.error };
    const why = shortsOf(answer.value);
    change((old) => ({ refs: answer.value.stops.map(({ place }) => refOf(place)), shorts: { ...old.shorts, [which]: why[which] ?? null } }));
    return { ok: true as const, short: why[which] ?? null };
  }, [change]);
  const swap = useCallback(async (at: number) => {
    const { plain: stops, table: { request: wish, day: which } } = now.current;
    const index = indexOf(stops, which, at);
    const old = stops[index];
    if (!old) return null;
    const answer = await data.ask('plans.swaps', { request: wish, stops, index });
    if (!answer.ok) return null;
    seen.current.add(keyOf(old));
    // One after another, and when all have been shown, from the beginning.
    let next = answer.value.find(({ place }) => !seen.current.has(keyOf(place)));
    if (!next && answer.value[0]) {
      seen.current = new Set([keyOf(old)]);
      next = answer.value.find(({ place }) => keyOf(place) !== keyOf(old));
    }
    if (!next) return null;
    const { place } = next;
    change((later) => ({ refs: later.refs.map((one) => (keyOf(one) === keyOf(old) ? onDay(refOf(place), dayOf(one)) : one)) }));
    return next;
  }, [change]);
  const { refetch } = fit;
  const status = !plain.length ? 'ready' : fit.status;
  const bench = useMemo<Bench>(
    () => ({ request, refs, stays, day, days, slots, warnings, counting, status, error: fit.error, draft, refetch: () => void refetch(), setDay, move, remove, swap, stay, put, carry, add, moveDay, dropDay, addDay, refill }),
    [request, refs, stays, day, days, slots, warnings, counting, status, fit.error, draft, refetch, setDay, move, remove, swap, stay, put, carry, add, moveDay, dropDay, addDay, refill],
  );
  useEffect(() => {
    open.set(entryKey, bench);
    listeners.forEach((listener) => listener());
  }, [entryKey, bench]);
  useEffect(() => () => void open.delete(entryKey), [entryKey]);
  return bench;
}

const spanOf = (slot: Slot): string => `${slot.key}@${slot.from}-${slot.to}`;

/**
 * Is a stop open for the whole of its new time? `plans.fit` answers about its usual length from a given
 * hour, so a longer stay is asked about from both its ends, and a shorter one is fine when either fits.
 */
function useOpen(request: PlanRequest, base: readonly Slot[], slots: readonly Slot[], counting: boolean): ReadonlyMap<string, boolean> {
  const [known, setKnown] = useState<ReadonlyMap<string, boolean>>(new Map());
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (counting) return;
    // Waits until the edge under the finger has stopped.
    const timer = setTimeout(() => {
      slots.forEach((slot, i) => {
        const old = base[i];
        const span = spanOf(slot);
        if (slot.fixed || !old || (old.from === slot.from && old.to === slot.to) || asked.current.has(span)) return;
        asked.current.add(span);
        const long = old.to - old.from;
        const spans = [...new Set([slot.from, Math.max(0, slot.to - long)])];
        void Promise.all(spans.map((from) => data.ask('plans.fit', askAbout(request, slot, from)))).then((answers) => {
          const fits = answers.map((answer) => (answer.ok ? answer.value.stops[0]?.warning !== 'closed' : null));
          // No answer is not a warning, and it may be asked again.
          if (fits.includes(null)) return void asked.current.delete(span);
          const fine = slot.to - slot.from <= long ? fits.some(Boolean) : fits.every(Boolean);
          setKnown((map) => new Map(map).set(span, fine));
        });
      });
    }, 260);
    return () => clearTimeout(timer);
  }, [request, base, slots, counting]);
  return known;
}
