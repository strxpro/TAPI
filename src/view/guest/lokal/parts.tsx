/** What several screens of a venue share: its state in words, its troubles, where the reader stands. */
import { useEffect, useRef, useState } from 'react';
import { data, isApiError, useCountdown, useProblem, venueToday } from '../../api';
import type { LatLng, OpenState, VenueDetail, VenueKind, Weekday } from '../../api/contract';
import { location } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Offline, Problem, type Tone } from '../../kit';
import { distanceM } from '../../map/geo';
import { router } from '../../shell/app';
import { kinds } from '../miasto/copy';
import { copy } from './copy';

/** Under this many minutes the hour is not enough: say how long is left. */
const SOON_MIN = 45;
const ONE_LINE = 23;

/** „Kawiarnia do 20:00”, „Otwarte jeszcze 25 min”, „Zamknięte do jutra, 08:00”. Changes by itself, at the right minute. */
export function useOpenWords(venue: { kind: VenueKind; open: OpenState; timezone?: string } | undefined, onChange: () => void): string {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const k = useT(kinds);
  const edge = venue ? (venue.open.open ? venue.open.closesAt : venue.open.opensAt) : null;
  const left = useCountdown(edge);
  const tell = useRef(onChange);
  tell.current = onChange;
  const over = edge !== null && left === 0;
  useEffect(() => {
    if (over) tell.current();
  }, [over]);
  if (!venue) return '';
  const { open } = venue;
  const options = { now: data.serverNow(), ...(venue.timezone && { timeZone: venue.timezone }) };
  if (open.open && open.closesAt) {
    // The answer from before closing time is not true any more.
    if (over) return t('justClosed');
    const minutes = Math.ceil(left / 60_000);
    if (minutes <= SOON_MIN) return t('stillOpen', { time: f.duration(minutes) });
    const time = f.time(open.closesAt, options);
    const whole = t('kindTill', { kind: w.venueKinds[venue.kind], time });
    // „Słodkie i piekarnia do 21:00” would break into two lines beside the ×.
    return whole.length > ONE_LINE ? t('kindTill', { kind: k(venue.kind), time }) : whole;
  }
  return open.open ? t('kindAlways', { kind: w.venueKinds[venue.kind].length > 14 ? k(venue.kind) : w.venueKinds[venue.kind] }) : f.open(open, options);
}

/** Why nothing came, and the one step from here. */
export function Trouble({ error, onAgain, height, what = 'venue', tone }: { error: unknown; onAgain(): void; height?: number; what?: 'venue' | 'thing'; tone?: Tone }) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  const problem = useProblem(error, data.serverNow());
  const size = { ...(height !== undefined && { height }), ...(tone && { tone }) };
  if (isApiError(error, 'offline')) return <Offline onAgain={onAgain} {...size} />;
  if (isApiError(error, 'not_found') && what === 'venue') {
    return <Problem title={t('noVenue')} next={{ name: t('toCity'), onPress: () => router.select('guest.city') }} {...size}>{t('noVenueText')}</Problem>;
  }
  if (problem && !problem.retry) return <Problem title={problem.title} next={{ name: w.buttons.back, onPress: () => router.back() }} {...size}>{problem.body}</Problem>;
  return <Problem onAgain={onAgain} {...size}>{problem?.body}</Problem>;
}

let lastHere: LatLng | null = null;
/** Metres in a straight line, only when the phone may already say where it is. It is never asked for here. */
export function useMetres(venue: Pick<VenueDetail, 'lat' | 'lng' | 'distanceM'> | undefined): number | null {
  const [here, setHere] = useState(lastHere);
  useEffect(() => {
    let mounted = true;
    void (async () => {
      if ((await location.permission()) !== 'granted') return;
      const found = await location.get();
      if (found.status !== 'ok') return;
      lastHere = { lat: found.lat, lng: found.lng };
      if (mounted) setHere(lastHere);
    })().catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);
  if (!venue) return null;
  return venue.distanceM ?? (here ? distanceM(here, venue) : null);
}

export const todayAt = (venue: Pick<VenueDetail, 'timezone'>): string => venueToday(data.serverNow(), venue.timezone);

/** A long name needs more room to stay a picture. */
export const nameHeight = (name: string): number => (name.length <= 12 ? 112 : name.length <= 26 ? 132 : 176);
const threeLines = (name: string) => name.length > 26 && name.trim().split(/\s+/).length > 2;
export const nameShape = (name: string): { lines?: number } => (threeLines(name) ? { lines: 3 } : {});


export const weekdayOf = (date: string): Weekday => ((new Date(`${date}T12:00:00Z`).getUTCDay() || 7) as Weekday);
export const capital = (text: string): string => text.charAt(0).toLocaleUpperCase() + text.slice(1);
