/** Everything the magnifier finds that is not a place or an event: friends, conversations, rewards, saved plans, settings and another town. */
import type { Id } from '../../api/contract';
import { usePages, useQuery, useSession, useTown, useTownSearch } from '../../api';
import { Icon, Person, Photo, Wycinek, type IconName, type Press } from '../../kit';
import { cutOf } from '../../kit/okno/picture';
import { useFormat, useT } from '../../i18n/core';
import { hasMini } from '../../map';
import { router, sheets } from '../../shell/app';
import { showWelcome } from '../../shell/Welcome';
import { enterWorld } from '../ja/enter';
import { ZnakRozmowy } from '../rozmowa/parts';
import { useSettings } from '../ustawienia/spis';
import { copy } from './copy';
import type { Other } from './found';
import { doorsFor, plain, says } from './letters';

/** A list of one's own things, not a second search page: this many of each kind. */
const EACH = 3;

/** The parts of the app itself. People look for „kupony” or „mapa” here as well, and each is one touch away. */
interface Door { id: keyof { [K in keyof (typeof copy)['pl'] as K extends `say_${infer Id}` ? Id : never]: 1 }; icon: IconName; hue: number; stays?: boolean; open(press: Press, story: Id | null): void }
const DOORS: readonly Door[] = [
  { id: 'points', icon: 'star', hue: 91, open: (press) => router.push('guest.points', {}, press) },
  { id: 'rewards', icon: 'crown', hue: 91, open: (press) => router.push('guest.shop', {}, press) },
  { id: 'scratch', icon: 'sparks', hue: 37, open: (press) => router.push('guest.surprise', {}, press) },
  { id: 'coupons', icon: 'ticket', hue: 330, open: (press) => router.push('guest.coupons', {}, press) },
  { id: 'events', icon: 'music', hue: 262, open: (press) => router.push('guest.events', {}, press) },
  { id: 'stories', icon: 'camera', hue: 325, open: (press, story) => (story ? router.push('guest.stories', { venueId: story }, press) : router.select('guest.crew')) },
  { id: 'day', icon: 'spark', hue: 244, open: (press) => router.push('guest.today', {}, press) },
  { id: 'plans', icon: 'route', hue: 244, open: (press) => router.push('guest.plans', {}, press) },
  { id: 'hours', icon: 'clock', hue: 91, open: (press) => router.push('guest.hours', {}, press) },
  { id: 'cards', icon: 'doc', hue: 38, open: (press) => router.push('guest.cards', {}, press) },
  { id: 'map', icon: 'map', hue: 203, stays: true, open: () => router.select('guest.map') },
  { id: 'album', icon: 'flag', hue: 38, open: (press) => router.push('guest.visits', {}, press) },
  { id: 'saved', icon: 'bookmark', hue: 5, open: (press) => router.push('guest.saved', {}, press) },
  { id: 'scan', icon: 'scan', hue: 230, stays: true, open: () => router.select('guest.tap') },
  { id: 'crew', icon: 'people', hue: 262, stays: true, open: () => router.select('guest.crew') },
  { id: 'capsules', icon: 'clock', hue: 293, open: (press) => router.push('guest.capsules', {}, press) },
  { id: 'ranking', icon: 'chart', hue: 62, open: (press) => router.push('guest.ranking', {}, press) },
  { id: 'avatar', icon: 'scissors', hue: 330, open: (press) => router.push('guest.avatar', {}, press) },
  { id: 'face', icon: 'user', hue: 172, open: (press) => router.push('guest.profile', {}, press) },
  { id: 'welcome', icon: 'spark', hue: 91, stays: true, open: () => showWelcome() },
  { id: 'business', icon: 'shop', hue: 38, stays: true, open: (press) => void enterWorld('biz', press) },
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
  const story = useQuery('stories.list', { town: town.id }, { enabled: asks, pollMs: false }).data?.[0]?.venue.id ?? null;
  const settings = useSettings();
  if (!asks) return [];
  // The whole name of any town, but the beginning of a name, or a slip in it, only of a town with a map here: a dish must not bring a list of villages.
  const whole = (names: object) => Object.values(names).some((name: string) => plain(name) === plain(q));
  const elsewhere = q.length > 3 ? (towns ?? []).filter((one) => one.id !== town.id && (hasMini(one.id) || (!guessed && whole(one.name)))).slice(0, EACH) : [];
  return [
    ...doorsFor(DOORS, q, ({ id }) => t(`door_${id}`), ({ id }) => t(`say_${id}`)).slice(0, EACH).map((one): Other => ({
      key: `door-${one.id}`, hue: one.hue, name: t(`door_${one.id}`), sub: t('section'), picture: <Icon name={one.icon} size={30} weight={2.2} />, open: (press) => one.open(press, story), ...(one.stays && { stays: true }),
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
