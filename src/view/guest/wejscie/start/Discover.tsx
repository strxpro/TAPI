/** Places go by behind one finger: the screen takes the colour of each, the way the first screen of the app does. */
import { useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { feel, PIN, PinShape, Wycinek } from '../../../kit';
import { THINGS } from '../../../kit/samples';
import { calm, clamp, onDraw, rubber, Spring, SPRINGS } from '../../../motion';
import { barwa } from '../../../theme';
import { stage, type SceneProps } from './held';

/** `null`: the coffee, which belongs to the whole evening and not to this scene. */
const PLACES = [
  { hue: 355, cut: THINGS.lody, size: 0.94, turn: 7 },
  { hue: 232, cut: null, size: 0.86, turn: -5 },
  { hue: 37, cut: THINGS.burger, size: 0.96, turn: 5 },
  { hue: 293, cut: THINGS.latarnia, size: 1.12, turn: -6 },
  { hue: 125, cut: THINGS.ksiazki, size: 1.16, turn: 4 },
] as const;
const CUP = 1;
/** How much of the width the finger goes for one place. */
const STRIDE = 0.56;

export function Discover({ room, pin, cup, on, onDone, home, ref }: SceneProps & { home: { x: number; y: number } }) {
  const at = useMemo(() => stage(room), [room]);
  const pos = useRef(new Spring(0, SPRINGS.swipe)).current;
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
      const near = clamp(Math.round(pos.p), 0, PLACES.length - 1);
      if (near !== live.near) {
        live.near = near;
        feel('przeskok');
      }
    },
    free(vx) {
      live.from = null;
      const speed = -vx / (room.w * STRIDE);
      go(pos.p + clamp(speed * 0.18, -1, 1), speed);
      pin.to({ ...home, s: pin.s.t });
    },
    show() {
      live.from = null;
      go(live.near === PLACES.length - 1 ? 0 : live.near + 1);
      pin.y.kick(-420);
    },
  }), [room, home, pos]);
  useEffect(() => {
    const draw = () => {
      const p = pos.p;
      PLACES.forEach(({ cut, turn, size }, k) => {
        const off = k - p;
        const near = Math.abs(off) < 1.25;
        const panel = panels.current[k];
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
          thing.style.transform = `translate(${spot.x.toFixed(1)}px,${spot.y.toFixed(1)}px) translate(-50%,-50%) rotate(${spot.turn.toFixed(1)}deg) scale(${big.toFixed(3)})`;
        }
        if (k === CUP && on) cup.put({ ...spot, s: pane.w * size * big * 1.06 });
      });
    };
    draw();
    return on ? onDraw(draw) : undefined;
  }, [on, room, pane, pos, cup]);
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
