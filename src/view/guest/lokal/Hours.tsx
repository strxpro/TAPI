import { data } from '../../api';
import type { DateKey, HoursException, VenueDetail } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Godziny } from '../../kit';
import { copy } from './copy';
import { todayAt, weekdayOf } from './parts';

/** A break of three weeks is one line, not three weeks of lines. */
function joined(days: readonly HoursException[]) {
  const spans: (Omit<HoursException, 'date'> & { first: DateKey; last: DateKey })[] = [];
  for (const { date, ...day } of days) {
    const before = spans.at(-1);
    if (before && Date.parse(date) - Date.parse(before.last) === 86_400_000 && JSON.stringify([before.ranges, before.note]) === JSON.stringify([day.ranges, day.note])) before.last = date;
    else spans.push({ ...day, first: date, last: date });
  }
  return spans;
}

/** The week on one scale, and the days that will be different. */
export function Hours({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const f = useFormat();
  const today = todayAt(venue);
  const [h = 0, m = 0] = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: venue.timezone }).format(data.serverNow()).split(':').map(Number);
  const unknown = venue.open.why === 'no_hours';
  // The line of today says how it is today. The other days show the usual week.
  const day = venue.exceptions.find(({ date }) => date === today);
  const week = day ? { ...venue.week, [weekdayOf(today)]: day.ranges } : venue.week;
  const notes = [venue.listing?.seasonNote, venue.listing?.hoursNote].flatMap((note) => (note ? f.pick(note) : []));
  const told = unknown || notes.some((note) => /święt|holiday|fest(a|iv)/i.test(note));
  return (
    <section className="l-part" data-part="hours">
      <h2>{t('hours')}</h2>
      {unknown ? <p className="l-none">{t(venue.listing ? 'askHours' : 'noHours')}</p> : <Godziny week={week} today={weekdayOf(today)} now={h * 60 + m} hue={venue} />}
      {venue.listing && (notes.length || !told) ? <p className="l-given">{notes.concat(told ? [] : t('holidays')).join(' ')}</p> : null}
      {venue.exceptions.length ? (
        <dl className="l-other">
          {joined(venue.exceptions).slice(0, 4).map(({ first, last, ...one }) => (
            <div key={first} data-on={(first <= today && today <= last) || undefined}>
              <dt>{[f.date(first, 'long'), ...(last === first ? [] : [f.date(last, 'long')])].join(' – ')}{one.note ? `, ${f.pick(one.note)}` : ''}</dt><dd>{f.dayHours(one.ranges)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}
