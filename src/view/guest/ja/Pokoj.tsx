/**
 * A room of the panel. The block that was touched grows into it, and it goes back into its place: with the button, the
 * system's back or a finger that pulls it down. It can be caught at any moment of the way, in both directions.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useT } from '../../i18n/core';
import { boxPts, feel, IconButton, Nazwa, pathOf, pinPts, type Box } from '../../kit';
import { calm, clamp, lerp, onDraw, smooth, Spring, SPRINGS } from '../../motion/spring';
import { barwa, type Barwa } from '../../theme';
import { copy } from './copy';

type Points = readonly number[];
interface Way {
  /** The outline of the block and of the room, point by point, and how far each point has to go, 0–1. */
  from: Points;
  to: Points;
  far: readonly number[];
  /** The name flies from the block to the head of the room. */
  name: { x: number; y: number; scale: number } | null;
}
/** Where a curve's handle lies, as in the pin of the logo. */
const HANDLE = 1 - 0.5523;

/** A box whose four corners are of their own size: an arch, a leaf, a ticket. */
function cornerPts({ x, y, w, h }: Box, [a, b, c, d]: readonly [number, number, number, number]): Points {
  const [cx, right, bottom] = [x + w / 2, x + w, y + h];
  const q = (r: number) => r * HANDLE;
  return [
    x, y + a, x, y + q(a), x + q(a), y, cx, y, right - q(b), y, right, y + q(b), right, y + b,
    right, bottom - c, right, bottom - q(c), right - q(c), bottom, cx, bottom, x + q(d), bottom, x, bottom - q(d), x, bottom - d,
  ];
}

export interface RoomProps {
  title: string;
  hue: Barwa;
  /** The block it belongs to, wherever it stands now. */
  home(): HTMLElement | null;
  /** Wanted open. When it turns false the room goes home and says `onGone`. */
  open: boolean;
  /** The panel itself opens with this room: nothing grows. */
  instant: boolean;
  onWish(open: boolean): void;
  onGone(): void;
  children: ReactNode;
}
/** A pull this long, or a throw, closes it, px. */
const CLOSES = 110;

export function Room({ title, hue, home, open, instant, onWish, onGone, children }: RoomProps) {
  const t = useT(copy);
  const box = useRef<HTMLElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [body] = useState(() => ({ lead: new Spring(instant ? 1 : 0, SPRINGS.grow), lag: new Spring(instant ? 1 : 0, SPRINGS.lag), way: null as Way | null, landed: instant }));
  const latest = useRef({ open, home, onWish, onGone });
  latest.current = { open, home, onWish, onGone };

  const measure = () => {
    const el = box.current;
    if (!el) return;
    const all = el.getBoundingClientRect();
    const block = latest.current.home();
    const at = block?.getBoundingClientRect();
    const place: Box = at ? { x: at.left - all.left, y: at.top - all.top, w: at.width, h: at.height } : { x: all.width / 2 - 24, y: all.height, w: 48, h: 50 };
    const looks = block && getComputedStyle(block);
    const round = (value: string | undefined) => Math.min(parseFloat(value ?? '') || 0, place.w / 2, place.h / 2);
    const from = !looks || block.dataset.shape === 'pin' ? pinPts(place) : cornerPts(place, [round(looks.borderTopLeftRadius), round(looks.borderTopRightRadius), round(looks.borderBottomRightRadius), round(looks.borderBottomLeftRadius)]);
    const to = boxPts({ x: 0, y: 0, w: all.width, h: all.height });
    const path = to.map((v, i) => (i % 2 ? 0 : Math.hypot(from[i]! - v, from[i + 1]! - to[i + 1]!)));
    const most = Math.max(1, ...path);
    const word = el.querySelector<HTMLElement>('.ty-room-name > *');
    const other = block?.querySelector<HTMLElement>('[data-title]');
    let name: Way['name'] = null;
    if (word && other) {
      const head = page.current?.previousElementSibling as HTMLElement;
      word.style.transform = head.style.transform = '';
      const [a, b] = [other.getBoundingClientRect(), word.getBoundingClientRect()];
      name = { x: a.left - b.left, y: a.top - b.top, scale: parseFloat(getComputedStyle(other).fontSize) / (parseFloat(getComputedStyle(word).fontSize) || 1) };
    }
    body.way = { from, to, far: path.map((_, i) => clamp(path[i - (i % 2)]! / most, 0, 1) ** 2), name };
  };

  const draw = () => {
    const el = box.current;
    const { lead, lag, way } = body;
    if (!el || !page.current) return;
    const a = lead.p;
    const word = el.querySelector<HTMLElement>('.ty-room-name > *');
    const head = page.current.previousElementSibling as HTMLElement;
    const back = head.firstElementChild as HTMLElement;
    const rest = lead.still && lag.still && a === 1 && lag.p === 1;
    if (rest || !way || calm()) {
      el.style.clipPath = el.style.opacity = page.current.style.opacity = page.current.style.transform = head.style.transform = back.style.opacity = '';
      if (word) word.style.transform = '';
      if (!rest && calm()) el.style.opacity = String(a);
      return;
    }
    el.style.clipPath = `path('${pathOf(way.to.map((v, i) => lerp(way.from[i]!, v, lerp(a, lag.p, way.far[i]!))))}')`;
    // The block shines through at the very end, in the same place, shape and colour: there is no seam.
    el.style.opacity = String(smooth(a, 0, 0.14));
    // The head rides on the upper edge and the page hangs under it, so the title never crosses the words of the page.
    const down = lerp(way.name?.y ?? 0, 0, a);
    page.current.style.opacity = back.style.opacity = String(smooth(a, 0.42, 0.92));
    page.current.style.transform = `translateY(${Math.max(down, (1 - a) * 90).toFixed(1)}px)`;
    head.style.transform = `translateY(${down.toFixed(1)}px)`;
    if (word && way.name) word.style.transform = `translateX(${lerp(way.name.x, 0, a).toFixed(1)}px) scale(${lerp(way.name.scale, 1, a).toFixed(4)})`;
  };

  // Follows the wish, from wherever it is now.
  useLayoutEffect(() => {
    const { lead, lag } = body;
    const target = open ? 1 : 0;
    if (lead.p === target && lead.still) return draw();
    if (calm()) {
      lead.set(target);
      lag.set(target);
      const fade = box.current?.animate([{ opacity: 1 - target }, { opacity: target }], { duration: 180, fill: 'forwards' });
      fade?.finished.then(() => { if (latest.current.open) fade.cancel(); else latest.current.onGone(); }, () => {});
      return;
    }
    measure();
    body.landed = false;
    lead.tune(open ? SPRINGS.grow : SPRINGS.shrink).to(target);
    lag.tune(open ? SPRINGS.lag : SPRINGS.shrink).to(target);
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the wish alone starts a journey
  }, [open]);

  useLayoutEffect(() => {
    if (calm()) return;
    const off = onDraw(() => {
      const { lead } = body;
      draw();
      if (!body.landed && !held.current && (lead.t === 1 ? lead.p > 0.98 : lead.p < 0.05)) {
        body.landed = true;
        feel(lead.t === 1 ? 'zatrzask' : 'klocek');
      }
      // In its place again, before the last hair of the spring: the next block can be touched at once.
      if (!held.current && lead.t === 0 && lead.p < 0.004) {
        lead.set(0);
        latest.current.onGone();
      }
    });
    return () => { off(); body.lead.stop(); body.lag.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  }, []);

  /* ── the finger ── */
  const held = useRef<{ from: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || calm()) return;
    let start: { x: number; y: number; at: number; caught: boolean; given: boolean; trail: [y: number, at: number][] } | null = null;
    let mute = false;
    const reach = () => el.clientHeight * 0.82;
    const down = (x: number, y: number, at: number) => {
      const { lead, lag } = body;
      const caught = !lead.still && lead.p < 0.96;
      mute = false;
      start = { x, y, at, caught, given: false, trail: [[y, at]] };
      if (!caught) return;
      lead.stop();
      lag.stop();
      held.current = { from: lead.p };
    };
    /** `true`: the finger moves the room and nothing else. */
    const move = (x: number, y: number, at: number): boolean => {
      if (!start || start.given) return false;
      start.trail.push([y, at]);
      while (start.trail.length > 2 && at - start.trail[0]![1] > 90) start.trail.shift();
      const [dx, dy] = [x - start.x, y - start.y];
      if (!held.current) {
        if (Math.hypot(dx, dy) < 6) return false;
        if (dy <= Math.abs(dx) * 1.2 || (page.current?.scrollTop ?? 0) > 0) { start.given = true; return false; }
        measure();
        held.current = { from: body.lead.p };
        start.y = y;
        return true;
      }
      if (Math.abs(dy) > 6) mute = true;
      const to = held.current.from - dy / reach();
      const now = to > 1 ? 1 + (to - 1) * 0.1 : Math.max(0, to);
      const was = body.lead.p;
      body.lead.set(now);
      body.lag.set(now);
      const line = 1 - (CLOSES * 0.87) / reach();
      if ((was > line) !== (now > line)) feel(now < line ? 'prog' : 'przeskok');
      return true;
    };
    const up = (cancelled: boolean) => {
      const from = start;
      start = null;
      if (!from || !held.current) return;
      const began = held.current.from;
      held.current = null;
      const [first, last] = [from.trail[0]!, from.trail.at(-1)!];
      const speed = cancelled ? 0 : ((last[0] - first[0]) / Math.max(8, last[1] - first[1])) * 1000;
      const moved = last[0] - from.y;
      if (from.caught) mute = true;
      const touched = from.caught && Math.abs(moved) < 6;
      const closes = touched ? !latest.current.open : began > 0.96 ? moved + speed * 0.16 > CLOSES && speed > -200 : speed > 260 || (speed > -260 && (moved > 48 || (moved > -48 && body.lead.p < 0.5)));
      if (closes && !touched) feel('rozped');
      const v = clamp(-speed / reach(), -6, 6);
      body.landed = false;
      body.lead.tune(closes ? SPRINGS.shrink : SPRINGS.regrow).to(closes ? 0 : 1, v);
      body.lag.tune(closes ? SPRINGS.shrink : SPRINGS.regrow).to(closes ? 0 : 1, v);
      if (closes === latest.current.open) latest.current.onWish(!closes);
    };
    const touch = (event: TouchEvent) => event.touches[0] ?? event.changedTouches[0]!;
    const onStart = (event: TouchEvent) => { if (event.touches.length === 1) down(touch(event).clientX, touch(event).clientY, event.timeStamp); };
    const onMove = (event: TouchEvent) => { if (event.touches.length === 1 && move(touch(event).clientX, touch(event).clientY, event.timeStamp) && event.cancelable) event.preventDefault(); };
    const onEnd = () => up(false);
    const onCancel = () => up(true);
    // The mouse of a computer does the same.
    const onDown = (event: PointerEvent) => { if (event.pointerType === 'mouse' && !event.button) down(event.clientX, event.clientY, event.timeStamp); };
    const onDrag = (event: PointerEvent) => { if (event.pointerType === 'mouse' && start) move(event.clientX, event.clientY, event.timeStamp); };
    const onUp = (event: PointerEvent) => { if (event.pointerType === 'mouse') up(false); };
    const onClick = (event: MouseEvent) => { if (!mute) return; mute = false; event.stopPropagation(); event.preventDefault(); };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onCancel);
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onDrag);
    window.addEventListener('pointerup', onUp);
    el.addEventListener('click', onClick, true);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onCancel);
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onDrag);
      window.removeEventListener('pointerup', onUp);
      el.removeEventListener('click', onClick, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once; what changes is read from `latest`
  }, []);

  return (
    <section ref={box} className="ty-room" data-own-drag="" aria-label={title} {...barwa(hue)}>
      <header>
        <IconButton icon="back" look="ink" label={t('toBoard')} onPress={() => onWish(false)} />
        <div className="ty-room-name"><Nazwa max={40} lines={1} height={48}>{title}</Nazwa></div>
      </header>
      <div ref={page} className="ty-room-page">{children}</div>
    </section>
  );
}
