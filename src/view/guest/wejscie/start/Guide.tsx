/** Four scenes to play with, one sentence each. One pin goes through all of them and opens every next one. */
import { useCallback, useEffect, useMemo, useRef, useState, type FC, type PointerEvent as ReactPointerEvent } from 'react';
import { Button, feel, Nazwa, PIN, pinPath, PinShape, zoom, type Box } from '../../../kit';
import { watchSize } from '../../../kit/okno/watch';
import { calm, onDraw, Speed } from '../../../motion';
import { onBack } from '../../../feel/bridge';
import { useT } from '../../../i18n/core';
import { preloadMini } from '../../../map/minis';
import { barwa } from '../../../theme';
import { play } from './copy';
import { Held, stage, type Scene, type SceneProps, type Spot } from './held';
import { Ice } from './Ice';
import { Opening } from './Opening';
import { Sum } from './Sum';
import { Tap } from './Tap';
import { Vote } from './Vote';
import './start.css';

type Room = SceneProps['room'];
interface Part { say: 'tapSay' | 'iceSay' | 'sumSay' | 'voteSay'; act: 'tapDo' | 'iceDo' | 'sumDo' | 'voteDo'; hue: number; View: FC<SceneProps>; home(room: Room): Spot }
const PARTS: readonly Part[] = [
  { say: 'tapSay', act: 'tapDo', hue: 37, View: Tap, home: (room) => { const at = stage(room); return { x: room.w * 0.36, y: at.bottom - (at.low ? 74 : 104), s: 62 }; } },
  { say: 'iceSay', act: 'iceDo', hue: 232, View: Ice, home: (room) => { const at = stage(room); return { x: room.w * 0.5, y: at.top + at.height * 0.62, s: 74 }; } },
  { say: 'sumSay', act: 'sumDo', hue: 293, View: Sum, home: (room) => { const at = stage(room); const x = 44 + (40 / 240) * (room.w - 88); return { x, y: at.bottom - (at.low ? 66 : 82), s: 66 }; } },
  { say: 'voteSay', act: 'voteDo', hue: 150, View: Vote, home: (room) => { const at = stage(room); return { x: room.w * 0.5, y: at.top + at.height * 0.62, s: 70 }; } },
];
const SLOP = 7;

export interface GuideProps {
  /** Where to begin: the last scene when somebody comes back from the doors. */
  at?: number;
  /** The pin, for the next screen to grow from. */
  onEnd(from: Box | null): void;
  onLeave(from: Box | null): void;
  /** On the phone's "back" in the first scene. */
  onBackOut?: (() => void) | undefined;
}

export function Guide({ at: begin = 0, onEnd, onLeave, onBackOut }: GuideProps) {
  const t = useT(play);
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<Room>({ w: 0, h: 0 });
  const [{ at, under, from }, go] = useState<{ at: number; under: number | null; from: Box | null }>({ at: begin, under: null, from: null });
  const [done, setDone] = useState<ReadonlySet<number>>(() => new Set());
  const pin = useRef(new Held()).current;
  const pinEl = useRef<HTMLButtonElement>(null);
  const scene = useRef<Scene | null>(null);
  const refs = useMemo(() => PARTS.map(() => ({ current: null as Scene | null })), []);
  scene.current = refs[at]?.current ?? null;
  const part = PARTS[at] ?? PARTS[0]!;

  useEffect(() => (box.current ? watchSize(box.current, ({ w, h }) => setRoom((old) => (old.w === w && old.h === h ? old : { w, h }))) : undefined), []);
  useEffect(() => preloadMini('pl-krakow'), []);
  const first = useRef(true);
  useEffect(() => {
    if (!room.w) return;
    const home = part.home(room);
    if (first.current) {
      first.current = false;
      pin.put({ ...home, y: room.h + 120 });
      pin.to(home);
    } else pin.to(home);
  }, [room, at]);
  useEffect(() => {
    const draw = () => {
      const el = pinEl.current;
      if (!el) return;
      const w = pin.s.p;
      el.style.transform = `translate(${(pin.x.p - w / 2).toFixed(1)}px,${(pin.y.p - (w * PIN) / 2).toFixed(1)}px) rotate(${pin.turn.p.toFixed(2)}deg) scale(${(w / 100).toFixed(4)})`;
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

  const finish = useCallback((scene: number) => setDone((old) => new Set(old).add(scene)), []);
  const next = () => {
    feel('przeskok');
    if (at === PARTS.length - 1) return onEnd({ ...pin.box });
    const to = PARTS[at + 1]!;
    go({ at: at + 1, under: at, from: { ...pin.box } });
    // It jumps out of the window it has just become.
    pin.to(to.home(room));
    pin.s.set(20).to(to.home(room).s);
    pin.y.kick(-900);
  };
  const latest = useRef({ next, at });
  latest.current = { next, at };
  useEffect(() => onBack(() => {
    const now = latest.current.at;
    if (now === 0) return onBackOut?.();
    feel('cofnij');
    go({ at: now - 1, under: null, from: null });
  }), [onBackOut]);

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
    pin.held = true;
    pin.s.to(part.home(room).s * 1.16);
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
      pin.s.to(part.home(room).s);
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
    <div ref={box} className="ws-guide" role="dialog" aria-label={t(part.say)} onPointerDown={down}>
      {room.w ? shown.map((i) => {
        const { View, say, hue } = PARTS[i]!;
        return (
          <Opening key={i} from={i === at ? from : null} onOpen={i === at ? () => go((old) => (old.under === null ? old : { ...old, under: null })) : undefined} className="ws-scene">
            <div className="ws-paint" {...barwa(hue)} data-scene={i} inert={i !== at}>
              <View room={room} pin={pin} on={i === at} onDone={() => finish(i)} ref={refs[i]!} />
              <div className="ws-words" style={{ top: spot.words.top, height: spot.words.height }}><Nazwa as="h1" lines={spot.low ? 3 : 4} max={(spot.low ? 38 : 50) / zoom()} width={room.w - 40} height={spot.words.height}>{t(say)}</Nazwa></div>
            </div>
          </Opening>
        );
      }) : null}
      <button ref={pinEl} type="button" className="ws-pin" {...barwa(92)} aria-label={t(part.act)} onClick={(event) => { if (event.detail === 0) scene.current?.show(); }}>
        <svg viewBox={`0 0 100 ${100 * PIN}`} aria-hidden="true"><path d={pinPath(100)} /><path className="ws-pin-t" d={T} /></svg>
      </button>
      <div className="ws-chrome" {...barwa(part.hue)} data-chrome="">
        <div className="ws-dots" role="img" aria-label={t('scene', { at: at + 1, of: PARTS.length })}>{PARTS.map(({ say }, i) => <i key={say} data-on={i <= at || undefined}><PinShape size={i === at ? 20 : 14} /></i>)}</div>
        <button type="button" className="ws-skip" onClick={() => { feel('dotyk'); onLeave({ ...pin.box }); }}>{t('skip')}</button>
      </div>
      <div className="ws-foot" {...barwa(part.hue)} data-chrome="" data-ready={done.has(at) || undefined}><Button arrow onPress={next}>{t('next')}</Button></div>
    </div>
  );
}
/** The "t" of the sign, inside the pin. */
const T = 'M31 44V37C31 35.6 32 34.6 33.4 34.6H39.2C40.4 34.6 41.2 33.8 41.2 32.6V20.6C41.2 19.2 42.2 18.2 43.6 18.2H53.2C54.6 18.2 55.6 19.2 55.6 20.6V32.6C55.6 33.8 56.4 34.6 57.6 34.6H66.6C68 34.6 69 35.6 69 37V44C69 45.4 68 46.4 66.6 46.4H57.6C56.4 46.4 55.6 47.2 55.6 48.4V58.4C55.6 62.8 57.8 64.8 62 64.8C64 64.8 65.4 64.4 66.8 63.8C68.2 63.2 69.4 64 69.4 65.4V73.4C69.4 74.6 68.8 75.4 67.6 75.9C65 77 62.2 77.6 58.6 77.6C47.6 77.6 41.2 71.4 41.2 60.2V48.4C41.2 47.2 40.4 46.4 39.2 46.4H33.4C32 46.4 31 45.4 31 44Z';
