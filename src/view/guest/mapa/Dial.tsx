/** The wheel in the edge of the screen. At rest only a small tab with teeth is seen, and the teeth go with the map; a thumb on the edge rolls the wheel out and one movement goes from the whole town to the door of a place, and in. */
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref, type RefObject } from 'react';
import type { LatLng } from '../../api/contract';
import { useT } from '../../i18n/core';
import { feel } from '../../kit';
import type { CityMapHandle } from '../../map';
import { calm, clamp, onDraw, smooth, Spring, SPRINGS, useDrag, wake } from '../../motion';
import { copy } from './copy';
import { INSIDE, LAST, LEVELS, nearestLevel, shownAt, TEETH, turnAt, turnBy, wayTo, zoomAt, type Level } from './levels';
import './dial.css';

/** Radius of the wheel, how much of it stays behind the edge in the hand, how far from it the names stand, px. */
const R = 158;
const BEHIND = 60;
const BESIDE = 18;
/** Between two teeth of the tab, px. */
const PITCH = 11;
/** Between two levels, degrees. */
const APART = 27;
/** Closer to a level than this and the wheel falls into it by itself. */
const FALLS = 0.16;
/** The town steps aside, so that the names of the levels do not lie on the place one is going to, px. */
const ASIDE = { x: 76, y: 32 };
/** A door has its name and its button under it: it stands this much higher and farther aside, px. */
const DOOR = { x: 28, y: 22 };
/** After a touch of + or −, ms. */
const STAYS = 900;
/** The first time it rolls out by itself for a moment: how far (0–1) and how long, ms. */
const PEEK = { out: 0.72, ms: 1100 } as const;
const TICKS = Array.from({ length: LAST * TEETH + 1 }, (_, i) => i);
const RAD = Math.PI / 180;

export interface Aim extends LatLng {
  id: string;
  name: string;
  district: string | null;
}
export interface DialHandle {
  /** The map has been moved by something else: the teeth go along. */
  follow(zoom: number): void;
}
interface Props {
  ref?: Ref<DialHandle | null>;
  map: RefObject<CityMapHandle | null>;
  /** The level the map stands at now. */
  level: number;
  /** The place the camera goes to: the chosen one, or the nearest to the middle. Asked once, at the beginning. */
  aim(): Aim | null;
  /** The wheel went past the door. */
  onEnter(id: string): void;
  onHold(held: boolean): void;
  /** Shows once what it is: rolls out and back. */
  hint: boolean;
  onHinted(): void;
}

export function Dial({ ref, map, level, aim, onEnter, onHold, hint, onHinted }: Props) {
  const t = useT(copy);
  const root = useRef<HTMLDivElement>(null);
  const wheel = useRef<SVGGElement>(null);
  const tab = useRef<HTMLSpanElement>(null);
  const teeth = useRef<SVGGElement>(null);
  const mark = useRef<HTMLElement>(null);
  const names = useRef<(HTMLSpanElement | null)[]>([]);
  const [target, setTarget] = useState<Aim | null>(null);
  const [near, setNear] = useState(level);
  const [{ turn, out }] = useState(() => ({ turn: new Spring(level, SPRINGS.hold), out: new Spring(0, SPRINGS.tab) }));
  /** One use of the wheel, from the touch until the map has come to rest. */
  const now = useRef<{ from: LatLng & { zoom: number }; aim: Aim | null; held: boolean; start: number; at: number } | null>(null);
  /** Where the last touch of + or − is taking it: two quick ones are two levels. */
  const going = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({ onEnter, onHold, onHinted });
  useLayoutEffect(() => {
    latest.current = { onEnter, onHold, onHinted };
  });

  useEffect(() => {
    const draw = () => {
      const shown = turn.p;
      if (root.current) {
        root.current.style.transform = `translateX(${((1 - out.p) * (R - BEHIND + 12)).toFixed(1)}px)`;
        root.current.style.visibility = out.p < 0.01 ? 'hidden' : 'visible';
      }
      if (tab.current) {
        tab.current.style.transform = `translateX(${(clamp(out.p, 0, 1) * 34).toFixed(1)}px)`;
        tab.current.style.opacity = (1 - smooth(out.p, 0.2, 0.7)).toFixed(3);
      }
      teeth.current?.setAttribute('transform', `translate(0 ${(shown * TEETH * PITCH).toFixed(1)})`);
      wheel.current?.setAttribute('transform', `rotate(${(shown * APART).toFixed(2)})`);
      const said = smooth(out.p, 0.2, 0.75);
      if (mark.current) mark.current.style.opacity = said.toFixed(2);
      names.current.forEach((el, i) => {
        if (!el) return;
        const off = i - shown;
        // One name at a time: where the map stands now.
        const here = 1 - smooth(Math.abs(off), 0.36, 0.6);
        const gone = said * here < 0.01;
        el.style.visibility = gone ? 'hidden' : 'visible';
        if (gone) return;
        const angle = off * APART * RAD;
        const x = -((R + BESIDE) * Math.cos(angle) - BEHIND);
        el.style.transform = `translate(${x.toFixed(1)}px,${((R + BESIDE) * Math.sin(angle) * 0.6).toFixed(1)}px) scale(${(1 - Math.min(1, Math.abs(off)) * 0.4).toFixed(3)})`;
        el.style.opacity = (said * here).toFixed(2);
      });
      const use = now.current;
      if (!use) return;
      const extra = Math.max(0, shown - LAST) * 1.4;
      const door = smooth(shown, LAST - 1, LAST);
      map.current?.look(shifted(wayTo(use.from, use.aim, zoomAt(shown) + extra), -(ASIDE.x + DOOR.x * door) * out.p, ASIDE.y * out.p + DOOR.y * door));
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

  useImperativeHandle(ref, () => ({
    follow(zoom) {
      if (now.current || Math.abs(turnAt(zoom) - turn.t) < 0.004) return;
      turn.tune(SPRINGS.hold).to(turnAt(zoom));
      wake();
    },
  }), [turn]);

  useEffect(() => {
    if (!hint) return;
    if (!calm()) {
      setNear(nearestLevel(turn.p));
      out.tune(SPRINGS.tab).to(PEEK.out);
      turn.tune(SPRINGS.pop).kick(-3.2);
      feel('dotyk');
    }
    timer.current = setTimeout(() => {
      if (!now.current) out.tune(SPRINGS.shrink).to(0);
      latest.current.onHinted();
    }, PEEK.ms);
  }, [hint, turn, out]);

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

  const room = useRef({ up: 1, down: 1 });
  const drag = useDrag({
    axis: 'y',
    slop: 5,
    onStart({ y, dy }) {
      const from = y - dy;
      room.current = { up: Math.max(40, from - 28), down: Math.max(40, window.innerHeight - from - 28) };
      going.current = null;
      begin(true);
      return true;
    },
    onMove({ dy }) {
      const use = now.current;
      if (!use?.held) return;
      const next = turnBy(use.start, dy, room.current);
      tell(use.at, next);
      use.at = next;
      if (next >= LAST + INSIDE - 0.02 && use.aim) return enter(use.aim.id);
      turn.tune(SPRINGS.hold).to(shownAt(next));
    },
    onEnd() {
      const use = now.current;
      if (!use?.held) return;
      const rest = Math.min(LAST, use.at);
      const close = nearestLevel(rest);
      turn.tune(SPRINGS.choose).to(Math.abs(rest - close) < FALLS ? close : rest);
      end();
    },
  });
  const keys = (event: KeyboardEvent) => {
    const by = event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowDown' || event.key === 'ArrowLeft' ? -1 : 0;
    const to = !by && event.key === 'Enter' && level === LAST ? aim() : null;
    if (by) step(by);
    else if (to) enter(to.id);
    else return;
    event.preventDefault();
  };

  const word = (name: Level): string => (name === 'district' ? (target?.district ?? t('levelDistrictSub')) : name === 'door' ? (target?.name ?? t('levelDoorSub')) : t(name === 'city' ? 'levelCitySub' : 'levelStreetSub'));
  return (
    <>
      <div ref={root} className="dial" aria-hidden="true">
        <svg className="dial-wheel" width={2 * R} height={2 * R} viewBox={`${-R} ${-R} ${2 * R} ${2 * R}`} style={{ right: -R - BEHIND, top: -R }}>
          <circle r={R} className="dial-face" />
          <g ref={wheel}>
            <path className="dial-door" d={arc(LAST * APART + 2, (LAST + INSIDE) * APART + 5, R - 7)} />
            {TICKS.map((i) => {
              const big = i % TEETH === 0;
              const angle = (i / TEETH) * APART * RAD;
              const [x, y] = [-Math.cos(angle), Math.sin(angle)];
              const inner = R - (big ? 28 : 13);
              return <path key={i} className="dial-tick" data-big={big || undefined} d={`M${(x * (R - 5)).toFixed(2)} ${(y * (R - 5)).toFixed(2)}L${(x * inner).toFixed(2)} ${(y * inner).toFixed(2)}`} />;
            })}
          </g>
        </svg>
        <i ref={mark} className="dial-mark" style={{ right: R - BEHIND + 3 }} />
        {LEVELS.map((name, i) => (
          <span key={name} ref={(el) => void (names.current[i] = el)} className="dial-name" data-on={near === i || undefined}>
            <b>{t(`level_${name}`)}</b>
            <small>{word(name)}</small>
          </span>
        ))}
      </div>
      <div className="grip" data-own-drag="" {...drag} onContextMenu={(event) => event.preventDefault()}>
        <span role="slider" tabIndex={0} className="grip-key" aria-label={t('dial')} aria-description={t('dialHelp')} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={LAST} aria-valuenow={level} aria-valuetext={t(`level_${LEVELS[level] ?? 'city'}`)} onKeyDown={keys} />
        <span ref={tab} className="grip-tab" aria-hidden="true">
          <svg width="25" height="1" viewBox="0 0 25 1">
            <g ref={teeth}>{TICKS.map((i) => <path key={i} data-big={i % TEETH === 0 || undefined} d={`M${i % TEETH === 0 ? 8 : 14} ${-i * PITCH}H24`} />)}</g>
          </svg>
        </span>
        <button type="button" aria-label={t('closer')} aria-disabled={level === LAST || undefined} onPointerDown={() => feel('ugiecie')} onClick={() => step(1)} />
        <button type="button" aria-label={t('farther')} aria-disabled={level === 0 || undefined} onPointerDown={() => feel('ugiecie')} onClick={() => step(-1)} />
      </div>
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

/** The level a zoom belongs to. */
export const levelOf = (zoom: number): number => nearestLevel(turnAt(zoom));
