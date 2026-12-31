/** What the city screen knows. One place for the questions, so ten floors ask each of them once. */
import { useEffect, useLayoutEffect, useMemo, useState, type RefObject } from 'react';
import { data, metresBetween, usePages, useQuery, useSession } from '../../api';
import type { EventCard, LatLng, Session, Town, VenueCard } from '../../api/contract';
import { dateKey } from '../../i18n/core';
import { useMinute } from './hours';
import { rememberEvents, rememberVenues } from './known';
import { useNear } from './near';
import { realFirst, shutAdsLast } from './order';

/** Somebody who only looks at a town from far away does not read „252 km” at every place. */
const HERE_M = 40_000;
/** Closer than this to a place, and the line at the top may say its district as ours. */
const DISTRICT_M = 700;
const MOST = 50;

export interface City {
  town: Town;
  now: number;
  today: string;
  active: boolean;
  session: Session | undefined;
  /** Where the person is, when they said so and it is in this town. */
  at: LatLng | null;
  /** Everything in the town: the real places before the invented ones, the open ones first, a shut advertisement never at the front. */
  venues: readonly VenueCard[];
  hasMore: boolean;
  /** Everything here comes from our list: nobody has a stand, rewards or stories yet. */
  listed: boolean;
  /** Still to come and not cancelled, the soonest first. */
  events: readonly EventCard[];
  eventsKnown: boolean;
  /** Arguments of every question about this town. */
  args: { town: string; near?: LatLng };
}

export function useCity(town: Town, active: boolean) {
  const now = useMinute(active);
  const near = useNear();
  const at = near.status === 'on' && metresBetween(near.at, town) < HERE_M ? near.at : null;
  const args = useMemo(() => ({ town: town.id, ...(at && { near: at }) }), [town.id, at]);
  const poll = { pollMs: active ? 60_000 : (false as const), keepPrevious: true };
  const venues = usePages('venues.list', { ...args, limit: MOST }, poll);
  const events = useQuery('events.list', { ...args, limit: MOST }, poll);
  const session = useSession();
  const items = venues.data?.items;
  const happening = events.data?.items;
  useEffect(() => { if (items) rememberVenues(items); }, [items]);
  useEffect(() => { if (happening) rememberEvents(happening); }, [happening]);
  const list = useMemo(() => {
    const all = shutAdsLast(items ?? []);
    return realFirst([...all.filter(({ open }) => open.open), ...all.filter(({ open }) => !open.open)]);
  }, [items]);
  const coming = useMemo(() => (happening ?? []).filter((one) => !one.cancelled && Date.parse(one.endsAt ?? one.startsAt) > now), [happening, now]);
  const known = events.status !== 'loading';
  const { hasMore } = venues;
  const city = useMemo<City>(
    () => ({ town, now, today: dateKey(now, town.timezone), active, session, at, venues: list, hasMore, listed: list.length > 0 && list.every((venue) => venue.listed), events: coming, eventsKnown: known, args }),
    [town, now, active, session, at, list, hasMore, coming, known, args],
  );
  return { city, venues, district: districtOf(list) };
}

/** The district of the closest place, when it really is close. Without a location nobody knows: then only the town stands there. */
function districtOf(venues: readonly VenueCard[]): string | null {
  const closest = venues.reduce<VenueCard | null>((best, one) => (one.distanceM !== null && (best?.distanceM ?? DISTRICT_M) > one.distanceM ? one : best), null);
  return closest?.district ?? null;
}

/** The answer is older than the page and there is no network: the hour it comes from. */
export const askedAt = (at: number | null | undefined): string | null => (at ? new Date(data.toServer(at)).toISOString() : null);

export interface Room {
  width: number;
  height: number;
  /** Where the content starts, under the line of the town and the search. */
  top: number;
  /** Where the bar at the bottom starts. */
  low: number;
  /** How much bigger the letters are than usual. */
  zoom: number;
}
/** The room between the line at the top and the bar, measured on an empty element that lies exactly there. Changes when the phone turns, never while scrolling. */
export function useRoom(probe: RefObject<HTMLElement | null>): Room | null {
  const [room, setRoom] = useState<Room | null>(null);
  useLayoutEffect(() => {
    const el = probe.current;
    const frame = el?.parentElement;
    if (!el || !frame) return;
    const read = () => {
      const next: Room = { width: frame.clientWidth, height: frame.clientHeight, top: el.offsetTop, low: el.offsetTop + el.offsetHeight, zoom: parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1 };
      if (next.width && next.low > next.top) setRoom((was) => (was && (Object.keys(next) as (keyof Room)[]).every((key) => was[key] === next[key]) ? was : next));
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, [probe]);
  return room;
}
