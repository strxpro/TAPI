import type { Iso, OpenState, VenueKind } from '../../api/contract';
import { useEffect, useState } from 'react';
import { data } from '../../api';
import { useFormat, useT, type Format } from '../../i18n/core';
import { copy, kinds } from './copy';

/** „20:00” is „20” on a block. Only where a bare number reads well: with the 12-hour clock „8 PM”. */
export const shortTime = (f: Format, at: Iso): string => {
  const time = f.time(at);
  if (f.locale === 'en' && !/[ap]m/i.test(time)) return time;
  return time.replace(/:00/, '').replace(/^0(?=\d)/, '');
};

export interface PlaceWords {
  /** „Kawa”, or null when the place is shut and the second line says everything. */
  what: string | null;
  /** „do 20”, „całą dobę”, „Otwiera jutro o 7”. */
  when: string;
  line: string;
}

/** Two lines about a place: what it is good for and until when. Closed is never hidden, unknown is never „closed”. */
export function usePlaceWords(): (venue: { kind: VenueKind; open: OpenState }) => PlaceWords {
  const t = useT(copy);
  const k = useT(kinds);
  const f = useFormat();
  return ({ kind, open }) => {
    const say = (when: string, shut = false): PlaceWords => ({ what: shut ? null : k(kind), when, line: shut ? when : `${k(kind)} ${when}` });
    if (open.why === 'no_hours') return say(t('unknown'));
    if (open.open) return say(open.closesAt ? t('till', { time: shortTime(f, open.closesAt) }) : t('always'));
    if (!open.opensAt) return say(t('shut'), true);
    const now = data.serverNow();
    const time = shortTime(f, open.opensAt);
    const away = f.daysAway(open.opensAt, { now });
    if (away <= 0) return say(t('opens', { time }), true);
    if (away === 1) return say(t('opensTomorrow', { time }), true);
    const day = new Intl.DateTimeFormat(f.locale, { weekday: 'short', timeZone: 'Europe/Warsaw' }).format(new Date(open.opensAt));
    return say(t('opensDay', { day, time }), true);
  };
}

/** The present minute by the server's clock. „Dziś” changes at midnight on an open screen too. */
export function useMinute(active: boolean): number {
  const [now, setNow] = useState(() => data.serverNow());
  useEffect(() => {
    if (!active) return;
    setNow(data.serverNow());
    const timer = setInterval(() => setNow(data.serverNow()), 15_000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}
