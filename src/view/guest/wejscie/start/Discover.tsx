/** Places go by behind one finger: the screen takes the colour of each, the way the first screen of the app does. */
import { useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { feel, PIN, PinShape, Wycinek } from '../../../kit';
import { THINGS } from '../../../kit/samples';
import { calm, clamp, lerp, onDraw, rubber, Spring, SPRINGS } from '../../../motion';
import { barwa } from '../../../theme';
import { stage, type SceneProps, type Spot } from './held';

/** Never the colour of the hill under them, which is the next step's. `null`: the coffee, which belongs to the whole evening and not to this scene. */
const PLACES = [
  { hue: 355, cut: THINGS.lody, size: 0.94, turn: 7 },
  { hue: 293, cut: null, size: 0.86, turn: -5 },
  { hue: 232, cut: THINGS.burger, size: 0.96, turn: 5 },
  { hue: 325, cut: THINGS.latarnia, size: 1.12, turn: -6 },
  { hue: 203, cut: THINGS.ksiazki, size: 1.16, turn: 4 },
] as const;
const CUP = 1;
/** How much of the width the finger goes for one place, and which part of that way is enough. */
const STRIDE = 0.56;
const ENOUGH = 0.26;
/** The place the finger means, `way` places from where it began. */
const meant = (way: number): number => Math.sign(way) * Math.floor(Math.abs(way) + 1 - ENOUGH);

export function Discover({ room, pin, cup, on, onDone, home, ref, thing: born }: SceneProps & { home: { x: number; y: number } }) {
  const at = useMemo(() => stage(room), [room]);
  const pos = useRef(new Spring(0, SPRINGS.swipe)).current;
  /** 0 = the ice cream is still on the door of the greeting, 1 = in its window. */
  const enter = useRef(new Spring(born && !calm() ? 0 : 1, SPRINGS.swipe)).current;
  const first = useRef<Spot | null>(born ?? null).current;
  useEffect(() => void enter.to(1), [enter]);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const things = useRef<(HTMLDivElement | null)[]>([]);
  const live = useRef({ from: null as { x: number; pos: number } | null, near: 0, done: false }).current;
  /** The window in the shape of the pin, and its middle. */
  const pane = useMemo(() => {
    const w = Math.min(room.w * 0.72, (at.height - (at.low ? 54 : 88)) / PIN);
    return { w, y: at.top + (w * PIN) / 2 };
  }, [at, room]);

  const go = (to: number, speed?: number) => {
    const next = clamp(Math.round(to), 0, PLACES.length - 1);
    pos.tune(SPRINGS.swipe).to(next, speed);
    if (next !== live.near) {
      live.near = next;
      feel('przeskok');
    }
    if (next && !live.done) {
      live.done = true;
      onDone();
    }
  };
  useImperativeHandle(ref, () => ({
    hold(x, y) {
      live.from ??= { x, pos: pos.p };
      pin.follow(x, y);
      const raw = live.from.pos - (x - live.from.x) / (room.w * STRIDE);
      const over = raw < 0 ? raw : raw > PLACES.length - 1 ? raw - PLACES.length + 1 : 0;
      pos.set(raw - over + rubber(over, 0.5));
      const start = Math.round(live.from.pos);
      const near = clamp(start + meant(pos.p - start), 0, PLACES.length - 1);
      if (near === live.near) return;
      live.near = near;
      // From here on it is enough to let go.
      feel('przeskok');
      if (near && !live.done) {
        live.done = true;
        onDone();
      }
    },
    free(vx) {
      const start = Math.round(live.from?.pos ?? pos.p);
      live.from = null;
      const speed = -vx / (room.w * STRIDE);
      go(start + meant(pos.p + clamp(speed * 0.2, -1, 1) - start), speed);
      pin.to({ ...home, s: pin.s.t });
    },
    show() {
      live.from = null;
      go(live.near === PLACES.length - 1 ? 0 : live.near + 1);
      pin.y.kick(-420);
    },
    leave() {
      live.from = null;
      pos.tune(SPRINGS.swipe).to(live.near);
      pin.to({ ...home, s: pin.s.t });
    },
    rewind() {
      live.from = null;
      if (Math.abs(pos.p) < 0.05) return 0;
      pos.tune(SPRINGS.swipe).to(0);
      return 340;
    },
  }), [room, home, pos]);
  useEffect(() => {
    const draw = () => {
      const p = pos.p;
      const e = enter.p;
      PLACES.forEach(({ cut, turn, size }, k) => {
        const off = k - p;
        const near = Math.abs(off) < 1.25;
        const panel = panels.current[k];
        const glass = panel?.firstElementChild;
        if (glass instanceof HTMLElement && first) glass.style.scale = k ? '' : String(clamp(e, 0, 1.1));
        if (panel) {
          panel.style.visibility = near ? 'visible' : 'hidden';
          panel.style.transform = `translateX(${(off * room.w).toFixed(1)}px)`;
        }
        // The thing leaves later and comes earlier than its colour: it stands in front of it.
        const spot = { x: room.w / 2 + off * room.w * 1.24, y: pane.y - (cut ? 0 : pane.w * 0.02), turn: turn + off * 34 };
        const big = 1 - Math.min(0.3, Math.abs(off) * 0.3);
        const thing = things.current[k];
        if (thing) {
          thing.style.visibility = near ? 'visible' : 'hidden';
          const way = k === 0 && first && e < 1 ? first : null;
          const now = way ? { x: lerp(way.x, spot.x, e), y: lerp(way.y, spot.y, e) - Math.sin(Math.PI * clamp(e, 0, 1)) * 24, turn: lerp(way.turn ?? 0, spot.turn, e), s: lerp(way.s / (pane.w * size), big, e) } : { ...spot, s: big };
          thing.style.transform = `translate(${now.x.toFixed(1)}px,${now.y.toFixed(1)}px) translate(-50%,-50%) rotate(${now.turn.toFixed(1)}deg) scale(${now.s.toFixed(3)})`;
        }
        if (k === CUP && on) cup.put({ ...spot, s: pane.w * size * big * 1.06 });
      });
    };
    draw();
    return onDraw(draw);
  }, [on, room, pane, pos, cup, enter, first]);
  return (
    <div className="ws-stage">
      {PLACES.map(({ hue }, k) => (
        <div key={hue} ref={(el) => { panels.current[k] = el; }} className="ws-panel" {...barwa(hue)}><i style={{ top: pane.y - (pane.w * PIN) / 2 }}><PinShape size={pane.w} /></i></div>
      ))}
      {PLACES.map(({ hue, cut, size }, k) => (cut ? <div key={hue} ref={(el) => { things.current[k] = el; }} className="ws-popped"><Wycinek cut={cut} size={pane.w * size} /></div> : null))}
      {calm() ? null : <i className="ws-tracks" style={{ top: home.y - 3 }} aria-hidden="true" />}
    </div>
  );
}
