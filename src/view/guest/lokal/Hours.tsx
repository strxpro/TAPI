import { data } from '../../api';
import type { VenueDetail } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Godziny } from '../../kit';
import { copy } from './copy';
import { todayAt, weekdayOf } from './parts';

/** The week on one scale, and the days that will be different. */
export function Hours({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const f = useFormat();
  const today = todayAt(venue);
  const [h = 0, m = 0] = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: venue.timezone }).format(data.serverNow()).split(':').map(Number);
  const unknown = venue.open.why === 'no_hours';
  return (
    <section className="l-part" data-part="hours">
      <h2>{t('hours')}</h2>
      {unknown ? <p className="l-none">{t('noHours')}</p> : <Godziny week={venue.week} today={weekdayOf(today)} now={h * 60 + m} hue={venue} />}
      {venue.exceptions.length ? (
        <dl className="l-other">
          {venue.exceptions.slice(0, 4).map((one) => (
            <div key={one.date} data-on={one.date === today || undefined}><dt>{f.date(one.date, 'long')}{one.note ? `, ${f.pick(one.note)}` : ''}</dt><dd>{f.dayHours(one.ranges)}</dd></div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}
