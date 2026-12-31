/**
 * The hours of a place as its sky: an arc from morning to morning, the open hours painted on it, and a ball that stands at now. The
 * ball goes with the finger; the sky turns to evening and night behind it, and the light in the window goes out when they close.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { HoursRange, VenueDetail, Weekday, WeekHours } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon, Okno, TextButton, ZnakLokalu } from '../../kit';
import { watchSize } from '../../kit/okno/watch';
import { clamp, onDraw, Spring, SPRINGS } from '../../motion';
import { barwa } from '../../theme';
import { angleOf, clockOf, FROM, isWhole, minuteAt, skyAt, spansOf, stateAt, STEP, TO } from './sky';
import { capital } from './parts';
import { plakatCopy } from './plakat-copy';

export interface DayProps {
  venue: VenueDetail;
  week: WeekHours;
  /** Public holidays nobody has told us about: no hour is said for them. */
  unsure: readonly Weekday[];
  today: Weekday;
  /** Minutes since midnight there. After midnight, before six: more than 1440, and `today` is the evening that still goes on. */
  now: number;
}
const BALL = 58;
const TALL = 236;
/** Where the ground is, from the top. */
const GROUND = 206;
const SKY = 232;
const DUSK = 325;
const DARK = 272;
const SUN = 92;

export function Day({ venue, week, unsure, today, now }: DayProps) {
  const p = useT(plakatCopy);
  const f = useFormat();
  const [day, setDay] = useState<Weekday>(today);
  const spans = useMemo(() => spansOf(week[day]), [week, day]);
  /** What is being asked about; `null` = now, and it goes on with the clock. */
  const [asked, setAsked] = useState<number | null>(null);
  const live = asked === null && day === today;
  const minute = asked ?? now;
  const state = stateAt(spans, minute);
  const doubt = unsure.includes(day) && spans.length > 0;
  const [wide, setWide] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const ball = useRef<HTMLDivElement>(null);
  const night = useRef<HTMLElement>(null);
  const glow = useRef<HTMLElement>(null);
  const [turn] = useState(() => new Spring(FROM, SPRINGS.page));
  const r = Math.min(168, wide / 2 - 44);
  const cx = wide / 2;

  useLayoutEffect(() => {
    if (!stage.current) return;
    setWide(stage.current.clientWidth);
    return watchSize(stage.current, ({ w }) => setWide(w));
  }, []);
  useLayoutEffect(() => {
    if (!wide) return;
    const draw = () => {
      const a = angleOf(turn.p);
      if (ball.current) ball.current.style.transform = `translate(${(cx + Math.cos(a) * r - BALL / 2).toFixed(1)}px, ${(GROUND - Math.sin(a) * r - BALL / 2).toFixed(1)}px)`;
      const sky = skyAt(turn.p);
      if (night.current) night.current.style.opacity = sky.night.toFixed(3);
      if (glow.current) glow.current.style.opacity = sky.glow.toFixed(3);
      ball.current?.toggleAttribute('data-moon', sky.night > 0.5);
    };
    draw();
    return onDraw(draw);
  }, [wide, cx, r, turn]);
  // The day runs across the sky once, up to now, when somebody first looks.
  const here = useRef(false);
  const goal = useRef(minute);
  goal.current = minute;
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((one) => one.isIntersecting)) return;
      here.current = true;
      turn.tune(SPRINGS.camera).to(goal.current);
      seen.disconnect();
    }, { threshold: 0.45 });
    seen.observe(el);
    return () => {
      seen.disconnect();
      turn.stop();
    };
  }, [turn]);
  useEffect(() => {
    if (here.current && live) turn.tune(SPRINGS.page).to(now);
  }, [now, live, turn]);

  const was = useRef(state.open);
  /** A quarter is a tooth; the door that opens or closes on the way is a different one. */
  const say = (next: number) => {
    if (next === goal.current && asked !== null) return;
    const open = stateAt(spans, next).open;
    feel(open === was.current ? 'przeskok' : open ? 'zatrzask' : 'cofnij');
    was.current = open;
    setAsked(next);
  };
  const near = (raw: number) => Math.round(clamp(raw, FROM, TO - STEP) / STEP) * STEP;
  const minuteOf = (x: number, y: number): number => {
    const box = stage.current?.getBoundingClientRect();
    if (!box) return minute;
    const zoom = box.width / (stage.current?.clientWidth || box.width) || 1;
    const [dx, dy] = [(x - box.left) / zoom - cx, GROUND - (y - box.top) / zoom];
    // Below the ground the finger still leads: the ball waits at the end it is closer to.
    return minuteAt(dy < 0 ? (dx < 0 ? Math.PI : 0) : Math.atan2(dy, dx));
  };
  const held = useRef<{ off: number } | null>(null);
  const down = (event: PointerEvent<HTMLElement>) => {
    if (event.button) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    held.current = { off: minuteOf(event.clientX, event.clientY) - turn.p };
    here.current = true;
    was.current = stateAt(spans, turn.p).open;
    turn.set(turn.p);
    feel('ugiecie');
  };
  const move = (event: PointerEvent) => {
    if (!held.current) return;
    const raw = clamp(minuteOf(event.clientX, event.clientY) - held.current.off, FROM, TO - STEP);
    turn.set(raw);
    say(near(raw));
  };
  const up = () => {
    if (!held.current) return;
    held.current = null;
    if (asked !== null) turn.tune(SPRINGS.snap).to(asked);
    feel('klocek');
  };
  const go = (next: number) => {
    here.current = true;
    say(next);
    turn.tune(SPRINGS.page).to(next);
  };
  const toNow = () => {
    feel('zatrzask');
    here.current = true;
    setAsked(null);
    setDay(today);
    turn.tune(SPRINGS.page).to(now);
  };
  const keys = (event: KeyboardEvent) => {
    const by = { ArrowRight: STEP, ArrowUp: STEP, ArrowLeft: -STEP, ArrowDown: -STEP, PageUp: 60, PageDown: -60 }[event.key];
    if (by === undefined && event.key !== 'Home') return;
    event.preventDefault();
    if (by === undefined) toNow();
    else go(clamp(near(minute + by), FROM, TO - STEP));
  };

  const time = (m: number) => f.time(clockOf(m));
  const text = doubt ? p('feast') : state.open
    ? state.until === null ? p('openAllDay', { time: time(minute) }) : p('openTill', { time: time(minute), end: time(state.until) })
    : !spans.length ? p('dayShut') : state.from === null ? p('shut', { time: time(minute) }) : p('shutTill', { time: time(minute), start: time(state.from) });
  const at = (m: number, radius = r) => {
    const a = angleOf(clamp(m, FROM, TO));
    return [cx + Math.cos(a) * radius, GROUND - Math.sin(a) * radius] as const;
  };
  const arc = (a: number, b: number) => {
    const [[x0, y0], [x1, y1]] = [at(a), at(b)];
    return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  };
  const days = Array.from({ length: 7 }, (_, i) => (((today - 1 + i) % 7) + 1) as Weekday);
  const hours = ({ open, close }: HoursRange) => (open === close ? ['24\u00a0h'] : [f.time(open), f.time(close)]);
  return (
    <div className="l-day" {...barwa(venue)}>
      <div ref={stage} className="l-sky" style={{ height: TALL }} data-open={state.open || doubt || undefined} data-doubt={doubt || undefined}>
        <span className="l-sky-air" aria-hidden="true" {...barwa(SKY)}><i ref={glow} {...barwa(DUSK)} /><i ref={night} data-night="" {...barwa(DARK)}><StarsAbove /></i></span>
        {/* Under the arc: at noon the hours stand right above the roof, and they have to be read. */}
        {wide ? <span className="l-sky-house" aria-hidden="true"><Okno photo={venue.cover} kind={venue.kind} size={Math.round(Math.min(104, r * 0.62))} cut={null} /><i /><ZnakLokalu venue={venue} size={38} rim /></span> : null}
        {wide ? (
          <svg width={wide} height={TALL} aria-hidden="true">
            <path className="l-arc" d={arc(FROM, TO)} />
            {spans.map((span) => <path key={span.start} className="l-arc-open" d={arc(span.start, span.end)} />)}
            <g {...barwa(DARK)}>{spans.filter((span) => !isWhole(span)).flatMap(({ start, end }) => [start, end]).filter((m) => m > FROM + 40 && m < TO - 40).map((m) => {
              const [x, y] = at(m, r - 33);
              return <text key={m} x={x} y={y + 5} textAnchor="middle">{f.time(clockOf(m))}</text>;
            })}</g>
          </svg>
        ) : null}
        <svg className="l-sky-ground" viewBox="0 0 390 34" preserveAspectRatio="none" aria-hidden="true"><path d="M0 34V13C70 1 128-2 195 3S322 14 390 7V34Z" /></svg>
        <div
          ref={ball} className="l-ball" role="slider" tabIndex={0} aria-label={p('clock')} aria-valuemin={FROM} aria-valuemax={TO} aria-valuenow={minute} aria-valuetext={text} data-own-drag=""
          {...barwa(SUN)} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys}
        ><b>{time(minute)}</b></div>
      </div>
      <p className="l-day-say"><b>{text}</b>{live ? null : <TextButton onPress={toNow}>{p('now')}</TextButton>}</p>
      <div className="l-days" role="radiogroup" aria-label={p('clock')}>
        {days.map((one) => {
          const ranges = week[one];
          const name = capital(f.weekday(one, 'short'));
          return (
            <button key={one} type="button" role="radio" data-press="" aria-checked={one === day} data-today={one === today || undefined} aria-label={`${capital(f.weekday(one, 'long'))}: ${unsure.includes(one) && ranges.length ? p('feast') : f.dayHours(ranges)}`}
              onClick={() => {
                feel('wybor');
                setDay(one);
                was.current = stateAt(spansOf(week[one]), minute).open;
                if (one === today && asked === null) turn.tune(SPRINGS.page).to(now);
                else setAsked(near(minute));
              }}>
              <b>{name}</b>
              {unsure.includes(one) && ranges.length ? <small><Icon name="phone" size={16} weight={2.2} /></small> : ranges.length ? ranges.slice(0, 2).map((range) => <small key={range.open}>{hours(range).map((word) => <span key={word}>{word}</span>)}</small>) : <small data-shut=""><i /></small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const STARS = [[12, 30], [22, 14], [31, 44], [40, 10], [58, 16], [69, 38], [78, 12], [88, 32], [50, 34], [6, 58], [94, 56]] as const;
const StarsAbove = () => <>{STARS.map(([x, y], i) => <u key={x} style={{ left: `${x}%`, top: `${y}%`, width: i % 3 ? 3 : 5, height: i % 3 ? 3 : 5 }} />)}</>;
