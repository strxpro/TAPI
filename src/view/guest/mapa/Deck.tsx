/**
 * Places from the nearest on, thrown sideways over the map. One spring moves the cards, the light behind the top of the screen and
 * the map: between two cards the map is between their two pins. `null` from `place` = something without a pin, the map waits.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { metresBetween } from '../../api';
import type { LatLng } from '../../api/contract';
import { feel } from '../../feel/feel';
import { PullFeel } from '../../feel/pull';
import { useT } from '../../i18n/core';
import type { CityMapHandle } from '../../map';
import { clamp, lerp, onDraw, rubber, Spring, SPRINGS, useDrag, wake } from '../../motion';
import type { DragHandlers } from '../../motion/gestures';
import { paint, type Barwa } from '../../theme';
import { copy } from './copy';

export interface DeckItem extends LatLng {
  id: string;
  name: string;
  hue: Barwa;
}
interface Props<T extends DeckItem> {
  items: readonly T[];
  /** Whose card is in the middle. Another one from outside: the deck goes there and leaves the map alone. */
  chosen: string | null;
  /** The finger has put another card in the middle. The map is already there. */
  onChoose(id: string): void;
  map: RefObject<CityMapHandle | null>;
  /** Two sheets, one over the other: the light of the two places next to each other. */
  sky: RefObject<HTMLElement | null>;
  width: number;
  height: number;
  /** Up and down belongs to the panel. */
  pull: DragHandlers;
  card(item: T, middle: boolean): ReactNode;
  label: string;
}

const GAP = 10;
/** Two pins farther apart than this on the screen: the map rises on the way between them, or houses would blur past, px. */
const HOP = 420;
/** Metres in a pixel at zoom 0 on the equator. */
const GROUND_M = 78271.517;
/** Farther than so many cards the deck does not run past all of them. */
const FAR = 2;
/** So much of the way to the next card and it is the next card. */
const ENOUGH = 0.3;

/** How much higher the map goes between two pins, levels of zoom. */
function rise(a: LatLng, b: LatLng, zoom: number): number {
  const px = metresBetween(a, b) / ((GROUND_M * Math.cos((a.lat * Math.PI) / 180)) / 2 ** zoom);
  return clamp(Math.log2(px / HOP), 0, 3);
}

export function Deck<T extends DeckItem>({ items, chosen, onChoose, map, sky, width, height, pull, card, label }: Props<T>) {
  const t = useT(copy);
  const found = items.findIndex(({ id }) => id === chosen);
  const [pos] = useState(() => new Spring(Math.max(0, found), SPRINGS.swipe));
  const [at, setAt] = useState(Math.max(0, found));
  const cards = useRef(new Map<string, HTMLElement>());
  const list = useRef(items);
  const last = items.length - 1;
  const now = clamp(at, 0, Math.max(0, last));
  const step = width + GAP;
  /** The map goes with the finger: from where it stood, and how high. */
  const lead = useRef<{ i: number; dx: number; dy: number; zoom: number } | null>(null);

  // Another order, another filter, or a pin that was touched: the chosen one stands in the middle.
  useLayoutEffect(() => {
    const order = list.current !== items;
    list.current = items;
    const there = Math.max(0, found);
    if (lead.current && !order) return;
    if (order) {
      lead.current = null;
      pos.set(there);
      setAt(there);
    } else if (Math.round(pos.t) !== there) {
      if (Math.abs(there - pos.p) > FAR) pos.set(there + (there > pos.p ? -1.3 : 1.3));
      pos.tune(SPRINGS.swipe).to(there);
      setAt(there);
    }
  }, [items, found, pos]);

  const draw = useCallback(() => {
    const p = pos.p;
    const all = list.current;
    all.forEach(({ id }, i) => {
      const el = cards.current.get(id);
      if (!el) return;
      const d = i - p;
      const off = Math.abs(d) > 1.6;
      el.style.visibility = off ? 'hidden' : 'visible';
      el.style.transform = `translateX(${(d * step).toFixed(1)}px) scale(${(1 - 0.05 * Math.min(1, Math.abs(d))).toFixed(4)})`;
    });
    const low = clamp(Math.floor(p), 0, Math.max(0, all.length - 1));
    const part = clamp(p - low, 0, 1);
    const [a, b] = [all[low], all[low + 1] ?? all[low]];
    const [under, over] = sky.current ? [...sky.current.children] : [];
    const dye = (el: Element | undefined, one: T | undefined) => {
      if (el instanceof HTMLElement && one && el.dataset.of !== one.id) {
        el.dataset.of = one.id;
        paint(el, one.hue);
      }
    };
    dye(under, a);
    dye(over, b);
    if (over instanceof HTMLElement) over.style.opacity = part.toFixed(3);
    const near = clamp(Math.round(p), 0, Math.max(0, all.length - 1));
    const way = lead.current;
    if (way) setAt((was) => (was === near ? was : near));
    if (!way || !a || !b) return;
    // Where the map stood when the finger came is let go of on the way to the next pin.
    const left = clamp(1 - Math.abs(p - way.i), 0, 1);
    map.current?.look({ lat: lerp(a.lat, b.lat, part) + way.dy * left, lng: lerp(a.lng, b.lng, part) + way.dx * left, zoom: way.zoom - rise(a, b, way.zoom) * 4 * part * (1 - part) });
    if (!pos.still || held.current) return;
    lead.current = null;
    map.current?.look(null);
  }, [pos, step, map, sky]);
  useLayoutEffect(draw);
  useEffect(() => {
    const off = onDraw(draw);
    wake();
    return () => {
      off();
      if (lead.current) map.current?.look(null);
      lead.current = null;
    };
  }, [draw, map]);

  const settle = useRef(onChoose);
  settle.current = onChoose;
  const go = (next: number, velocity?: number) => {
    const goal = clamp(next, 0, last);
    const one = items[goal];
    if (goal !== found) feel('zatrzask');
    pos.tune(SPRINGS.swipe).to(goal, velocity);
    if (one && one.id !== chosen) settle.current(one.id);
    wake();
  };
  const begin = () => {
    const handle = map.current;
    const i = clamp(Math.round(pos.p), 0, last);
    const one = items[i];
    if (!handle || !one || lead.current) return;
    const centre = handle.center();
    lead.current = { i, dx: centre.lng - one.lng, dy: centre.lat - one.lat, zoom: handle.zoom() };
  };
  const held = useRef(false);
  const from = useRef(0);
  const up = useRef(false);
  const [touch] = useState(() => new PullFeel());
  const drag = useDrag({
    axis: 'both', slop: 7,
    onStart(move) {
      up.current = Math.abs(move.dy) > Math.abs(move.dx) || items.length < 2;
      if (up.current) return pull.onStart?.(move);
      pos.stop();
      held.current = true;
      from.current = pos.p + move.dx / step;
      touch.begin();
      begin();
      return true;
    },
    onMove(move) {
      if (up.current) return pull.onMove(move);
      const p = from.current - move.dx / step;
      touch.move(p - Math.round(from.current), ENOUGH, p < -0.12 || p > last + 0.12);
      pos.set(p < 0 ? -rubber(-p * step, step) / step : p > last ? last + rubber((p - last) * step, step) / step : p);
    },
    onEnd(move) {
      if (up.current) return pull.onEnd(move);
      held.current = false;
      const was = Math.round(from.current);
      const goal = Math.abs(move.vx) > 250 ? was - Math.sign(move.vx) : Math.abs(pos.p - was) > ENOUGH ? was + Math.sign(pos.p - was) : was;
      go(clamp(goal, was - 1, was + 1), -move.vx / step);
    },
  });
  const press = (by: 1 | -1) => {
    begin();
    go(now + by);
  };
  return (
    <section className="deck" aria-roledescription="carousel" aria-label={label} {...drag} style={{ ...drag.style, height }}>
      {items.map((one, i) => (Math.abs(i - now) > 2 ? null : (
        <div key={one.id} ref={(el) => void (el ? cards.current.set(one.id, el) : cards.current.delete(one.id))} className="deck-one" inert={i !== now} style={{ width, marginLeft: -width / 2 } as CSSProperties}>{card(one, i === now)}</div>
      )))}
      <button type="button" className="k-sr" onClick={() => press(-1)} disabled={now === 0}>{t('before')}</button>
      <button type="button" className="k-sr" onClick={() => press(1)} disabled={now >= last}>{t('after')}</button>
    </section>
  );
}
