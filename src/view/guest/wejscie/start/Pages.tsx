/** Pages of colour one over another: the next one opens through the pin from what was touched, and the last one stays under it until it is covered. */
import { useCallback, useRef, useState, type ReactNode, type RefObject } from 'react';
import { PIN, type Box } from '../../../kit';
import { barwa } from '../../../theme';
import { Opening } from './Opening';

/** A small pin in the middle of `el`, in the corner of the frame of the app. */
export function pinOn(el: Element | null | undefined, room: Element | null | undefined): Box | null {
  const box = el?.getBoundingClientRect();
  const frame = room?.getBoundingClientRect();
  if (!box || !frame || !box.width) return null;
  const w = 58;
  return { x: box.left - frame.left + box.width / 2 - w / 2, y: box.top - frame.top + box.height / 2 - (w * PIN) / 2, w, h: w * PIN };
}

export interface PagesState<N extends string> {
  box: RefObject<HTMLDivElement | null>;
  at: N;
  under: N | null;
  from: Box | null;
  /** On: out of `by`, or out of the button at the bottom. */
  go(to: N, by?: Element | null): void;
  /** To a page that was there already: at once. */
  back(to: N): void;
  covered(step: N): void;
}
export function usePages<N extends string>(first: () => N): PagesState<N> {
  const box = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState<{ at: N; under: N | null; from: Box | null }>(() => ({ at: first(), under: null, from: null }));
  const go = useCallback((to: N, by?: Element | null) => {
    const from = pinOn(by ?? box.current?.querySelector('.ws-layer:last-of-type footer .k-button'), box.current);
    setPage((old) => ({ at: to, under: old.at, from }));
  }, []);
  const back = useCallback((to: N) => setPage({ at: to, under: null, from: null }), []);
  const covered = useCallback((step: N) => setPage((old) => (old.at === step && old.under ? { ...old, under: null } : old)), []);
  return { ...page, box, go, back, covered };
}

export function Pages<N extends string>({ pages: { at, under, from, covered }, hue, asleep = false, children }: { pages: PagesState<N>; hue(step: N): number; /** Something lies over all of them. */ asleep?: boolean; children(step: N): ReactNode }) {
  return (under && under !== at ? [under, at] : [at]).map((step) => (
    <Opening key={step} from={step === at ? from : null} onOpen={step === at ? () => covered(step) : undefined}>
      <div className="ws-paint" {...barwa(hue(step))} data-step={step} inert={step !== at || asleep}>{children(step)}</div>
    </Opening>
  ));
}
