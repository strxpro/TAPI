import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { VenueKind } from '../api/contract';
import { feel } from '../feel/feel';
import { useT } from '../i18n/core';
import { useDrag } from '../motion/gestures';
import { clamp, onDraw, Spring, SPRINGS } from '../motion/spring';
import { copy } from './copy';
import { Icon } from './icons';
import type { Picture } from './okno/picture';
import { PIN, pinPath } from './okno/shape';
import { watchSize } from './okno/watch';
import { Rzecz } from './Rzecz';

export interface StolProps {
  /** How many sit at it. */
  people: number;
  onPeople(people: number): void;
  /** What the table can be asked for. Default 8, at most 12. */
  max?: number;
  /** One place, or a few to swipe between. */
  tables: readonly { id: string; picture?: Picture; kind?: VenueKind }[];
  at?: number;
  onAt?(at: number): void;
  /** Height of the room, px. The table fits itself into it; under `FLAT` the chairs are too small for a finger and only show who sits. Default: as much as the phone can spare. */
  height?: number;
  /** What is being asked for, for a screen reader: "Stolik w Mlasku". */
  label: string;
  children?: ReactNode;
}

const CHAIR = 44;
const PATH = pinPath(CHAIR);
/** From the middle of the plate to the middle of a chair, and how high the drawing was made. */
const RADIUS = 122;
const HIGH = 300;
/** A low phone has to show the days and the hours too. */
const LOW_PHONE = 740;
const [TALL, SMALL, FLAT] = [262, 150, 180];
/** A small table: its chairs stay big enough to be seen as people, so they stand further from the plate. */
const FLAT_HIGH = 330;
const [PLATE, FLAT_CHAIR, GAP] = [92, 1.35, 4];
/** From one table to the next, px of a finger. */
const STEP = 262;

/** Who sits first: two chairs across the table, then those between them. */
const order = (seats: number): number[] => {
  const half = Math.ceil(seats / 2);
  return Array.from({ length: half }, (_, i) => (i * 2) % half + (i * 2 >= half && half % 2 === 0 ? 1 : 0)).flatMap((i) => [i, i + half]).filter((i) => i < seats);
};

/** A table seen from above. A chair that is filled is somebody; a touch sits a person down or lets them go. */
export function Stol({ people, onPeople, max = 8, tables, at = 0, onAt, height = innerHeight < LOW_PHONE ? SMALL : TALL, label, children }: StolProps) {
  const t = useT(copy);
  const seats = clamp(max, 2, 12);
  const flat = height < FLAT;
  const zone = useRef<HTMLDivElement>(null);
  const plates = useRef<(HTMLDivElement | null)[]>([]);
  const chairs = useRef<(HTMLButtonElement | null)[]>([]);
  const [sits, setSits] = useState<ReadonlySet<number>>(() => new Set(order(seats).slice(0, clamp(people, 1, seats))));
  const [pos] = useState(() => new Spring(at, SPRINGS.swipe));
  const pops = useRef<Spring[]>([]);
  while (pops.current.length < seats) pops.current.push(new Spring(sits.has(pops.current.length) ? 1 : 0, SPRINGS.pop));
  // The number was changed elsewhere (a stepper, a saved plan): the chairs follow.
  if (sits.size !== clamp(people, 1, seats)) {
    const all = order(seats);
    const next = new Set([...sits].filter((i) => i < seats));
    for (const i of all) if (next.size < people) next.add(i);
    for (const i of all.toReversed()) if (next.size > Math.max(1, people)) next.delete(i);
    setSits(next);
  }
  const width = useRef(350);
  const seen = useRef('');
  const draw = useCallback(() => {
    const k = flat ? height / FLAT_HIGH : Math.min(1.12, height / HIGH);
    const key = `${pos.p.toFixed(4)},${pops.current.map((pop) => pop.p.toFixed(3)).join()},${width.current},${k},${seats}`;
    if (key === seen.current) return;
    seen.current = key;
    const cx = width.current / 2;
    const cy = height / 2;
    const r = flat ? (PLATE + (CHAIR * PIN * FLAT_CHAIR) / 2) * k + GAP : RADIUS * k;
    plates.current.forEach((plate, i) => {
      if (!plate) return;
      const off = i - pos.p;
      plate.style.visibility = Math.abs(off) < 1.3 ? 'visible' : 'hidden';
      plate.style.transform = `translate(${(cx + off * STEP * Math.max(k, 0.86)).toFixed(2)}px, ${cy}px) scale(${((1 - 0.14 * Math.min(1, Math.abs(off))) * k).toFixed(4)}) rotate(${(off * 24).toFixed(2)}deg)`;
    });
    const away = Math.min(1, Math.abs(pos.p - Math.round(pos.p)) * 3.2);
    const small = Math.min(1, 8.6 / seats);
    chairs.current.forEach((chair, i) => {
      const pop = pops.current[i];
      if (!chair || !pop) return;
      const angle = ((i + 0.5) / seats) * Math.PI * 2;
      const far = r * (1 + away * 0.12);
      chair.style.transform = `translate(${(cx + Math.cos(angle) * far - CHAIR / 2).toFixed(2)}px, ${(cy + Math.sin(angle) * far - (CHAIR * PIN) / 2).toFixed(2)}px) rotate(${((angle * 180) / Math.PI + 90).toFixed(1)}deg) scale(${((flat ? k * FLAT_CHAIR : Math.max(k, 0.9)) * small * (1 - away * 0.4)).toFixed(3)})`;
      chair.style.opacity = String(1 - away * 0.85);
      const person = chair.lastElementChild as SVGElement;
      person.style.transform = `translateY(${((1 - Math.min(1, pop.p)) * -34).toFixed(1)}px) scale(${Math.max(0, pop.p).toFixed(3)})`;
    });
  }, [height, flat, seats, pos]);
  useLayoutEffect(() => {
    const off = onDraw(draw);
    const offSize = zone.current
      ? watchSize(zone.current, ({ w }) => {
          width.current = w;
          draw();
        })
      : undefined;
    seen.current = '';
    if (zone.current) width.current = zone.current.clientWidth;
    draw();
    return () => {
      off();
      offSize?.();
    };
  }, [draw]);
  useEffect(() => () => [pos, ...pops.current].forEach((spring) => spring.stop()), [pos]);
  useEffect(() => {
    pops.current.forEach((pop, i) => (sits.has(i) ? pop.tune(SPRINGS.pop).to(1) : pop.tune(SPRINGS.press).to(0)));
  }, [sits]);
  useEffect(() => void pos.tune(SPRINGS.swipe).to(at), [at, pos]);

  const toggle = (i: number) => {
    const next = new Set(sits);
    if (next.has(i)) {
      if (next.size === 1) {
        feel('odmowa');
        return void pops.current[i]?.to(1, 6);
      }
      next.delete(i);
      feel('dotyk');
    } else {
      next.add(i);
      feel('wybor');
    }
    setSits(next);
    onPeople(next.size);
  };
  /** One more or one less, and a chair fills or empties by itself. */
  const by = (step: number) => {
    const next = clamp(sits.size + step, 1, seats);
    feel(next === sits.size ? 'opor' : 'dotyk');
    if (next !== sits.size) onPeople(next);
  };
  const last = tables.length - 1;
  const from = useRef(0);
  const go = (next: number, velocity = 0) => {
    const goal = clamp(next, 0, last);
    if (goal !== at) {
      feel('zatrzask');
      onAt?.(goal);
    }
    pos.tune(SPRINGS.swipe).to(goal, velocity);
  };
  const drag = useDrag({
    axis: 'x',
    slop: 8,
    disabled: last < 1,
    onStart: () => void (from.current = pos.p),
    onMove({ dx }) {
      const p = from.current - dx / STEP;
      pos.set(p < 0 ? p * 0.3 : p > last ? last + (p - last) * 0.3 : p);
    },
    onEnd({ vx }) {
      const was = Math.round(from.current);
      go(clamp(Math.abs(vx) > 250 ? was - Math.sign(vx) : Math.round(pos.p), was - 1, was + 1), -vx / STEP);
    },
  });
  const keys = (event: KeyboardEvent) => {
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!by || last < 1) return;
    event.preventDefault();
    go(at + by);
  };
  return (
    <div className="stol" role="group" aria-label={label}>
      <div ref={zone} className="stol-zone" data-flat={flat || undefined} style={{ height, ...(last > 0 && drag.style) }} onPointerDown={last > 0 ? drag.onPointerDown : undefined} onKeyDown={keys}>
        {tables.map(({ id, picture, kind }, i) => (
          <div key={id} ref={(el) => void (plates.current[i] = el)} className="stol-plate">
            <i />
            {Math.abs(i - at) < 2 ? <Rzecz picture={picture ?? null} {...(kind && { kind })} size={kind && !picture ? 112 : 136} field /> : null}
          </div>
        ))}
        {Array.from({ length: seats }, (_, i) => (
          <button key={i} ref={(el) => void (chairs.current[i] = el)} type="button" className="stol-chair" data-press="" {...(flat && { tabIndex: -1, 'aria-hidden': true })} aria-pressed={sits.has(i)} aria-label={`${t('chair', { n: i + 1 })}, ${sits.has(i) ? t('chairTaken') : t('chairFree')}`} onClick={() => toggle(i)}>
            <svg viewBox={`0 0 ${CHAIR} ${CHAIR * PIN}`} aria-hidden="true"><path d={PATH} /></svg>
            <svg viewBox={`0 0 ${CHAIR} ${CHAIR * PIN}`} aria-hidden="true"><path d={PATH} /></svg>
          </button>
        ))}
      </div>
      {/* The chairs are a picture that can be touched; who would not guess it has the plain way under them. */}
      <div className="stol-row">
        <button type="button" className="stol-by" data-press="" aria-label={t('less')} aria-disabled={sits.size <= 1 || undefined} onClick={() => by(-1)}><Icon name="minus" size={20} weight={2.6} /></button>
        <p className="stol-says" aria-live="polite">{children ?? <b key={sits.size}>{sits.size}</b>}</p>
        <button type="button" className="stol-by" data-press="" aria-label={t('more')} aria-disabled={sits.size >= seats || undefined} onClick={() => by(1)}><Icon name="plus" size={20} weight={2.6} /></button>
      </div>
    </div>
  );
}
