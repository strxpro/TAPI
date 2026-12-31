/**
 * Eight steps to play with, one sentence each: everything the app can do. One pin and one coffee go through all of them.
 *
 * The way between two steps is one number (`pos`), and everything reads it: the shape of the next colour, the pin and the coffee on
 * their way, the layer in the pin at the top. A spring moves it after a tap, the thumb on the hill of „Dalej” moves it itself; either
 * can take over from the other at any moment. The pin always has exactly one owner: the scene in front, or the way between two.
 */
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FC, type PointerEvent as ReactPointerEvent } from 'react';
import { feel, Icon, IconButton, Nazwa, PIN, windowPath, Wycinek, zoom, type Box } from '../../../kit';
import { THINGS } from '../../../kit/samples';
import { swallowClick } from '../../../kit/swallow';
import { watchSize } from '../../../kit/okno/watch';
import { calm, clamp, lerp, onDraw, onTick, smooth, Speed, Spring, SPRINGS } from '../../../motion';
import { onBack } from '../../../feel/bridge';
import { useT } from '../../../i18n/core';
import { preloadMini } from '../../../map/minis';
import { barwa } from '../../../theme';
import { play } from './copy';
import { Discover } from './Discover';
import { Held, hillOf, Loan, stage, type Room, type Scene, type SceneProps, type Spot } from './held';
import { Ice } from './Ice';
import { Layers } from './Layers';
import { PinView } from './Pin';
import { hill, POURS, pulled, type Glass } from './pour';
import { Prize, prizeAt } from './Prize';
import { Seats, tableAt } from './Seats';
import { Shut, shellAt } from './Shut';
import { coffeeAt, Sum } from './Sum';
import { standAt, Tap } from './Tap';
import { stripes, Tecza } from './Tecza';
import { halfAt, Vote } from './Vote';
import './start.css';

type Step = 'seek' | 'ice' | 'tap' | 'prize' | 'sum' | 'vote' | 'seats' | 'shut';
interface Part {
  id: Step;
  hue: number;
  /** The colour that runs ahead of this one when it comes in. */
  rim: number;
  /** What stands on its stripe of the rainbow. */
  cut: (typeof THINGS)[keyof typeof THINGS];
  View: FC<SceneProps>;
  /** Where the pin waits for the finger, and where the coffee stands. */
  home(room: Room): Spot;
  cup(room: Room): Spot;
}
const seekHome = (room: Room): Spot => { const at = stage(room); return { x: room.w / 2, y: at.bottom - (at.low ? 22 : 34), s: 62 }; };
const Seek: FC<SceneProps> = (props) => <Discover {...props} home={seekHome(props.room)} />;
const PARTS: readonly Part[] = [
  { id: 'seek', hue: 355, rim: 92, cut: THINGS.lody, View: Seek, home: seekHome, cup: (room) => ({ x: room.w * 1.8, y: stage(room).middle, s: room.w * 0.6 }) },
  { id: 'ice', hue: 232, rim: 92, cut: THINGS.mariacki, View: Ice, home: (room) => { const at = stage(room); return { x: room.w * 0.58, y: at.top + at.height * 0.66, s: 74 }; }, cup: (room) => { const at = stage(room); return { x: room.w * 0.24, y: at.top + at.height * 0.6, s: at.low ? 96 : 128, turn: -8 }; } },
  { id: 'tap', hue: 37, rim: 355, cut: THINGS.kawa, View: Tap, home: (room) => { const at = stage(room); return { x: room.w * 0.36, y: at.bottom - (at.low ? 74 : 104), s: 62 }; }, cup: (room) => { const at = standAt(room); const s = Math.min(at.low ? 160 : 190, at.x - at.size / 2 - 26); return { x: s / 2 + 14, y: at.table - s * 0.2, s, turn: -5 }; } },
  { id: 'prize', hue: 325, rim: 92, cut: THINGS.tort, View: Prize, home: (room) => { const at = prizeAt(room); return { x: Math.max(at.left + 6, 31 + 14), y: at.seam, s: 62 }; }, cup: (room) => { const at = prizeAt(room); const high = at.seam - at.top; return { x: room.w / 2, y: at.top + high * (at.low ? 0.66 : 0.6), s: Math.min(at.w * 0.7, high * (at.low ? 0.8 : 0.95)), turn: 4 }; } },
  { id: 'sum', hue: 293, rim: 125, cut: THINGS.rower, View: Sum, home: (room) => { const at = stage(room); const x = 44 + (40 / 240) * (room.w - 88); return { x, y: at.bottom - (at.low ? 66 : 82), s: 66 }; }, cup: coffeeAt },
  { id: 'vote', hue: 37, rim: 92, cut: THINGS.burger, View: Vote, home: (room) => { const at = stage(room); return { x: room.w * 0.5, y: at.top + at.height * 0.71, s: 70 }; }, cup: (room) => halfAt(room, room.w / 4, 0.5) },
  { id: 'seats', hue: 125, rim: 355, cut: THINGS.ksiazki, View: Seats, home: (room) => { const at = tableAt(room); const a = Math.PI / 2 + Math.PI / 8; return { x: at.x + Math.cos(a) * at.ring, y: at.y + Math.sin(a) * at.ring, s: 58 }; }, cup: (room) => { const at = tableAt(room); return { x: at.x + at.r * 0.62, y: at.y - at.r * 0.66, s: at.r * 0.86, turn: 6 }; } },
  { id: 'shut', hue: 262, rim: 37, cut: THINGS.hortensje, View: Shut, home: (room) => { const at = shellAt(room); return { x: at.x, y: at.lid - at.travel, s: 62 }; }, cup: (room) => { const at = shellAt(room); return { x: at.x + at.size * 0.28, y: at.y + at.size * 0.03, s: at.size * 0.5, turn: 9 }; } },
];
const LAST = PARTS.length - 1;
const HUES = PARTS.map(({ hue }) => hue);
const CUP = 240;
const SLOP = 7;
/** One step into another: no overshoot, or the next but one would show. */
const POUR = { k: 62, c: 15.8 };
/** So near the end that nobody sees the rest. */
const THERE = 0.012;
/** From here on letting the hill go means going on. */
const ENOUGH = 0.34;
/** The pin with the layers: its width and the middle of it under the notch, px. */
const SIGN = { s: 38, y: 32 };
/** A tap on „Do miasta” holds by itself; a held finger takes the same time. */
const TAP_MS = 260;
const RINGS_S = 1.15;
const SHUT = 'inset(50%)';

export interface GuideProps {
  /** The thing on the door that was opened: the first scene begins with it. */
  thing?: Spot | null;
  /** The place the city opens from. */
  onEnd(from: Box): void;
  onLeave(from: Box): void;
  /** On the phone's "back" in the first scene, with the place of the thing in it. */
  onBackOut?: ((thing: Spot | null) => void) | undefined;
}

export function Guide({ thing, onEnd, onLeave, onBackOut }: GuideProps) {
  const t = useT(play);
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<Room>({ w: 0, h: 0, safe: 0 });
  /** Where one goes, who has the pin (`null`: the way itself), and which scenes stand on the glass. */
  const [at, setAt] = useState(0);
  const [own, setOwn] = useState<number | null>(0);
  const [mounted, setMounted] = useState<readonly number[]>([0]);
  const [done, setDone] = useState<ReadonlySet<number>>(() => new Set());
  const [reached, setReached] = useState(0);
  const [rainbow, setRainbow] = useState(false);
  const pin = useRef(new Held()).current;
  const cup = useRef(new Held()).current;
  const cupEl = useRef<HTMLDivElement>(null);
  const layers = useRef(new Map<number, HTMLElement>()).current;
  const rims = useRef(new Map<number, HTMLElement>()).current;
  const rings = useRef<HTMLCanvasElement>(null);
  const refs = useMemo(() => PARTS.map(() => ({ current: null as Scene | null })), []);
  /** Everything a frame needs, away from React. */
  const live = useRef({
    pos: new Spring(0, POUR), at: 0, own: 0 as number | null, mounted: [0] as readonly number[], room, reached: 0, dir: 1,
    /** The hill pulls the colour up: where the finger is, and how high the hill was. `null`: the step comes in its own way. */
    hill: null as { x: number; rest: number } | null,
    /** Out of a stripe of the rainbow straight to a step. */
    leap: null as { to: number; part: Spring; box: Box; pin: Required<Spot>; cup: Required<Spot> } | null,
    /** What the pin and the coffee still had to go when the way took them over. */
    slip: { pin: new Held(), cup: new Held() }, crest: false,
    ups: PARTS.map(() => new Spring(0, SPRINGS.gum)), press: new Spring(0, SPRINGS.gum), open: new Spring(0, SPRINGS.gum),
  }).current;
  live.room = room;
  const loans = useMemo(() => PARTS.map((_, i) => ({ pin: new Loan(pin, () => live.own === i), cup: new Loan(cup, () => live.own === i) })), []);
  const part = PARTS[at] ?? PARTS[0]!;
  const last = at === LAST;
  /** Only the first time: whoever comes back to this scene finds it standing. */
  const begun = useRef(thing ?? null);

  useEffect(() => (box.current ? watchSize(box.current, ({ w, h }) => {
    const css = getComputedStyle(document.documentElement);
    const [safe, foot] = ['--safe-top', '--safe-bottom'].map((name) => parseFloat(css.getPropertyValue(name)) || 0) as [number, number];
    setRoom((old) => (old.w === w && old.h === h && old.safe === safe && old.foot === foot ? old : { w, h, safe, foot }));
  }) : undefined), []);
  useEffect(() => preloadMini('pl-krakow'), []);

  /* ─── who stands on the glass ─── */
  const settle = (i: number) => {
    loans[i]!.pin.want = PARTS[i]!.home(live.room);
    loans[i]!.cup.want = PARTS[i]!.cup(live.room);
  };
  const stand = (next: readonly number[]) => {
    const all = [...new Set(next)].filter((i) => i >= 0 && i <= LAST).sort((a, b) => a - b);
    // A scene that comes in begins anew, and so does its wish.
    for (const i of all) if (!live.mounted.includes(i)) settle(i);
    if (all.join() === live.mounted.join()) return;
    live.mounted = all;
    setMounted(all);
  };
  /** Where the pin (the coffee) is on the way between the steps, by the same number as the colour. */
  const along = (which: 'pin' | 'cup'): Required<Spot> => {
    const arc = which === 'pin' ? 96 : 120;
    const { leap, pos } = live;
    const low = clamp(Math.floor(pos.p + 1e-4), 0, LAST - 1);
    const p = clamp(leap ? leap.part.p : pos.p - low, 0, 1);
    const [a, b] = leap ? [leap[which], loans[leap.to]![which].want] : [loans[low]![which].want, loans[low + 1]![which].want];
    const air = Math.sin(Math.PI * p);
    return { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p) - air * arc, s: lerp(a.s, b.s, p) * (1 + air * 0.14), turn: lerp(a.turn, b.turn, p) + air * (which === 'pin' ? 22 : 40) * (live.dir || 1) };
  };
  const slipFrom = () => {
    for (const [which, held] of [['pin', pin], ['cup', cup]] as const) {
      const to = along(which);
      const slip = live.slip[which];
      slip.put({ x: held.x.p - to.x, y: held.y.p - to.y, s: held.s.p - to.s, turn: held.turn.p - to.turn });
      for (const axis of [slip.x, slip.y, slip.s, slip.turn]) axis.tune(SPRINGS.soft).to(0);
    }
  };
  /** The way takes the pin from the scene: whatever that scene had still planned no longer reaches it. */
  const take = () => {
    if (live.own === null) return;
    const from = live.own;
    refs[from]!.current?.leave?.();
    live.own = null;
    pin.held = false;
    pin.press.to(1);
    setOwn(null);
    if (!live.pos.still || live.leap) return slipFrom();
    live.pos.set(from);
    slipFrom();
  };
  /** The scene in front takes the pin over just where it is. */
  const give = (i: number) => {
    if (live.own === i) return;
    live.own = i;
    pin.to(loans[i]!.pin.want);
    cup.to(loans[i]!.cup.want);
    setOwn(i);
  };
  const reach = (i: number) => { if (i > live.reached) setReached((live.reached = i)); };
  const arrive = (i: number) => {
    const came = live.own === null;
    live.pos.set(i);
    live.leap = null;
    live.hill = null;
    if (i) begun.current = null;
    give(i);
    if (came) {
      feel('klocek');
      pin.turn.kick(live.dir * 130);
      cup.turn.kick(live.dir * 90);
    }
    reach(i);
    stand([i]);
  };
  const go = (to: number, how?: { speed?: number; from?: Box }) => {
    const goal = clamp(to, 0, LAST);
    // Still on the way out of the rainbow: that step is reached at once, and from there it goes on.
    if (live.leap) arrive(live.leap.to);
    take();
    live.dir = goal < live.pos.p ? -1 : 1;
    live.at = goal;
    setAt(goal);
    if (how?.from && Math.abs(goal - live.pos.p) > 0.01) {
      const here = { pin: { x: pin.x.p, y: pin.y.p, s: pin.s.p, turn: pin.turn.p }, cup: { x: cup.x.p, y: cup.y.p, s: cup.s.p, turn: cup.turn.p } };
      stand([...live.mounted, goal]);
      live.leap = { to: goal, part: new Spring(0, SPRINGS.grow), box: how.from, ...here };
      live.slip.pin.put({ x: 0, y: 0, s: 0 });
      live.slip.cup.put({ x: 0, y: 0, s: 0 });
      return void live.leap.part.to(1);
    }
    const [low, high] = [Math.min(Math.floor(live.pos.p), goal), Math.max(Math.ceil(live.pos.p), goal)];
    stand(Array.from({ length: high - low + 1 }, (_, i) => low + i));
    live.pos.tune(POUR).to(goal, how?.speed);
  };

  /* ─── one frame ─── */
  useLayoutEffect(() => {
    // Before anything in the scenes: they read the pin that has been put here.
    const draw = () => {
      const { pos, leap, hill: held } = live;
      const { w, h, safe } = live.room;
      if (!w) return;
      if (leap && leap.part.p > 1 - THERE) return arrive(leap.to);
      const still = pos.still && !held;
      // With less motion it is there at once, without having moved.
      if ((!still || (live.own === null && !held)) && !pulling.current && !leap && (pos.t - pos.p) * live.dir < THERE) arrive(pos.t);
      const p = clamp(pos.p, 0, LAST);
      const low = Math.min(LAST, Math.floor(p + 1e-4));
      const f = p - low;
      if (live.own === null) {
        for (const [which, one] of [['pin', pin], ['cup', cup]] as const) {
          const [to, slip] = [along(which), live.slip[which]];
          one.put({ x: to.x + slip.x.p, y: to.y + slip.y.p, s: to.s + slip.s.p, turn: to.turn + slip.turn.p });
        }
        // The crest of the way: from here it goes down to the other side.
        const crest = leap ? leap.part.p > 0.5 : f > 0.5;
        if (crest !== live.crest) feel('przeskok');
        live.crest = crest;
      }
      const from = loans[Math.min(low, LAST)]!.pin.want;
      const glass: Glass = { w, h, sign: { x: w / 2, y: safe + SIGN.y }, pin: from, stand: standAt(live.room), seam: prizeAt(live.room).seam, table: tableAt(live.room), shell: shellAt(live.room).y };
      pin.glass = { left: 6, right: w - 6, top: safe + 6, bottom: h - hillOf(live.room).awake - 10 };
      const moving = leap !== null || f > 0.002;
      if (box.current) box.current.toggleAttribute('data-moving', moving);
      for (const [i, el] of layers) {
        let [seen, clip, rim] = [i === low, '', ''];
        if (leap) {
          seen = i === low || i === leap.to;
          if (i === leap.to) {
            const q = leap.part.p;
            const shape = (q: number) => `path('${windowPath({ x: 0, y: lerp(leap.box.y, 0, q), w, h: lerp(leap.box.h, h, q) }, 1, 34 * Math.sin(Math.PI * clamp(q, 0, 1)))}')`;
            clip = shape(q);
            rim = shape(Math.min(1, q + 0.05));
          }
        } else if (i === low + 1 && f > 0.002) {
          seen = true;
          const ahead = Math.min(0.9999, f + 0.085 * Math.sin(Math.PI * f));
          clip = `path('${held ? pulled(f, glass, held.rest, held.x) : POURS[low]!(f, glass)}')`;
          rim = `path('${held ? pulled(Math.min(0.9999, f + 0.03 * Math.sin(Math.PI * f)), glass, held.rest, held.x) : POURS[low]!(ahead, glass)}')`;
        }
        el.style.visibility = seen ? 'visible' : 'hidden';
        // Things in a scene show and hide themselves: only a closed window hides them all.
        el.style.clipPath = seen ? clip : SHUT;
        el.style.zIndex = leap && i === leap.to ? '1' : '';
        const edge = rims.get(i);
        if (edge) {
          edge.style.visibility = rim ? 'visible' : 'hidden';
          edge.style.clipPath = rim;
          edge.style.zIndex = leap && i === leap.to ? '1' : '';
        }
        const words = el.querySelector<HTMLElement>('.ws-words');
        // What comes in brings its words up with it, and pushes the old ones a little.
        if (words) words.style.transform = calm() ? '' : `translateY(${(i === low ? -26 * f : 74 * (1 - f) * (leap ? 1 - clamp(leap.part.p, 0, 1) : 1) * (f || leap ? 1 : 0)).toFixed(1)}px)`;
        drawHill(i, el);
      }
      const coffee = cupEl.current;
      if (coffee) {
        const s = Math.max(0, cup.s.p);
        coffee.style.visibility = s > 1 ? 'visible' : 'hidden';
        coffee.style.transform = `translate(${cup.x.p.toFixed(1)}px,${cup.y.p.toFixed(1)}px) translate(-50%,-50%) rotate(${cup.turn.p.toFixed(2)}deg) scale(${(s / CUP).toFixed(4)})`;
      }
    };
    draw();
    return onDraw(draw);
  }, []);

  /* ─── the hill of „Dalej” ─── */
  const peakOf = (i: number) => {
    const { h } = live.room;
    const { asleep, awake } = hillOf(live.room);
    const up = live.ups[i]!.p;
    return h + 12 - (up <= 1 ? up * (asleep + 12) : lerp(asleep, awake, up - 1) + 12) + (i === live.at ? live.press.p * 9 : 0);
  };
  const drawHill = (i: number, el: HTMLElement) => {
    const { w, h } = live.room;
    const [path, word] = [el.querySelector<SVGPathElement>('.ws-hill > svg path'), el.querySelector<HTMLElement>('.ws-hill-word')];
    if (!path || !word) return;
    const peak = peakOf(i);
    path.setAttribute('d', hill(w, h, peak, h + 8));
    const up = clamp(live.ups[i]!.p, 0, 2.2);
    word.style.transform = `translate(-50%,${(peak + 15).toFixed(1)}px) scale(${lerp(0.76, 1.06, clamp(up - 1, 0, 1.4)).toFixed(3)})`;
    word.style.opacity = clamp(up, 0, 1).toFixed(2);
  };
  // Asleep while there is something to play with, awake when it has been done.
  useEffect(() => PARTS.forEach((_, i) => {
    const to = !room.w || own === null || i !== at ? 0 : done.has(i) ? 2 : 1;
    if (live.ups[i]!.t === to) return;
    live.ups[i]!.tune(to ? SPRINGS.gum : SPRINGS.press).to(to);
  }), [own, at, done, room]);

  /* ─── the first picture, and a glass that has changed its size ─── */
  const first = useRef(true);
  useLayoutEffect(() => {
    if (!room.w) return;
    for (const i of live.mounted) settle(i);
    if (live.own === null) return;
    const { want } = loans[live.own]!.pin;
    if (first.current) {
      first.current = false;
      // It drops out of the pin at the top, never from under the button.
      pin.put({ x: room.w / 2, y: room.safe + SIGN.y, s: calm() ? want.s : 24 });
      cup.put(loans[live.own]!.cup.want);
    }
    pin.to(want);
    cup.to(loans[live.own]!.cup.want);
  }, [room]);
  /** The next scene waits behind this one with its pictures ready: it is there in the first frame of a pull. */
  useEffect(() => {
    if (own === null || own === LAST || !room.w) return;
    const timer = setTimeout(() => { if (live.own === own && live.pos.still) stand([own, own + 1]); }, 650);
    return () => clearTimeout(timer);
  }, [own, room]);
  /** Nobody touched it: the pin hops once, that is all the help there is. */
  useEffect(() => {
    if (calm() || !room.w || own === null) return;
    const timer = setTimeout(() => { if (!pin.held && !done.has(own)) { loans[own]!.pin.y.kick(-520); loans[own]!.pin.turn.kick(90); feel('ugiecie'); } }, 2600);
    return () => clearTimeout(timer);
  }, [own, room, done]);

  const finish = useCallback((step: number) => setDone((old) => (old.has(step) ? old : new Set(old).add(step))), []);
  const next = () => {
    feel('rosnie');
    live.press.kick(9);
    go(live.at + 1);
  };
  const back = () => {
    if (rainbow) return fold();
    if (live.at === 0) {
      if (!onBackOut || leaving.current) return;
      leaving.current = true;
      const wait = calm() ? 0 : refs[0]!.current?.rewind?.() ?? 0;
      return void setTimeout(() => {
        const [thingEl, frame] = [layers.get(0)?.querySelector('.ws-popped'), box.current?.getBoundingClientRect()];
        const rect = thingEl?.getBoundingClientRect();
        onBackOut(rect && frame ? { x: rect.left + rect.width / 2 - frame.left, y: rect.top + rect.height / 2 - frame.top, s: Math.max((thingEl as HTMLElement).offsetWidth, (thingEl as HTMLElement).offsetHeight) } : null);
      }, wait);
    }
    feel('cofnij');
    go(live.at - 1);
  };
  const leaving = useRef(false);
  const latest = useRef(back);
  latest.current = back;
  useEffect(() => onBack(() => latest.current()), []);

  /** The thumb on the hill: the colour behind it comes up under the finger, stops where the finger stops, and goes back down with it. */
  const pulling = useRef(false);
  const pull = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button || !event.isPrimary) return;
    const [x0, y0, id] = [event.clientX, event.clientY, event.pointerId];
    const { left } = box.current!.getBoundingClientRect();
    live.press.to(1);
    feel('ugiecie');
    if (live.at === LAST) hold(x0 - left, y0 - box.current!.getBoundingClientRect().top);
    const speed = new Speed();
    let base = 0;
    let far = false;
    const reachUp = () => live.hill!.rest + 30;
    const move = (now: PointerEvent) => {
      if (now.pointerId !== id || live.at === LAST && !pulling.current) return;
      const up = y0 - now.clientY;
      if (!pulling.current) {
        if (up < SLOP || calm()) return;
        if (live.leap) arrive(live.leap.to);
        if (!live.pos.still) arrive(live.at);
        base = live.at;
        live.dir = 1;
        live.hill = { x: x0 - left, rest: peakOf(base) };
        take();
        stand([...live.mounted, base + 1]);
        pulling.current = true;
      }
      speed.add(now.clientX, now.clientY, now.timeStamp);
      live.hill!.x = now.clientX - left;
      const p = clamp((up - SLOP) / reachUp(), 0, 0.995);
      live.pos.set(base + p);
      if (p > ENOUGH !== far) feel((far = p > ENOUGH) ? 'prog' : 'przeskok');
    };
    const end = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      live.press.to(0);
      if (!pulling.current) return;
      pulling.current = false;
      swallowClick();
      const v = clamp(-speed.read(now.timeStamp).vy / reachUp(), -6, 6);
      const p = live.pos.p - base;
      if (now.type === 'pointerup' && p + v * 0.22 > ENOUGH) return go(base + 1, { speed: Math.max(0, v) });
      feel('cofnij');
      live.dir = -1;
      live.pos.tune(POUR).to(base, Math.min(0, v));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  /* ─── the end: every colour of the way comes out from under the finger, and the city opens ─── */
  const ring = useRef({ p: 0, x: 0, y: 0, down: false, alone: false, over: false, beat: 0, stop: null as (() => void) | null }).current;
  useEffect(() => () => ring.stop?.(), []);
  const hold = (x: number, y: number, alone = false) => {
    if (ring.over) return;
    if (!ring.p) [ring.x, ring.y] = [x, y];
    ring.down = !alone;
    ring.alone = alone;
    const since = performance.now();
    if (!alone) {
      const up = (event: PointerEvent) => {
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        ring.down = false;
        // Less motion: there are no rings to wait for, so letting go opens the city.
        if (calm()) return event.type === 'pointerup' ? hold(x, y, true) : undefined;
        // The city is there already: the finger that has opened it does not press what stands under it now.
        if (ring.over) return swallowClick();
        // A tap does the same by itself.
        if (performance.now() - since < TAP_MS) ring.alone = true;
      };
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    }
    if (calm()) {
      if (!alone) return;
      ring.over = true;
      feel('swiat');
      onEnd({ x: x - 37, y: y - 38, w: 74, h: 74 * PIN });
      return;
    }
    if (ring.stop) return;
    const canvas = rings.current;
    const pen = canvas?.getContext('2d');
    if (!canvas || !pen) return;
    const { w, h } = live.room;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    canvas.style.visibility = 'visible';
    const colours = [...box.current!.querySelectorAll('.ws-layer-of')].map((one) => getComputedStyle(one).fill);
    const whole = Math.hypot(Math.max(ring.x, w - ring.x), Math.max(ring.y, h - ring.y)) * 1.5;
    ring.beat = 0;
    ring.stop = onTick((dt) => {
      const going = ring.down || ring.alone;
      ring.p = clamp(ring.p + (going ? dt / RINGS_S : -dt / 0.2), 0, 1);
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.clearRect(0, 0, w, h);
      colours.forEach((colour, i) => {
        const r = whole * (ring.p * 1.12 - i / PARTS.length);
        if (r <= 0) return;
        pen.beginPath();
        pen.arc(ring.x, ring.y, r, 0, Math.PI * 2);
        pen.fillStyle = colour;
        pen.fill();
      });
      const beat = Math.floor(ring.p * PARTS.length * 2);
      if (going && beat > ring.beat) feel('narasta');
      ring.beat = beat;
      if (ring.p >= 1) {
        ring.over = true;
        ring.stop = null;
        feel('pekniecie');
        onEnd({ x: ring.x - 30, y: ring.y - 30 * PIN, w: 60, h: 60 * PIN });
        return false;
      }
      if (ring.p > 0 || going) return true;
      ring.stop = null;
      canvas.style.visibility = 'hidden';
      return false;
    });
  };

  /* ─── the pin at the top, and the rainbow in it ─── */
  const known = reached + 1;
  const top = room.safe + 62;
  const fold = () => { feel('cofnij'); live.open.tune(SPRINGS.shrink).to(0); if (calm()) setRainbow(false); };
  const unfold = () => { feel('rosnie'); setRainbow(true); live.open.tune(SPRINGS.gum).to(1); };
  useEffect(() => (rainbow ? onDraw(() => { if (live.open.t === 0 && live.open.p < 0.015) { live.open.set(0); setRainbow(false); } }) : undefined), [rainbow]);
  const stretch = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button || !event.isPrimary) return;
    const [y0, id, begin] = [event.clientY, event.pointerId, live.open.p];
    const all = stripes(PARTS.length, known, top, room.h).at(-1)!;
    const tall = all.y + all.h - top;
    const speed = new Speed();
    let [moved, tooth] = [false, 0];
    feel('dotyk');
    const move = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      const down = now.clientY - y0;
      if (!moved && Math.abs(down) < SLOP) return;
      if (!moved) { moved = true; setRainbow(true); }
      speed.add(now.clientX, now.clientY, now.timeStamp);
      const raw = begin + down / tall;
      live.open.set(raw > 1 ? 1 + (raw - 1) * 0.25 : Math.max(0, raw));
      const now8 = Math.floor(clamp(raw, 0, 0.99) * PARTS.length);
      if (now8 !== tooth) feel('przeskok');
      tooth = now8;
    };
    const end = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (!moved) return;
      swallowClick();
      const v = speed.read(now.timeStamp).vy / tall;
      if (live.open.p + v * 0.18 > 0.3) { feel('zatrzask'); live.open.tune(SPRINGS.gum).to(1, v); } else fold();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  const pick = (i: number, from: Box) => {
    live.open.set(0);
    setRainbow(false);
    if (i === live.at) return void feel('cofnij');
    feel('rosnie');
    go(i, { from });
  };

  /** The whole screen is the toy: the finger may start anywhere, the pin comes to it. */
  const down = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button || !event.isPrimary || (event.target instanceof Element && event.target.closest('[data-chrome]'))) return;
    // Caught on the way: the step one goes to takes the pin at once, and the colour comes the rest of the way by itself.
    if (live.own === null) give(live.at);
    const mine = live.own!;
    const scene = refs[mine]!;
    const [x0, y0] = [event.clientX, event.clientY];
    const { left, top } = event.currentTarget.getBoundingClientRect();
    const speed = new Speed();
    const id = event.pointerId;
    let moved = false;
    const at = pin.seen;
    const grab = { x: at.x - (x0 - left), y: at.y - (y0 - top) };
    // Taken by its side it does not jump under the finger; taken from afar it comes.
    if (Math.hypot(grab.x, grab.y) > 70) grab.x = grab.y = 0;
    pin.held = true;
    pin.press.to(1.16);
    feel('dotyk');
    const move = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      if (live.own !== mine) return stop();
      if (!moved && Math.hypot(now.clientX - x0, now.clientY - y0) < SLOP) return;
      moved = true;
      speed.add(now.clientX, now.clientY, now.timeStamp);
      scene.current?.hold(now.clientX - left + grab.x, now.clientY - top + grab.y);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    const up = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      stop();
      if (live.own !== mine) return;
      pin.held = false;
      pin.press.to(1);
      if (!moved && now.type === 'pointerup') return scene.current?.show();
      const { vx, vy } = speed.read(now.timeStamp);
      scene.current?.free(vx, vy);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const spot = stage(room);
  const step = t('scene', { at: at + 1, of: PARTS.length });
  return (
    <div ref={box} className="ws-guide" role="dialog" aria-label={t(`${part.id}Say`)} data-step={part.id} data-own={own ?? undefined} onPointerDown={down}>
      {room.w ? mounted.map((i) => {
        const { View, id, hue, rim } = PARTS[i]!;
        const after = i === LAST ? 92 : PARTS[i + 1]!.hue;
        return (
          <Fragment key={i}>
            <i ref={(el) => { if (el) rims.set(i, el); else rims.delete(i); }} className="ws-rim" {...barwa(rim)} />
            <div ref={(el) => { if (el) layers.set(i, el); else layers.delete(i); }} className="ws-layer ws-scene" style={i === at || i === own ? undefined : { clipPath: SHUT }}>
              <div className="ws-paint" {...barwa(hue)} data-scene={id} inert={i !== at}>
                <View room={room} pin={loans[i]!.pin} cup={loans[i]!.cup} on={i === own} onDone={() => finish(i)} ref={refs[i]!} thing={i ? null : begun.current} />
                <div className="ws-words" style={{ top: spot.words.top, height: spot.words.height }}><Nazwa as="h1" lines={3} max={(spot.low ? 36 : 48) / zoom()} width={room.w - 40} height={spot.words.height}>{t(`${id}Say`)}</Nazwa></div>
                <div className="ws-hill" {...barwa(after)} aria-hidden="true"><svg width={room.w} height={room.h}><path /></svg><b className="ws-hill-word">{t(i === LAST ? 'last' : 'next')}<Icon name="arrow" size={24} weight={3} /></b></div>
              </div>
            </div>
          </Fragment>
        );
      }) : null}
      <div ref={cupEl} className="ws-cup" aria-hidden="true"><Wycinek cut={THINGS.kawa} size={CUP} /></div>
      {room.w ? <PinView held={pin} label={t(`${part.id}Do`)} onPlay={() => { if (live.own !== null) refs[live.own]!.current?.show(); }} /> : null}
      {rainbow ? <Tecza all={PARTS.map(({ id, hue, cut }) => ({ id, hue, cut, word: t(`${id}Name`) }))} known={known} at={at} room={room} top={top} open={live.open} sign={{ x: room.w / 2, y: room.safe + SIGN.y, s: SIGN.s }} onPick={pick} onClose={fold} /> : null}
      <button type="button" className="ws-next" data-chrome="" data-ready={done.has(at) || undefined} style={{ height: hillOf(room).awake + 6 }} aria-label={t(last ? 'last' : 'next')}
        onPointerDown={pull} onClick={(event) => { if (live.at !== LAST) next(); else if (event.detail === 0) hold(room.w / 2, room.h - 60, true); }} />
      <div className="ws-chrome" {...barwa(part.hue)} data-chrome="">
        {at || onBackOut ? <IconButton icon="back" label={t('back')} look="soft" onPress={back} /> : <span />}
        <button type="button" className="ws-sign" aria-label={`${step}. ${t('rainbow')}`} aria-expanded={rainbow} onPointerDown={stretch} onClick={() => (rainbow ? fold() : unfold())}>
          <Layers hues={HUES} level={() => Math.max(live.reached, live.leap ? 0 : live.pos.p) + 1} size={SIGN.s} />
        </button>
        <button type="button" className="ws-skip" onClick={() => { feel('dotyk'); onLeave({ ...pin.box }); }}>{t('skip')}</button>
      </div>
      <canvas ref={rings} className="ws-rings" aria-hidden="true" />
      <p className="k-sr" role="status">{step}: {t(`${part.id}Say`)}</p>
    </div>
  );
}
