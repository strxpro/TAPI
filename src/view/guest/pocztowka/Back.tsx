/** The other side: room for one sentence, a stamp with a postmark, and the day hour by hour. */
import { useCallback, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useFormat, useT } from '../../i18n/core';
import { feel, fitName, Icon, Rzecz, widthOf, ZnakLokalu } from '../../kit';
import { calm } from '../../motion';
import type { Line } from '../../kit/okno/fit';
import { barwa } from '../../theme';
import { copy } from './copy';
import { BIG, letterOf, MORE } from './letter';
import { faceOf } from './look';
import { LEAST, type Plan } from './plan';
import type { CardOfDay } from './useCard';

/** A sentence, not a letter. */
export const SENTENCE = 120;
/** Between the field and the stamp. */
const GAP = 14;

export function Back({ card: { day, town }, plan: { w, h, pad }, text, onText }: { card: CardOfDay; plan: Plan; text: string; onText(text: string): void }) {
  const t = useT(copy);
  const f = useFormat();
  const ring = useId();
  const face = faceOf(day);
  const name = f.pick(town.name);
  const stamp = w * 0.29;
  const [, month, date] = day.day.split('-');
  const { write, font, row, hour } = letterOf({ room: h - 1.5 * pad, mark: stamp * 1.95, width: w - 2 * pad - stamp - GAP, stops: day.stops.length, text: text || t('hint'), measure: widthOf });
  return (
    <div className="pz-letter" style={{ padding: `${pad}px ${pad}px ${pad * 0.5}px` }}>
      <div className="pz-write" style={{ height: write, gap: GAP }}>
        <textarea
          value={text} maxLength={SENTENCE} placeholder={t('hint')} aria-label={t('words')} enterKeyHint="done" style={{ '--row': `${row}px`, fontSize: font } as CSSProperties}
          onChange={(event) => onText(event.target.value.replace(/\s*\n\s*/g, ' '))} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }}
        />
        {text.length > SENTENCE - 25 ? <small role="status">{t('left', { count: SENTENCE - text.length })}</small> : null}
        <div className="pz-post" style={{ width: stamp }} aria-hidden="true">
          <div className="pz-stamp" {...barwa(face)} style={{ height: stamp * 1.24 }}><i><Rzecz picture={face.cover} kind={face.kind} hue={face} size={stamp * 0.7} turn={-6} /></i><b>TAPI</b></div>
          <svg className="pz-ring" viewBox="0 0 120 120" width={stamp * 1.08} height={stamp * 1.08} style={{ top: stamp * 0.74, right: stamp * 0.02 }}>
            <circle cx="60" cy="60" r="57" /><circle cx="60" cy="60" r="38" />
            <path id={ring} d="M17 60a43 43 0 0 1 86 0" />
            <text className="pz-around"><textPath href={`#${ring}`} startOffset="50%" textAnchor="middle" {...(name.length > 11 && { textLength: 130, lengthAdjust: 'spacingAndGlyphs' })}>{name.toLocaleUpperCase(f.locale)}</textPath></text>
            <text x="60" y="64" textAnchor="middle">{`${Number(date)}.${month}`}</text>
            <text x="60" y="81" textAnchor="middle" className="pz-year">{day.day.slice(0, 4)}</text>
          </svg>
        </div>
      </div>
      <Hours day={day} hour={hour} width={w - 2 * pad} />
    </div>
  );
}

/** The places in their order. More of them than there is room for scroll under the finger, and a button says how many are below. */
function Hours({ day, hour, width }: { day: CardOfDay['day']; hour: number; width: number }) {
  const t = useT(copy);
  const f = useFormat();
  const list = useRef<HTMLOListElement>(null);
  const [{ below, over }, setLow] = useState({ below: 0, over: false });
  const look = useCallback(() => {
    const el = list.current;
    if (!el) return;
    const low = el.scrollTop + el.clientHeight;
    const next = { below: [...el.children].filter((row) => (row as HTMLElement).offsetTop + (row as HTMLElement).offsetHeight * 0.6 > low).length, over: el.scrollHeight > el.clientHeight + 4 };
    setLow((now) => (now.below === next.below && now.over === next.over ? now : next));
  }, []);
  useLayoutEffect(look, [look, day, hour, over]);
  const go = () => {
    const el = list.current;
    if (!el) return;
    feel('dotyk');
    el.scrollTo({ top: below ? el.scrollTop + el.clientHeight * 0.8 : 0, behavior: calm() ? 'auto' : 'smooth' });
  };
  const big = hour >= BIG;
  const thing = Math.min(hour * 0.8, width * 0.4);
  const sign = Math.min(38, hour - 14);
  // Beside the thing, or between the hour with the sign and the points.
  const room = big ? { max: 27, lines: 3, height: hour - 40 } : { max: 18, lines: 3, height: hour - 5 };
  const wide = big ? width - thing - 14 : width - 45 - sign - 48 - 3 * 9;
  return (
    <div className="pz-hours" data-big={big ? '' : undefined}>
      <ol ref={list} onScroll={look}>
        {day.stops.map(({ venue, at, earned }) => {
          const points = f.points(earned, { sign: true });
          const time = <time dateTime={at}>{f.time(at)}</time>;
          return (
            <li key={venue.id} style={{ minHeight: hour }}>
              {big ? <Rzecz picture={venue.cover} kind={venue.kind} hue={venue} size={thing} field /> : <>{time}<ZnakLokalu venue={venue} size={sign} /></>}
              <span className="pz-who">
                <Name lines={fitName(venue.name, wide, room)} />
                {big ? <small><ZnakLokalu venue={venue} size={22} />{time}<span>{points}</span></small> : null}
              </span>
              {big ? null : <span className="pz-got" aria-label={points}>{points.split(/\s(?=\D+$)/)[0]}</span>}
            </li>
          );
        })}
      </ol>
      {over ? <button type="button" className="pz-more" style={{ height: MORE }} data-press="" onClick={go}>{below ? t('more', { count: below }) : t('first')}<Icon name={below ? 'down' : 'up'} size={18} weight={2.8} /></button> : null}
    </div>
  );
}
/** All of a name. Where it would be too small for its row, the row gets higher. */
const Name = ({ lines }: { lines: Line[] }) => <b style={{ fontSize: Math.max(LEAST, lines[0]?.size ?? 0) }}>{lines.map(({ text }) => <span key={text}>{text}</span>)}</b>;
