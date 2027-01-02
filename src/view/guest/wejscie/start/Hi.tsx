/**
 * „Siemka!”: the first word TAPI says to anybody. The pin falls down as the dot over the „i”, and under it stand the doors, bands of
 * rubber: the one under the finger takes room from the others and then the whole screen. Nobody has to have an account to go on.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { feel, Nazwa, Wycinek, zoom } from '../../../kit';
import { THINGS } from '../../../kit/samples';
import { fitName, whenLetters, widthOf } from '../../../kit/okno/measure';
import { watchSize } from '../../../kit/okno/watch';
import { calm, clamp, onDraw, Spring, SPRINGS } from '../../../motion';
import { useT } from '../../../i18n/core';
import { barwa } from '../../../theme';
import { play } from './copy';
import { Held } from './held';
import { PinView } from './Pin';

export type Door = 'start' | 'have' | 'biz' | 'city';
export const DOOR_HUE: Record<Door, number> = { start: 355, have: 232, biz: 92, city: 232 };
interface Row { door: Door; share: number; cut: (typeof THINGS)[keyof typeof THINGS]; size: number; x: number; turn: number }
const GUEST: readonly Row[] = [
  { door: 'start', share: 1.24, cut: THINGS.lody, size: 0.96, x: 0.86, turn: 9 },
  { door: 'have', share: 0.86, cut: THINGS.kawa, size: 0.9, x: 0.85, turn: -5 },
  { door: 'biz', share: 0.82, cut: THINGS.latarnia, size: 0.84, x: 0.84, turn: 6 },
];
/** While nobody can add a venue there is no door to it, as in „Profil”. */
const CLOSED = GUEST.filter(({ door }) => door !== 'biz');
const KNOWN: readonly Row[] = [
  { door: 'start', share: 1.3, cut: THINGS.lody, size: 0.94, x: 0.86, turn: 9 },
  { door: 'city', share: 1, cut: THINGS.rower, size: 0.76, x: 0.8, turn: -4 },
];
/** Air between a thing and the edge of the glass, and between the words and the thing. */
const AIR = 10;
const APART = 14;
/** The words begin here, px. */
const LEFT = 20;
/** Where a thing stands on its door: its middle and half of its width, turned as it is, px. */
function spotOf({ cut, size, x, turn }: Row, wide: number, height: number): { at: number; half: number } {
  const [a, ratio, long] = [(Math.abs(turn) * Math.PI) / 180, cut.width / cut.height, height * size];
  const [w, h] = ratio >= 1 ? [long, long / ratio] : [long * ratio, long];
  const half = (w * Math.cos(a) + h * Math.sin(a)) / 2;
  return { at: Math.min(x * wide, wide - half - AIR), half };
}
/** The greeting takes this many shares. */
const WORD_SHARE = 2.5;
const GIVE = 26;
const NEAR = 120;
/** The dot of the letter, in parts of its size: how high over the line its middle is, and how big our pin stands there. */
const DOT = { up: 0.72, size: 0.33 };

/** The middle of a letter at rest, wherever its spring has it now. */
function placeOf(sign: HTMLElement): { x: number; y: number } {
  const line = sign.offsetParent as HTMLElement | null;
  const word = line?.offsetParent as HTMLElement | null;
  return { x: sign.offsetLeft + sign.offsetWidth / 2 + (line?.offsetLeft ?? 0) + (word?.offsetLeft ?? 0), y: sign.offsetTop + sign.offsetHeight / 2 + (line?.offsetTop ?? 0) + (word?.offsetTop ?? 0) };
}

export interface HiProps {
  /** Somebody we know already. */
  name: string | null;
  /** Venues are taken in now. */
  venues: boolean;
  open: Door | null;
  onPick(door: Door): void;
  /** Back from the guide: everything stands where it stood. */
  still?: boolean;
  onSkip(): void;
}

export function Hi({ name, venues, open, onPick, onSkip, still = false }: HiProps) {
  const t = useT(play);
  const doors = name !== null ? KNOWN : venues ? GUEST : CLOSED;
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  const [letters, setLetters] = useState(false);
  const [held, setHeld] = useState<number | null>(null);
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const tops = useMemo(() => doors.map((_, i) => new Spring(1600 + i, SPRINGS.gum)), [doors]);
  const pin = useRef(new Held()).current;
  // Measured before the first picture, so that nothing stands aside for a moment.
  useLayoutEffect(() => {
    if (!box.current) return;
    setRoom({ w: box.current.clientWidth, h: box.current.clientHeight });
    return watchSize(box.current, (now) => setRoom((old) => (old.w === now.w && old.h === now.h ? old : now)));
  }, []);
  useEffect(() => {
    let here = true;
    void whenLetters.then(() => here && setLetters(true));
    return () => { here = false; };
  }, []);

  const safe = room.h ? parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top')) || 0 : 0;
  const rest = useMemo(() => {
    const all = doors.reduce((sum, { share }) => sum + share, WORD_SHARE);
    const free = room.h - safe;
    let y = safe + (free * WORD_SHARE) / all;
    return { word: y, doors: doors.map(({ share }) => {
      const at = { y, height: (free * share) / all };
      y += at.height;
      return at;
    }) };
  }, [room, safe, doors]);

  /* ── the word ── */
  const word = t('hi');
  const lines = useMemo(() => {
    const low = room.h < 700;
    const width = room.w - 40;
    const free = rest.word - safe - 54 - (low ? 44 : 66);
    const [first, second] = name ? [`${word},`, `${name}!`] : [`${word}!`, null];
    const size = Math.min((width * 0.97) / widthOf(first), second ? free / 1.9 : free / 1.02, 190);
    const own = second ? fitName(second, width, { max: Math.min(size, free / 1.9), lines: 1 })[0] : null;
    return { size, first: Array.from(first), second, own: own?.size ?? size, dot: Array.from(first).indexOf('i') };
  }, [room, rest, safe, word, name, letters]);
  const signs = useRef<(HTMLElement | null)[]>([]);
  const jumps = useRef(Array.from({ length: 12 }, () => ({ y: new Spring(still || calm() ? 0 : 1.2, SPRINGS.gum), turn: new Spring(0, SPRINGS.gum) }))).current;
  const home = useRef({ x: 0, y: 0, s: 60 });
  /** The word gives way to what moves over it. */
  const push = useCallback((x: number, y: number, force = 1) => {
    const frame = box.current?.getBoundingClientRect();
    if (!frame) return;
    signs.current.forEach((sign, i) => {
      if (!sign) return;
      const at = placeOf(sign);
      const [dx, dy] = [at.x - x, at.y - y];
      const far = Math.hypot(dx, dy);
      const near = far < NEAR ? (1 - far / NEAR) * force : 0;
      jumps[i]!.y.to(near * 0.3 * Math.sign(dy || 1));
      jumps[i]!.turn.to(near * clamp(dx / 6, -16, 16));
    });
  }, [jumps]);
  const calmDown = useCallback(() => jumps.forEach(({ y, turn }) => { y.to(0); turn.to(0); }), [jumps]);

  const came = useRef(false);
  useLayoutEffect(() => {
    const dot = signs.current[lines.dot];
    if (!room.h || !dot) return;
    const at = placeOf(dot);
    home.current = { x: at.x, y: at.y - lines.size * (DOT.up - 0.36), s: lines.size * DOT.size };
    if (came.current) return void pin.to(home.current);
    if (!letters && !still && !calm()) return;
    came.current = true;
    if (still || calm()) return pin.put(home.current);
    pin.put({ ...home.current, y: -140, turn: -40 });
    const timers = jumps.map(({ y }, i) => setTimeout(() => y.to(0), 60 + i * 45));
    timers.push(setTimeout(() => { pin.y.tune({ k: 210, c: 17 }); pin.to(home.current); }, 330));
    // It hits the letter, and the whole word feels it.
    timers.push(setTimeout(() => {
      feel('laduje');
      jumps.forEach(({ y, turn }, i) => { const near = 1 / (1 + Math.abs(i - lines.dot)); y.kick(5.5 * near); turn.kick((i - lines.dot) * 34 * near); });
    }, 640));
    return () => timers.forEach(clearTimeout);
  }, [room, lines, letters]);
  useEffect(() => {
    const draw = () => signs.current.forEach((sign, i) => {
      const jump = jumps[i];
      if (!sign || !jump) return;
      sign.style.willChange = jump.y.still && jump.turn.still ? '' : 'transform';
      sign.style.transform = `translateY(${(jump.y.p * 100).toFixed(1)}%) rotate(${jump.turn.p.toFixed(1)}deg)`;
    });
    draw();
    return onDraw(draw);
  }, [lines]);
  const grab = (event: ReactPointerEvent<HTMLElement>) => {
    const frame = box.current?.getBoundingClientRect();
    if (!frame || event.button || !event.isPrimary) return;
    const id = event.pointerId;
    const off = { x: pin.x.p - event.clientX, y: pin.y.p - event.clientY };
    feel('dotyk');
    pin.s.to(home.current.s * 1.25);
    const move = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      pin.follow(now.clientX + off.x, now.clientY + off.y);
      push(now.clientX - frame.left, now.clientY - frame.top);
    };
    const up = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      pin.y.tune(SPRINGS.hop);
      pin.to(home.current);
      calmDown();
      feel('laduje');
      jumps[lines.dot]?.y.kick(4);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const hop = () => { pin.y.kick(-900); pin.turn.kick(240); feel('ugiecie'); };

  /* ── the doors ── */
  const stood = useRef(false);
  useLayoutEffect(() => {
    if (!room.h) return;
    const picked = open ? doors.findIndex(({ door }) => door === open) : -1;
    const timers: ReturnType<typeof setTimeout>[] = [];
    tops.forEach((top, i) => {
      if (picked >= 0) return void top.tune({ k: 130, c: 21 }).to(i <= picked ? 0 : room.h + 60);
      const give = held === null ? 0 : i <= held ? -GIVE : GIVE;
      const to = rest.doors[i]!.y + give;
      if (stood.current) return void top.tune(SPRINGS.gum).to(to);
      if (still || calm()) return void top.set(to);
      top.set(room.h + 90 * i);
      timers.push(setTimeout(() => top.tune(SPRINGS.gum).to(to), 520 + i * 70));
    });
    if (picked >= 0) { pin.s.to(0); }
    const timer = setTimeout(() => { stood.current = true; }, 560 + doors.length * 70);
    return () => { clearTimeout(timer); if (open) timers.forEach(clearTimeout); };
  }, [room, rest, held, open, tops, doors]);
  useEffect(() => {
    const draw = () => rows.current.forEach((row, i) => {
      const top = tops[i];
      if (!row || !top) return;
      row.style.willChange = top.still ? '' : 'transform';
      row.style.transform = `translateY(${top.p.toFixed(1)}px)`;
    });
    draw();
    return onDraw(draw);
  }, [tops]);
  useEffect(() => {
    if (held === null) return;
    const off = () => setHeld(null);
    window.addEventListener('pointerup', off);
    window.addEventListener('pointercancel', off);
    return () => {
      window.removeEventListener('pointerup', off);
      window.removeEventListener('pointercancel', off);
    };
  }, [held]);
  return (
    <div ref={box} className="ws-hi" {...barwa(37)} role="dialog" aria-label={t('hi')} data-open={open ?? undefined}>
      <div className="ws-hi-word" style={{ top: safe + 54, height: rest.word - safe - 54 }}>
        <h1 aria-label={name ? `${word}, ${name}!` : `${word}!`}>
          <span className="ws-hi-line" style={{ fontSize: lines.size }} aria-hidden="true">{lines.first.map((sign, i) => <i key={i} ref={(el) => { signs.current[i] = el; }} data-dot={i === lines.dot || undefined}>{sign}</i>)}</span>
          {lines.second ? <span className="ws-hi-line" style={{ fontSize: lines.own }} aria-hidden="true"><i ref={(el) => { signs.current[lines.first.length] = el; }}>{lines.second}</i></span> : null}
        </h1>
        <p>{t(name ? 'hiBack' : 'hiFirst')}</p>
      </div>
      {room.h ? doors.map((row, i) => {
        const { door, cut, size, turn } = row;
        const { height } = rest.doors[i]!;
        const last = i === doors.length - 1;
        const { at, half } = spotOf(row, room.w, height);
        return (
          <button key={door} ref={(el) => { rows.current[i] = el; }} type="button" className="ws-door" {...barwa(DOOR_HUE[door])} style={{ height, transform: `translateY(${tops[i]!.p}px)` }} disabled={open !== null}
            onPointerDown={() => { setHeld(i); feel('ugiecie'); }} onClick={() => { feel('zatrzask'); onPick(door); }}>
            <span className="ws-door-in" style={{ height: last ? 'calc(100% - var(--safe-bottom, 0px) * 0.5)' : '100%' }}>
              <Nazwa as="b" lines={2} max={(door === 'start' ? 48 : 34) / zoom()} width={at - half - LEFT - APART} height={height - 20}>{t(door)}</Nazwa>
              <i data-thing="" style={{ left: at }}><Wycinek cut={cut} size={height * size} turn={turn} /></i>
            </span>
          </button>
        );
      }) : null}
      <PinView held={pin} label={t('hiPin')} onPlay={hop} onPointerDown={grab} />
      {name === null ? <button type="button" className="ws-skip ws-hi-skip" disabled={open !== null} onClick={() => { feel('dotyk'); onSkip(); }}>{t('skip')}</button> : null}
    </div>
  );
}
