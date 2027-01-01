/**
 * The ring of days rolled out into a line: what has gone is pale, what is left is dark, the ball stands on today. The finger goes along it
 * and hears what every day means: the plan works, we remind you, BASE comes back and nothing disappears.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { PlanState } from '../../api/contract';
import { data } from '../../api';
import { RENEWAL, TRIAL } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { feel } from '../../kit';
import { clamp, onDraw, Spring, SPRINGS, useDrag } from '../../motion';
import { leftCopy, leftWords } from '../dzis/Plate';
import { copy } from './copy';
import { dayAt, leftOf, PIECES } from './left';

const DAY = 86_400_000;
/** Between two dates, and how far over its piece a date that leans to one side still reaches, px. */
const GAP = 4;
const LEAN = 12;

export function Days({ state }: { state: PlanState }) {
  const t = useT(copy);
  const words = useT(leftCopy);
  const f = useFormat();
  const now = data.serverNow();
  const left = leftOf(state, now);
  const line = useRef<HTMLDivElement>(null);
  const ball = useRef<HTMLElement>(null);
  const today = left ? 1 - left.share : 0;
  const [pos] = useState(() => new Spring(today, SPRINGS.swipe));
  /** Where the finger looks, `null` = today. */
  const [look, setLook] = useState<number | null>(null);

  const draw = useCallback(() => {
    const wide = line.current?.offsetWidth ?? 0;
    if (ball.current) ball.current.style.transform = `translateX(${(clamp(pos.p, 0, 1) * wide).toFixed(1)}px)`;
  }, [pos]);
  useLayoutEffect(draw);
  useEffect(() => {
    const off = onDraw(draw);
    return () => {
      off();
      pos.stop();
    };
  }, [draw, pos]);
  useEffect(() => void pos.to(today), [pos, today]);

  // Every date stands under its own piece. Where two would meet, the later one in this order steps aside or a row lower.
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = row.current;
    if (!box) return;
    const place = () => {
      const wide = box.clientWidth;
      const taken: { at: number; from: number; to: number }[] = [];
      const free = (at: number, from: number, to: number) => from >= -1 && to <= wide + 1 && !taken.some((one) => one.at === at && from < one.to + GAP && to > one.from - GAP);
      let high = 0;
      for (const id of ['now', 'end', 'start', 'warn']) {
        const el = box.querySelector<HTMLElement>(`[data-id=${id}]`);
        if (!el) continue;
        const [w, h] = [el.offsetWidth, el.offsetHeight];
        const tick = Number(el.dataset.part) * wide;
        const middle = clamp(tick - w / 2, 0, wide - w);
        const spots = [0, 1].flatMap((at) => [{ at, x: middle }, { at, x: tick - w + LEAN }, { at, x: tick - LEAN }]);
        const spot = spots.find(({ at, x }) => free(at, x, x + w));
        // The first day says the least: with no room for it, it goes.
        el.style.visibility = spot && !(id === 'start' && spot.at) ? '' : 'hidden';
        if (!spot || el.style.visibility) continue;
        taken.push({ at: spot.at, from: spot.x, to: spot.x + w });
        el.style.left = `${spot.x.toFixed(1)}px`;
        el.style.top = `${spot.at * h}px`;
        high = Math.max(high, (spot.at + 1) * h);
      }
      box.style.height = `${high}px`;
    };
    place();
    const see = new ResizeObserver(place);
    see.observe(box);
    for (const el of box.children) see.observe(el);
    return () => see.disconnect();
  });

  const was = useRef(-1);
  const show = (part: number) => {
    const next = clamp(part, 0, 1);
    pos.set(next);
    const piece = Math.min(PIECES - 1, Math.floor(next * PIECES));
    if (piece !== was.current) feel('przeskok');
    was.current = piece;
    setLook(next);
  };
  const home = () => {
    pos.tune(SPRINGS.gum).to(today);
    setLook(null);
    feel('klocek');
  };
  const partOf = (x: number) => {
    const box = line.current?.getBoundingClientRect();
    return box ? (x - box.left) / box.width : 0;
  };
  const drag = useDrag({ axis: 'x', slop: 5, onStart: ({ x }) => show(partOf(x)), onMove: ({ x }) => show(partOf(x)), onEnd: home });

  if (!left || !state.until) return null;
  const until = Date.parse(state.until);
  const since = until - left.total * DAY;
  const warned = until - (state.by === 'trial' ? TRIAL : RENEWAL).remindDaysBefore * DAY;
  const reminds = state.by === 'trial' || state.renew !== false;
  const plan = state.plan.toUpperCase();
  const day = (time: number) => f.date(new Date(time).toISOString(), 'short');
  const means = (time: number) => (time >= until - DAY / 2 ? t(state.by === 'paid' && state.renew !== false ? 'axPaid' : 'axEnd') : reminds && time >= warned ? t(state.by === 'trial' ? 'axRemind' : 'axBill') : time < now - DAY / 2 ? t('axGone') : t('axWorks', { plan }));
  const seen = look === null ? null : dayAt(look, since, until);
  const goTo = (time: number) => () => {
    const part = partAt(time);
    feel('przeskok');
    pos.tune(SPRINGS.swipe).to(part);
    setLook(part);
  };
  const partAt = (time: number) => clamp((time - since) / (until - since), 0, 1);
  /** The middle of the piece this moment falls in. */
  const pieceAt = (time: number) => Math.min(PIECES - 1, Math.floor(partAt(time) * PIECES + 0.01));
  const stops = [
    ...(now - since > DAY ? [{ id: 'start', name: t('axStart'), date: day(since), at: since }] : []),
    { id: 'now', name: t('axNow'), date: day(now), at: now },
    ...(reminds && warned > now ? [{ id: 'warn', name: t('axRemindShort'), date: day(warned), at: warned }] : []),
    { id: 'end', name: t('axEndShort'), date: day(until), at: until },
  ];
  const marks = new Set(stops.filter(({ id }) => id !== 'now').map(({ at }) => pieceAt(at)));
  return (
    <div className="bp-days">
      <p className="bp-days-say" role="status">
        {seen === null ? <><b>{left.days < 1 ? words('today') : t(state.by === 'trial' ? 'trialLeft' : 'stillLeft', { left: leftWords(words, left) })}</b></> : <><b key="day">{f.date(new Date(seen).toISOString(), 'short')}</b><span>{means(seen)}</span></>}
      </p>
      <div ref={line} className="bp-line-days" data-own-drag="" {...drag}>
        {Array.from({ length: PIECES }, (_, i) => <i key={i} className="bp-day" data-on={i >= PIECES - left.pieces || undefined} data-tall={marks.has(i) || undefined} style={{ '--n': i - today * PIECES } as CSSProperties} />)}
        <b ref={ball} className="bp-day-ball" aria-hidden="true" />
      </div>
      <div ref={row} className="bp-stops">
        {stops.map(({ id, name, date, at }) => <button key={id} type="button" data-id={id} data-part={id === 'now' ? partAt(at) : (pieceAt(at) + 0.5) / PIECES} data-press="" aria-pressed={look !== null && Math.abs(dayAt(look, since, until) - at) < DAY / 2} aria-label={`${date}. ${means(at)}`} onClick={goTo(at)}><b>{date}</b><small>{name}</small></button>)}
      </div>
    </div>
  );
}
