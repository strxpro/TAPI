/** The dial from the edge of the screen: one movement of a thumb goes from the whole city to the door of a place, and in. */
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref, type RefObject } from 'react';
import type { LatLng } from '../../api/contract';
import { useT } from '../../i18n/core';
import { feel, Icon } from '../../kit';
import type { CityMapHandle } from '../../map';
import { onDraw, smooth, Spring, SPRINGS, useDrag } from '../../motion';
import { copy } from './copy';
import { INSIDE, LAST, LEVELS, nearestLevel, shownAt, TEETH, turnAt, turnBy, wayTo, zoomAt, ZOOMS, type Level } from './levels';
import './dial.css';

/** Radius of the dial, how much of it stays behind the edge, how far from it the names stand, px. */
const R = 150;
const BEHIND = 60;
const BESIDE = 20;
/** Between two levels, degrees. */
const APART = 26;
/** Closer to a level than this and the dial falls into it by itself. */
const FALLS = 0.16;
/** The city steps aside, so that the names of the levels do not lie on the place one is going to, px. */
const ASIDE = { x: 76, y: 32 };
/** A door has its name and its button under it: it stands this much higher, px. */
const DOOR_UP = 22;
/** After a touch of + or −, ms. */
const STAYS = 900;
const TICKS = Array.from({ length: LAST * TEETH + 1 }, (_, i) => i);
const RAD = Math.PI / 180;

export interface Aim extends LatLng {
  id: string;
  name: string;
  district: string | null;
}
export interface DialHandle {
  /** One level closer or farther, as a key or a button does it. */
  step(by: 1 | -1): void;
}
interface Props {
  ref?: Ref<DialHandle | null>;
  map: RefObject<CityMapHandle | null>;
  /** The level the map stands at now. */
  level: number;
  /** The place the camera goes to: the chosen one, or the nearest to the middle. Asked once, at the beginning. */
  aim(): Aim | null;
  /** The dial went past the door. */
  onEnter(id: string): void;
  onHold(held: boolean): void;
  /** Says once what it is for. */
  hint: boolean;
  onHinted(): void;
}

type Side = 'left' | 'right';

export function Dial({ ref, map, level, aim, onEnter, onHold, hint, onHinted }: Props) {
  const t = useT(copy);
  const root = useRef<HTMLDivElement>(null);
  const wheel = useRef<SVGGElement>(null);
  const names = useRef<(HTMLSpanElement | null)[]>([]);
  const [side, setSide] = useState<Side>('right');
  const [target, setTarget] = useState<Aim | null>(null);
  const [near, setNear] = useState(level);
  const [{ turn, out }] = useState(() => ({ turn: new Spring(level, SPRINGS.hold), out: new Spring(0, SPRINGS.tab) }));
  /** One use of the dial, from the touch until the map has come to rest. */
  const now = useRef<{ from: LatLng & { zoom: number }; aim: Aim | null; held: boolean; start: number; at: number } | null>(null);
  /** Where the last touch of + or − is taking it: two quick ones are two levels. */
  const going = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({ onEnter, onHold });
  useLayoutEffect(() => {
    latest.current = { onEnter, onHold };
  });

  useEffect(() => {
    const draw = () => {
      const shown = turn.p;
      const hand = root.current?.dataset.side === 'left' ? 1 : -1;
      if (root.current) {
        root.current.style.visibility = out.p > 0.004 ? 'visible' : 'hidden';
        root.current.style.transform = `translateX(${(-hand * (1 - out.p) * (R - BEHIND + 150)).toFixed(1)}px)`;
      }
      if (out.p > 0.004) {
        wheel.current?.setAttribute('transform', `rotate(${(shown * APART).toFixed(2)})`);
        names.current.forEach((el, i) => {
          if (!el) return;
          const off = i - shown;
          const angle = off * APART * RAD;
          const x = hand * ((R + BESIDE) * Math.cos(angle) - BEHIND);
          const far = Math.min(1, Math.abs(off));
          el.style.transform = `translate(${x.toFixed(1)}px,${((R + BESIDE + 26) * Math.sin(angle)).toFixed(1)}px) scale(${(1 - far * 0.52).toFixed(3)})`;
          el.style.opacity = (1 - Math.max(0, Math.abs(off) - 1.2) * 0.9).toFixed(2);
        });
      }
      const use = now.current;
      if (!use) return;
      const extra = Math.max(0, shown - LAST) * 1.4;
      map.current?.look(shifted(wayTo(use.from, use.aim, zoomAt(shown) + extra), hand * ASIDE.x * out.p, ASIDE.y * out.p + DOOR_UP * smooth(shown, LAST - 1, LAST)));
      if (use.held || !turn.still || !out.still) return;
      now.current = null;
      map.current?.look(null);
    };
    const off = onDraw(draw);
    draw();
    return () => {
      off();
      turn.stop();
      out.stop();
      clearTimeout(timer.current);
      if (now.current) map.current?.look(null);
    };
  }, [map, turn, out]);

  /** Takes the camera, or takes it back in the middle of a movement: the way to the place then stays the same. */
  const begin = (held: boolean) => {
    clearTimeout(timer.current);
    const handle = map.current;
    if (!handle) return null;
    if (now.current) now.current.held = held;
    else {
      const from = { ...handle.center(), zoom: handle.zoom() };
      const to = aim();
      setTarget(to);
      turn.set(turnAt(from.zoom));
      now.current = { from, aim: to, held, start: turn.p, at: turn.p };
    }
    now.current.start = now.current.at = Math.min(LAST, turn.p);
    setNear(nearestLevel(turn.p));
    out.tune(SPRINGS.tab).to(1);
    latest.current.onHold(true);
    onHinted();
    return now.current;
  };
  const end = () => {
    going.current = null;
    if (now.current) now.current.held = false;
    out.tune(SPRINGS.shrink).to(0);
    latest.current.onHold(false);
  };
  const enter = (id: string) => {
    feel('zatrzask');
    turn.tune(SPRINGS.hold).to(LAST);
    end();
    // The map rests under the next screen. It is let go of now, or it would come back not knowing where it stands.
    now.current = null;
    map.current?.look(null);
    latest.current.onEnter(id);
  };
  /** Says with the hand what the thumb has gone over. */
  const tell = (before: number, after: number) => {
    if (Math.floor(before + 0.5) !== Math.floor(after + 0.5)) setNear(nearestLevel(after));
    const crossed = LEVELS.some((_, i) => (before - i) * (after - i) < 0 || (after === i && before !== i));
    if (after > LAST && before <= LAST) feel('opor');
    else if (crossed) feel('klocek');
    else if (Math.floor(before * TEETH) !== Math.floor(after * TEETH)) feel('przeskok');
  };

  const step = (by: 1 | -1) => {
    const use = begin(false);
    if (!use) return;
    const at = going.current ?? use.start;
    const next = by > 0 ? Math.floor(at + 0.02) + 1 : Math.ceil(at - 0.02) - 1;
    if (next < 0 || next > LAST) {
      feel('opor');
      turn.tune(SPRINGS.recoil).kick(by * 2.4);
      if (now.current) turn.to(by > 0 ? LAST : 0);
    } else {
      feel('klocek');
      going.current = next;
      setNear(next);
      turn.tune(SPRINGS.tab).to(next);
    }
    timer.current = setTimeout(end, STAYS);
  };
  useImperativeHandle(ref, () => ({ step }));

  const grip = (of: Side) => (
    <Grip
      side={of} level={level}
      onStep={(by) => (setSide(of), step(by))}
      onEnter={() => {
        const to = level === LAST ? aim() : null;
        if (to) enter(to.id);
      }}
      onStart={() => {
        going.current = null;
        setSide(of);
        begin(true);
      }}
      onTurn={(dy, room) => {
        const use = now.current;
        if (!use?.held) return;
        const next = turnBy(use.start, dy, room);
        tell(use.at, next);
        use.at = next;
        if (next >= LAST + INSIDE - 0.02 && use.aim) return enter(use.aim.id);
        turn.tune(SPRINGS.hold).to(shownAt(next));
      }}
      onEnd={() => {
        const use = now.current;
        if (!use?.held) return;
        const rest = Math.min(LAST, use.at);
        const level_ = nearestLevel(rest);
        const falls = Math.abs(rest - level_) < FALLS;
        turn.tune(SPRINGS.choose).to(falls ? level_ : rest);
        end();
      }}
    />
  );

  const word = (name: Level): string => (name === 'district' ? (target?.district ?? t('levelDistrictSub')) : name === 'door' ? (target?.name ?? t('levelDoorSub')) : t(name === 'city' ? 'levelCitySub' : 'levelStreetSub'));
  return (
    <>
      <div ref={root} className="dial" data-side={side} aria-hidden="true">
        <svg className="dial-wheel" width={2 * R} height={2 * R} viewBox={`${-R} ${-R} ${2 * R} ${2 * R}`} style={{ [side]: -R - BEHIND }}>
          <circle r={R} className="dial-face" />
          <g transform={side === 'left' ? 'scale(-1 1)' : undefined}>
            <g ref={wheel}>
              <path className="dial-door" d={arc(LAST * APART + 2, (LAST + INSIDE) * APART + 5, R - 14)} />
              {TICKS.map((i) => {
                const big = i % TEETH === 0;
                const angle = (i / TEETH) * APART * RAD;
                const [x, y] = [-Math.cos(angle), Math.sin(angle)];
                const inner = R - (big ? 32 : 20);
                return <path key={i} className="dial-tick" data-big={big || undefined} d={`M${(x * (R - 8)).toFixed(2)} ${(y * (R - 8)).toFixed(2)}L${(x * inner).toFixed(2)} ${(y * inner).toFixed(2)}`} />;
              })}
            </g>
          </g>
        </svg>
        <i className="dial-mark" style={{ [side]: R - BEHIND + 3 }} />
        {LEVELS.map((name, i) => (
          <span key={name} ref={(el) => void (names.current[i] = el)} className="dial-name" data-on={near === i || undefined}>
            <b>{t(`level_${name}`)}</b>
            <small>{word(name)}</small>
          </span>
        ))}
      </div>
      {grip('left')}
      {grip('right')}
      {hint ? <p className="dial-hint" role="status">{t('dialHint')}</p> : null}
    </>
  );
}

/** The same view with the ground moved by so many px: to the right and up. */
function shifted({ lat, lng, zoom }: LatLng & { zoom: number }, x: number, y: number): LatLng & { zoom: number } {
  const perPx = 360 / (512 * 2 ** zoom);
  return { lat: lat - y * perPx * Math.cos(lat * RAD), lng: lng - x * perPx, zoom };
}

/** A piece of a ring, from one angle to another, seen from the right edge. */
function arc(from: number, to: number, r: number): string {
  const at = (a: number) => `${(-Math.cos(a * RAD) * r).toFixed(2)} ${(Math.sin(a * RAD) * r).toFixed(2)}`;
  return `M${at(from)}A${r} ${r} 0 0 0 ${at(to)}`;
}

interface GripProps {
  side: Side;
  level: number;
  onStep(by: 1 | -1): void;
  onEnter(): void;
  onStart(): void;
  onTurn(dy: number, room: { up: number; down: number }): void;
  onEnd(): void;
}

/** What is seen of it at rest: a tab with teeth, + above and − below. The finger has 48 px, the tab is narrower. */
function Grip({ side, level, onStep, onEnter, onStart, onTurn, onEnd }: GripProps) {
  const t = useT(copy);
  const room = useRef({ up: 1, down: 1 });
  const drag = useDrag({
    axis: 'y',
    slop: 5,
    onStart({ y, dy }) {
      const from = y - dy;
      room.current = { up: Math.max(40, from - 28), down: Math.max(40, window.innerHeight - from - 28) };
      onStart();
      return true;
    },
    onMove: ({ dy }) => onTurn(dy, room.current),
    onEnd,
  });
  const keys = (event: KeyboardEvent) => {
    const by = event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowDown' || event.key === 'ArrowLeft' ? -1 : 0;
    if (by) onStep(by);
    else if (event.key === 'Enter' && level === LAST) onEnter();
    else return;
    event.preventDefault();
  };
  // One of the two is enough for a keyboard and a screen reader.
  const spare = side === 'left';
  return (
    <div className="grip" data-side={side} data-own-drag="" {...drag} onContextMenu={(event) => event.preventDefault()}>
      <span className="grip-tab" aria-hidden="true"><Icon name="plus" size={13} weight={2.6} /><i /><i /><i data-big="" /><i /><i /><Icon name="minus" size={13} weight={2.6} /></span>
      {spare ? null : (
        <span role="slider" tabIndex={0} className="grip-key" aria-label={t('dial')} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={LAST} aria-valuenow={level} aria-valuetext={t(`level_${LEVELS[level] ?? 'city'}`)} onKeyDown={keys} />
      )}
      <button type="button" tabIndex={spare ? -1 : 0} aria-hidden={spare || undefined} aria-label={t('closer')} aria-disabled={level === LAST || undefined} onPointerDown={() => feel('ugiecie')} onClick={() => onStep(1)} />
      <button type="button" tabIndex={spare ? -1 : 0} aria-hidden={spare || undefined} aria-label={t('farther')} aria-disabled={level === 0 || undefined} onPointerDown={() => feel('ugiecie')} onClick={() => onStep(-1)} />
    </div>
  );
}

/** The level a zoom belongs to. */
export const levelOf = (zoom: number): number => nearestLevel(turnAt(zoom));
export { ZOOMS };
