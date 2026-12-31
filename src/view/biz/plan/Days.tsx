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
import { calm, clamp, onDraw, Spring, SPRINGS, useDrag } from '../../motion';
import { leftCopy, leftWords } from '../dzis/Plate';
import { copy } from './copy';
import { dayAt, leftOf, PIECES } from './left';

const DAY = 86_400_000;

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

  // The pieces come out of the ring round the sign, wherever it stands on this phone.
  useLayoutEffect(() => {
    const box = line.current;
    const sign = box?.closest('.su')?.querySelector('.tl-sign')?.getBoundingClientRect();
    if (!box || !sign || calm()) return;
    const own = box.getBoundingClientRect();
    const [cx, cy] = [sign.left + sign.width / 2, sign.top + sign.height / 2];
    [...box.querySelectorAll<HTMLElement>('.bp-day')].forEach((el, i) => {
      const turn = (i / PIECES) * 2 * Math.PI - Math.PI / 2;
      const x = own.left + ((i + 0.5) / PIECES) * own.width;
      el.style.setProperty('--fx', `${(cx + Math.cos(turn) * 23 - x).toFixed(0)}px`);
      el.style.setProperty('--fy', `${(cy + Math.sin(turn) * 23 - own.top - own.height / 2).toFixed(0)}px`);
      el.style.setProperty('--fr', `${((turn * 180) / Math.PI + 90).toFixed(0)}deg`);
    });
  }, []);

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
    const part = clamp((time - since) / (until - since), 0, 1);
    feel('przeskok');
    pos.tune(SPRINGS.swipe).to(part);
    setLook(part);
  };
  const stops = [
    { id: 'now', name: t('axNow'), date: day(now), at: now },
    ...(reminds && warned > now ? [{ id: 'warn', name: t('axRemindShort'), date: day(warned), at: warned }] : []),
    { id: 'end', name: t('axEndShort'), date: day(until), at: until },
  ];
  return (
    <div className="bp-days">
      <p className="bp-days-say" role="status">
        {seen === null ? <><b>{left.days < 1 ? words('today') : t('stillLeft', { left: leftWords(words, left) })}</b></> : <><b key="day">{f.date(new Date(seen).toISOString(), 'short')}</b><span>{means(seen)}</span></>}
      </p>
      <div ref={line} className="bp-line-days" data-own-drag="" {...drag}>
        {Array.from({ length: PIECES }, (_, i) => <i key={i} className="bp-day" data-on={i >= PIECES - left.pieces || undefined} style={{ '--n': i } as CSSProperties} />)}
        <b ref={ball} className="bp-day-ball" aria-hidden="true" />
      </div>
      <div className="bp-stops">
        {stops.map(({ id, name, date, at }) => <button key={id} type="button" data-press="" aria-pressed={look !== null && Math.abs(dayAt(look, since, until) - at) < DAY / 2} aria-label={`${date}. ${means(at)}`} onClick={goTo(at)}><b>{date}</b><small>{name}</small></button>)}
      </div>
    </div>
  );
}
