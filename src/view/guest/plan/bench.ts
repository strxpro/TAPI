/** The open plan as one thing: what the fingers on the board and the buttons in the sheet both change. */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { PlanDraft, PlanPlaceRef, PlanRequest, PlanStop } from '../../api/contract';
import { data, useQuery, type ApiError } from '../../api';
import { askAbout, endOf, keyOf, moved, refOf, slotsOf, stretch, withStays, type Slot, type Stays } from './times';

export interface Bench {
  request: PlanRequest;
  refs: readonly PlanPlaceRef[];
  stays: Stays;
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
  put(refs: readonly PlanPlaceRef[], stays: Stays): void;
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

export function useBench(entryKey: string, request: PlanRequest, startRefs: readonly PlanPlaceRef[], startStays: Stays = {}): Bench {
  const [refs, setRefs] = useState<readonly PlanPlaceRef[]>(startRefs);
  const [stays, setStays] = useState<Stays>(startStays);
  const plain = useMemo(() => refs.map(refOf), [refs]);
  const fit = useQuery('plans.fit', { request, stops: plain }, { keepPrevious: true, enabled: plain.length > 0 });
  const draft = plain.length ? fit.data : undefined;
  const base = useMemo(() => (draft ? slotsOf(draft) : []), [draft]);
  const order = plain.map(keyOf).join();
  const counting = base.map(({ key }) => key).join() !== order;
  // While the answer is on its way the stops already stand in their new order, with their old hours.
  const slots = useMemo(() => {
    if (!counting) return withStays(base, stays);
    const old = new Map(withStays(base, stays).map((slot) => [slot.key, slot]));
    return order.split(',').flatMap((key) => old.get(key) ?? []);
  }, [base, stays, counting, order]);
  const checked = useOpen(request, base, slots, counting);
  const warnings = useMemo(() => {
    const found = new Map<string, 'closed' | 'late'>();
    if (counting) return found;
    const end = endOf(request);
    slots.forEach((slot, i) => {
      const same = slot.from === base[i]?.from && slot.to === base[i]?.to;
      const warning = same ? slot.stop.warning : checked.get(spanOf(slot)) === false ? 'closed' : slot.to > end ? 'late' : null;
      if (warning) found.set(slot.key, warning);
    });
    return found;
  }, [slots, base, checked, counting, request]);

  const seen = useRef(new Set<string>());
  const now = useRef({ plain, slots, request });
  useEffect(() => {
    now.current = { plain, slots, request };
  });
  const move = useCallback((from: number, to: number) => setRefs((list) => moved(list, from, to)), []);
  const remove = useCallback((at: number) => setRefs((list) => list.filter((_, i) => i !== at)), []);
  const put = useCallback((next: readonly PlanPlaceRef[], times: Stays) => {
    setRefs(next);
    setStays(times);
  }, []);
  const stay = useCallback((at: number, minutes: number) => setStays(stretch(now.current.slots, at, minutes, endOf(now.current.request))), []);
  const swap = useCallback(async (at: number) => {
    const { plain: stops, request: asked } = now.current;
    const old = stops[at];
    if (!old) return null;
    const answer = await data.ask('plans.swaps', { request: asked, stops, index: at });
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
    setRefs((list) => list.map((one) => (keyOf(one) === keyOf(old) ? refOf(place) : one)));
    return next;
  }, []);
  const { refetch } = fit;
  const status = !plain.length ? 'ready' : fit.status;
  const bench = useMemo<Bench>(
    () => ({ request, refs, stays, slots, warnings, counting, status, error: fit.error, draft, refetch: () => void refetch(), move, remove, swap, stay, put }),
    [request, refs, stays, slots, warnings, counting, status, fit.error, draft, refetch, move, remove, swap, stay, put],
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
