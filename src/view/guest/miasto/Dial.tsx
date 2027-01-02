/**
 * „Teraz w mieście”: a wheel of the whole day, wider than the screen. A finger turns it, and with the hour comes another sky;
 * the places that are open then stand up from behind the hill and those that have shut go down. The pin at the top holds the hour.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as Finger } from 'react';
import { useQuery } from '../../api';
import type { EventCard, VenueCard } from '../../api/contract';
import { feel, Icon, Okno, Pietro, PIN, PinShape, pressOf, say } from '../../kit';
import { swallowClick } from '../../kit/swallow';
import { calm, clamp, onDraw, rubber, Speed, Spring, SPRINGS, wake } from '../../motion';
import { useFormat, useT } from '../../i18n/core';
import { openPanel, router } from '../../shell/app';
import { barwa } from '../../theme';
import { hourOf, seat, SKY, stepOf } from './crowd';
import type { City, Room } from './data';
import { openEvent } from './known';
import { countOpen, edgesAt, isoOf, nextAt, openAt, rewardAt } from './moment';
import { isOn, openVenue } from './rows';
import { words } from './words';
import './dial.css';

const HALF_HOUR = 1_800_000;
/** So many half hours ahead somebody may look: further nobody has told us. */
const MOST = 24;
/** Degrees of an hour. */
const HOUR = 15;
const RAD = Math.PI / 180;
/** px of a finger on the pin for half an hour. The wheel itself goes with the finger exactly. */
const STEP = 19;
/** The hill they stand on. */
const HILL = 91;
/** How far it rolls on after a throw, s. */
const ROLLS = 0.34;
const SLOP = 8;
/** Four in front with their names, three behind them, where nothing is written. */
const FRONT = [0.135, 0.38, 0.62, 0.865];
const BACK = [0.257, 0.02, 0.5];

/** The hour of the clock in the town, 19.07 = 19:04. */
function clock(at: number, timeZone: string): number {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at).split(':').map(Number);
  return h! + m! / 60;
}
const dot = (hour: number, r: number) => ({ x: Math.sin(hour * HOUR * RAD) * r, y: -Math.cos(hour * HOUR * RAD) * r });
const n1 = (v: number) => v.toFixed(1);
const wedge = (from: number, to: number, r: number) => {
  const [a, b] = [dot(from, r), dot(to, r)];
  return `M0 0L${n1(a.x)} ${n1(a.y)}A${n1(r)} ${n1(r)} 0 ${to - from > 12 ? 1 : 0} 1 ${n1(b.x)} ${n1(b.y)}Z`;
};
const arc = (from: number, to: number, r: number) => {
  const [a, b] = [dot(from, r), dot(to, r)];
  return `M${n1(a.x)} ${n1(a.y)}A${n1(r)} ${n1(r)} 0 ${to - from > 12 ? 1 : 0} 1 ${n1(b.x)} ${n1(b.y)}`;
};

/** The hill, and its own lower edge: loose turf that hangs over the floor below and hides its corners. */
const ground = (w: number): string => {
  const n = Math.round(w / 65);
  const step = (w + 18) / n;
  let d = `M-9 40Q${w / 2} -36 ${w + 9} 40V166`;
  for (let i = 0; i < n; i++) d += `q${n1(-step / 4)} ${i % 2 ? -26 : 20} ${n1(-step / 2)} 0t${n1(-step / 2)} 0`;
  return `${d}Z`;
};

export const Dial = memo(function Dial({ city, room, hue }: { city: City; room: Room; hue: number }) {
  const t = useT(words);
  const f = useFormat();
  const { venues, events, now, town } = city;
  const [step, setStep] = useState(0);
  const at = step ? Math.floor(now / HALF_HOUR) * HALF_HOUR + step * HALF_HOUR : now;
  const h0 = clock(now, town.timezone);
  const offers = useQuery('coupons.list', { town: town.id, limit: 50 }, { keepPrevious: true });

  /* What there is at that hour. */
  const count = useMemo(() => countOpen(venues, at, now), [venues, at, now]);
  const byId = useMemo(() => new Map(venues.map((venue) => [venue.id, venue])), [venues]);
  const rewards = useMemo(() => (offers.data?.items ?? []).filter((offer) => rewardAt(offer, byId, at, now, town.timezone)), [offers.data, byId, at, now, town.timezone]);
  // A shop with wine is counted and stands on the map. It never stands here as a picture.
  const plain = useMemo(() => venues.filter(({ alcohol }) => !alcohol), [venues]);
  const open = useMemo(() => plain.filter((venue) => openAt(venue, at, now) === true), [plain, at, now]);
  const event = useMemo(() => nextAt(events, at), [events, at]);
  const edges = useMemo(() => edgesAt(plain, at, now), [plain, at, now]);

  /* Sizes. */
  const { width: W, zoom } = room;
  const H = clamp(room.low - room.top - 70, 512, 600);
  const roomy = H > 530;
  const R = Math.max(W * 0.84, 300);
  const face = roomy ? 94 : 80;
  const top = face * PIN - 6;
  const hill = (x: number) => H - 112 - 38 * (1 - (2 * x - 1) ** 2);
  const big = Math.min(88, W * 0.21);
  const small = big * 0.68;
  const spots = roomy ? FRONT.length + BACK.length : FRONT.length;
  const seats = useRef<(VenueCard | null)[]>([]);
  const crowd = useMemo(() => (seats.current = seat(seats.current, open, spots, FRONT.length)), [open, spots]);

  /* The wheel. */
  const [turn] = useState(() => new Spring(h0, SPRINGS.page));
  const [push] = useState(() => new Spring(0, SPRINGS.gum));
  const wheel = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLButtonElement>(null);
  const latest = useRef({ h0, step });
  latest.current.h0 = h0;
  const go = useCallback((next: number) => {
    if (next === latest.current.step) return;
    latest.current.step = next;
    feel(next ? (next === MOST ? 'kres' : 'przeskok') : 'zatrzask');
    setStep(next);
  }, []);
  useLayoutEffect(() => {
    let was = '';
    const draw = () => {
      const key = `${turn.p.toFixed(4)},${push.p.toFixed(2)}`;
      if (key === was) return;
      was = key;
      if (wheel.current) wheel.current.style.transform = `rotate(${(-turn.p * HOUR).toFixed(3)}deg)`;
      if (knob.current) knob.current.style.transform = `translate3d(${push.p.toFixed(2)}px,0,0) rotate(${(push.p * 0.12).toFixed(2)}deg)`;
      go(stepOf(turn.p, latest.current.h0, MOST));
    };
    draw();
    return onDraw(draw);
  }, [turn, push, go]);
  // The clock goes on while it is looked at.
  useEffect(() => { if (!latest.current.step && !hand.current) turn.tune(SPRINGS.page).to(h0); }, [h0, turn]);
  useEffect(() => () => { turn.stop(); push.stop(); }, [turn, push]);

  const settle = (hour: number, velocity?: number) => {
    const next = stepOf(hour, h0, MOST);
    turn.tune(velocity === undefined ? SPRINGS.page : SPRINGS.camera).to(hourOf(next, h0), velocity);
    if (calm()) go(next);
  };
  const hand = useRef<{ id: number; x: number; y: number; from: number; knob: boolean; far: boolean; speed: Speed } | null>(null);
  const px = R * HOUR * RAD;
  const down = (event: Finger<HTMLDivElement>) => {
    if (event.button || hand.current) return;
    const speed = new Speed();
    speed.add(event.clientX, event.clientY, event.timeStamp);
    hand.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from: turn.p, knob: Boolean(knob.current?.contains(event.target as Node)), far: false, speed };
    // A rolling wheel stops under the finger.
    if (!turn.still) turn.set(turn.p);
  };
  const move = (event: Finger<HTMLDivElement>) => {
    const own = hand.current;
    if (!own || own.id !== event.pointerId) return;
    own.speed.add(event.clientX, event.clientY, event.timeStamp);
    const [dx, dy] = [event.clientX - own.x, event.clientY - own.y];
    if (!own.far) {
      if (Math.hypot(dx, dy) < SLOP) return;
      // Up or down is a scroll of the page: the wheel lets go and says nothing.
      if (Math.abs(dy) > Math.abs(dx)) return lost();
      own.far = true;
      own.x += Math.sign(dx) * SLOP;
      event.currentTarget.setPointerCapture(event.pointerId);
      feel('dotyk');
    }
    const by = event.clientX - own.x;
    const hour = own.from + (own.knob ? by / STEP / 2 : -by / px);
    const [low, high] = [h0, hourOf(MOST, h0)];
    const inside = clamp(hour, low, high);
    turn.set(inside + rubber(hour - inside, 1.6));
    if (own.knob && !calm()) push.set(rubber(by, 74));
  };
  const lost = () => {
    if (hand.current) settle(turn.p);
    hand.current = null;
    push.to(0);
  };
  const up = (event: Finger) => {
    const own = hand.current;
    if (!own || own.id !== event.pointerId) return;
    if (!own.far || event.type === 'pointercancel') return lost();
    hand.current = null;
    swallowClick();
    const { vx } = own.speed.read(event.timeStamp);
    const speed = own.knob ? 0 : -vx / px;
    settle(turn.p + speed * ROLLS, speed);
    push.to(0);
  };
  const tapped = () => {
    if (!latest.current.step) {
      say(t('wheelHint'));
      feel('dotyk');
      push.tune(SPRINGS.gum).kick(420);
      return;
    }
    settle(h0);
  };
  const keys = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 4, PageDown: -4, Home: -99, End: 99 }[event.key];
    if (by === undefined) return;
    event.preventDefault();
    hop(by);
  };
  const hop = (by: number) => {
    const next = clamp(latest.current.step + by, 0, MOST);
    go(next);
    turn.tune(SPRINGS.page).to(hourOf(next, h0));
  };

  const drawing = useMemo(() => {
    const said = events.flatMap((one) => {
      const [from, to] = [Date.parse(one.startsAt), one.endsAt ? Date.parse(one.endsAt) : Date.parse(one.startsAt) + 2 * 3_600_000];
      const [a, b] = [h0 + (from - now) / 3_600_000, h0 + (to - now) / 3_600_000];
      return b > h0 && a < h0 + 13 ? [[Math.max(a, h0 - 5), Math.min(b, h0 + 14)] as const] : [];
    });
    return <Day r={R} now={h0} events={said} />;
    // Its own minute is not worth painting the wheel again.
  }, [R, events, Math.floor(h0 * 4)]);

  const time = f.time(isoOf(at));
  const many = `${count.sure}${count.more ? '+' : ''}`;
  const label = t('openLabel', { count: count.sure });
  return (
    <Pietro hue={hue} title={step ? t('nowAt', { time }) : t('now')} full={false} id="now" edge="arc">
      <div className="td" style={{ height: H }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div className="td-window" style={{ height: H - 62 }}><div className="td-sky" style={{ width: 2 * R, height: 2 * R, left: W / 2 - R, top }}><div ref={wheel} className="td-wheel">{drawing}</div></div></div>
        <button type="button" className="td-count" data-press="" style={{ top: top + (roomy ? 86 : 64) }} aria-label={`${many} ${label}, ${time}`} onClick={() => { feel('wybor'); router.push('guest.places', { at: isoOf(at) }); }}>
          <b key={many} className="k-pop">{many}</b><span>{label}<Icon name="next" size={17} weight={2.8} /></span>
        </button>
        <Beside event={event} edges={edges} at={at} now={now} size={roomy ? 82 : 66} top={top + (roomy ? 74 : 58)} />
        <div className="td-crowd">
          {crowd.map((venue, i) => {
            const front = i < FRONT.length;
            const x = front ? FRONT[i]! : BACK[i - FRONT.length]!;
            const w = front ? big : small;
            return <Spot key={i} venue={venue} turn={i} front={front} w={w} x={x * W} low={hill(x) + (front ? 9 : -40)} />;
          })}
        </div>
        <svg className="td-hill" width={W} height={190} viewBox={`0 0 ${W} 190`} style={{ top: H - 152 }} aria-hidden="true"><path d={ground(W)} {...barwa(HILL)} /></svg>
        {crowd.slice(0, FRONT.length).map((venue, i) => <span key={i} className="td-name" aria-hidden="true" style={{ left: FRONT[i]! * W - W * 0.119, width: W * 0.238, top: hill(FRONT[i]!) + 15 }}>{venue ? <b key={venue.id}>{venue.name}</b> : null}</span>)}
        {open.length ? null : <p className="td-none">{t('noneAt')}</p>}
        {offers.data?.items.length ? <button type="button" className="td-rewards" data-press="" onClick={() => { feel('wybor'); openPanel('rewards'); }}><Icon name="ticket" size={19} weight={2.3} />{rewards.length ? t('rewards', { count: rewards.length }) : t('noRewards')}<Icon name="next" size={15} weight={2.8} /></button> : null}
        <button ref={knob} type="button" className="td-knob od-hour" role="slider" aria-label={t('dial')} aria-valuemin={0} aria-valuemax={MOST} aria-valuenow={step} aria-valuetext={time} data-moved={step ? '' : undefined} style={{ width: face, height: face * PIN, left: W / 2 - face / 2 }} onKeyDown={keys} onClick={tapped}>
          <PinShape size={face} /><b style={{ fontSize: face * 0.262 * Math.min(1.15, zoom) }}>{time}</b><small>{step ? t('toNowShort') : t('nowShort')}</small>
        </button>
        {/* The wheel turns under a finger; these say so, and do it by the hour. */}
        {([[-2, 'back', t('hourBack'), step === 0], [2, 'next', t('hourNext'), step === MOST]] as const).map(([by, icon, name, end]) => (
          <button key={icon} type="button" className="td-hop" data-press="" aria-label={name} disabled={end} style={{ top: face * 0.5 - 24, [by < 0 ? 'right' : 'left']: W / 2 + face / 2 + 8 }} onClick={() => hop(by)}><Icon name={icon} size={21} weight={2.8} /></button>
        ))}
      </div>
    </Pietro>
  );
});

/** The wheel itself: painted once, afterwards only turned. */
const Day = memo(function Day({ r, now, events }: { r: number; now: number; events: readonly (readonly [number, number])[] }) {
  const stars = [21.9, 22.6, 23.3, 0.1, 0.5, 1.9, 2.5, 3.2, 4, 4.5];
  return (
    <svg viewBox={`${-r} ${-r} ${2 * r} ${2 * r}`} aria-hidden="true">
      {SKY.map(({ from, to, hue }) => <path key={from} className="td-field" d={wedge(from, to, r)} {...barwa(hue)} />)}
      {stars.map((hour, i) => { const { x, y } = dot(hour, r - 72 - ((i * 47) % 118)); const s = 5 + (i % 3) * 3; return <path key={hour} className="td-white" d={`M${n1(x)} ${n1(y - s)}Q${n1(x)} ${n1(y)} ${n1(x + s)} ${n1(y)}Q${n1(x)} ${n1(y)} ${n1(x)} ${n1(y + s)}Q${n1(x)} ${n1(y)} ${n1(x - s)} ${n1(y)}Q${n1(x)} ${n1(y)} ${n1(x)} ${n1(y - s)}Z`} />; })}
      <Sun r={r} /><Moon r={r} />
      <Cloud hour={10} r={r - 96} s={1} /><Cloud hour={15.2} r={r - 128} s={1.2} /><Cloud hour={18.1} r={r - 92} s={0.8} /><Cloud hour={6.6} r={r - 108} s={1.05} />
      {Array.from({ length: 48 }, (_, i) => { const hour = i / 2; const [a, b] = [dot(hour, r - 1), dot(hour, r - (i % 2 ? 7 : 12))]; return <path key={i} className="td-tick" d={`M${n1(a.x)} ${n1(a.y)}L${n1(b.x)} ${n1(b.y)}`} />; })}
      {events.map(([from, to], i) => <path key={i} className="td-goes" d={arc(from, to, r - 6)} />)}
      {Array.from({ length: 24 }, (_, hour) => { const { x, y } = dot(hour, r - 32); return <text key={hour} x={n1(x)} y={n1(y)} transform={`rotate(${hour * HOUR} ${n1(x)} ${n1(y)})`}>{hour}</text>; })}
      <circle className="td-now" cx={n1(dot(now, r - 6).x)} cy={n1(dot(now, r - 6).y)} r="7" />
    </svg>
  );
});
const Sun = ({ r }: { r: number }) => {
  const { x, y } = dot(13, r - 116);
  return <g {...barwa(91)} className="td-sun" transform={`translate(${n1(x)} ${n1(y)}) rotate(${13 * HOUR})`}><circle r="31" />{Array.from({ length: 10 }, (_, i) => <path key={i} d="M0 -41V-52" transform={`rotate(${i * 36})`} />)}</g>;
};
const Moon = ({ r }: { r: number }) => {
  const { x, y } = dot(1.2, r - 118);
  return <path className="td-white" transform={`translate(${n1(x)} ${n1(y)}) rotate(${1.2 * HOUR - 20})`} d="M8 -34A34 34 0 1 0 34 12A28 28 0 1 1 8 -34Z" />;
};
const Cloud = ({ hour, r, s }: { hour: number; r: number; s: number }) => {
  const { x, y } = dot(hour, r);
  return <path className="td-white" transform={`translate(${n1(x)} ${n1(y)}) rotate(${hour * HOUR}) scale(${s})`} d="M-34 12A12 12 0 0 1 -30 -11A17 17 0 0 1 2 -18A14 14 0 0 1 26 -9A11 11 0 0 1 32 12Z" />;
};

interface SpotProps { venue: VenueCard | null; turn: number; front: boolean; w: number; x: number; low: number }
/** One spot behind the hill: who is open stands up in it, who shuts goes down, and somebody else comes. */
const Spot = memo(function Spot({ venue, turn, front, w, x, low }: SpotProps) {
  const f = useFormat();
  const t = useT(words);
  const [shown, setShown] = useState(venue);
  const [stands] = useState(() => new Spring(calm() && venue ? 1 : 0, SPRINGS.gum));
  const el = useRef<HTMLButtonElement>(null);
  const [seen, setSeen] = useState(false);
  const h = w * PIN;
  const wants = useRef(venue);
  wants.current = venue;
  useEffect(() => {
    const spot = el.current?.closest('.td-crowd');
    if (!spot) return;
    const watch = new IntersectionObserver(([entry]) => entry?.isIntersecting && (setSeen(true), watch.disconnect()), { threshold: 0.4 });
    watch.observe(spot);
    return () => watch.disconnect();
  }, []);
  useLayoutEffect(() => {
    const draw = () => {
      if (el.current) {
        el.current.style.transform = `translate3d(0,${((1 - stands.p) * (h + 60)).toFixed(2)}px,0) rotate(${((1 - Math.min(1, stands.p)) * (turn % 2 ? 16 : -16)).toFixed(2)}deg)`;
        el.current.style.visibility = stands.p < 0.02 ? 'hidden' : 'visible';
      }
      // It is down: the next one may come.
      if (stands.t === 0 && stands.p < 0.05 && wants.current) setShown(wants.current);
    };
    draw();
    return onDraw(draw);
  }, [stands, h, turn]);
  useEffect(() => {
    if (!seen && !calm()) return;
    if (!venue) return void stands.tune(SPRINGS.snap).to(0);
    if (!shown || (stands.p < 0.05 && shown.id !== venue.id)) return setShown(venue);
    if (shown.id !== venue.id) {
      stands.tune(SPRINGS.press).to(0);
      return wake();
    }
    if (shown !== venue) setShown(venue);
    const timer = setTimeout(() => stands.tune(SPRINGS.gum).to(1), stands.p < 0.05 ? turn * 34 : 0);
    return () => clearTimeout(timer);
  }, [venue, shown, seen, stands, turn]);
  if (!shown) return <button ref={el} type="button" hidden aria-hidden="true" />;
  const till = shown.open.open && shown.open.closesAt ? t('openTill', { time: f.time(shown.open.closesAt) }) : null;
  return (
    <button ref={el} type="button" className="td-spot" data-front={front || undefined} data-press="" data-morph={`venue-${shown.id}`} {...barwa(shown)} style={{ width: w, height: h, left: x - w / 2, top: low - h }}
      tabIndex={venue ? undefined : -1} aria-hidden={venue ? undefined : true} aria-label={[shown.name, till].filter(Boolean).join(', ')} onClick={(event) => { feel('rosnie'); openVenue(shown)(pressOf(event, event.currentTarget, `venue-${shown.id}`)); }}>
      <PinShape size={w} className="td-rim" /><span><Okno photo={shown.cover} kind={shown.kind} size={w - 8} /></span>
    </button>
  );
});

type Edges = ReturnType<typeof edgesAt>;
/** The other thing in the sky: what goes on at that hour, or, where nothing does, who opens next or shuts first. */
function Beside({ event, edges, at, now, size, top }: { event: EventCard | null; edges: Edges; at: number; now: number; size: number; top: number }) {
  const t = useT(words);
  const f = useFormat();
  const edge = event ? null : (edges.next ?? (edges.last && { ...edges.last, opens: false }));
  if (event) {
    const word = isOn(event, at) ? (event.endsAt ? t('goesTill', { time: Date.parse(event.endsAt) - at > 86_400_000 ? f.date(event.endsAt, 'short') : f.time(event.endsAt) }) : t('goesOn')) : `${capital(f.day(event.startsAt, { now }))} ${f.time(event.startsAt)}`;
    const title = f.pick(event.title);
    return (
      <button key={event.id} type="button" className="td-beside" data-press="" data-morph={`event-${event.id}`} style={{ top }} aria-label={`${word}, ${title}`} onClick={(press) => { feel('rosnie'); openEvent(event)(pressOf(press, press.currentTarget, `event-${event.id}`)); }}>
        <Okno photo={event.cover ?? event.venue?.cover ?? null} kind="culture" size={size} /><b>{title}</b><small>{word}</small>
      </button>
    );
  }
  if (!edge) return null;
  const word = t(edge.opens ? 'opensFrom' : 'openTill', { time: f.time(edge.at) });
  return (
    <button key={edge.venue.id} type="button" className="td-beside" data-press="" data-morph={`venue-${edge.venue.id}`} style={{ top }} {...barwa(edge.venue)} aria-label={`${edge.venue.name}: ${word}`} onClick={(press) => { feel('rosnie'); openVenue(edge.venue)(pressOf(press, press.currentTarget, `venue-${edge.venue.id}`)); }}>
      <Okno photo={edge.venue.cover} kind={edge.venue.kind} size={size} /><b>{edge.venue.name}</b><small>{word}</small>
    </button>
  );
}
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
