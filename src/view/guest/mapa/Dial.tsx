/** The wheel behind both edges of the screen. At rest nothing of it is seen; a thumb that slides along an edge (see `edge.ts`) pulls it out where it is, one movement goes from the whole town to the door of a place, and in, and a thumb that lets go sends it back. */
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref, type RefObject } from 'react';
import type { LatLng } from '../../api/contract';
import { storage } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { feel } from '../../kit';
import type { CityMapHandle } from '../../map';
import { calm, clamp, lerp, onDraw, smooth, Spring, SPRINGS, wake } from '../../motion';
import { barwa, type Barwa } from '../../theme';
import { copy } from './copy';
import { watchEdges, type EdgeHandlers, type Side } from './edge';
import { INSIDE, LAST, LEVELS, nearestLevel, shownAt, SWEEP, TEETH, turnAt, turnBy, wayTo, zoomAt, type Level } from './levels';
import './dial.css';

/** Radius of the wheel, how much of it stays behind the edge in the hand, how far from it the names stand, px. */
const R = 158;
const BEHIND = 60;
const BESIDE = 18;
/** Between two levels, degrees: the rim goes as fast as the thumb on it. */
const APART = 45;
/** Closer to a level than this and the wheel falls into it by itself. */
const FALLS = 0.16;
/** The town steps aside, so that the name of the level does not lie on the place one is going to, px. */
const ASIDE = 76;
/** How far under the point of a pin and over its head a name may stand, and how far the town goes up or down for that at most, px. */
const CLEAR = { under: 48, over: 142, most: 104 } as const;
/** A thumb that has gone so far has pulled the whole wheel out, px; and this much of it comes at once. */
const PULL = 60;
const PEEPS = 0.12;
/** The middle of the wheel stays so far from the ends of the free part of the map, px. */
const INSET = 60;
/** A door has its name and its button under it: it stands this much higher and farther aside, px. */
const DOOR = { x: 28, y: 22 };
/** The phone has been shown the edges. */
const HINTED = 'tapi.map.edges';
/** After a touch of + or −, ms. */
const STAYS = 900;
/** The first time both edges lean out by themselves for a moment: how far (0–1) and how long, ms. */
const PEEK = { out: 0.44, ms: 1000 } as const;
/** A thrown wheel would come to rest after this, s, and never goes farther than one level. */
const THROW = 0.12;
const PER_PX = (LAST + INSIDE) / SWEEP;
const TICKS = Array.from({ length: LAST * TEETH + 1 }, (_, i) => i);
const RAD = Math.PI / 180;

export interface Aim extends LatLng {
  id: string;
  name: string;
  district: string | null;
}
export interface DialHandle {
  /** The map has been moved by something else: the wheel will come out standing right. */
  follow(zoom: number): void;
}
interface Props {
  ref?: Ref<DialHandle | null>;
  map: RefObject<CityMapHandle | null>;
  /** The level the map stands at now. */
  level: number;
  /** The wheel is in the light of the place in the middle. */
  hue?: Barwa;
  /** What lies on the map: the wheel comes out in the middle of the rest, px from its top and its bottom. */
  free: { top: number; bottom: number };
  /** How much of a sign hangs under its point, px: nothing for a pin. */
  hangs?: number;
  /** The place the camera goes to: the chosen one, or the nearest to the middle. Asked once, at the beginning. */
  aim(): Aim | null;
  /** The wheel went past the door. */
  onEnter(id: string): void;
  onHold(held: boolean): void;
  /** The map is quiet and in the hands of nobody for so long, ms: once in the life of a phone both edges lean out. `null`: not now. */
  hint: number | null;
}

export function Dial({ ref, map, level, hue, free, hangs = 0, aim, onEnter, onHold, hint }: Props) {
  const t = useT(copy);
  const root = useRef<HTMLDivElement>(null);
  const wheel = useRef<SVGGElement>(null);
  const mark = useRef<HTMLElement>(null);
  const twin = useRef<HTMLDivElement>(null);
  const names = useRef<(HTMLSpanElement | null)[]>([]);
  const [side, setSide] = useState<Side>(1);
  /** Where it has come out, and how far the town goes up for its name. */
  const seat = useRef<{ side: Side; lift: number }>({ side: 1, lift: CLEAR.under });
  const [target, setTarget] = useState<Aim | null>(null);
  const [near, setNear] = useState(level);
  const [{ turn, out }] = useState(() => ({ turn: new Spring(level, SPRINGS.hold), out: new Spring(0, SPRINGS.tab) }));
  /** One use of the wheel, from the touch until the map has come to rest. */
  const now = useRef<{ from: LatLng & { zoom: number }; aim: Aim | null; held: boolean; start: number; at: number } | null>(null);
  /** Where the last touch of + or − is taking it: two quick ones are two levels. */
  const going = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The first time only: a wheel on each side and no name. */
  const [peeks, setPeeks] = useState(false);
  const peeking = useRef(false);
  /** A thrown wheel goes on over its teeth: where it was a moment ago. */
  const thrown = useRef<number | null>(null);
  const latest = useRef({ onEnter, onHold, free });
  useLayoutEffect(() => {
    latest.current = { onEnter, onHold, free };
  });

  useEffect(() => {
    const draw = () => {
      const shown = turn.p;
      const away = (1 - out.p) * (R - BEHIND + 12);
      for (const [el, at] of [[root.current, seat.current.side], [twin.current, -seat.current.side]] as const) {
        if (!el) continue;
        el.style.transform = `translateX(${(at * away).toFixed(1)}px)`;
        el.style.visibility = out.p < 0.01 ? 'hidden' : 'visible';
      }
      if (peeking.current && out.still && out.t === 0) {
        peeking.current = false;
        setPeeks(false);
      }
      const turned = `rotate(${(shown * APART).toFixed(2)})`;
      wheel.current?.setAttribute('transform', turned);
      twin.current?.querySelector('g')?.setAttribute('transform', turned);
      if (thrown.current !== null) {
        tell(thrown.current, shown);
        thrown.current = turn.still ? null : shown;
      }
      const said = peeking.current ? 0 : smooth(out.p, 0.25, 0.9);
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
        const x = -seat.current.side * ((R + BESIDE) * Math.cos(angle) - BEHIND);
        el.style.transform = `translate(${x.toFixed(1)}px,${((R + BESIDE) * Math.sin(angle) * 0.6).toFixed(1)}px) scale(${((1 - Math.min(1, Math.abs(off)) * 0.4) * lerp(0.6, 1, said)).toFixed(3)})`;
        el.style.opacity = (said * here).toFixed(2);
      });
      const use = now.current;
      if (!use) return;
      const extra = Math.max(0, shown - LAST) * 1.4;
      const door = smooth(shown, LAST - 1, LAST);
      map.current?.look(shifted(wayTo(use.from, use.aim, zoomAt(shown) + extra), -seat.current.side * (ASIDE + DOOR.x * door) * out.p, (seat.current.lift + DOOR.y * door) * out.p));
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
    if (hint === null || calm() || storage.get(HINTED)) return;
    const show = setTimeout(() => {
      if (now.current || storage.get(HINTED)) return;
      void storage.set(HINTED, '1');
      peeking.current = true;
      setPeeks(true);
      out.tune(SPRINGS.gum).to(PEEK.out);
      turn.tune(SPRINGS.pop).kick(-4);
      feel('dotyk');
      timer.current = setTimeout(() => out.tune(SPRINGS.shrink).to(0), PEEK.ms);
    }, hint);
    return () => clearTimeout(show);
  }, [hint, turn, out]);

  /** Beside the thumb, on its side. */
  const stand = (from: Side, at?: number) => {
    const el = root.current;
    const frame = el?.offsetParent?.getBoundingClientRect();
    if (!el || !frame) return;
    const { top, bottom } = latest.current.free;
    const middle = (top + frame.height - bottom) / 2;
    const y = at === undefined ? middle : clamp(at - frame.top, Math.min(middle, top + INSET), Math.max(middle, frame.height - bottom - INSET));
    const low = y - middle;
    const lift = low > -54 ? clamp(CLEAR.under + hangs - low, 0, CLEAR.most) : -clamp(low + CLEAR.over, 0, CLEAR.most);
    seat.current = { side: from, lift };
    el.style.top = `${Math.round(y)}px`;
    setSide(from);
  };
  /** Takes the camera, or takes it back in the middle of a movement: the way to the place then stays the same. */
  const begin = (held: boolean, from: Side = 1, at?: number) => {
    clearTimeout(timer.current);
    const handle = map.current;
    if (!handle) return null;
    thrown.current = null;
    if (peeking.current) {
      peeking.current = false;
      setPeeks(false);
      out.set(0);
    }
    // The other thumb: the wheel comes out again on its side.
    if (now.current && seat.current.side !== from) {
      now.current = null;
      out.set(0);
    }
    if (now.current) now.current.held = held;
    else {
      const view = { ...handle.center(), zoom: handle.zoom() };
      const to = aim();
      setTarget(to);
      turn.set(turnAt(view.zoom));
      stand(from, at);
      now.current = { from: view, aim: to, held, start: turn.p, at: turn.p };
    }
    now.current.start = now.current.at = Math.min(LAST, turn.p);
    setNear(nearestLevel(turn.p));
    if (!held) out.tune(SPRINGS.tab).to(1);
    latest.current.onHold(true);
    // Whoever has found it by himself does not have to be told.
    if (!storage.get(HINTED)) void storage.set(HINTED, '1');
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
    if ((after > LAST && before <= LAST) || (after < 0 && before >= 0)) feel('kres');
    else if (crossed) feel('klocek');
    else if (Math.floor(before * TEETH) !== Math.floor(after * TEETH)) feel('przeskok');
  };

  const step = (by: 1 | -1) => {
    const use = begin(false);
    if (!use) return;
    const at = going.current ?? use.start;
    const next = by > 0 ? Math.floor(at + 0.02) + 1 : Math.ceil(at - 0.02) - 1;
    if (next < 0 || next > LAST) {
      feel('kres');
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
  const pulled = useRef(0);
  const hand = useRef<EdgeHandlers>(null!);
  useLayoutEffect(() => {
    hand.current = {
      onStart(from, { y, dy }) {
        const began = y - dy;
        room.current = { up: Math.max(40, began - 28), down: Math.max(40, window.innerHeight - began - 28) };
        going.current = null;
        if (!begin(true, from, y)) return false;
        pulled.current = out.p * PULL;
        feel('dotyk');
        return true;
      },
      onMove(dy) {
        const use = now.current;
        if (!use?.held) return;
        const next = turnBy(use.start, dy, room.current);
        tell(use.at, next);
        // It comes out as far as the thumb has pulled it, and then stays.
        pulled.current = Math.max(pulled.current, Math.abs(dy));
        out.set(clamp(pulled.current / PULL, PEEPS, 1));
        use.at = next;
        if (next >= LAST + INSIDE - 0.02 && use.aim) return enter(use.aim.id);
        turn.set(shownAt(next));
      },
      onEnd(vy) {
        const use = now.current;
        if (!use?.held) return;
        const speed = -vy * PER_PX;
        const rest = clamp(Math.min(LAST, use.at) + clamp(speed * THROW, -1, 1), 0, LAST);
        const close = nearestLevel(rest);
        if (Math.abs(rest - use.at) > 0.1) thrown.current = turn.p;
        turn.tune(SPRINGS.page).to(Math.abs(rest - close) < FALLS ? close : rest);
        end();
      },
      onTouch() {
        if (!now.current || now.current.held) return;
        thrown.current = going.current = now.current = null;
        turn.set(turn.p);
        end();
        map.current?.look(null);
      },
    };
  });
  useEffect(() => {
    const box = root.current?.parentElement;
    if (!box) return;
    return watchEdges(box, {
      onStart: (from, at) => hand.current.onStart(from, at),
      onMove: (dy) => hand.current.onMove(dy),
      onEnd: (vy) => hand.current.onEnd(vy),
      onTouch: () => hand.current.onTouch(),
    });
  }, []);
  const keys = (event: KeyboardEvent) => {
    const by = event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowDown' || event.key === 'ArrowLeft' ? -1 : 0;
    const to = !by && event.key === 'Enter' && level === LAST ? aim() : null;
    if (by) step(by);
    else if (to) enter(to.id);
    else return;
    event.preventDefault();
  };

  const word = (name: Level): string => (name === 'district' ? (target?.district ?? t('levelDistrictSub')) : name === 'door' ? (target?.name ?? t('levelDoorSub')) : t(name === 'city' ? 'levelCitySub' : 'levelStreetSub'));
  const skin = hue === undefined ? null : barwa(hue);
  return (
    <>
      <div ref={root} className="dial" data-side={sideOf(side)} aria-hidden="true" {...skin}>
        <Disc side={side} ref={wheel} />
        <i ref={mark} className="dial-mark" style={{ [sideOf(side)]: R - BEHIND + 3 }} />
        {LEVELS.map((name, i) => (
          <span key={name} ref={(el) => void (names.current[i] = el)} className="dial-name" data-on={near === i || undefined}>
            <b>{t(`level_${name}`)}</b>
            <small>{word(name)}</small>
          </span>
        ))}
      </div>
      {peeks ? <div ref={twin} className="dial" data-side={sideOf(-side as Side)} aria-hidden="true" {...skin}><Disc side={-side as Side} /></div> : null}
      {/* For a keyboard and a screen reader: nothing is seen and no finger is stopped. */}
      <div className="grip">
        <button type="button" aria-label={t('closer')} aria-disabled={level === LAST || undefined} onClick={() => step(1)} />
        <span role="slider" tabIndex={0} className="grip-key" aria-label={t('dial')} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={LAST} aria-valuenow={level} aria-valuetext={t(`level_${LEVELS[level] ?? 'city'}`)} onKeyDown={keys} />
        <button type="button" aria-label={t('farther')} aria-disabled={level === 0 || undefined} onClick={() => step(-1)} />
      </div>
    </>
  );
}

const sideOf = (side: Side): 'left' | 'right' => (side < 0 ? 'left' : 'right');

/** The wheel itself, its teeth and the light over the door. */
function Disc({ side, ref }: { side: Side; ref?: Ref<SVGGElement> }) {
  return (
    <svg className="dial-wheel" width={2 * R} height={2 * R} viewBox={`${-R} ${-R} ${2 * R} ${2 * R}`} style={{ [sideOf(side)]: -R - BEHIND, top: -R }}>
      <circle r={R} className="dial-face" />
      <g ref={ref}>
        <path className="dial-door" d={arc(LAST * APART + 2, (LAST + INSIDE) * APART + 5, R - 9)} />
        {TICKS.map((i) => {
          const big = i % TEETH === 0;
          const angle = (i / TEETH) * APART * RAD;
          const [x, y] = [-Math.cos(angle), Math.sin(angle)];
          const [outer, inner] = [R - 9, R - (big ? 40 : i % (TEETH / 2) === 0 ? 27 : 20)];
          return <path key={i} className="dial-tick" data-big={big || undefined} d={`M${(x * outer).toFixed(2)} ${(y * outer).toFixed(2)}L${(x * inner).toFixed(2)} ${(y * inner).toFixed(2)}`} />;
        })}
      </g>
    </svg>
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
