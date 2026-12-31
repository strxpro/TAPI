/** Eight steps to play with, one sentence each: everything the app can do. One pin and one coffee go through all of them. */
import { useCallback, useEffect, useMemo, useRef, useState, type FC, type PointerEvent as ReactPointerEvent } from 'react';
import { Button, feel, IconButton, Nazwa, PinShape, Wycinek, zoom, type Box } from '../../../kit';
import { THINGS } from '../../../kit/samples';
import { watchSize } from '../../../kit/okno/watch';
import { calm, onDraw, Speed } from '../../../motion';
import { onBack } from '../../../feel/bridge';
import { useT } from '../../../i18n/core';
import { preloadMini } from '../../../map/minis';
import { barwa } from '../../../theme';
import { play } from './copy';
import { Discover } from './Discover';
import { Held, stage, type Room, type Scene, type SceneProps, type Spot } from './held';
import { Ice } from './Ice';
import { Opening } from './Opening';
import { PinView } from './Pin';
import { Prize, prizeAt } from './Prize';
import { Seats, tableAt } from './Seats';
import { Shut, shellAt } from './Shut';
import { coffeeAt, Sum } from './Sum';
import { standAt, Tap } from './Tap';
import { halfAt, Vote } from './Vote';
import './start.css';

type Step = 'seek' | 'ice' | 'tap' | 'prize' | 'sum' | 'vote' | 'seats' | 'shut';
interface Part {
  id: Step;
  hue: number;
  View: FC<SceneProps>;
  /** Where the pin waits for the finger, and where the coffee stands. */
  home(room: Room): Spot;
  cup(room: Room): Spot;
}
const seekHome = (room: Room): Spot => { const at = stage(room); return { x: room.w / 2, y: at.bottom - (at.low ? 22 : 34), s: 62 }; };
const Seek: FC<SceneProps> = (props) => <Discover {...props} home={seekHome(props.room)} />;
const PARTS: readonly Part[] = [
  { id: 'seek', hue: 355, View: Seek, home: seekHome, cup: (room) => ({ x: room.w * 1.8, y: stage(room).middle, s: room.w * 0.6 }) },
  { id: 'ice', hue: 232, View: Ice, home: (room) => { const at = stage(room); return { x: room.w * 0.58, y: at.top + at.height * 0.66, s: 74 }; }, cup: (room) => { const at = stage(room); return { x: room.w * 0.24, y: at.top + at.height * 0.6, s: at.low ? 96 : 128, turn: -8 }; } },
  { id: 'tap', hue: 37, View: Tap, home: (room) => { const at = stage(room); return { x: room.w * 0.36, y: at.bottom - (at.low ? 74 : 104), s: 62 }; }, cup: (room) => { const at = standAt(room); const s = Math.min(at.low ? 160 : 190, at.x - at.size / 2 - 26); return { x: s / 2 + 14, y: at.table - s * 0.2, s, turn: -5 }; } },
  { id: 'prize', hue: 325, View: Prize, home: (room) => { const at = prizeAt(room); return { x: Math.max(at.left + 6, 31 + 14), y: at.seam, s: 62 }; }, cup: (room) => { const at = prizeAt(room); const high = at.seam - at.top; return { x: room.w / 2, y: at.top + high * (at.low ? 0.66 : 0.6), s: Math.min(at.w * 0.7, high * (at.low ? 0.8 : 0.95)), turn: 4 }; } },
  { id: 'sum', hue: 293, View: Sum, home: (room) => { const at = stage(room); const x = 44 + (40 / 240) * (room.w - 88); return { x, y: at.bottom - (at.low ? 66 : 82), s: 66 }; }, cup: coffeeAt },
  { id: 'vote', hue: 37, View: Vote, home: (room) => { const at = stage(room); return { x: room.w * 0.5, y: at.top + at.height * 0.71, s: 70 }; }, cup: (room) => halfAt(room, room.w / 4, 0.5) },
  { id: 'seats', hue: 125, View: Seats, home: (room) => { const at = tableAt(room); const a = Math.PI / 2 + Math.PI / 8; return { x: at.x + Math.cos(a) * at.ring, y: at.y + Math.sin(a) * at.ring, s: 58 }; }, cup: (room) => { const at = tableAt(room); return { x: at.x + at.r * 0.62, y: at.y - at.r * 0.66, s: at.r * 0.86, turn: 6 }; } },
  { id: 'shut', hue: 262, View: Shut, home: (room) => { const at = shellAt(room); return { x: at.x, y: at.lid - at.travel, s: 62 }; }, cup: (room) => { const at = shellAt(room); return { x: at.x + at.size * 0.28, y: at.y + at.size * 0.03, s: at.size * 0.5, turn: 9 }; } },
];
const CUP = 240;
const SLOP = 7;

export interface GuideProps {
  /** The thing on the door that was opened: the first scene begins with it. */
  thing?: Spot | null;
  /** The pin, for the next screen to grow from. */
  onEnd(from: Box): void;
  onLeave(from: Box): void;
  /** On the phone's "back" in the first scene, with the place of the thing in it. */
  onBackOut?: ((thing: Spot | null) => void) | undefined;
}

export function Guide({ thing, onEnd, onLeave, onBackOut }: GuideProps) {
  const t = useT(play);
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<Room>({ w: 0, h: 0, safe: 0 });
  const [{ at, under, from }, go] = useState<{ at: number; under: number | null; from: Box | null }>({ at: 0, under: null, from: null });
  const [done, setDone] = useState<ReadonlySet<number>>(() => new Set());
  const pin = useRef(new Held()).current;
  const cup = useRef(new Held()).current;
  const cupEl = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const refs = useMemo(() => PARTS.map(() => ({ current: null as Scene | null })), []);
  scene.current = refs[at]?.current ?? null;
  const part = PARTS[at] ?? PARTS[0]!;
  const last = at === PARTS.length - 1;
  /** Only the first time: whoever comes back to this scene finds it standing. */
  const [begun] = useState(thing ?? null);

  useEffect(() => (box.current ? watchSize(box.current, ({ w, h }) => {
    const safe = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top')) || 0;
    setRoom((old) => (old.w === w && old.h === h && old.safe === safe ? old : { w, h, safe }));
  }) : undefined), []);
  useEffect(() => preloadMini('pl-krakow'), []);
  const first = useRef(true);
  useEffect(() => {
    if (!room.w) return;
    const home = part.home(room);
    if (first.current) {
      first.current = false;
      pin.put({ ...home, y: room.h + 120 });
      cup.put(part.cup(room));
    }
    pin.to(home);
    cup.to(part.cup(room));
  }, [room, at]);
  useEffect(() => {
    const draw = () => {
      const el = cupEl.current;
      if (!el) return;
      const w = Math.max(0, cup.s.p);
      el.style.visibility = w > 1 ? 'visible' : 'hidden';
      el.style.transform = `translate(${cup.x.p.toFixed(1)}px,${cup.y.p.toFixed(1)}px) translate(-50%,-50%) rotate(${cup.turn.p.toFixed(2)}deg) scale(${(w / CUP).toFixed(4)})`;
    };
    draw();
    return onDraw(draw);
  }, []);

  /** Nobody touched it: the pin hops once, that is all the help there is. */
  useEffect(() => {
    if (calm() || !room.w) return;
    const timer = setTimeout(() => { if (!pin.held && !done.has(at)) { pin.y.kick(-520); pin.turn.kick(90); feel('ugiecie'); } }, 2600);
    return () => clearTimeout(timer);
  }, [at, room, done]);

  const finish = useCallback((step: number) => setDone((old) => new Set(old).add(step)), []);
  const next = () => {
    feel(last ? 'swiat' : 'przeskok');
    if (last) return onEnd({ ...pin.box });
    const to = PARTS[at + 1]!;
    go({ at: at + 1, under: at, from: { ...pin.box } });
    // It jumps out of the window it has just become.
    pin.to(to.home(room));
    pin.s.set(20).to(to.home(room).s);
    pin.y.kick(-900);
    // And the coffee flies over in an arc.
    cup.y.kick(-700);
    cup.turn.kick(320);
  };
  const back = () => {
    if (at === 0) {
      if (!onBackOut || leaving.current) return;
      leaving.current = true;
      const wait = calm() ? 0 : scene.current?.rewind?.() ?? 0;
      return void setTimeout(() => {
        const [thingEl, frame] = [box.current?.querySelector('.ws-popped'), box.current?.getBoundingClientRect()];
        const rect = thingEl?.getBoundingClientRect();
        onBackOut(rect && frame ? { x: rect.left + rect.width / 2 - frame.left, y: rect.top + rect.height / 2 - frame.top, s: Math.max((thingEl as HTMLElement).offsetWidth, (thingEl as HTMLElement).offsetHeight) } : null);
      }, wait);
    }
    feel('cofnij');
    go({ at: at - 1, under: null, from: null });
  };
  const leaving = useRef(false);
  const latest = useRef(back);
  latest.current = back;
  useEffect(() => onBack(() => latest.current()), []);

  /** The whole screen is the toy: the finger may start anywhere, the pin comes to it. */
  const down = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button || !event.isPrimary || (event.target instanceof Element && event.target.closest('[data-chrome]'))) return;
    const [x0, y0] = [event.clientX, event.clientY];
    const { left, top } = event.currentTarget.getBoundingClientRect();
    const speed = new Speed();
    const id = event.pointerId;
    let moved = false;
    const grab = { x: pin.x.p - (x0 - left), y: pin.y.p - (y0 - top) };
    // Taken by its side it does not jump under the finger; taken from afar it comes.
    if (Math.hypot(grab.x, grab.y) > 70) grab.x = grab.y = 0;
    const size = pin.s.t;
    pin.held = true;
    pin.s.to(size * 1.16);
    feel('dotyk');
    const move = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      if (!moved && Math.hypot(now.clientX - x0, now.clientY - y0) < SLOP) return;
      moved = true;
      speed.add(now.clientX, now.clientY, now.timeStamp);
      scene.current?.hold(now.clientX - left + grab.x, now.clientY - top + grab.y);
    };
    const up = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      pin.held = false;
      pin.s.to(size);
      if (!moved && now.type === 'pointerup') return scene.current?.show();
      const { vx, vy } = speed.read(now.timeStamp);
      scene.current?.free(vx, vy);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const spot = stage(room);
  const shown = [...(under !== null ? [under] : []), at];
  return (
    <div ref={box} className="ws-guide" role="dialog" aria-label={t(`${part.id}Say`)} onPointerDown={down}>
      {room.w ? shown.map((i) => {
        const { View, id, hue } = PARTS[i]!;
        return (
          <Opening key={i} from={i === at ? from : null} onOpen={i === at ? () => go((old) => (old.under === null ? old : { ...old, under: null })) : undefined} className="ws-scene">
            <div className="ws-paint" {...barwa(hue)} data-scene={id} inert={i !== at}>
              <View room={room} pin={pin} cup={cup} on={i === at} onDone={() => finish(i)} ref={refs[i]!} thing={i ? null : begun} />
              <div className="ws-words" style={{ top: spot.words.top, height: spot.words.height }}><Nazwa as="h1" lines={3} max={(spot.low ? 36 : 48) / zoom()} width={room.w - 40} height={spot.words.height}>{t(`${id}Say`)}</Nazwa></div>
            </div>
          </Opening>
        );
      }) : null}
      <div ref={cupEl} className="ws-cup" aria-hidden="true"><Wycinek cut={THINGS.kawa} size={CUP} /></div>
      <PinView held={pin} label={t(`${part.id}Do`)} onPlay={() => scene.current?.show()} />
      <div className="ws-chrome" {...barwa(part.hue)} data-chrome="">
        {at || onBackOut ? <IconButton icon="back" label={t('back')} look="soft" onPress={back} /> : null}
        <div className="ws-dots" role="img" aria-label={t('scene', { at: at + 1, of: PARTS.length })}>{PARTS.map(({ id }, i) => <i key={id} data-on={i <= at || undefined}><PinShape size={i === at ? 20 : 12} /></i>)}</div>
        <button type="button" className="ws-skip" onClick={() => { feel('dotyk'); onLeave({ ...pin.box }); }}>{t('skip')}</button>
      </div>
      <div className="ws-foot" {...barwa(part.hue)} data-chrome="" data-ready={done.has(at) || undefined}><Button arrow onPress={next}>{t(last ? 'last' : 'next')}</Button></div>
    </div>
  );
}
