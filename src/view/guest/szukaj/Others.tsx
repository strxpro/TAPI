/** Everything the magnifier finds that is not a place or an event: friends, conversations, rewards, saved plans, settings and another town. */
import type { CSSProperties, ReactNode } from 'react';
import { usePages, useQuery, useSession, useTown, useTownSearch } from '../../api';
import { feel, Icon, Person, Photo, pressOf, Wycinek, type IconName, type Press } from '../../kit';
import { cutOf } from '../../kit/okno/picture';
import { useFormat, useT } from '../../i18n/core';
import { hasMini } from '../../map';
import { router, sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { ZnakRozmowy } from '../rozmowa/parts';
import { useSettings } from '../ustawienia/spis';
import { copy } from './copy';
import { Marked, plain } from './rows';

/** A list of one's own things, not a second search page: this many of each kind. */
const EACH = 3;
export interface Other { key: string; hue: number; name: string; sub: string; picture: ReactNode; /** Its own shape, not a drawing on a coloured field. */ bare?: boolean; /** Changes what is behind the search, so the search does not come back over it. */ stays?: boolean; open(press: Press): void }

/** Every typed word begins some word of it. */
export const says = (text: string, q: string): boolean => {
  const all = plain(text).split(/[^\p{L}\p{N}]+/u);
  const asked = plain(q).split(/\s+/).filter(Boolean);
  return asked.length > 0 && asked.every((part) => all.some((word) => word.startsWith(part)));
};

type Door = 'rewards' | 'coupons' | 'tables' | 'plans' | 'map' | 'album' | 'saved' | 'scan' | 'crew';
/** The parts of the app itself. People look for „kupony” or „mapa” here as well, and each is one touch away. */
const DOORS: readonly { id: Door; icon: IconName; hue: number; stays?: boolean; open(press: Press): void }[] = [
  { id: 'rewards', icon: 'star', hue: 91, open: (press) => router.push('guest.points', {}, press) },
  { id: 'coupons', icon: 'ticket', hue: 330, open: (press) => router.push('guest.coupons', {}, press) },
  { id: 'tables', icon: 'calendar', hue: 350, open: (press) => router.push('guest.bookings', {}, press) },
  { id: 'plans', icon: 'route', hue: 244, open: (press) => router.push('guest.plans', {}, press) },
  { id: 'map', icon: 'map', hue: 203, stays: true, open: () => router.select('guest.map') },
  { id: 'album', icon: 'flag', hue: 38, open: (press) => router.push('guest.visits', {}, press) },
  { id: 'saved', icon: 'bookmark', hue: 5, open: (press) => router.push('guest.saved', {}, press) },
  { id: 'scan', icon: 'scan', hue: 230, stays: true, open: () => router.select('guest.tap') },
  { id: 'crew', icon: 'people', hue: 262, stays: true, open: () => router.select('guest.crew') },
];
/** Their names, for a guess at what was meant. */
export function useDoorNames(): string[] {
  const t = useT(copy);
  return DOORS.map(({ id }) => t(`door_${id}`));
}

export function useOthers(q: string, on: boolean): Other[] {
  const t = useT(copy);
  const f = useFormat();
  const { town, set } = useTown();
  const me = useSession()?.me;
  const asks = on && q.length > 1;
  const { towns, guessed } = useTownSearch(asks ? q : '', undefined, asks);
  const mine = { enabled: asks && Boolean(me) };
  const friends = useQuery('friends.list', {}, mine).data ?? [];
  const talks = usePages('talks.list', {}, mine).data?.items ?? [];
  const plans = usePages('plans.mine', {}, mine).data?.items ?? [];
  const offers = usePages('coupons.list', { town: town.id }, { enabled: asks }).data?.items ?? [];
  const settings = useSettings();
  if (!asks) return [];
  // The whole name of any town, but the beginning of a name, or a slip in it, only of a town with a map here: a dish must not bring a list of villages.
  const whole = (names: object) => Object.values(names).some((name: string) => plain(name) === plain(q));
  const elsewhere = q.length > 3 ? (towns ?? []).filter((one) => one.id !== town.id && (hasMini(one.id) || (!guessed && whole(one.name)))).slice(0, EACH) : [];
  return [
    ...DOORS.filter(({ id }) => says(`${t(`door_${id}`)} ${t(`say_${id}`)}`, q)).slice(0, EACH).map((one): Other => ({
      key: `door-${one.id}`, hue: one.hue, name: t(`door_${one.id}`), sub: t('section'), picture: <Icon name={one.icon} size={30} weight={2.2} />, open: one.open, ...(one.stays && { stays: true }),
    })),
    ...elsewhere.map((one): Other => ({
      key: `town-${one.id}`, hue: 203, name: f.pick(one.name), sub: `${t('goTown')}, ${f.pick(one.region)}`, picture: <Icon name="map" size={30} weight={2.2} />, stays: true,
      open: () => {
        void set(one);
        if (router.screen.name !== 'guest.map') router.select('guest.city');
      },
    })),
    ...friends.filter((one) => says(`${one.name} ${one.handle ?? ''}`, q)).slice(0, EACH).map((one): Other => ({
      key: `friend-${one.id}`, hue: 330, name: one.name, sub: t('friend'), bare: true, picture: <Person name={one.name} id={one.id} avatar={one.avatar} size={62} silent />,
      open: (press) => router.push('guest.friend', { personId: one.id }, press),
    })),
    ...talks.filter((one) => says(one.name, q)).slice(0, EACH).map((one): Other => ({
      key: `talk-${one.id}`, hue: 262, name: one.name, sub: t('talk'), bare: true, picture: <ZnakRozmowy talk={one} size={54} />,
      open: (press) => router.push('guest.talk', { talkId: one.id }, press),
    })),
    ...offers.filter((one) => says(`${f.pick(one.title)} ${one.venue.name}`, q)).slice(0, EACH).map((one): Other => {
      const cut = cutOf(one.photo);
      return {
        key: `offer-${one.id}`, hue: 91, name: f.pick(one.title), sub: `${t('reward')}, ${one.venue.name}`, picture: cut ? <Wycinek cut={cut} size={58} /> : one.photo ? <Photo photo={one.photo} /> : <Icon name="star" size={30} weight={2.2} />,
        open: () => void sheets.open('offer', { offerId: one.id, venueId: one.venue.id }),
      };
    }),
    ...plans.filter((one) => says(one.name, q)).slice(0, EACH).map((one): Other => {
      const cut = cutOf(one.cover);
      return {
        key: `plan-${one.id}`, hue: 244, name: one.name, sub: `${t('ownPlan')}, ${f.date(one.date)}`, picture: cut ? <Wycinek cut={cut} size={58} /> : one.cover ? <Photo photo={one.cover} /> : <Icon name="route" size={30} weight={2.2} />,
        open: (press) => router.push('guest.plan', { planId: one.id }, press),
      };
    }),
    ...settings.filter((one) => says(`${one.name} ${one.words}`, q)).slice(0, EACH).map((one): Other => ({
      key: `set-${one.id}`, hue: one.hue, name: one.name, sub: t('setting'), picture: <Icon name={one.icon} size={30} weight={2.2} />, open: one.open,
    })),
  ];
}

export function OtherFound({ one, q, turn, onOpen }: { one: Other; q: string; turn: number; onOpen(press: Press): void }) {
  return (
    <div className="q-row k-rise" style={{ '--turn': Math.min(turn, 8) } as CSSProperties} {...barwa(one.hue)}>
      <button type="button" className="q-in" data-press="" data-other={one.key} onClick={(event) => { feel('rosnie'); onOpen(pressOf(event, event.currentTarget)); }}>
        <span className="q-pic" data-bare={one.bare || undefined}><i>{one.picture}</i></span>
        <span className="q-text"><b><Marked q={q}>{one.name}</Marked></b><span>{one.sub}</span></span>
        <Icon name="next" size={20} weight={2.4} />
      </button>
    </div>
  );
}
