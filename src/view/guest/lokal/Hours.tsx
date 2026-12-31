import { data } from '../../api';
import { isDayOff } from '../../api/holiday';
import type { DateKey, HoursException, VenueDetail } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { copy } from './copy';
import { FROM } from './sky';
import { Day } from './Day';
import { Floor } from './Floor';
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

/** The colour of a clear sky, everywhere the same. */
const SKY = 232;
const DAY_MS = 86_400_000;

/** The hours as a sky with a ball that stands at now, and the days that will be different. */
export function Hours({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const f = useFormat();
  const today = todayAt(venue);
  const [h = 0, m = 0] = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: venue.timezone }).format(data.serverNow()).split(':').map(Number);
  // At one in the morning it is still last evening: the ball stands at the end of that arc.
  const late = h * 60 + m < FROM;
  const from = late ? new Date(Date.parse(`${today}T12:00:00Z`) - DAY_MS).toISOString().slice(0, 10) : today;
  const unknown = venue.open.why === 'no_hours';
  // Seven days from today as they will be. A long break would leave seven empty lines: then only today is told, and the usual week stays.
  const soon = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(`${from}T12:00:00Z`) + i * DAY_MS).toISOString().slice(0, 10));
  const real = soon.map((date) => [weekdayOf(date), venue.exceptions.find((one) => one.date === date)?.ranges ?? venue.week[weekdayOf(date)]] as const);
  const week = { ...venue.week, ...Object.fromEntries(real.some(([, ranges]) => ranges.length) ? real : real.slice(0, 1)) };
  // „Zamknięte dziś” was pressed: the evening that goes on has no hours any more.
  if (venue.open.why === 'closed_today') week[weekdayOf(from)] = [];
  // From our list we know the usual week, not what hangs on the door on a public holiday.
  const unsure = venue.listed ? soon.filter((date) => isDayOff(date, venue.town?.country ?? 'PL') && !venue.exceptions.some((one) => one.date === date)).map(weekdayOf) : [];
  const notes = [venue.listing?.seasonNote, venue.listing?.hoursNote].flatMap((note) => (note ? f.pick(note) : []));
  const told = unknown || notes.some((note) => /święt|holiday|fest(a|iv)/i.test(note));
  return (
    <Floor part="hours" edge="dome" paint="soft" hue={SKY}>
      <h2>{t('hours')}</h2>
      {unknown ? <p className="l-none">{t(venue.listing ? 'askHours' : 'noHours')}</p> : <Day venue={venue} week={week} unsure={unsure} today={weekdayOf(from)} now={h * 60 + m + (late ? 1440 : 0)} />}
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
    </Floor>
  );
}
