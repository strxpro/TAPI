import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { feel } from '../feel/feel';
import { calm, clamp } from '../motion/spring';
import { barwa, type Barwa } from '../theme/tokens';
import { swallowClick } from './Hold';
import './wachlarz.css';

export interface WachlarzChoice<K extends string> {
  key: K;
  name: string;
  sign: ReactNode;
  hue: Barwa;
}
interface Point { x: number; y: number }
export interface WachlarzProps<K extends string> {
  label: string;
  choices: readonly WachlarzChoice<K>[];
  /** What is chosen already. */
  value: K | null;
  /** Where the finger lies, in the pixels of `room`. */
  at: Point;
  /** The pointer that still holds. `null` = opened by keys or after the finger had gone: chosen by a tap only. */
  finger: number | null;
  /** The positioned element this lies in. */
  room: HTMLElement;
  /** What was held: the choices stand off it, and the chosen one flies into its corner. */
  over: { x: number; y: number; w: number; h: number };
  /** Nothing stands above and below these lines. */
  roof: number;
  floor: number;
  onPick(key: K): void;
  /** It begins to go: what stands around it may fade together with it. */
  onLeave?(): void;
  /** Time to go: after a choice, once it has flown, and after letting go beside the choices. */
  onClose(): void;
}

const RADIUS = 124;
const HALF = 27;
/** Half a circle: the ends stand level with its middle. */
const [FROM, TO] = [180, 0];
const NEAR = 47;
/** Further than this the finger has gone somewhere: letting go beside the choices puts them away. */
const STILL = 14;
/** How far around itself the finger makes the choices grow. */
const LENS = 104;
/** It rises above the thumb by this much, and the sides leave it room to grow to one and a half. */
const LIFT = 22;
const SIDE = RADIUS + HALF * 1.5 + 2;
/** How far the arc reaches with its highest choice grown, and with a name over it. */
const TALL = RADIUS + LIFT + HALF * 1.5;
const NAMED = 232;
const LEAVE_MS = 260;

/**
 * Choices that come out round a held finger, in one movement: hold, slide over them, let go on one. The one under the finger grows and
 * rises off the thumb, its neighbours grow a little. Let go beside them: all of it goes away. A finger that has not moved may go up, then a tap chooses.
 * The place that was held must keep the page still: `if (held) event.preventDefault()` in a `touchmove` listener that is there before the finger, `{ passive: false }`.
 */
export function Wachlarz<K extends string>({ label, choices, value, at, finger, room, over, roof, floor, onPick, onLeave, onClose }: WachlarzProps<K>) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState<K | null>(null);
  /** The choice it goes away with; `none` = without any. */
  const [gone, setGone] = useState<{ key: K | null } | null>(null);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({ onPick, onLeave, onClose });
  latest.current = { onPick, onLeave, onClose };

  const { cx, cy, up, places } = useMemo(() => {
    // Up, off the hand, even when there is little room. Down only when the finger would lie among the choices.
    const above = at.y > roof + TALL - 40;
    const x = clamp(at.x, SIDE, Math.max(SIDE, room.offsetWidth - SIDE));
    const y = above ? Math.min(Math.max(roof + TALL, Math.min(at.y, Math.max(at.y - 84, over.y - HALF - 5))), floor - HALF - 18) : Math.min(Math.max(at.y, Math.min(at.y + 84, over.y + over.h + HALF + 5)), floor - RADIUS - HALF - 8);
    return {
      cx: x, cy: y, up: above,
      places: choices.map(({ key }, i) => {
        const angle = ((FROM + ((TO - FROM) * i) / Math.max(1, choices.length - 1)) * Math.PI) / 180;
        return { key, x: Math.cos(angle) * RADIUS, y: -Math.sin(angle) * RADIUS * (above ? 1 : -1) };
      }),
    };
    // It stands where it came out, whatever is drawn anew meanwhile.
  }, [at, room]);

  const leave = (key: K | null) => {
    if (leaving.current) return;
    if (calm()) return latest.current.onClose();
    latest.current.onLeave?.();
    setGone({ key });
    leaving.current = setTimeout(() => latest.current.onClose(), key ? LEAVE_MS : 150);
  };
  useEffect(() => () => clearTimeout(leaving.current), []);
  const pick = (key: K) => {
    if (leaving.current) return;
    feel('reakcja');
    latest.current.onPick(key);
    leave(key);
  };

  useEffect(() => {
    if (finger === null) return;
    const signs = [...(box.current?.querySelectorAll<HTMLElement>(':scope > button') ?? [])];
    const edge = room.getBoundingClientRect();
    // A sheet that grows makes the room smaller than it is: count in its own pixels.
    const zoom = edge.width / room.offsetWidth || 1;
    let now: K | null = null;
    let moved = false;
    const lens = (to: Point | null) => signs.forEach((sign, i) => {
      const place = places[i];
      if (!place) return;
      const part = to ? clamp(1 - Math.hypot(place.x - to.x, place.y - to.y) / LENS, 0, 1) : 0;
      sign.style.setProperty('--grow', (part * part * (3 - 2 * part)).toFixed(3));
    });
    const find = (to: Point): K | null => {
      let best: { key: K; far: number } | null = null;
      for (const { key, x, y } of places) {
        // It has risen off the finger, but its old place counts too: it must not run away.
        const far = Math.min(Math.hypot(x - to.x, y - to.y), Math.hypot(x - to.x, y - LIFT - to.y));
        if (far < NEAR && (!best || far < best.far)) best = { key, far };
      }
      return best?.key ?? null;
    };
    const inside = (event: PointerEvent): Point => ({ x: (event.clientX - edge.left) / zoom - cx, y: (event.clientY - edge.top) / zoom - cy });
    const move = (event: PointerEvent) => {
      if (event.pointerId !== finger) return;
      const to = inside(event);
      if (!moved && Math.hypot(to.x + cx - at.x, to.y + cy - at.y) > STILL) moved = true;
      if (!moved) return;
      lens(to);
      const key = find(to);
      if (key === now) return;
      now = key;
      if (key) feel('przeskok');
      setNear(key);
    };
    const end = (event: PointerEvent) => {
      if (event.pointerId !== finger) return;
      off();
      swallowClick();
      lens(null);
      setNear(null);
      if (event.type === 'pointercancel') return leave(null);
      const key = moved ? find(inside(event)) : null;
      if (key) pick(key);
      else if (moved) leave(null);
    };
    const off = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return off;
    // One finger, one place.
  }, [places]);

  const corner = { '--fly-x': `${(over.x + 26 - cx).toFixed(1)}px`, '--fly-y': `${(Math.min(over.y + over.h, floor) - cy).toFixed(1)}px` };
  const named = choices.find(({ key }) => key === near);
  return (
    <div ref={box} className="k-fan" role="group" aria-label={label} data-down={up ? undefined : ''} data-low={(up && cy < roof + NAMED) || undefined} data-gone={gone ? '' : undefined} style={{ ...corner, left: cx, top: cy } as CSSProperties}>
      {choices.map(({ key, name, sign, hue }, i) => (
        <button key={key} type="button" aria-label={name} aria-pressed={value === key} data-near={near === key || undefined} data-chosen={gone?.key === key || undefined} {...barwa(hue)} style={{ '--x': `${(places[i]?.x ?? 0).toFixed(1)}px`, '--y': `${(places[i]?.y ?? 0).toFixed(1)}px`, '--turn': i } as CSSProperties} onClick={() => pick(key)}>
          <span>{sign}</span>
        </button>
      ))}
      {named && !gone ? <b key={named.key} aria-hidden="true">{named.name}</b> : null}
    </div>
  );
}
