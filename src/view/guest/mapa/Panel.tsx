/** „Blisko ciebie”: tiles under the map, on a panel that goes with the finger. Low, with the tiles, or a whole list. */
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { useT } from '../../i18n/core';
import { feel, Icon } from '../../kit';
import { clamp, onDraw, rubber, smooth, Spring, SPRINGS, useDrag } from '../../motion';
import { copy } from './copy';

/** `away`: something else stands in its place. */
export type Pose = 'away' | 'low' | 'tiles' | 'all';
/** How much of the panel is seen over the menu, px. */
export const HEAD = 56;
/** The space above and below the tiles; and how far one of them may reach towards the menu, px. */
const RAIL = 18;
const SPARE = 38;
export const tilesHeight = (tile: number): number => HEAD + tile + 2;

interface Props {
  ref?: Ref<HTMLDivElement | null>;
  pose: Pose;
  onPose(pose: Exclude<Pose, 'away'>): void;
  title: string;
  /** Height of one tile, px. */
  tile: number;
  /** What `onTaller` has asked for, given. */
  more: number;
  /** Large letters make the tiles taller: that much more than there is room for, px. */
  onTaller(by: number): void;
  /** Lies on the map just above the panel and goes with it. */
  over: ReactNode;
  tiles: ReactNode;
  /** Changes when the tiles stand in another order: the rail goes back to its beginning, unless a finger has moved it. */
  first: string;
  /** The whole list. Rendered only once it is needed. */
  list(): ReactNode;
}

export function Panel({ ref, pose, onPose, title, tile, more, onTaller, over, tiles, first, list }: Props) {
  const t = useT(copy);
  const root = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLSpanElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const long = useRef<HTMLDivElement>(null);
  const above = useRef<HTMLDivElement>(null);
  useImperativeHandle<HTMLDivElement | null, HTMLDivElement | null>(ref, () => root.current);
  const [y] = useState(() => new Spring(900, SPRINGS.tab));
  /** Height of the panel and of the menu under it. */
  const size = useRef({ h: 0, nav: 100 });
  const [opened, setOpened] = useState(pose === 'all');
  const restOf = (which: Pose): number => {
    const { h, nav } = size.current;
    return which === 'all' ? 0 : which === 'away' ? h + 80 : h - nav - (which === 'low' ? HEAD - 8 : tilesHeight(tile + more));
  };
  const rest = useRef(restOf);
  useLayoutEffect(() => {
    rest.current = restOf;
  });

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
  const taller = useRef(onTaller);
  useLayoutEffect(() => {
    taller.current = onTaller;
  });
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const watch = new ResizeObserver(() => taller.current(clamp(el.offsetHeight - RAIL - tile - SPARE, 0, 64)));
    watch.observe(el);
    return () => watch.disconnect();
  }, [tile]);
  const poseNow = useRef(pose);
  useEffect(() => {
    poseNow.current = pose;
    if (pose === 'all') setOpened(true);
    y.tune(pose === 'away' ? SPRINGS.shrink : SPRINGS.tab).to(rest.current(pose));
  }, [pose, tile, more, y]);

  useEffect(() => {
    const draw = () => {
      if (root.current) {
        root.current.style.transform = `translateY(${y.p.toFixed(1)}px)`;
        root.current.style.visibility = poseNow.current === 'away' && y.still ? 'hidden' : 'visible';
      }
      const open = 1 - clamp(y.p / Math.max(1, rest.current('tiles')), 0, 1);
      const quick = smooth(open, 0.02, 0.3);
      if (rail.current) {
        const down = smooth(y.p, rest.current('tiles') + 20, rest.current('low'));
        rail.current.style.opacity = ((1 - quick) * (1 - down)).toFixed(3);
        rail.current.style.visibility = quick > 0.99 || down > 0.99 ? 'hidden' : 'visible';
      }
      if (long.current) {
        long.current.style.opacity = quick.toFixed(3);
        long.current.style.visibility = quick < 0.01 ? 'hidden' : 'visible';
      }
      if (above.current) {
        above.current.style.opacity = (1 - smooth(open, 0.02, 0.2)).toFixed(3);
        above.current.style.visibility = open > 0.2 ? 'hidden' : 'visible';
      }
    };
    const off = onDraw(draw);
    draw();
    return () => {
      off();
      y.stop();
    };
  }, [y]);

  // A scroll that snaps holds on to the tile it stands at, and would run away with it when the order changes.
  const pulled = useRef(false);
  useLayoutEffect(() => {
    if (!pulled.current) rail.current?.scrollTo({ left: 0 });
  }, [first]);
  useEffect(() => {
    pulled.current = false;
    rail.current?.scrollTo({ left: 0 });
  }, [title]);

  const from = useRef(0);
  const drag = useDrag({
    axis: 'y',
    slop: 7,
    onStart({ dy }) {
      from.current = y.p - dy;
      if (dy < 0) setOpened(true);
      return true;
    },
    onMove({ dy }) {
      const at = from.current + dy;
      const low = rest.current('low');
      y.set(at < 0 ? rubber(at, 60) : at > low ? low + rubber(at - low, 40) : at);
    },
    onEnd({ vy, cancelled }) {
      const lands = y.p + (cancelled ? 0 : vy * 0.18);
      const poses = ['all', 'tiles', 'low'] as const;
      const best = poses.reduce((a, b) => (Math.abs(rest.current(b) - lands) < Math.abs(rest.current(a) - lands) ? b : a));
      if (best !== poseNow.current) feel('zatrzask');
      y.tune(SPRINGS.tab).to(rest.current(best), vy);
      onPose(best);
    },
  });
  const go = (next: Exclude<Pose, 'away'>) => {
    feel('przeskok');
    onPose(next);
  };
  const low = pose === 'low';
  const all = pose === 'all';
  return (
    <div ref={root} className="near" inert={pose === 'away'} data-pose={pose}>
      <div ref={above} className="near-over">{over}</div>
      <div className="near-head" data-own-drag="" {...drag}>
        <i className="near-grip" aria-hidden="true" />
        <h2>{title}</h2>
        <button type="button" data-press="" aria-label={t(all ? 'map' : 'list')} onClick={() => go(all ? 'tiles' : 'all')}><Icon name={all ? 'map' : 'menu'} size={20} weight={2} /></button>
        <button type="button" data-press="" aria-label={t(low ? 'unfold' : 'fold')} aria-expanded={!low} onClick={() => go(low ? 'tiles' : all ? 'tiles' : 'low')}><Icon name={low ? 'up' : 'down'} size={20} weight={2.2} /></button>
      </div>
      <div className="near-room">
        <div ref={rail} className="near-tiles" data-own-drag="" inert={all || low} onPointerDown={(event) => (pulled.current = true, drag.onPointerDown(event))} style={{ touchAction: 'pan-x' }}>{tiles}</div>
        {opened ? <div ref={long} className="near-list" inert={!all}>{list()}</div> : null}
      </div>
      <span ref={foot} className="near-foot" aria-hidden="true" />
    </div>
  );
}
