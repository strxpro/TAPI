/** What lies over the map: a row of round things, the deck of places under it, and a whole list that the finger pulls up from it. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { feel } from '../../kit';
import { clamp, onDraw, rubber, smooth, Spring, SPRINGS, useDrag } from '../../motion';
import type { DragHandlers } from '../../motion/gestures';

/** `low`: only the round things · `deck`: the places too · `all`: the list · `away`: something else stands in its place. */
export type Pose = 'away' | 'low' | 'deck' | 'all';
/** Between the deck and the menu, px. */
export const UNDER = 10;

interface Props {
  pose: Pose;
  onPose(pose: Exclude<Pose, 'away'>): void;
  /** Height of the deck, px. */
  tall: number;
  /** Lies on the map just above the deck and goes with it. */
  over(pull: DragHandlers): ReactNode;
  deck(pull: DragHandlers): ReactNode;
  /** Stands still over the list: its title and the way back. */
  head: ReactNode;
  /** The whole list. Rendered only once it is needed. */
  list(): ReactNode;
}

export function Panel({ pose, onPose, tall, over, deck, head, list }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLSpanElement>(null);
  const ground = useRef<HTMLElement>(null);
  const cards = useRef<HTMLDivElement>(null);
  const long = useRef<HTMLDivElement>(null);
  const above = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const [y] = useState(() => new Spring(900, SPRINGS.tab));
  /** Height of the panel and of the menu under it. */
  const size = useRef({ h: 0, nav: 100 });
  const [opened, setOpened] = useState(pose === 'all');
  const restOf = (which: Pose): number => {
    const { h, nav } = size.current;
    return which === 'all' ? 0 : which === 'away' ? h + 80 : h - nav - (which === 'low' ? 0 : tall + UNDER);
  };
  const rest = useRef(restOf);
  useLayoutEffect(() => {
    rest.current = restOf;
  });
  const poseNow = useRef(pose);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => {
      size.current = { h: el.offsetHeight, nav: foot.current?.offsetHeight ?? 100 };
      y.set(rest.current(poseNow.current));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [y]);
  useEffect(() => {
    poseNow.current = pose;
    if (pose === 'all') setOpened(true);
    else scroll.current?.scrollTo({ top: 0 });
    y.tune(pose === 'away' ? SPRINGS.shrink : SPRINGS.tab).to(rest.current(pose));
  }, [pose, tall, y]);

  useEffect(() => {
    const show = (el: HTMLElement | null, much: number) => {
      if (!el) return;
      el.style.opacity = much.toFixed(3);
      el.style.visibility = much < 0.01 ? 'hidden' : 'visible';
    };
    const draw = () => {
      if (root.current) {
        root.current.style.transform = `translateY(${y.p.toFixed(1)}px)`;
        root.current.style.visibility = poseNow.current === 'away' && y.still ? 'hidden' : 'visible';
      }
      const open = 1 - clamp(y.p / Math.max(1, rest.current('deck')), 0, 1);
      const listed = smooth(open, 0, 0.16);
      show(ground.current, listed);
      show(long.current, smooth(open, 0.04, 0.26));
      show(cards.current, (1 - smooth(open, 0, 0.12)) * (1 - smooth(y.p, rest.current('deck') + 30, rest.current('low'))));
      show(above.current, 1 - smooth(open, 0.02, 0.2));
    };
    const off = onDraw(draw);
    draw();
    return () => {
      off();
      y.stop();
    };
  }, [y]);

  const from = useRef(0);
  const poses = ['all', 'deck', 'low'] as const;
  const closest = (at: number) => poses.reduce((a, b) => (Math.abs(rest.current(b) - at) < Math.abs(rest.current(a) - at) ? b : a));
  const half = useRef<Pose>('deck');
  const pull: DragHandlers = {
    onStart({ dy }) {
      half.current = poseNow.current;
      from.current = y.p - dy;
      if (dy < 0) setOpened(true);
      return true;
    },
    onMove({ dy }) {
      const at = from.current + dy;
      const low = rest.current('low');
      y.set(at < 0 ? rubber(at, 60) : at > low ? low + rubber(at - low, 40) : at);
      // Halfway to another place: from here it falls there.
      const next = closest(y.p);
      if (next === half.current) return;
      half.current = next;
      feel(next === poseNow.current ? 'przeskok' : 'prog');
    },
    onEnd({ vy, cancelled }) {
      const lands = y.p + (cancelled ? 0 : vy * 0.18);
      const thrown = closest(lands);
      // A quick flick goes one step. Past the deck only a hand that has carried it there.
      const jumps = poseNow.current !== 'deck' && thrown !== poseNow.current && thrown !== 'deck';
      const best = jumps && closest(y.p) !== thrown ? 'deck' : thrown;
      if (best !== poseNow.current) feel('zatrzask');
      y.tune(SPRINGS.tab).to(rest.current(best), vy);
      onPose(best);
    },
  };
  const drag = useDrag({ axis: 'y', slop: 7, ...pull });

  // At the top of the list a pull down takes the whole list, not the page under it.
  const hands = useRef(pull);
  hands.current = pull;
  useEffect(() => {
    const el = scroll.current;
    if (!el || !opened) return;
    let start: { x: number; y: number } | null = null;
    let mine = false;
    let was = { y: 0, at: 0, v: 0 };
    const move = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!start || !touch) return;
      const [dx, dy] = [touch.clientX - start.x, touch.clientY - start.y];
      const step = { dx, dy, x: touch.clientX, y: touch.clientY };
      if (!mine) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
        if (dy < 0 || Math.abs(dx) > dy || el.scrollTop > 0) return void (start = null);
        mine = true;
        hands.current.onStart?.(step);
      }
      if (event.cancelable) event.preventDefault();
      was = { y: touch.clientY, at: event.timeStamp, v: ((touch.clientY - was.y) / Math.max(1, event.timeStamp - was.at)) * 1000 };
      hands.current.onMove(step);
    };
    const touched = (event: TouchEvent) => {
      const touch = event.touches[0];
      mine = false;
      start = touch && event.touches.length === 1 && el.scrollTop <= 0 ? { x: touch.clientX, y: touch.clientY } : null;
      if (touch) was = { y: touch.clientY, at: event.timeStamp, v: 0 };
    };
    const end = (event: TouchEvent) => {
      if (mine) hands.current.onEnd({ dx: 0, dy: 0, x: 0, y: was.y, vx: 0, vy: event.timeStamp - was.at > 80 ? 0 : was.v, cancelled: event.type === 'touchcancel' });
      start = null;
      mine = false;
    };
    el.addEventListener('touchstart', touched, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', touched);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [opened]);

  const all = pose === 'all';
  return (
    <div ref={root} className="near" inert={pose === 'away'} data-pose={pose}>
      <i ref={ground} className="near-ground" aria-hidden="true" />
      <div ref={above} className="near-over" inert={all}>{over(pull)}</div>
      <div ref={cards} className="near-deck" inert={all || pose === 'low'}>{deck(pull)}</div>
      {opened ? (
        <div ref={long} className="near-all" inert={!all}>
          <div className="near-head" data-own-drag="" {...drag}><i className="near-grip" aria-hidden="true" />{head}</div>
          <div ref={scroll} className="near-list" data-own-drag="">{list()}</div>
        </div>
      ) : null}
      <span ref={foot} className="near-foot" aria-hidden="true" />
    </div>
  );
}
