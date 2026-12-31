/**
 * „Co lubisz”: a ball made of coloured balls, turned with a finger in every direction. It has no end: what goes under the
 * edge comes back on the other side. Each ball is an ordinary checkbox. With less motion it is a flat grid of the same.
 *
 *   <Kule label="Co lubisz?" value={ids} onChange={setIds} />     fills its parent, which gives it a height
 */
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import type { InterestId } from '../../api/contract';
import { INTERESTS } from '../../config/business';
import { useFormat } from '../../i18n/core';
import { feel, Icon } from '../../kit';
import { watchSize } from '../../kit/okno/watch';
import { calm, clamp, onDraw, smooth, Spring, SPRINGS, useDrag } from '../../motion';
import { barwa } from '../../theme';
import { bend, CELLS, RADIUS, settle, wrap } from './kula';
import { LIKES, Thing } from './rzeczy';
import './kule.css';

export interface KuleHandle {
  /** 0 = everything in one point in the middle, 1 = the whole ball. `leaving`: only what was chosen flies there. */
  draw(shown: number, leaving: boolean): void;
}
export interface KuleProps {
  value: readonly InterestId[];
  onChange(next: InterestId[]): void;
  label: string;
  ref?: Ref<KuleHandle>;
}
/** A ball in front at its own size, px; everything else is `scale`. */
const BASE = 132;
/** Ball to ball, in diameters of the one in front. */
const FILL = 0.97;
const POP = { k: 380, c: 15 } as const;
/** How far it goes on after the finger, seconds of its speed. */
const GOES_ON = 0.26;

export function Kule(props: KuleProps) {
  const [flat] = useState(calm);
  return flat ? <Flat {...props} /> : <Globe {...props} />;
}

function Globe({ value, onChange, label, ref }: KuleProps) {
  const f = useFormat();
  const host = useRef<HTMLDivElement>(null);
  const globe = useRef<HTMLElement>(null);
  const balls = useRef<(HTMLButtonElement | null)[]>([]);
  const size = useRef({ step: 100, tall: 1, w: 0, h: 0 });
  const open = useRef({ shown: 1, leaving: false });
  const chosen = useRef(value);
  chosen.current = value;
  const [at] = useState(() => ({ x: new Spring(0, SPRINGS.camera), y: new Spring(0, SPRINGS.camera), front: 0, silent: true }));
  const [springs] = useState(() => LIKES.map(({ id }) => ({ on: new Spring(value.includes(id) ? 1 : 0, POP), press: new Spring(0, SPRINGS.press) })));

  const draw = useCallback(() => {
    const { step, tall, w, h } = size.current;
    if (!w) return;
    const { shown, leaving } = open.current;
    let front = 0;
    let least = 9;
    LIKES.forEach(({ id }, i) => {
      const el = balls.current[i];
      const own = springs[i];
      const cell = CELLS[i];
      if (!el || !own || !cell) return;
      const flat = wrap(cell.x + at.x.p, cell.y + at.y.p);
      const far = Math.hypot(flat.x, flat.y);
      if (far < least) [least, front] = [far, i];
      const seen = bend(flat);
      const mine = chosen.current.includes(id);
      let [out, grown] = [1, 1];
      if (shown < 1) {
        // The middle goes first, the edge last; on the way out what was not chosen is gone before the rest has started.
        const own = leaving && !mine ? smooth(shown, 0.62, 1) : smooth(shown, far * 0.1, 0.62 + far * 0.15);
        out = leaving && !mine ? 0.6 + 0.4 * own : own + (leaving ? 0 : Math.sin(own * Math.PI) * 0.16);
        grown = leaving && !mine ? own : 0.2 + 0.8 * own;
        if (shown <= 0.001) grown = 0;
      }
      const scale = seen.scale * grown * (1 + own.on.p * 0.1 * seen.scale - own.press.p * 0.1) * ((step * FILL) / BASE);
      if (scale < 0.035) {
        if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden';
        return;
      }
      el.style.visibility = 'visible';
      // Whoever is nearer covers the one that goes behind the edge.
      const over = String(Math.round(seen.scale * 12) + (own.on.t ? 1 : 0));
      if (el.style.zIndex !== over) el.style.zIndex = over;
      el.style.transform = `translate3d(${(w / 2 + seen.x * step * out - BASE / 2).toFixed(2)}px,${(h / 2 + seen.y * step * tall * out - BASE / 2).toFixed(2)}px,0) scale(${scale.toFixed(4)})`;
      el.style.setProperty('--say', smooth(seen.scale, 0.5, 0.72).toFixed(2));
    });
    if (globe.current) globe.current.style.transform = `translate(-50%,-50%) scale(${(leaving ? smooth(shown, 0.4, 1) : smooth(shown, 0, 0.7)).toFixed(3)})`;
    if (front !== at.front) {
      at.front = front;
      if (!at.silent && shown >= 1) feel(dragging.current ? 'przeskok' : 'szept');
    }
  }, [at, springs]);
  useImperativeHandle(ref, () => ({
    draw(shown, leaving) {
      open.current = { shown, leaving };
      draw();
    },
  }), [draw]);

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const measure = ({ w, h }: { w: number; h: number }) => {
      const step = Math.min((w * 1.06) / (2 * RADIUS), (h - 34) / (2 * RADIUS));
      const tall = clamp((h - 34) / (2 * RADIUS * step), 1, 1.14);
      size.current = { step, tall, w, h };
      if (globe.current) Object.assign(globe.current.style, { width: `${2 * RADIUS * step}px`, height: `${2 * RADIUS * step * tall}px` });
      draw();
    };
    measure({ w: el.clientWidth, h: el.clientHeight });
    const [unwatch, undraw] = [watchSize(el, measure), onDraw(draw)];
    return () => {
      unwatch();
      undraw();
      for (const spring of [at.x, at.y, ...springs.flatMap(({ on, press }) => [on, press])]) spring.stop();
    };
  }, [at, springs, draw]);
  // It comes in turning, so it is seen at once that it can be turned.
  useEffect(() => {
    at.x.set(-1.1);
    at.y.set(1.5);
    at.x.tune(SPRINGS.camera).to(0);
    at.y.tune(SPRINGS.camera).to(0);
  }, [at]);
  useEffect(() => LIKES.forEach(({ id }, i) => {
    const [spring, goal] = [springs[i]?.on, value.includes(id) ? 1 : 0];
    if (spring && spring.t !== goal) spring.to(goal);
  }), [value, springs]);

  const dragging = useRef(false);
  const held = useRef(false);
  const from = useRef({ x: 0, y: 0 });
  const goTo = (x: number, y: number, vx?: number, vy?: number) => {
    const goal = settle(x, y);
    // A little past it and back: the ball has weight.
    const soft = { k: 95, c: 13.5 };
    at.x.tune(soft).to(goal.x, vx);
    at.y.tune(soft).to(goal.y, vy);
  };
  const drag = useDrag({
    slop: 7,
    onStart() {
      dragging.current = true;
      at.silent = false;
    },
    onMove({ dx, dy }) {
      const { step, tall } = size.current;
      at.x.set(from.current.x + dx / step);
      at.y.set(from.current.y + dy / (step * tall));
    },
    onEnd({ vx, vy }) {
      dragging.current = false;
      held.current = false;
      const { step, tall } = size.current;
      const [sx, sy] = [clamp(vx / step, -16, 16), clamp(vy / (step * tall), -16, 16)];
      if (Math.hypot(sx, sy) > 5) feel('rozped');
      goTo(at.x.p + sx * GOES_ON, at.y.p + sy * GOES_ON, sx, sy);
    },
  });
  const flip = (i: number, tapped: boolean) => {
    const like = LIKES[i];
    const cell = CELLS[i];
    const el = balls.current[i];
    if (!like || !cell || !el) return;
    const on = chosen.current.includes(like.id);
    feel(on ? 'cofnij' : 'klocek');
    if (!on) splash(host.current, el, like.hue);
    onChange(on ? chosen.current.filter((id) => id !== like.id) : [...chosen.current, like.id]);
    if (tapped) toFront(i);
  };
  const toFront = (i: number) => {
    const cell = CELLS[i];
    if (!cell) return;
    at.silent = true;
    const spot = wrap(cell.x + at.x.t, cell.y + at.y.t);
    goTo(at.x.t - spot.x, at.y.t - spot.y);
  };
  return (
    <div ref={host} className="kule" role="group" aria-label={label} style={drag.style}
      onPointerDown={(event) => {
        // Caught as it turns: it stops under the finger.
        held.current = true;
        at.x.set(at.x.p);
        at.y.set(at.y.p);
        from.current = { x: at.x.p, y: at.y.p };
        const i = balls.current.findIndex((el) => el?.contains(event.target as Node));
        springs[i]?.press.to(1);
        const up = () => {
          window.removeEventListener('pointerup', up);
          window.removeEventListener('pointercancel', up);
          springs[i]?.press.tune(SPRINGS.release).to(0);
          // Let go without a drag and beside a ball.
          setTimeout(() => {
            if (!held.current) return;
            held.current = false;
            if (at.x.still && at.y.still) goTo(at.x.p, at.y.p);
          }, 0);
        };
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
        drag.onPointerDown(event);
      }}>
      <i ref={globe} className="kule-globe" />
      {LIKES.map(({ id, hue, thing }, i) => (
        <button key={id} ref={(el) => { balls.current[i] = el; }} type="button" role="checkbox" aria-checked={value.includes(id)} aria-label={f.pick(INTERESTS[id].name)} className="kule-ball" {...barwa(hue)}
          onClick={(event) => flip(i, event.detail > 0)} onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) toFront(i); }}>
          <Face name={f.pick(INTERESTS[id].name)} thing={thing} />
        </button>
      ))}
    </div>
  );
}

function Face({ name, thing }: { name: string; thing: (typeof LIKES)[number]['thing'] }) {
  return (
    <>
      <span className="kule-thing"><Thing thing={thing} size={76} /></span>
      <b data-long={name.length > 11 || undefined}>{name}</b>
      <u><Icon name="check" size={19} weight={3.6} /></u>
    </>
  );
}

function Flat({ value, onChange, label }: KuleProps) {
  const f = useFormat();
  return (
    <div className="kule-flat" role="group" aria-label={label}>
      {LIKES.map(({ id, hue, thing }) => {
        const on = value.includes(id);
        return (
          <button key={id} type="button" role="checkbox" aria-checked={on} className="kule-ball" {...barwa(hue)} onClick={() => { feel(on ? 'cofnij' : 'klocek'); onChange(on ? value.filter((one) => one !== id) : [...value, id]); }}>
            <Face name={f.pick(INTERESTS[id].name)} thing={thing} />
          </button>
        );
      })}
    </div>
  );
}

/** Drops of the colour thrown out from behind the ball that was chosen. */
function splash(host: HTMLElement | null, ball: HTMLElement, hue: number): void {
  if (!host) return;
  const [room, box] = [host.getBoundingClientRect(), ball.getBoundingClientRect()];
  const [x, y, r] = [box.left - room.left + box.width / 2, box.top - room.top + box.height / 2, box.width / 2];
  const turn = Math.random() * Math.PI;
  for (let i = 0; i < 11; i++) {
    const drop = document.createElement('i');
    drop.className = 'kule-drop';
    Object.assign(drop.dataset, barwaOf(hue + (i % 3 === 0 ? 30 : 0)));
    const angle = turn + (i / 11) * Math.PI * 2;
    const [near, far] = [r * 0.8, r * (1.25 + Math.random() * 0.75)];
    const big = 0.5 + Math.random() * 0.9;
    const spot = (d: number, s: number) => `translate(${(x + Math.cos(angle) * d - 11).toFixed(1)}px,${(y + Math.sin(angle) * d - 11).toFixed(1)}px) scale(${s.toFixed(2)})`;
    host.append(drop);
    drop.animate([{ transform: spot(near, big) }, { transform: spot(far, big), offset: 0.55 }, { transform: spot(far * 1.08, 0) }], { duration: 460 + Math.random() * 180, easing: 'cubic-bezier(0.16, 1, 0.4, 1)', fill: 'both' }).onfinish = () => drop.remove();
  }
}
function barwaOf(hue: number): { hue: string } {
  const made = barwa(hue);
  return { hue: String('data-hue' in made ? made['data-hue'] : hue) };
}

