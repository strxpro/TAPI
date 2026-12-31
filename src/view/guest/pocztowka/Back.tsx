/** The other side: room for one sentence, a stamp with a postmark, and the day hour by hour. */
import { useId, type CSSProperties } from 'react';
import { useFormat, useT } from '../../i18n/core';
import { Rzecz, ZnakLokalu } from '../../kit';
import { barwa } from '../../theme';
import { copy } from './copy';
import { faceOf } from './look';
import type { Plan } from './plan';
import type { CardOfDay } from './useCard';

/** A sentence, not a letter. */
export const SENTENCE = 120;
const ROW = 40;

export function Back({ card: { day, town }, plan: { w, h, pad }, text, onText }: { card: CardOfDay; plan: Plan; text: string; onText(text: string): void }) {
  const t = useT(copy);
  const f = useFormat();
  const ring = useId();
  const face = faceOf(day);
  const name = f.pick(town.name);
  const stamp = w * 0.29;
  // The sentence and the postmark come first; the hours take what is left.
  const room = Math.floor((h - 2 * pad - stamp * 1.95) / ROW);
  const rows = day.stops.length > room ? day.stops.slice(0, room - 1) : day.stops;
  // As big as eight lines allow: a whole sentence is seen without scrolling.
  const line = Math.round(Math.max(28, Math.min(38, (h - 2 * pad - day.stops.length * ROW) / 8)));
  const [, month, date] = day.day.split('-');
  return (
    <div className="pz-letter" style={{ padding: `${pad}px ${pad}px ${pad * 0.5}px` }}>
      <div className="pz-write">
        <textarea
          value={text} maxLength={SENTENCE} rows={5} placeholder={t('hint')} aria-label={t('words')} enterKeyHint="done" style={{ '--row': `${line}px`, fontSize: Math.max(16, line * 0.58) } as CSSProperties}
          onChange={(event) => onText(event.target.value.replace(/\s*\n\s*/g, ' '))} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }}
        />
        {text.length > SENTENCE - 25 ? <small role="status">{t('left', { count: SENTENCE - text.length })}</small> : null}
        <div className="pz-post" style={{ width: stamp }} aria-hidden="true">
          <div className="pz-stamp" {...barwa(face)} style={{ height: stamp * 1.24 }}><i><Rzecz picture={face.cover} kind={face.kind} hue={face} size={stamp * 0.7} turn={-6} /></i><b>TAPI</b></div>
          <svg className="pz-ring" viewBox="0 0 120 120" width={stamp * 1.08} height={stamp * 1.08} style={{ top: stamp * 0.86, right: stamp * 0.12 }}>
            <circle cx="60" cy="60" r="57" /><circle cx="60" cy="60" r="38" />
            <path id={ring} d="M17 60a43 43 0 0 1 86 0" />
            <text className="pz-around"><textPath href={`#${ring}`} startOffset="50%" textAnchor="middle" {...(name.length > 11 && { textLength: 130, lengthAdjust: 'spacingAndGlyphs' })}>{name.toLocaleUpperCase(f.locale)}</textPath></text>
            <text x="60" y="64" textAnchor="middle">{`${Number(date)}.${month}`}</text>
            <text x="60" y="81" textAnchor="middle" className="pz-year">{day.day.slice(0, 4)}</text>
          </svg>
        </div>
      </div>
      <ol className="pz-hours">
        {rows.map(({ venue, at, earned }) => <li key={venue.id} style={{ height: ROW }}><time dateTime={at}>{f.time(at)}</time><ZnakLokalu venue={venue} size={28} /><b>{venue.name}</b><span>{f.points(earned, { sign: true })}</span></li>)}
        {rows.length < day.stops.length ? <li className="pz-more" style={{ height: ROW }}>{t('more', { count: day.stops.length - rows.length })}</li> : null}
      </ol>
    </div>
  );
}
