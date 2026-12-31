/**
 * The town from behind the ball. One finger pulls the ground under it, 1:1 and with a throw; without a finger the ball goes
 * where the phone is. Only transforms move, the ground is painted again in small steps before one runs out of it.
 */
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import { feel } from '../../kit';
import { headingAt, spotAt, type Spot } from '../../map/streets';
import { calm, clamp, lerp, onDraw, onTick, Spring, SPRINGS, useDrag, wake } from '../../motion';
import { useLook } from '../../guest/miasto/known';
import { coloursOf, GROUND, HOUSES, lay, painting, PX, seenAt, STOREY, STOREYS, type Eye, type Sheets } from './ground';
import { Kulka } from './things';
import type { Found } from './trail';

type Known = Extract<Found, { state: 'way' }>;
/** The last hundred metres: the town goes flat and the pin grows. */
const LAST_M = 100;
/** The middle of the painted piece is so far ahead of the ball, and so far from it a new one is painted, m. */
const AHEAD = 48;
const AGAIN = 42;
/** The throw of a finger dies out, per second. */
const FRICTION = 2.6;
/** From here on the ground is lost in the light, px over the ball. */
const HORIZON = 238;
const TILT = { far: 54, near: 24 } as const;
const WALK = { k: 26, c: 10.5 } as const;

export interface SceneHandle {
  /** The ball rolls there. */
  roll(m: number): void;
  at(): number;
  /** Into a place at once: a slider under a finger. */
  hold(m: number): void;
}

export function Scene({ ref, found, hue, ribbon, live, loose, aside, still, goal, onMove, onLoose, onTouched }: {
  ref: Ref<SceneHandle>; found: Known; hue: number; ribbon: number;
  /** How far along the phone is; `null`: only a preview. */
  live: number | null;
  /** The finger has taken the ball away from there. */
  loose: boolean;
  /** Where the phone stands beside the way: the ball stands there and not on the ribbon. */
  aside: Spot | null;
  /** Arrived: nothing moves any more. */
  still: boolean;
  goal: ReactNode;
  onMove(m: number, /** The last hundred metres. */ close: boolean): void; onLoose(): void; onTouched(): void;
}) {
  const { way } = found;
  const { mini, streets } = found.known;
  const look = useLook();
  const colours = coloursOf(hue, look);
  const root = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const ball = useRef<HTMLSpanElement>(null);
  const spin = useRef<HTMLElement>(null);
  const pin = useRef<HTMLSpanElement>(null);
  const own = useRef<{ m: Spring; turn: Spring; low: Spring; off: [Spring, Spring]; drop: Spring; speed: number; held: number | null }>(null);
  own.current ??= { m: new Spring(0, WALK), turn: new Spring(headingAt(way, 0), SPRINGS.soft), low: new Spring(0, SPRINGS.soft), off: [new Spring(0, WALK), new Spring(0, WALK)], drop: new Spring(calm() ? 1 : 0, SPRINGS.gum), speed: 0, held: null };
  const latest = useRef({ onMove, onLoose, onTouched, still });
  useEffect(() => void (latest.current = { onMove, onLoose, onTouched, still }));

  const limit = (m: number) => clamp(m, 0, way.metres);
  useImperativeHandle(ref, () => ({
    roll: (m) => (own.current!.speed = 0, own.current!.m.tune(WALK).to(limit(m))),
    hold: (m) => (own.current!.speed = 0, own.current!.m.set(limit(m))),
    at: () => own.current!.m.p,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [way]);

  useEffect(() => {
    if (live !== null && !loose) own.current!.speed = 0, own.current!.m.tune(WALK).to(limit(live));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, loose, way]);
  useEffect(() => {
    const on = live !== null && !loose && aside ? spotAt(way, limit(live)) : null;
    own.current!.off[0].to(on && aside ? aside.x - on.x : 0);
    own.current!.off[1].to(on && aside ? aside.y - on.y : 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aside, live, loose, way]);

  useLayoutEffect(() => {
    const [box, stage] = [root.current!, world.current!];
    const { m, turn, low, off, drop } = own.current!;
    if (m.p > way.metres) m.set(0);
    turn.set(headingAt(way, m.p));
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    let size = { w: box.clientWidth, h: box.clientHeight };
    const measure = new ResizeObserver(() => (size = { w: box.clientWidth, h: box.clientHeight }, wake()));
    measure.observe(box);
    const font = getComputedStyle(box).fontFamily;

    /* Two sets of sheets: one lies there, the other is being painted. */
    const sets = [0, 1].map(() => {
      const make = (reach: number, name: string) => {
        const canvas = document.createElement('canvas');
        canvas.className = name;
        canvas.style.width = canvas.style.height = `${2 * reach * PX}px`;
        canvas.style.visibility = 'hidden';
        return canvas;
      };
      const made: Sheets & { at: Spot | null } = { ground: make(GROUND, 'gd-ground'), houses: Array.from({ length: STOREYS }, () => make(HOUSES, 'gd-house')), at: null };
      return made;
    });
    // All the grounds first: the houses of one set never lie under the ground of the other.
    stage.append(...sets.map((set) => set.ground), ...sets.flatMap((set) => set.houses));
    let [shown, spare] = sets as [Sheets & { at: Spot | null }, Sheets & { at: Spot | null }];
    let job = 0;
    let gone = false;
    const wanted = () => spotAt(way, Math.min(way.metres, m.p + AHEAD));
    const repaint = () => {
      if (job) return;
      const at = wanted();
      const steps = painting(spare, { mini, unit: streets.unit, way, hue, ribbon, look, font, heading: turn.t, at, ratio });
      const step = () => {
        if (gone) return;
        const until = performance.now() + 5;
        let done = false;
        do done = Boolean(steps.next().done);
        while (!done && performance.now() < until);
        if (!done) return void (job = window.setTimeout(step, 0));
        job = 0;
        spare.at = at;
        for (const canvas of [spare.ground, ...spare.houses]) canvas.style.visibility = '';
        for (const canvas of [shown.ground, ...shown.houses]) canvas.style.visibility = 'hidden';
        [shown, spare] = [spare, shown];
        box.setAttribute('data-in', '');
        wake();
      };
      job = window.setTimeout(step, 0);
    };

    const goalAt = way.to;
    let told = -1;
    let tens = 0;
    let flat = -1;
    const draw = () => {
      const spot = spotAt(way, m.p);
      const ballAt = { x: spot.x + off[0].p, y: spot.y + off[1].p };
      const away = Math.hypot(goalAt.x - ballAt.x, goalAt.y - ballAt.y);
      const left = way.metres - m.p;
      // The way of the camera: the shorter way round, never through the whole circle.
      const want = headingAt(way, m.p, 20);
      const near = turn.t + ((((want - turn.t) % 360) + 540) % 360) - 180;
      if (Math.abs(near - turn.t) > 0.4) turn.to(near);
      const sink = Math.min(left, away * 1.4) < LAST_M ? 1 : 0;
      if (low.t !== sink) low.to(sink), sink && feel('kres');
      const down = clamp(low.p, 0, 1.1);
      const eye: Eye = { x: size.w / 2, y: size.h * lerp(0.6, 0.63, down), tilt: lerp(TILT.far, TILT.near, down), heading: turn.p, scale: lerp(1, 1.16, down) };
      if (shown.at) {
        const lies = (reach: number): [number, number] => [(ballAt.x - shown.at!.x + reach) * PX, (ballAt.y - shown.at!.y + reach) * PX];
        shown.ground.style.transform = lay(eye, ...lies(GROUND));
        const [hx, hy] = lies(HOUSES);
        const rises = Math.max(0, 1 - down) * STOREY;
        shown.houses.forEach((house, i) => (house.style.transform = lay(eye, hx, hy, (i + 1) * rises)));
      }
      const plan = wanted();
      if (!shown.at || Math.hypot(plan.x - shown.at.x, plan.y - shown.at.y) > AGAIN) repaint();

      if (ball.current) ball.current.style.transform = `translate(${eye.x}px,${eye.y}px) scale(${lerp(1, 0.86, down)})`;
      if (spin.current) spin.current.style.transform = `rotate(${(Math.sin(m.p / 7) * 16).toFixed(1)}deg) translateY(${(-Math.abs(Math.sin(m.p / 7)) * 5).toFixed(1)}px)`;
      // The goal stands on the horizon from the first step, in its own direction, and comes closer.
      const reach = Math.min(1, 178 / Math.max(1, away));
      const seen = seenAt(eye, (goalAt.x - ballAt.x) * reach, (goalAt.y - ballAt.y) * reach);
      if (pin.current) {
        const y = seen ? Math.max(seen.y, eye.y - HORIZON + 26) : 0;
        const fall = drop.p < 1 ? (1 - drop.p) * -60 : 0;
        pin.current.style.transform = seen ? `translate(${clamp(seen.x, 44, size.w - 44)}px,${y + fall}px) scale(${lerp(seen.size * 0.92, 1.72, down * clamp(1 - away / LAST_M, 0, 1))})` : 'translate(-200px,0)';
        pin.current.style.zIndex = y > eye.y ? '4' : '2';
      }
      const whole = Math.round(m.p);
      if (whole !== told || sink !== flat) {
        flat = sink;
        // Denser and denser under the finger, the closer it is.
        const step = Math.floor(left / (sink ? 10 : 40));
        if (told >= 0 && step !== tens && !latest.current.still) feel(sink ? 'przeskok' : 'szept');
        tens = step;
        told = whole;
        latest.current.onMove(whole, sink === 1);
      }
    };
    draw();
    repaint();
    drop.to(1);
    const stop = onDraw(draw);
    return () => {
      gone = true;
      clearTimeout(job);
      stop();
      measure.disconnect();
      stage.replaceChildren();
    };
  }, [way, mini, streets, hue, ribbon, look]);
  useEffect(() => () => {
    const { m, turn, low, off, drop } = own.current!;
    [m, turn, low, ...off, drop].forEach((one) => one.stop());
  }, []);

  const drag = useDrag({
    axis: 'both', slop: 6, disabled: still,
    onStart: () => {
      const me = own.current!;
      me.speed = 0;
      me.held = me.m.p;
      me.m.set(me.m.p);
      feel('ugiecie');
      latest.current.onTouched();
      if (live !== null) latest.current.onLoose();
    },
    // Down pulls the street towards oneself. Metres on the ground right under the ball are as long as the way of the finger.
    onMove: ({ dy }) => own.current!.held !== null && own.current!.m.set(limit(own.current!.held + metresOf(dy))),
    onEnd: ({ vy }) => {
      const me = own.current!;
      me.held = null;
      me.speed = calm() ? 0 : clamp(metresOf(vy), -420, 420);
      if (!me.speed) return;
      onTick((dt) => {
        if (me.held !== null || Math.abs(me.speed) < 2) return false;
        const next = me.m.p + me.speed * dt;
        me.m.set(limit(next));
        me.speed *= Math.exp(-FRICTION * dt);
        if (next !== limit(next)) return feel('opor'), (me.speed = 0), false;
        return undefined;
      });
    },
  });
  return (
    <div ref={root} className="gd-scene" data-own-drag="" aria-hidden="true" style={{ ...drag.style, background: colours.land }} onPointerDown={(event) => { own.current!.speed = 0; drag.onPointerDown(event); }}>
      <div ref={world} className="gd-world" />
      <div className="gd-sky" />
      <span ref={pin} className="gd-goal">{goal}</span>
      <span ref={ball} className="gd-ball"><i className="gd-shade" /><i ref={spin}><Kulka size={62} /></i></span>
    </div>
  );
}

const metresOf = (px: number): number => px / (PX * Math.cos((TILT.far * Math.PI) / 180));
