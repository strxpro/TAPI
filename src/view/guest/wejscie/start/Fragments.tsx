/** Four pieces of the app that answer a finger. Each plays once, shows what came of it, and lets the finger on it go. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useQuery, useTown } from '../../../api';
import type { Photo as PhotoData } from '../../../api/contract';
import { DAILY, POINTS } from '../../../config/business';
import { useFormat, useLocale, useT } from '../../../i18n/core';
import { kindText } from '../../../i18n/kind';
import { Button, feel, Icon, Person, Photo, Wycinek } from '../../../kit';
import { THINGS } from '../../../kit/samples';
import { calm, clamp, onDraw, onTick, rubber, Speed, Spring, SPRINGS } from '../../../motion';
import { Mark } from '../../../shell/Logo';
import { barwa } from '../../../theme';
import { play } from './copy';
import { Finger } from './Finger';
import './fragments.css';

export interface FragmentProps {
  /** It has been tried: „Dalej” wakes up. */
  done: boolean;
  onDone(): void;
}

/** The phone in which the app is seen; its lower edge is behind the button. */
function Phone({ hue, children }: { hue: number; children: ReactNode }) {
  return (
    <div className="pf-phone"><div className="pf-glass" {...barwa(hue)}><i className="pf-eye" aria-hidden="true" />{children}</div></div>
  );
}

/* ───────────────────────────────────────── 1. the carousel ── */

interface Card { id: string; title: string; note: string; place: string; photo: PhotoData | string | null; hue: number }
const HUES = [355, 268, 37, 203, 325] as const;
const MOST = 5;

/** What is on in the town that is open behind this page, with its real pictures: events first, then places. */
function useCards(): { cards: readonly Card[] | null; town: string } {
  const f = useFormat();
  const locale = useLocale();
  const { town } = useTown();
  // The same questions as the city asks: what came for it is here at once.
  const events = useQuery('events.list', { town: town.id, limit: 50 });
  const venues = useQuery('venues.list', { town: town.id, limit: 50 });
  const cards = useMemo(() => {
    if (events.status === 'loading' || venues.status === 'loading') return null;
    const now = Date.now();
    const happening = (events.data?.items ?? []).filter((one) => !one.cancelled && one.cover && Date.parse(one.endsAt ?? one.startsAt) > now).slice(0, MOST)
      .map((one): Omit<Card, 'hue'> => ({ id: one.id, title: f.pick(one.title), note: f.moment(one.startsAt, { ...(one.timezone && { timeZone: one.timezone }) }), place: one.venue?.name ?? one.place.name, photo: one.cover }));
    const open = (venues.data?.items ?? []).filter((one) => one.cover).slice(0, MOST - happening.length)
      .map((one): Omit<Card, 'hue'> => ({ id: one.id, title: one.name, note: kindText(one, locale), place: one.district ?? f.pick(town.name), photo: one.cover }));
    return [...happening, ...open].map((one, i) => ({ ...one, hue: HUES[i % HUES.length]! }));
  }, [events.data, events.status, venues.data, venues.status, f, locale, town]);
  return { cards, town: f.pick(town.name) };
}

export function See({ done, onDone }: FragmentProps) {
  const t = useT(play);
  const { cards: found, town } = useCards();
  const samples: readonly Card[] = useMemo(() => [
    { id: 'a', title: t('event'), note: t('when'), place: t('sample'), photo: 'scena-1', hue: 325 },
    { id: 'b', title: t('event2'), note: '18:00', place: t('sample'), photo: 'wydarzenie-targ', hue: 37 },
    { id: 'c', title: t('event3'), note: '21:30', place: t('sample'), photo: 'wydarzenie-film', hue: 355 },
  ], [t]);
  const cards = found && found.length < 2 ? samples : found;
  const last = (cards?.length ?? 1) - 1;
  const pos = useRef(new Spring(0, SPRINGS.swipe)).current;
  const track = useRef<HTMLDivElement>(null);
  const near = useRef(0);
  const [at, setAt] = useState(0);
  useLayoutEffect(() => {
    const draw = () => {
      const el = track.current;
      if (!el) return;
      el.style.willChange = pos.still ? '' : 'transform';
      el.style.transform = `translate3d(calc(${(-pos.p).toFixed(4)} * (100% + 10px)),0,0)`;
      const now = clamp(Math.round(pos.p), 0, last);
      if (now === near.current) return;
      near.current = now;
      feel('przeskok');
      setAt(now);
      onDone();
    };
    draw();
    return onDraw(draw);
  }, [last, pos, onDone]);
  const go = (to: number, speed?: number) => pos.to(clamp(to, 0, last), speed);
  const grab = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button || !event.isPrimary) return;
    const { pointerId: id, clientX: x0 } = event;
    const wide = (track.current?.clientWidth ?? 300) + 10;
    const from = pos.p;
    const speed = new Speed();
    const move = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      speed.add(now.clientX, now.clientY, now.timeStamp);
      const raw = from - (now.clientX - x0) / wide;
      const over = raw < 0 ? raw : raw > last ? raw - last : 0;
      pos.set(raw - over + rubber(over, 0.4));
    };
    const up = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      for (const [name, work] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]] as const) window.removeEventListener(name, work);
      const v = -speed.read(now.timeStamp).vx / wide;
      const start = Math.round(from);
      const way = pos.p - start + v * 0.16;
      go(start + (Math.abs(way) > 0.24 ? Math.sign(way) : 0), v);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  return (
    <Phone hue={232}>
      <div className="pf-see" data-own-drag="" onPointerDown={grab}>
        <p className="pf-town"><Icon name="pin" size={19} weight={2.2} /><b>{town}</b></p>
        <div className="pf-window">
          <div ref={track} className="pf-track" role="group" aria-label={t('places')}>
            {(cards ?? []).map((card, i) => (
              <article key={card.id} {...barwa(card.hue)} aria-hidden={i !== at || undefined}>
                <Photo photo={card.photo} />
                <div><b>{card.title}</b><span>{card.note}</span><small>{card.place}</small></div>
              </article>
            ))}
          </div>
        </div>
        <p className="pf-dots" aria-hidden="true">{(cards ?? []).map(({ id }, i) => <i key={id} data-on={i === at || undefined} />)}</p>
        {/* Without a finger, and for a screen reader. */}
        <button type="button" className="ws-quiet" onClick={() => go(at === last ? 0 : at + 1)}>{t('next')}: {cards?.[at]?.title}</button>
        {done || !cards ? null : <Finger way="slide" word={t('doSee')} />}
      </div>
    </Phone>
  );
}

/* ───────────────────────────────────────── 2. the stand at the till ── */

const FIRST = POINTS.visit + POINTS.firstVisit;
export function Tap({ done, onDone }: FragmentProps) {
  const t = useT(play);
  const [got, setGot] = useState(done);
  const box = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const figure = useRef<HTMLElement>(null);
  /** 0 in the hand, 1 at the stand. */
  const near = useRef(new Spring(0, SPRINGS.grow)).current;
  const way = useRef(0);
  useLayoutEffect(() => {
    const draw = () => {
      const [el, room] = [phone.current, box.current];
      if (!el || !room) return;
      way.current ||= Math.max(40, room.clientHeight - el.offsetTop - el.offsetHeight - room.clientHeight * 0.2);
      el.style.willChange = near.still ? '' : 'transform';
      el.style.transform = `translate3d(${(-26 * near.p).toFixed(1)}px,${(way.current * near.p).toFixed(1)}px,0) rotate(${(6 - 14 * near.p).toFixed(2)}deg)`;
    };
    draw();
    return onDraw(draw);
  }, [near]);
  const timers = useRef<number[]>([]).current;
  useEffect(() => () => timers.forEach(clearTimeout), [timers]);
  const landed = useRef(done);
  const touch = (speed?: number) => {
    if (landed.current) return;
    landed.current = true;
    near.to(1, speed);
    timers.push(window.setTimeout(() => {
      feel('bum');
      setGot(true);
      onDone();
    }, calm() ? 0 : 300));
    // Back to the eyes, to read what it says.
    timers.push(window.setTimeout(() => near.tune(SPRINGS.soft).to(0.1), calm() ? 0 : 720));
  };
  useEffect(() => {
    if (!got || done) return;
    let [passed, shown] = [0, 0];
    return onTick((dt) => {
      passed += dt;
      const part = calm() ? 1 : clamp(passed / 0.7, 0, 1);
      const now = Math.round(FIRST * (1 - (1 - part) ** 3));
      if (now !== shown && figure.current) figure.current.textContent = `+${(shown = now)}`;
      if (part === 1) feel('punkty');
      return part < 1;
    });
  }, [got]);
  const grab = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button || !event.isPrimary || landed.current) return;
    const { pointerId: id, clientY: y0 } = event;
    const speed = new Speed();
    const move = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      speed.add(now.clientX, now.clientY, now.timeStamp);
      near.set(clamp((now.clientY - y0) / way.current, 0, 1));
    };
    const up = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      for (const [name, work] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]] as const) window.removeEventListener(name, work);
      const v = speed.read(now.timeStamp).vy / way.current;
      // A tap on the phone is enough: it goes there by itself.
      if (now.type === 'pointerup' && (Math.abs(now.clientY - y0) < 8 || near.p > 0.3 || v > 1)) touch(Math.max(0, v));
      else near.to(0, v);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  return (
    <div ref={box} className="pf-till" data-own-drag="">
      <i className="pf-counter" aria-hidden="true" />
      <button type="button" className="pf-stand" data-press="" aria-label={t('stand')} onClick={() => touch()}><Mark size={74} /><b aria-hidden="true">TAPI</b></button>
      <div ref={phone} className="pf-small" onPointerDown={grab}>
        <div className="pf-glass" data-got={got || undefined} {...barwa(92)} role="status">
          <i className="pf-eye" aria-hidden="true" />
          {got ? <><b ref={figure}>{`+${FIRST}`}</b><span>{t('points')}</span><small>{t('firstVisit')}</small></> : <><Icon name="tap" size={54} weight={2} /><span>{t('hold')}</span></>}
        </div>
      </div>
      {got ? null : <Finger way="tap" word={t('doTap')} at={{ left: '30%', bottom: '7%' }} />}
    </div>
  );
}

/* ───────────────────────────────────────── 3. the surprise of the day ── */

const PRIZE = DAILY.points[1];
/** The foil is counted in squares: half of them touched, and it goes by itself. */
const GRID = { x: 9, y: 7 };
const ENOUGH = 0.46;
const PEN = 46;
/** Between two rustles under the finger, ms. */
const RUSTLE_MS = 90;
export function Scratch({ done, onDone }: FragmentProps) {
  const t = useT(play);
  const [off, setOff] = useState(done);
  const foil = useRef<HTMLCanvasElement>(null);
  const [painted, setPainted] = useState(false);
  useLayoutEffect(() => {
    const el = foil.current;
    const pen = el?.getContext('2d');
    if (!el || !pen) return;
    const k = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [el.clientWidth, el.clientHeight];
    el.width = w * k;
    el.height = h * k;
    pen.scale(k, k);
    const css = getComputedStyle(el);
    pen.fillStyle = css.backgroundColor;
    pen.fillRect(0, 0, w, h);
    // Slanting stripes, as on the scratch cards from the kiosk.
    pen.strokeStyle = css.color;
    pen.globalAlpha = 0.16;
    pen.lineWidth = 13;
    pen.beginPath();
    for (let x = -h; x < w; x += 38) { pen.moveTo(x, h + 10); pen.lineTo(x + h + 10, 0); }
    pen.stroke();
    pen.globalAlpha = 1;
    setPainted(true);
  }, []);
  const finish = () => {
    if (off) return;
    setOff(true);
    feel('punkty');
    onDone();
  };
  const touched = useRef(new Set<number>()).current;
  const grab = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const el = foil.current;
    const pen = el?.getContext('2d');
    if (!el || !pen || off || event.button || !event.isPrimary) return;
    const id = event.pointerId;
    const room = el.getBoundingClientRect();
    let [x, y, heard] = [event.clientX - room.left, event.clientY - room.top, 0];
    pen.globalCompositeOperation = 'destination-out';
    pen.lineWidth = PEN;
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    const rub = (now: { clientX: number; clientY: number }) => {
      const [nx, ny] = [now.clientX - room.left, now.clientY - room.top];
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(nx, ny + 0.01);
      pen.stroke();
      const steps = Math.max(1, Math.ceil(Math.hypot(nx - x, ny - y) / 14));
      for (let i = 0; i <= steps; i++) {
        const [cx, cy] = [Math.floor(((x + ((nx - x) * i) / steps) / room.width) * GRID.x), Math.floor(((y + ((ny - y) * i) / steps) / room.height) * GRID.y)];
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]] as const) if (cx + dx >= 0 && cx + dx < GRID.x && cy + dy >= 0 && cy + dy < GRID.y) touched.add((cy + dy) * GRID.x + cx + dx);
      }
      [x, y] = [nx, ny];
    };
    const move = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      rub(now);
      if (now.timeStamp - heard > RUSTLE_MS) { heard = now.timeStamp; feel('szept'); }
      if (touched.size / (GRID.x * GRID.y) > ENOUGH) { up(now); finish(); }
    };
    const up = (now: PointerEvent) => {
      if (now.pointerId !== id) return;
      for (const [name, work] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]] as const) window.removeEventListener(name, work);
    };
    rub(event);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  return (
    <Phone hue={325}>
      <div className="pf-card">
        <div className="pf-prize" role="status" aria-hidden={!off || undefined} {...barwa(92)}>
          <Wycinek cut={THINGS.tort} size={118} turn={-6} />
          <b>+{PRIZE}</b><span>{t('points')}</span><small>{t('sample')}</small>
        </div>
        <canvas ref={foil} className="pf-foil" data-own-drag="" data-off={off || undefined} data-painted={painted || undefined} onPointerDown={grab} aria-hidden="true" />
        {off ? null : <button type="button" className="ws-quiet" onClick={finish}>{t('reveal')}</button>}
        {off ? null : <Finger way="rub" word={t('doScratch')} />}
      </div>
      <p className="pf-next" data-on={off || undefined}>{t('tomorrow')}</p>
    </Phone>
  );
}

/* ───────────────────────────────────────── 4. „Idę tam” ── */

export function Meet({ done, onDone }: FragmentProps) {
  const t = useT(play);
  const [going, setGoing] = useState(done);
  const go = () => {
    if (going) return;
    feel('zgoda');
    setGoing(true);
    onDone();
  };
  return (
    <Phone hue={268}>
      <div className="pf-meet">
        <p className="pf-faces" role="status">
          <span aria-hidden="true"><Person name={t('friend')} id="ania" size={54} silent /><Person name={t('friend2')} id="kuba" size={54} silent />{going ? <span className="pf-me"><Person name={t('me')} id="ja" size={54} silent /></span> : null}</span>
          <b>{t(going ? 'we' : 'they')}</b>
        </p>
        <article {...barwa(325)}><Photo photo="scena-1" /><div><b>{t('event')}</b><span>{t('when')}</span><small>{t('sample')}</small></div></article>
        <div className="pf-go"><Button look="full" {...(going && { icon: 'check' as const })} onPress={go}>{t(going ? 'going' : 'go')}</Button>{going ? null : <Finger way="tap" at={{ left: '80%', bottom: '-27px' }} />}</div>
      </div>
    </Phone>
  );
}
