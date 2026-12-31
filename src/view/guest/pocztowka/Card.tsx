/** The card itself: it springs out from behind its pin, puts itself together, tilts under the finger and turns over. */
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import { useT } from '../../i18n/core';
import { feel, PinShape, ZnakLokalu } from '../../kit';
import { pinPath } from '../../kit/okno/shape';
import type { Mini } from '../../map/mini';
import { calm, clamp, onDraw, rubber, Spring, SPRINGS, useDrag, wake } from '../../motion';
import { barwa } from '../../theme';
import { BLEED, type Art } from './art';
import { copy } from './copy';
import { DEPTH, faceOf, paperOf, RIM, sealHue, sealPath, wallPath } from './look';
import { sealFont, TAG_CORNER, unitFont, type Words } from './picture';
import { TAG_LINE, UNDER, type Plan } from './plan';
import { play } from './show';
import { Splinters } from './splinters';
import { paintTown, Thaw } from './town';
import type { CardOfDay } from './useCard';
import { Back } from './Back';

/** `whole`: the ice breaks place by place. `short`: only the card comes in. */
export type Show = 'whole' | 'short';
export interface CardHandle {
  /** Turns the card over; while it still puts itself together, it only hurries. */
  turn(): void;
}
export interface CardProps {
  ref?: Ref<CardHandle>;
  card: CardOfDay;
  plan: Plan;
  arts: readonly Art[];
  mini: Mini | null;
  words: Words;
  show: Show;
  /** What a screen reader says about the front. */
  label: string;
  text: string;
  onText(text: string): void;
  onOver(): void;
  onSide?(back: boolean): void;
}

/** Height of the layers over the paper, px, and the distance from which they are seen. */
const HIGH = { thing: 30, tag: 38, seal: 24, rest: 20 } as const;
const FAR = 1_000;
const TILT = 11;
/** The splinters fly further than the card is big. */
const AROUND = { side: 30, top: 60, low: 200 } as const;

export function Card({ ref, card, plan, arts, mini, words, show, label, text, onText, onOver, onSide }: CardProps) {
  const { w, h, pin } = plan;
  const { day, trail } = card;
  const face = faceOf(day);
  const paint = paperOf(face);
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const town = useRef<HTMLCanvasElement>(null);
  const deep = useRef<HTMLDivElement>(null);
  const wall = useRef<SVGPathElement>(null);
  const shine = useRef<HTMLElement>(null);
  const air = useRef<HTMLCanvasElement>(null);
  const seal = useRef<HTMLDivElement>(null);
  const rest = useRef<HTMLSpanElement>(null);
  const things = useRef<(HTMLElement | null)[]>([]);
  const hurry = useRef<(() => void) | null>(null);
  const t = useT(copy);
  const [reached, setReached] = useState(show === 'whole' && !calm() ? 0 : day.stops.length);
  const [behind, setBehind] = useState(false);
  const [{ angle, tx, ty, lift }] = useState(() => ({ angle: new Spring(0, SPRINGS.swipe), tx: new Spring(0, SPRINGS.gum), ty: new Spring(0, SPRINGS.gum), lift: new Spring(0, SPRINGS.snap) }));
  const latest = useRef({ onOver, onSide });
  latest.current = { onOver, onSide };

  /* ── how it lies in space ── */
  useLayoutEffect(() => {
    let side = false;
    const draw = () => {
      if (!body.current) return;
      const a = angle.p + ty.p;
      body.current.style.transform = `translateZ(${lift.p.toFixed(2)}px) rotateY(${a.toFixed(3)}deg) rotateX(${tx.p.toFixed(3)}deg)`;
      const away = Math.cos((a * Math.PI) / 180) < 0;
      if (away !== side) {
        side = away;
        root.current!.dataset.side = away ? 'back' : 'front';
        setBehind(away);
        latest.current.onSide?.(away);
        feel('przeskok');
      }
      if (away) return;
      const [x, y] = [clamp(Math.sin((a * Math.PI) / 180) * 46, -UNDER + 2, UNDER - 2), clamp(-tx.p * 0.8, -UNDER + 2, UNDER - 2)];
      if (deep.current) deep.current.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
      wall.current?.setAttribute('transform', `translate(${(x * 0.42).toFixed(2)} ${(y * 0.42).toFixed(2)})`);
      if (shine.current) shine.current.style.transform = `translateX(${(clamp(a, -60, 60) * 3.2).toFixed(1)}%)`;
    };
    draw();
    return onDraw(draw);
  }, [angle, tx, ty, lift]);

  const turn = (velocity?: number, by: 1 | -1 = 1) => {
    if (hurry.current) return hurry.current();
    if (document.activeElement instanceof HTMLElement && root.current?.contains(document.activeElement)) document.activeElement.blur();
    feel('dotyk');
    angle.to(angle.t + 180 * by, velocity);
    if (!calm()) { lift.set(lift.p).kick(620); lift.to(0); }
  };
  // The button says „turn over”: in the middle of the show it ends the show and does what it says.
  useImperativeHandle(ref, () => ({ turn: () => { hurry.current?.(); turn(); } }));

  /* ── putting itself together ── */
  useEffect(() => {
    const canvas = town.current;
    if (!canvas) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const drop = (k: number) => { const el = things.current[k]; if (el) el.dataset.in = ''; };
    const price = () => { for (const { current } of [seal, rest]) if (current) current.dataset.in = ''; };
    if (show === 'short' || calm()) {
      paintTown(canvas, mini, plan, { ratio, trail, broken: true });
      day.stops.forEach((_, k) => drop(k));
      price();
      const timer = setTimeout(() => latest.current.onOver(), calm() ? 0 : 520);
      return () => clearTimeout(timer);
    }
    const thaw = new Thaw(canvas, mini, plan, trail);
    const splinters = new Splinters(air.current!, { x: -AROUND.side, y: -AROUND.top, w: w + 2 * AROUND.side, h: h + AROUND.top + AROUND.low });
    const over = () => {
      hurry.current = null;
      latest.current.onOver();
      // It shows once that there is something behind.
      if (angle.still && angle.p === 0) ty.kick(-150).to(0);
    };
    const finish = play({ thaw, air: splinters, plan, stops: day.stops.length, drop, count: setReached, seal: price, over });
    hurry.current = finish;
    return () => {
      hurry.current = null;
      finish();
      splinters.stop();
      thaw.drop();
    };
    // Another plan is another card: whoever draws it gives it a key.
  }, []);
  useEffect(() => () => { for (const spring of [angle, tx, ty, lift]) spring.stop(); }, [angle, tx, ty, lift]);

  /* ── the phone in the hand; only where the phone tells it without asking anybody ── */
  useEffect(() => {
    const sensor = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & { requestPermission?: unknown }) | undefined;
    if (!sensor || sensor.requestPermission || calm()) return;
    let level: { x: number; y: number } | null = null;
    const move = ({ beta, gamma }: DeviceOrientationEvent) => {
      if (beta === null || gamma === null || held.current) return;
      level ??= { x: beta, y: gamma };
      // However somebody holds the phone, after a while that is level.
      level = { x: level.x + (beta - level.x) * 0.012, y: level.y + (gamma - level.y) * 0.012 };
      if (root.current) root.current.dataset.held = '';
      tx.to(clamp((level.x - beta) * 0.45, -TILT, TILT));
      ty.to(clamp((gamma - level.y) * 0.45, -TILT, TILT));
    };
    window.addEventListener('deviceorientation', move);
    return () => window.removeEventListener('deviceorientation', move);
  }, [tx, ty]);

  /* ── the finger: the card gives under it, sideways it turns ── */
  const held = useRef(false);
  const from = useRef(0);
  const drag = useDrag({
    axis: 'x',
    onStart: () => {
      if (hurry.current) return false;
      from.current = angle.p;
      lift.to(46);
    },
    onMove: ({ dx }) => {
      const by = (dx / w) * 170;
      angle.set(from.current + (Math.abs(by) > 180 ? Math.sign(by) * (180 + rubber(Math.abs(by) - 180, 90)) : by));
    },
    onEnd: ({ vx }) => {
      const rest = Math.round(from.current / 180);
      const goal = clamp(Math.round((angle.p + vx * 0.16) / 180), rest - 1, rest + 1);
      angle.to(goal * 180, (vx / w) * 170);
      lift.to(0);
      ty.to(0);
      tx.to(0);
    },
  });
  const lean = (x: number, y: number) => {
    const box = root.current?.getBoundingClientRect();
    if (!box || calm()) return;
    const back = Math.cos((angle.t * Math.PI) / 180) < 0;
    ty.to(clamp(((x - box.x) / box.width - 0.5) * 2, -1, 1) * TILT * 0.8);
    tx.to(clamp(((y - box.y) / box.height - 0.5) * -2, -1, 1) * TILT * 0.65 * (back ? -1 : 1));
  };
  const release = () => {
    if (!held.current) return;
    held.current = false;
    if (root.current) delete root.current.dataset.held;
    ty.to(0);
    tx.to(0);
  };
  useEffect(() => {
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => { window.removeEventListener('pointerup', release); window.removeEventListener('pointercancel', release); };
  }, []);

  /** Lies `z` over the paper and still looks as big and stands where the plan says. */
  const raised = (x: number, y: number, z: number): CSSProperties => ({ left: x, top: y, transformOrigin: `${w / 2 - x}px ${h / 2 - y}px`, transform: `translateZ(${z}px) scale(${1 - z / FAR})` });
  const shape = pinPath(pin.w, pin.h);
  return (
    <div ref={root} className="pz" data-show={show} data-side="front" data-theme="light" {...barwa(face)} style={{ width: w, height: h, perspective: FAR }}>
      <div className="pz-sway">
        <div
          ref={body} className="pz-body" style={{ ...drag.style, '--px': `${pin.x + pin.w / 2}px`, '--py': `${pin.y + pin.h * 0.45}px` } as CSSProperties}
          onPointerDown={(event) => {
            // Who writes moves the caret; before that the field turns with the card like the rest of it.
            if (event.target === document.activeElement) return;
            held.current = true;
            if (root.current) root.current.dataset.held = '';
            feel('ugiecie');
            lean(event.clientX, event.clientY);
            drag.onPointerDown(event);
          }}
          onClick={(event) => {
            if (event.target instanceof Element && event.target.closest('textarea, button')) return;
            const box = root.current!.getBoundingClientRect();
            turn(undefined, event.clientX < box.x + box.width / 2 ? -1 : 1);
          }}
        >
          <div ref={front} className="pz-front" role="img" aria-label={label} aria-hidden={behind || undefined}>
            <i className="pz-paper"><i ref={shine} /></i>
            <span className="pz-date" style={{ left: plan.date.x, top: plan.date.y, fontSize: plan.date.font }}>{words.date}</span>
            <span className="pz-mark" style={{ right: plan.pad, top: plan.date.y, fontSize: plan.date.font * 1.05 }}><PinShape size={plan.date.font * 0.76} />TAPI</span>
            <span className="pz-town" style={{ left: plan.name.x, top: plan.name.y, fontSize: plan.name.size }}>{plan.name.lines.map((line, i) => <span key={line}><i style={{ '--turn': i } as CSSProperties}>{line}</i></span>)}</span>
            <div className="pz-window" style={{ left: pin.x, top: pin.y, width: pin.w, height: pin.h }}>
              <div className="pz-hole" style={{ clipPath: `path('${shape}')` }}>
                <div ref={deep} className="pz-deep" style={{ left: -UNDER, top: -UNDER, width: plan.view.width, height: plan.view.height }}><canvas ref={town} /></div>
                <svg width={pin.w} height={pin.h} aria-hidden="true"><path ref={wall} d={wallPath(pin, w * DEPTH.x, w * DEPTH.y)} fillRule="evenodd" fill={`${paint.deep}66`} /></svg>
              </div>
              <svg className="pz-rim" width={pin.w} height={pin.h} aria-hidden="true"><path d={shape} strokeWidth={w * RIM} /></svg>
            </div>
            <svg className="pz-count" data-in={reached ? '' : undefined} aria-hidden="true">
              <text key={reached} data-big="" x={plan.count.x} y={plan.count.y} style={{ fontSize: plan.count.font }}>{reached === day.stops.length ? words.count : reached || ''}</text>
              {[t('places', { count: reached }), words.fresh].map((note, i) => (note ? <text key={i} x={plan.count.x} y={plan.count.notes[i]} style={{ fontSize: plan.count.small }} data-later={(i > 0 && reached < day.stops.length) || undefined}>{note}</text> : null))}
            </svg>
            <div ref={seal} className="pz-seal" style={{ ...raised(plan.points.x - plan.points.d / 2, plan.points.y - plan.points.d / 2, HIGH.seal), width: plan.points.d, height: plan.points.d }}>
              <span {...barwa(sealHue(face))}>
                <svg width={plan.points.d} height={plan.points.d} aria-hidden="true"><path d={sealPath(plan.points.d)} /></svg>
                <b style={{ fontSize: plan.points.d * sealFont(words.points) }}>{words.points}</b><small style={{ fontSize: unitFont(plan.points.d) }}>{words.unit}</small>
              </span>
            </div>
            {plan.rest ? (
              <span ref={rest} className="pz-rest" style={{ ...raised(plan.rest.x - plan.rest.w / 2, plan.rest.y - plan.rest.h / 2, HIGH.rest), width: plan.rest.w, height: plan.rest.h }}>
                <b style={{ fontSize: plan.rest.font, borderRadius: plan.rest.font * TAG_CORNER }}>{plan.rest.text}</b>
              </span>
            ) : null}
            {plan.things.map((thing) => {
              const { venue } = day.stops[thing.index]!;
              return <Thing key={thing.index} thing={thing} art={arts[thing.index]!} at={raised} line={w} sign={<ZnakLokalu venue={venue} size={thing.tag.sign} />} ref={(el) => { things.current[thing.index] = el; }} />;
            })}
            <canvas ref={air} className="pz-air" style={{ left: -AROUND.side, top: -AROUND.top, width: w + 2 * AROUND.side, height: h + AROUND.top + AROUND.low }} aria-hidden="true" />
          </div>
          <div ref={back} className="pz-back" aria-hidden={!behind || undefined} inert={!behind}>
            <Back card={card} plan={plan} text={text} onText={onText} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Thing({ ref, thing, art, at, line, sign }: { ref: Ref<HTMLDivElement>; thing: Plan['things'][number]; art: Art; at(x: number, y: number, z: number): CSSProperties; line: number; sign: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  const { x, y, size, turn, tag, foot, away } = thing;
  useLayoutEffect(() => {
    const sticker = art.thing(size, Math.min(window.devicePixelRatio || 1, 2));
    box.current?.replaceChildren(sticker);
    return () => { sticker.width = sticker.height = 0; };
  }, [art, size]);
  const side = size * BLEED;
  const [dx, dy] = [foot.x - x, foot.y - (y + size * 0.3)];
  return (
    <div ref={ref} className="pz-thing">
      {away ? <i className="pz-line" style={{ left: x, top: y + size * 0.3, width: Math.hypot(dx, dy), height: line * 0.009, rotate: `${Math.atan2(dy, dx)}rad` }} /> : null}
      <span style={{ ...at(x - side / 2, y - side / 2, HIGH.thing), width: side, height: side }}><span ref={box} className="pz-pic" style={{ rotate: `${turn}deg` }} /></span>
      <span className="pz-tag" style={{ ...at(tag.x - tag.w / 2, tag.y - tag.h / 2, HIGH.tag), width: tag.w, height: tag.h }}><b style={{ fontSize: tag.font, lineHeight: TAG_LINE, padding: `0 ${tag.font * 0.22}px`, gap: tag.font * 0.4, borderRadius: tag.font * TAG_CORNER }}>{sign}<span>{tag.lines.map((row) => <span key={row}>{row}</span>)}</span></b></span>
    </div>
  );
}
