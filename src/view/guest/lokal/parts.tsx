/** What several screens of a venue share: its state in words, its troubles, where the reader stands. */
import { useEffect, useRef, useState } from 'react';
import { data, isApiError, useCountdown, useMutation, useProblem, venueToday } from '../../api';
import type { LatLng, OpenState, VenueCard, VenueDetail, Weekday } from '../../api/contract';
import { location, open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT, type Format } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, Offline, Problem, say } from '../../kit';
import { distanceM } from '../../map/geo';
import { router } from '../../shell/app';
import { copy } from './copy';
import { menuCopy } from './menu-copy';

/** Under this many minutes the hour is not enough: say how long is left. */
const SOON_MIN = 45;

/** "Otwarte do 20:00", "Otwarte jeszcze 25 min", "Zamknięte do jutra, 08:00". Changes by itself, at the right minute. */
export function useOpenWords(venue: { open: OpenState; timezone?: string } | undefined, onChange: () => void): { text: string; now: boolean } {
  const t = useT(copy);
  const f = useFormat();
  const edge = venue ? (venue.open.open ? venue.open.closesAt : venue.open.opensAt) : null;
  const left = useCountdown(edge);
  const tell = useRef(onChange);
  tell.current = onChange;
  const over = edge !== null && left === 0;
  useEffect(() => {
    if (over) tell.current();
  }, [over]);
  if (!venue) return { text: '', now: false };
  const { open } = venue;
  if (open.open && open.closesAt) {
    // The answer from before closing time is not true any more.
    if (over) return { text: t('justClosed'), now: false };
    const minutes = Math.ceil(left / 60_000);
    if (minutes <= SOON_MIN) return { text: t('stillOpen', { time: f.duration(minutes) }), now: true };
  }
  return { text: f.open(open, { now: data.serverNow(), ...(venue.timezone && { timeZone: venue.timezone }) }), now: open.open };
}

/** Why nothing came, and the one step from here. */
export function Trouble({ error, onAgain, what = 'venue' }: { error: unknown; onAgain(): void; what?: 'venue' | 'thing' }) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  const problem = useProblem(error, data.serverNow());
  if (isApiError(error, 'offline')) return <Offline onAgain={onAgain} />;
  if (isApiError(error, 'not_found') && what === 'venue') {
    return <Problem title={t('noVenue')} next={{ name: t('toCity'), onPress: () => router.select('guest.city') }}>{t('noVenueText')}</Problem>;
  }
  if (problem && !problem.retry) return <Problem title={problem.title} next={{ name: w.buttons.back, onPress: () => router.back() }}>{problem.body}</Problem>;
  return <Problem onAgain={onAgain}>{problem?.body}</Problem>;
}

let lastHere: LatLng | null = null;
/** Metres in a straight line, only when the phone may already say where it is. It is never asked for here. */
export function useMetres(venue: (Pick<VenueDetail, 'lat' | 'lng'> & Partial<Pick<VenueDetail, 'distanceM'>>) | undefined): number | null {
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

/** What we copied from a website is a choice, unless the file says that it is all of it. */
export const onlyPart = ({ listing }: Partial<Pick<VenueDetail, 'listing'>>): boolean => Boolean(listing) && listing?.menuWhole !== true;

/** A museum has tickets and a shop has shelves: „Menu” is for those who cook. */
export const menuWord = ({ kind }: Pick<VenueDetail, 'kind'>): 'menu' | 'tickets' | 'shelf' => (kind === 'culture' ? 'tickets' : kind === 'shop' ? 'shelf' : 'menu');
export const todayAt = (venue: Pick<VenueDetail, 'timezone'>): string => venueToday(data.serverNow(), venue.timezone);

export const weekdayOf = (date: string): Weekday => ((new Date(`${date}T12:00:00Z`).getUTCDay() || 7) as Weekday);
export const capital = (text: string): string => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** The bookmark fills under the finger. When the server says no it empties again, and that is said out loud. */
export function useKeep(venue: { id: string; saved: boolean }): { on: boolean; keep(): void } {
  const save = useMutation('saves.set', {
    reason: 'save',
    optimistic: (change, { id, saved }) => {
      change('venues.get', (one) => (one.id === id ? { ...one, saved } : one));
      change('venues.list', (page) => ({ ...page, items: page.items.map((one) => (one.id === id ? { ...one, saved } : one)) }));
    },
    onSuccess: ({ saved }) => feel(saved ? 'zatrzask' : 'cofnij'),
  });
  const problem = useProblem(save.error, data.serverNow());
  const told = useRef<unknown>(null);
  useEffect(() => {
    if (!save.error || told.current === save.error) return;
    told.current = save.error;
    feel('odmowa');
    if (problem) say(problem.title);
  }, [save.error, problem]);
  return { on: venue.saved, keep: () => void save.run({ type: 'venue', id: venue.id, saved: !venue.saved }) };
}

/** Following: news of the venue in the inbox. Messages on the phone are a consent of their own, asked beside the name. */
export function useFollow(venue: Pick<VenueCard, 'id' | 'name' | 'followed'> & Partial<Pick<VenueDetail, 'my'>>) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  const follow = useMutation('follows.set', {
    reason: 'save',
    optimistic: (change, { venueId, following, notify }) => {
      change('venues.get', (one) => (one.id === venueId ? { ...one, followed: following, my: { ...one.my, followNotify: following && (notify ?? one.my.followNotify ?? false) } } : one));
      change('venues.list', (page) => ({ ...page, items: page.items.map((one) => (one.id === venueId ? { ...one, followed: following } : one)) }));
    },
  });
  const run = async (following: boolean, notify?: boolean) => {
    const done = await follow.run({ venueId: venue.id, following, ...(notify !== undefined && { notify }) });
    if (!done.ok) {
      if (done.error) {
        feel('odmowa');
        say(isApiError(done.error, 'offline') ? w.errors.offline.title : w.errors.server.title, { urgent: true });
      }
      return;
    }
    feel(done.value.following ? 'zatrzask' : 'cofnij');
    if (done.value.notify && notify) say(t('ringsOn', { name: venue.name }));
    else if (done.value.following && notify === undefined) say(t('followed', { name: venue.name }), { action: t('ring'), undo: () => void run(true, true) });
  };
  return { on: Boolean(venue.followed), rings: Boolean(venue.my?.followNotify), busy: follow.busy, set: run };
}

/** "5,0", "4,7": an average always has its tenths. */
export const average = (f: Format, value: number): string => value.toLocaleString(f.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

type Asked = Pick<Partial<VenueDetail>, 'phone' | 'links'>;
export const canAsk = ({ phone: number, links }: Asked): boolean => Boolean(number || links?.website);
/** What the app does not know the venue says quickest by itself: a call, or its own page. */
export function Ask({ venue: { phone: number, links } }: { venue: Asked }) {
  const m = useT(menuCopy);
  const site = links?.website;
  if (!number && !site) return null;
  return (
    <div className="l-do">
      {number ? <Button icon="phone" onPress={() => { feel('dotyk'); void phone.phone(number).catch(() => {}); }}>{m('call')}</Button> : null}
      {site ? <Button look={number ? 'line' : 'main'} icon="globe" onPress={() => { feel('dotyk'); void phone.url(site).catch(() => {}); }}>{m('site')}</Button> : null}
    </div>
  );
}

/** The street alone: the postcode, the town (its name may be in another language here) and the province are for the envelope. */
export function streetOf(address: string, town: string): string {
  const street = address.replace(/,?\s*\d{2}-?\d{3}\s+\D+$/, '');
  if (street !== address || !town) return street || address;
  return address.replace(new RegExp(`,?\\s*${town.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s*\\([A-Z]{2}\\))?$`), '') || address;
}
