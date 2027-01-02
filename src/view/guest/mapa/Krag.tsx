/**
 * The circle of minutes: a rubber ring that lies on the ground around me. The ball on its edge goes under the thumb 1:1, the ring runs
 * after it like gum and the town underneath steps back, so what is inside is always seen whole. Places inside stand up as signs, the
 * rest lies flat as dots (drawn here, on one canvas under the pins).
 */
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as Press, type Ref, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { metresBetween } from '../../api';
import type { LatLng } from '../../api/contract';
import { useT } from '../../i18n/core';
import { feel } from '../../kit';
import { useOnScreen, type CityMapHandle } from '../../map';
import { calm, clamp, move, onDraw, Spring, SPRINGS, wake } from '../../motion';
import { barwa, hueFor, type Barwa } from '../../theme';
import { copy } from './copy';
import { minutesOf, perPx, STOPS, WHOLE, zoomFor, type Reach } from './minutes';
import './krag.css';

export interface Dot extends LatLng {
  id: string;
  hue: Barwa;
}
export interface KragHandle {
  /** The place whose dot is there, px from the corner of the map. */
  dotAt(at: { x: number; y: number }): string | null;
  /** The map comes so close that the ring fills what is free. */
  frame(ms?: number): void;
  /** To another rest, as if it had been pulled there. */
  pull(stop: number): void;
}
interface Props {
  ref?: Ref<KragHandle>;
  map: RefObject<CityMapHandle | null>;
  /** Lies on the ground, under the pins. */
  ground: HTMLElement | null;
  /** The room of the map: the ring can be caught anywhere on its edge. */
  room: RefObject<HTMLElement | null>;
  centre: LatLng;
  /** Which of `STOPS`; `WHOLE`: no ring. */
  stop: number;
  onStop(stop: number): void;
  /** The radius at the moment, metres; `null` when it rests again. */
  onPull(metres: number | null): void;
  onHold(held: boolean): void;
  /** Every place of the map: outside of the ring each is a dot. */
  dots: readonly Dot[];
  /** Not this one: it stands on the map as a sign. */
  chosen: string | null;
  /** Px for metres and back. */
  reach: Reach;
  /** How many are inside, and how many of them are open, for so many metres. */
  count(metres: number): { all: number; open: number };
  free: { top: number; bottom: number };
  width: number;
  height: number;
  hue: Barwa;
  /** The land of the map: what lies outside goes pale in this colour. */
  land: string;
  /** What is farther than the ring lies on the map as dots, also when the ring itself is away. */
  flat: boolean;
  shown: boolean;
}

const RAD = Math.PI / 180;
const M_LAT = 111_320;
/** The ball rests down on the right, where a thumb is; 0 is east, 90 south. */
const REST = 52;
const CORNERS = 72;
/** A finger so close to the edge has caught it, px. */
const EDGE = 24;
/** The edge that is not held stays so much behind the held one. */
const LAGS = 0.075;
/** How wide the piece is that goes out with the ball, radians. */
const WIDE = 0.62;
const SLOP = 5;
/** From the edges of what is free the ball stays so far, px. */
const KEEPS = { x: 40, top: 34, bottom: 30 } as const;
const DOT = 6.5;

const along = ({ lat, lng }: LatLng, metres: number, angle: number): LatLng =>
  ({ lat: lat - (Math.sin(angle) * metres) / M_LAT, lng: lng + (Math.cos(angle) * metres) / (M_LAT * Math.cos(lat * RAD)) });
const apart = (a: number, b: number): number => Math.abs(((a - b + Math.PI * 3) % (2 * Math.PI)) - Math.PI);

export function Krag({ ref, map, ground, room, centre, stop, onStop, onPull, onHold, dots, chosen, reach, count, free, width, height, hue, land, flat, shown }: Props) {
  const t = useT(copy);
  const canvas = useRef<HTMLCanvasElement>(null);
  const ball = useRef<HTMLButtonElement>(null);
  const number = useRef<HTMLElement>(null);
  const unit = useRef<HTMLElement>(null);
  const said = useRef<HTMLSpanElement>(null);
  const [held, setHeld] = useState(false);
  const { now: seen } = useOnScreen(room);
  const [{ r, gum, there, turn }] = useState(() => ({
    /** Px of the ground from the middle to the edge, as if the map stood just right for it. */
    r: new Spring(reach.at(stop), SPRINGS.tab),
    gum: new Spring(0, SPRINGS.gum),
    there: new Spring(0, SPRINGS.tab),
    turn: new Spring(REST * RAD, SPRINGS.tab),
  }));
  /** The hand that has it, or the way back after it. */
  const use = useRef<{ held: boolean; bias: number; off: LatLng; since: number; grab: number; from: { x: number; y: number }; moved: boolean; minute: number; stop: number; edge: boolean } | null>(null);
  const latest = useRef({ centre, stop, dots, chosen, count, free, land, flat, shown, onStop, onPull, onHold, reach, hue });
  useLayoutEffect(() => {
    latest.current = { centre, stop, dots, chosen, count, free, land, flat, shown, onStop, onPull, onHold, reach, hue };
  });

  /** 1 → 0 while the map comes from where it was to where the ring wants it. */
  const left = (now: { since: number }) => (calm() ? 0 : (1 - clamp((performance.now() - now.since) / 380, 0, 1)) ** 3);

  const metresNow = () => {
    const { reach: far, stop: rest } = latest.current;
    return use.current ? far.metres(r.p - use.current.bias * left(use.current)) : far.metres(far.at(rest));
  };

  const say = useCallback((metres: number) => {
    const { count: of, reach: far, stop: rest } = latest.current;
    const whole = use.current ? far.stop(r.p) === WHOLE : rest === WHOLE;
    const minutes = Math.max(1, Math.round(minutesOf(metres)));
    const { all, open } = of(whole ? Infinity : metres);
    const put = (el: HTMLElement | null, text: string) => void (el && el.textContent !== text && (el.textContent = text));
    put(number.current, whole ? '∞' : String(minutes));
    put(unit.current, whole ? t('wholeTown') : 'min');
    put(said.current, open ? t('ringOpen', { count: open }) : t('ringPlaces', { count: all }));
    ball.current?.toggleAttribute('data-whole', whole);
    return minutes;
  }, [r, t]);

  const draw = useCallback(() => {
    const [handle, sheet, knob] = [map.current, canvas.current, ball.current];
    if (!handle || !sheet?.width || !knob) return;
    const { centre: at, dots: all, chosen: mine, land: pale, free: room4 } = latest.current;
    const middle = handle.point(at);
    if (!middle) return;
    const metres = metresNow();
    const pen = sheet.getContext('2d');
    if (!pen) return;
    const ratio = sheet.width / width;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);
    const on = clamp(there.p, 0, 1);
    knob.style.visibility = on < 0.02 ? 'hidden' : 'inherit';
    const dotted = latest.current.flat;
    if (on < 0.01 && !dotted) return;
    const [full, white] = [dye(latest.current.hue), WHITE()];
    // The ring: where it is held it goes out to the ball, the rest runs after it.
    const whole = latest.current.reach.at(WHOLE);
    const gone = clamp((r.p - whole * 0.93) / (whole * 0.07), 0, 1);
    const size = metres * (0.62 + 0.38 * on);
    const path = new Path2D();
    for (let i = 0; on > 0 && i < CORNERS; i++) {
      const angle = (i / CORNERS) * 2 * Math.PI;
      const out = 1 - gum.p * LAGS * (1 - Math.exp(-((apart(angle, turn.p) / WIDE) ** 2)));
      const p = handle.point(along(at, size * out, angle));
      if (!p) return;
      if (i) path.lineTo(p.x, p.y);
      else path.moveTo(p.x, p.y);
    }
    path.closePath();
    if (gone < 1 && on > 0) {
      const veil = new Path2D(path);
      veil.rect(0, 0, width, height);
      pen.globalAlpha = 0.5 * on * (1 - gone);
      pen.fillStyle = pale;
      pen.fill(veil, 'evenodd');
      pen.lineJoin = 'round';
      pen.globalAlpha = on * (1 - gone);
      pen.strokeStyle = white;
      pen.lineWidth = 11 + 3 * gum.p;
      pen.stroke(path);
      pen.strokeStyle = full;
      pen.lineWidth = 6.5 + 2.5 * gum.p;
      pen.stroke(path);
    }
    // What is outside lies flat: far places are small, as everything there is.
    pen.globalAlpha = dotted ? 1 : on;
    if (gone < 1) for (const dot of all) {
      if (dot.id === mine || metresBetween(at, dot) <= metres) continue;
      const p = handle.point(dot);
      if (!p || p.x < -12 || p.y < -12 || p.x > width + 12 || p.y > height + 12) continue;
      const big = DOT * clamp(p.scale, 0.6, 1.3);
      pen.beginPath();
      pen.arc(p.x, p.y, big + 2.4, 0, 2 * Math.PI);
      pen.fillStyle = white;
      pen.fill();
      pen.beginPath();
      pen.arc(p.x, p.y, big, 0, 2 * Math.PI);
      pen.fillStyle = dye(dot.hue);
      pen.fill();
    }
    const end = handle.point(along(at, size, turn.p)) ?? middle;
    const [x, y] = [clamp(end.x, KEEPS.x, width - KEEPS.x), clamp(end.y, room4.top + KEEPS.top, height - room4.bottom - KEEPS.bottom)];
    move(knob, `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(0.4 + 0.6 * on).toFixed(3)})`);
    knob.style.opacity = on.toFixed(2);
    say(metres);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, width, height, say]);

  /** The map under the ring, so that its edge stays exactly under the finger. */
  const lead = useCallback(() => {
    const now = use.current;
    const handle = map.current;
    if (!now || !handle || !now.moved) return;
    const { centre: at, reach: far } = latest.current;
    const k = left(now);
    const metres = far.metres(r.p - now.bias * k);
    handle.look({ lat: at.lat + now.off.lat * k, lng: at.lng + now.off.lng * k, zoom: zoomFor(at.lat, metres, r.p) });
    if (now.held) {
      const [minute, rest] = [Math.round(minutesOf(metres)), far.stop(r.p)];
      if (rest !== now.stop) feel('klocek');
      else if (minute !== now.minute) feel('przeskok');
      [now.minute, now.stop] = [minute, rest];
      latest.current.onPull(rest === WHOLE ? Infinity : metres);
      return;
    }
    if (!r.still || k > 0) return void wake();
    use.current = null;
    handle.look(null);
    latest.current.onPull(null);
    latest.current.onHold(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, r]);

  useLayoutEffect(() => {
    const sheet = canvas.current;
    if (!sheet || !ground) return;
    // A tab nobody sees keeps no picture.
    const ratio = seen ? Math.min(1.75, window.devicePixelRatio || 1) : 0;
    sheet.width = Math.round(width * ratio);
    sheet.height = Math.round(height * ratio);
    draw();
  }, [ground, width, height, draw, seen]);
  useEffect(() => {
    const off = [onDraw(() => (lead(), draw())), map.current?.onFrame(draw)];
    wake();
    return () => off.forEach((undo) => undo?.());
  }, [draw, lead, map, ground]);
  useEffect(draw);
  useEffect(() => {
    there.tune(shown ? SPRINGS.gum : SPRINGS.shrink);
    if (calm()) there.set(shown ? 1 : 0);
    else there.to(shown ? 1 : 0);
    wake();
  }, [shown, there]);
  useEffect(() => {
    if (!use.current) r.set(reach.at(stop));
  }, [reach, stop, r]);
  useEffect(() => () => [r, gum, there, turn].forEach((spring) => spring.stop()), [r, gum, there, turn]);

  useImperativeHandle(ref, () => ({
    dotAt({ x, y }) {
      const { centre: at, dots: all, chosen: mine } = latest.current;
      if (latest.current.stop === WHOLE || !latest.current.flat) return null;
      const metres = metresNow();
      let best: { id: string; far: number } | null = null;
      for (const dot of all) {
        if (dot.id === mine || metresBetween(at, dot) <= metres) continue;
        const p = map.current?.point(dot);
        const far = p ? Math.hypot(p.x - x, p.y - y) : Infinity;
        if (far < 24 && (!best || far < best.far)) best = { id: dot.id, far };
      }
      return best?.id ?? null;
    },
    frame(ms) {
      const { centre: at, reach: far, stop: rest } = latest.current;
      const px = far.at(rest);
      void map.current?.flyTo(at, { zoom: zoomFor(at.lat, far.metres(px), px), ...(ms !== undefined && { ms }) });
    },
    pull: (to) => hands.current.goTo(to),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [map]);

  /* ── in the hand ── */

  /** Where a finger is, seen from the middle: which way, and how many px of the ground away. */
  const polar = (x: number, y: number): { angle: number; px: number } | null => {
    const handle = map.current;
    const box = room.current?.getBoundingClientRect();
    const spot = box && handle?.ground({ x: x - box.left, y: y - box.top });
    if (!handle || !spot) return null;
    const { centre: at } = latest.current;
    const [dx, dy] = [(spot.lng - at.lng) * Math.cos(at.lat * RAD), at.lat - spot.lat];
    return { angle: Math.atan2(dy, dx), px: metresBetween(at, spot) / perPx(at.lat, handle.zoom()) };
  };
  const take = (x: number, y: number, edge: boolean) => {
    const handle = map.current;
    const p = polar(x, y);
    if (!handle || !p) return false;
    const { centre: at, reach: far, stop: rest } = latest.current;
    const metres = metresNow();
    const actual = metres / perPx(at.lat, handle.zoom());
    const { lat, lng } = handle.center();
    const again = use.current !== null;
    r.stop();
    r.set(actual);
    use.current = { held: true, bias: again ? 0 : actual - far.at(rest), off: again ? { lat: 0, lng: 0 } : { lat: lat - at.lat, lng: lng - at.lng }, since: performance.now(), grab: p.px - actual, from: { x, y }, moved: again, minute: Math.round(minutesOf(metres)), stop: far.stop(far.at(rest)), edge };
    return true;
  };
  const pull = (x: number, y: number) => {
    const now = use.current;
    if (!now?.held) return;
    if (!now.moved) {
      if (Math.hypot(x - now.from.x, y - now.from.y) < SLOP) return;
      now.moved = true;
      now.since = performance.now();
      setHeld(true);
      latest.current.onHold(true);
      gum.tune(SPRINGS.gum).to(1);
      feel('ugiecie');
    }
    const p = polar(x, y);
    if (!p) return;
    const { reach: far } = latest.current;
    const px = p.px - now.grab;
    r.set(px > far.most ? far.most + (px - far.most) * 0.18 : px < far.least ? far.least - (far.least - px) * 0.18 : px);
    // The ball is brought to the finger, never thrown there.
    let by = p.angle - turn.p;
    by = Math.atan2(Math.sin(by), Math.cos(by));
    turn.set(turn.p + by * (now.edge ? 1 : 0.35));
    wake();
  };
  const goTo = (rest: number) => {
    const { reach: far } = latest.current;
    if (!use.current) {
      const handle = map.current;
      if (!handle || !take(0, 0, false)) return;
      use.current!.moved = true;
    }
    const now = use.current!;
    now.held = false;
    latest.current.onStop(rest);
    if (calm()) r.set(far.at(rest));
    else r.tune(SPRINGS.tab).to(far.at(rest));
    gum.tune(SPRINGS.gum).to(0);
    turn.tune(SPRINGS.gum).to(REST * RAD + 2 * Math.PI * Math.round((turn.p - REST * RAD) / (2 * Math.PI)));
    wake();
  };
  const letGo = (tapped: boolean) => {
    const now = use.current;
    if (!now?.held) return;
    setHeld(false);
    if (!now.moved) {
      use.current = null;
      if (!tapped) return;
      feel('klocek');
      latest.current.onHold(true);
      return goTo((latest.current.stop + 1) % (WHOLE + 1));
    }
    feel('zatrzask');
    goTo(latest.current.reach.stop(r.p));
  };
  const hands = useRef({ take, pull, letGo, polar, goTo });
  hands.current = { take, pull, letGo, polar, goTo };

  const down = (event: Press<HTMLElement>) => {
    if (event.button) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    hands.current.take(event.clientX, event.clientY, false);
  };

  // The edge itself is as good as the ball: whoever puts a finger on it pulls the ring and not the map.
  useEffect(() => {
    const el = room.current;
    if (!el || !shown) return;
    let mine: number | null = null;
    const start = (event: PointerEvent) => {
      if (mine !== null) return event.stopPropagation();
      if (!event.isPrimary || latest.current.stop === WHOLE || (event.target instanceof Element && event.target.closest('button'))) return;
      const p = hands.current.polar(event.clientX, event.clientY);
      const handle = map.current;
      if (!p || !handle) return;
      const ring = metresNow() / perPx(latest.current.centre.lat, handle.zoom());
      // Only while the whole ring is about what one sees: from close its edge is a line nobody has asked for.
      if (ring > latest.current.reach.most * 1.25 || Math.abs(p.px - ring) > EDGE || !hands.current.take(event.clientX, event.clientY, true)) return;
      mine = event.pointerId;
      event.stopPropagation();
    };
    const move = (event: PointerEvent) => event.pointerId === mine && hands.current.pull(event.clientX, event.clientY);
    const end = (event: PointerEvent) => {
      if (event.pointerId !== mine) return;
      hands.current.letGo(false);
      // The touch events of the same finger come right after this one.
      setTimeout(() => void (mine = null), 0);
    };
    const quiet = (event: Event) => mine !== null && event.stopPropagation();
    el.addEventListener('pointerdown', start, true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    for (const name of ['touchstart', 'touchmove', 'mousedown'] as const) el.addEventListener(name, quiet, true);
    return () => {
      el.removeEventListener('pointerdown', start, true);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      for (const name of ['touchstart', 'touchmove', 'mousedown'] as const) el.removeEventListener(name, quiet, true);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, shown, map]);

  const key = (event: KeyboardEvent) => {
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const next = clamp(stop + by, 0, WHOLE);
    if (next === stop) return feel('kres');
    feel('klocek');
    goTo(next);
  };
  const { all, open } = count(stop === WHOLE ? Infinity : reach.metres(reach.at(stop)));
  const amount = open ? t('ringOpen', { count: open }) : t('ringPlaces', { count: all });
  return (
    <>
      {ground ? createPortal(<canvas ref={canvas} className="krag-ground" style={{ width, height }} aria-hidden="true" />, ground) : null}
      <button
        ref={ball} type="button" className="krag" data-held={held || undefined} data-own-drag="" role="slider" tabIndex={shown ? 0 : -1} inert={!shown} {...barwa(hue)}
        aria-label={t('ring')} aria-valuemin={0} aria-valuemax={WHOLE} aria-valuenow={stop} aria-valuetext={`${stop === WHOLE ? t('wholeTown') : t('ringMinutes', { count: STOPS[stop]! })}, ${amount}`}
        onPointerDown={down} onPointerMove={(event) => pull(event.clientX, event.clientY)} onPointerUp={() => letGo(true)} onPointerCancel={() => letGo(false)} onKeyDown={key}
      >
        <span className="krag-ball"><b ref={number} /><small ref={unit} /></span>
        <span ref={said} className="krag-say" />
      </button>
    </>
  );
}

/** The canvas needs the colour itself, not the name of a property: each is read once. */
const known = new Map<string, string>();
const dye = (what: Barwa): string => read(hueFor(what), '--full', String(barwaHue(what)));
const WHITE = (): string => read('white', '--white');
function read(name: string | number, token: string, hue?: string): string {
  const key = `${name}-${document.documentElement.dataset.theme}`;
  let colour = known.get(key);
  if (!colour) {
    const probe = document.createElement('i');
    if (hue) probe.dataset.hue = hue;
    probe.style.cssText = `position:absolute;visibility:hidden;color:var(${token})`;
    document.body.append(probe);
    colour = getComputedStyle(probe).color;
    probe.remove();
    known.set(key, colour);
  }
  return colour;
}
const barwaHue = (what: Barwa): number => {
  const made = barwa(what);
  return 'data-hue' in made ? made['data-hue'] : hueFor(what);
};
