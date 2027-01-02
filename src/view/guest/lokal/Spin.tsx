/**
 * A taste of the menu on a turning table: dishes on plates along its rim, the one in front biggest, its name and price on the table.
 * The table goes with the finger and runs out by itself; the dish in front opens, one beside it comes to the front.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { MenuItem } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { feel, Photo } from '../../kit';
import { watchSize } from '../../kit/okno/watch';
import { clamp, lerp, move, onDraw, Spring, SPRINGS, useDrag } from '../../motion';
import { copy } from './copy';
import { Thingy, usePrice, whole, type Place } from './Dish';
import type { Chosen } from './menu-more';

const PLATE = 178;
/** From the middle of the table to the middle of a plate, and how far along the rim the next one stands. */
const RIM = 268;
const STEP = 30;
const TOP = 104;
/** Fewer than this and nobody sees the same dish twice: the table has two ends. */
const ROUND = 5;
const SIDE = 3;
const AHEAD = 0.22;
const RAD = Math.PI / 180;

export function Spin({ dishes, place, label, onOpen }: { dishes: readonly Chosen[]; place: Place; label: string; onOpen(one: Chosen): void }) {
  const t = useT(copy);
  const f = useFormat();
  const price = usePrice(place);
  const n = dishes.length;
  const round = n >= ROUND;
  /** Never wraps: place `k` holds dish `k mod n`. */
  const [front, setFront] = useState(0);
  const [turn] = useState(() => new Spring(0, SPRINGS.swipe));
  const stage = useRef<HTMLDivElement>(null);
  const plates = useRef(new Map<number, HTMLElement>());
  const [wide, setWide] = useState(390);
  const last = useRef(0);
  /** px of the finger for one plate, at the front of the table. */
  const px = RIM * STEP * RAD;

  useLayoutEffect(() => {
    if (!stage.current) return;
    setWide(stage.current.clientWidth);
    return watchSize(stage.current, ({ w }) => setWide(w));
  }, []);
  useLayoutEffect(() => {
    const draw = () => {
      const at = turn.p;
      for (const [k, node] of plates.current) {
        const off = k - at;
        const gone = Math.abs(off) > SIDE - 0.4;
        node.style.visibility = gone ? 'hidden' : '';
        if (gone) continue;
        const a = off * STEP * RAD;
        const near = Math.min(1, Math.abs(off));
        const size = lerp(1, 0.6, near * (2 - near) * 0.999);
        move(node, `translate(${(wide / 2 + Math.sin(a) * RIM - PLATE / 2).toFixed(1)}px, ${(TOP + (1 - Math.cos(a)) * RIM - PLATE / 2).toFixed(1)}px) rotate(${(off * STEP * 0.8).toFixed(2)}deg) scale(${size.toFixed(3)})`);
      }
      const next = round ? Math.round(at) : clamp(Math.round(at), 0, n - 1);
      if (next === last.current) return;
      last.current = next;
      feel('przeskok');
      setFront(next);
    };
    draw();
    return onDraw(draw);
  }, [turn, wide, round, n, front]);
  useEffect(() => () => turn.stop(), [turn]);

  const to = useCallback((k: number, v?: number) => turn.tune(SPRINGS.swipe).to(round ? k : clamp(k, 0, n - 1), v), [turn, round, n]);
  const from = useRef(0);
  const drag = useDrag({
    axis: 'x', slop: 7,
    onStart: () => {
      from.current = turn.p;
      feel('szept');
    },
    onMove: ({ dx }) => {
      const raw = from.current - dx / px;
      const end = round ? raw : clamp(raw, 0, n - 1);
      turn.set(end + (raw - end) * 0.34);
    },
    onEnd: ({ vx, cancelled }) => to(Math.round(turn.p - (cancelled ? 0 : (vx * AHEAD) / px)), cancelled ? 0 : -vx / px),
  });
  const keys = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    to(front + (event.key === 'ArrowRight' ? 1 : -1));
  };
  const dishAt = (k: number): Chosen => dishes[((k % n) + n) % n]!;
  const { dish } = dishAt(front);
  const seqs = Array.from({ length: SIDE * 2 + 1 }, (_, i) => front - SIDE + i).filter((k) => round || (k >= 0 && k < n));
  const cost = (one: MenuItem) => (!one.available ? t('soldOut') : one.priceGrosze === null ? null : price(one.priceGrosze));
  return (
    <div ref={stage} className="l-spin" role="group" aria-label={label} onKeyDown={keys} {...drag}>
      {seqs.map((k) => {
        const one = dishAt(k);
        const on = k === front;
        const name = f.pick(one.dish.name);
        return (
          <button
            key={k} ref={(node) => { if (node) plates.current.set(k, node); else plates.current.delete(k); }} type="button" className="l-plate" data-front={on || undefined} data-out={one.dish.available ? undefined : ''} style={{ width: PLATE, height: PLATE }}
            aria-label={[name, cost(one.dish)].filter(Boolean).join(', ')} aria-hidden={Math.abs(k - front) > 1 || undefined} tabIndex={on ? 0 : -1}
            onClick={() => { if (on) { feel('dotyk'); onOpen(one); } else to(k); }}
          >
            <span>{one.dish.photo ? <Photo photo={one.dish.photo} radius={0} /> : <Thingy dish={one.dish} section={one.section} kind={place.kind} />}</span>
          </button>
        );
      })}
      <button type="button" className="l-spin-say" data-press="" tabIndex={-1} aria-hidden="true" onClick={() => { feel('dotyk'); onOpen(dishAt(front)); }}>
        <span key={front} className="k-quick">
          <b>{f.pick(dish.name)}</b>
          {f.pick(dish.note) ? <small>{whole(f.pick(dish.note))}</small> : null}
          {cost(dish) ? <i>{cost(dish)}</i> : null}
        </span>
      </button>
    </div>
  );
}
