/**
 * The magnifier of the two panels: what belongs to this world. Empty, it is the list of every section; with letters, the sections called
 * like that, then the bookings, dishes, rewards, events and people of the venue, or the venues and people of TAPI.
 */
import { useEffect, useMemo, useState } from 'react';
import { data as client, usePages, useQuery } from '../../api';
import type { BizBooking, DateKey } from '../../api/contract';
import { Empty, feel, Icon, Person, Photo, SearchField, Wait, type IconName, type Press } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router, sheets, useVenueId, worlds } from '../../shell/app';
import { isTab, type RouteName, type Tab } from '../../shell/routes';
import type { SheetProps } from '../../shell/sheets';
import { OtherFound, type Other } from './found';
import { here } from './here-copy';
import { copy } from './copy';
import { doorsFor, says } from './letters';

type Words = { [K in keyof (typeof here)['pl']]: K extends `say_${infer Id}` ? Id : never }[keyof (typeof here)['pl']];
interface Door { id: Words; to: RouteName; icon: IconName; hue: number; /** Only for the owner of the venue. */ owner?: boolean }
const BIZ: readonly Door[] = [
  { id: 'today', to: 'biz.today', icon: 'home', hue: 91 },
  { id: 'bookings', to: 'biz.bookings', icon: 'calendar', hue: 203 },
  { id: 'redeem', to: 'biz.redeem', icon: 'scan', hue: 230 },
  { id: 'offers', to: 'biz.offers', icon: 'ticket', hue: 330 },
  { id: 'venueTab', to: 'biz.venue', icon: 'shop', hue: 38 },
  { id: 'card', to: 'biz.card', icon: 'edit', hue: 62 },
  { id: 'photos', to: 'biz.photos', icon: 'image', hue: 5 },
  { id: 'menu', to: 'biz.menu', icon: 'menu', hue: 91 },
  { id: 'hours', to: 'biz.hours', icon: 'clock', hue: 203 },
  { id: 'story', to: 'biz.story-new', icon: 'camera', hue: 325 },
  { id: 'eventNew', to: 'biz.event-edit', icon: 'music', hue: 262, owner: true },
  { id: 'reviews', to: 'biz.reviews', icon: 'star', hue: 62 },
  { id: 'letters', to: 'biz.letters', icon: 'mail', hue: 244 },
  { id: 'results', to: 'biz.results', icon: 'chart', hue: 293 },
  { id: 'rules', to: 'biz.booking-settings', icon: 'filter', hue: 203 },
  { id: 'team', to: 'biz.team', icon: 'people', hue: 330 },
  { id: 'recommend', to: 'biz.recommend', icon: 'spark', hue: 37 },
  { id: 'stands', to: 'biz.stands', icon: 'qr', hue: 24, owner: true },
  { id: 'plan', to: 'biz.plan', icon: 'crown', hue: 91, owner: true },
  { id: 'preview', to: 'biz.preview', icon: 'eye', hue: 232 },
  { id: 'settings', to: 'biz.settings', icon: 'bell', hue: 262 },
];
const ADMIN: readonly Door[] = [
  { id: 'queue', to: 'admin.queue', icon: 'box', hue: 293 },
  { id: 'venues', to: 'admin.venues', icon: 'shop', hue: 38 },
  { id: 'send', to: 'admin.send', icon: 'mail', hue: 330 },
  { id: 'people', to: 'admin.people', icon: 'people', hue: 203 },
  { id: 'business', to: 'admin.business', icon: 'chart', hue: 91 },
  { id: 'catalog', to: 'admin.catalog', icon: 'doc', hue: 62 },
  { id: 'venueNew', to: 'admin.venue-new', icon: 'plus', hue: 24 },
  { id: 'venueFile', to: 'admin.venue-file', icon: 'download', hue: 232 },
  { id: 'events', to: 'admin.events', icon: 'calendar', hue: 262 },
  { id: 'spots', to: 'admin.spots', icon: 'pin', hue: 210 },
  { id: 'past', to: 'admin.broadcasts', icon: 'clock', hue: 330 },
  { id: 'standsOut', to: 'admin.stands', icon: 'stand', hue: 37 },
  { id: 'invoices', to: 'admin.invoices', icon: 'money', hue: 91 },
  { id: 'wishes', to: 'admin.wishes', icon: 'spark', hue: 325 },
  { id: 'flags', to: 'admin.flags', icon: 'gear', hue: 92 },
  { id: 'log', to: 'admin.audit', icon: 'lock', hue: 244 },
];

const PAUSE_MS = 200;
/** Of each kind: an answer, not a second list. */
const EACH = 4;
/** Bookings are kept by the day: so far ahead, and so many days that have any. */
const AHEAD = 30;
const DAYS = 8;
const LONGEST = 60;
const kept: Partial<Record<string, string>> = {};

function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), value ? PAUSE_MS : 0);
    return () => clearTimeout(timer);
  }, [value]);
  return value ? settled : '';
}
const dayAfter = (date: DateKey, days: number): DateKey => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10) as DateKey;

/** The bookings from today on, asked for once, with the first letter. */
function useBookings(venueId: string, on: boolean): BizBooking[] | undefined {
  const zone = useQuery('biz.venue.get', { venueId }, { enabled: on }).data?.timezone;
  const from = useMemo(() => new Intl.DateTimeFormat('en-CA', { timeZone: zone ?? 'Europe/Warsaw' }).format(client.serverNow()) as DateKey, [zone]);
  const days = useQuery('biz.bookings.days', { venueId, from, to: dayAfter(from, AHEAD) }, { enabled: on && zone !== undefined }).data;
  const [all, setAll] = useState<BizBooking[]>();
  useEffect(() => {
    if (!days) return;
    let gone = false;
    const some = days.filter(({ pending, confirmed }) => pending + confirmed > 0).slice(0, DAYS);
    void Promise.all(some.map(({ date }) => client.call('biz.bookings.list', { venueId, date }).then(({ bookings }) => bookings, () => []))).then((lists) => !gone && setAll(lists.flat()));
    return () => void (gone = true);
  }, [days, venueId]);
  return all;
}

export default function Here({ active, close }: SheetProps<'here'>) {
  const t = useT(here);
  const s = useT(copy);
  const w = glossary[useLocale()];
  const world = router.world === 'admin' ? 'admin' : 'biz';
  const [typed, setTyped] = useState(kept[world] ?? '');
  kept[world] = typed;
  const q = useSettled(typed.trim().slice(0, LONGEST));
  const venueId = useVenueId();
  const owner = useQuery('biz.venue.get', { venueId: venueId ?? '' }, { enabled: world === 'biz' && venueId !== null }).data?.role === 'owner';
  const tabs = w.tabs as Record<string, Record<string, string>>;
  const name = ({ id, to }: Door) => (isTab(to) ? (tabs[world]?.[to.split('.')[1] ?? ''] ?? '') : t(id as 'card'));
  const doors = (world === 'admin' ? ADMIN : BIZ).filter((door) => owner || !door.owner);
  const mine = useOfVenue(q, world === 'biz' && venueId ? venueId : null);
  const ours = useOfTapi(q, world === 'admin');
  const asDoor = (door: Door): Other => ({
    key: `door-${door.id}`, hue: door.hue, name: name(door), sub: s('section'), picture: <Icon name={door.icon} size={30} weight={2.2} />,
    ...(isTab(door.to) && { stays: true }),
    open: (press) => (isTab(door.to) ? router.select(door.to as Tab) : router.push(door.to as 'biz.card', {}, press)),
  });
  const found = q ? [...doorsFor(doors, q, name, ({ id }) => t(`say_${id}`)).slice(0, EACH).map(asDoor), ...(world === 'biz' ? mine.found : ours.found)] : doors.map(asDoor);
  const waits = q.length > 1 && (world === 'biz' ? mine.waits : ours.waits);
  const open = (one: Other) => (press: Press) => {
    if (one.stays) close();
    one.open(press);
  };
  const toTown = async () => {
    close();
    if ((await worlds.enter('guest')) === 'entered') sheets.open('search', { q });
  };
  return (
    <form className="q" noValidate onSubmit={(event) => { event.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}>
      <h2 className="k-sr">{t(world === 'biz' ? 'titleBiz' : 'titleAdmin')}</h2>
      <div className="q-head">
        <button type="button" className="q-round" data-press="" aria-label={w.buttons.back} onClick={() => { feel('dotyk'); close(); }}><Icon name="back" size={22} weight={2.6} /></button>
        <SearchField label={t(world === 'biz' ? 'titleBiz' : 'titleAdmin')} placeholder={t(world === 'biz' ? 'fieldBiz' : 'fieldAdmin')} clearLabel={s('clear')} enterKeyHint="search" autoComplete="off" maxLength={LONGEST} value={typed} onChange={setTyped} {...(active && !typed && { 'data-autofocus': '' })} />
      </div>
      {q ? null : <h3>{t('all')}</h3>}
      {found.map((one, i) => <OtherFound key={one.key} one={one} q={q} turn={i} onOpen={open(one)} />)}
      {waits ? <Wait rows={2} /> : q && !found.length ? <Empty title={t('unknown', { q })} next={{ name: t('town'), onPress: () => void toTown() }}>{t('unknownText')}</Empty> : null}
    </form>
  );
}

interface Found { found: Other[]; waits: boolean }

/** What one venue has: its guests by name or phone, dishes, rewards, events and the team. */
function useOfVenue(q: string, id: string | null): Found {
  const t = useT(here);
  const f = useFormat();
  const on = id !== null && q.length > 1;
  const venueId = id ?? '';
  const bookings = useBookings(venueId, on);
  const menu = useQuery('biz.menu.get', { venueId }, { enabled: on });
  const offers = useQuery('biz.offers.list', { venueId }, { enabled: on });
  const events = usePages('biz.events.list', { venueId, when: 'upcoming' }, { enabled: on });
  const team = useQuery('biz.team.list', { venueId }, { enabled: on });
  if (!on) return { found: [], waits: false };
  const digits = q.replace(/\D/g, '');
  const found: Other[] = [
    ...(bookings ?? []).filter((one) => says(one.name, q) || (digits.length > 2 && one.phone?.replace(/\D/g, '').includes(digits))).slice(0, EACH).map((one): Other => ({
      key: `booking-${one.id}`, hue: 203, name: one.name, sub: t('booking', { when: `${f.date(one.date, 'short')}, ${one.time}` }), picture: <Icon name="calendar" size={30} weight={2.2} />, stays: true,
      open: () => router.open({ name: 'biz.bookings', params: { date: one.date, bookingId: one.id } }),
    })),
    ...(menu.data ?? []).flatMap((section) => section.items.map((dish) => ({ dish, section }))).filter(({ dish }) => says(f.pick(dish.name), q)).slice(0, EACH).map(({ dish, section }): Other => ({
      key: `dish-${dish.id}`, hue: 91, name: f.pick(dish.name), sub: `${t('dish', { section: f.pick(section.name) })}${dish.available ? '' : `, ${t('off')}`}`, picture: dish.photo ? <Photo photo={dish.photo} /> : <Icon name="fork" size={30} weight={2.2} />,
      open: (press) => router.push('biz.menu', {}, press),
    })),
    ...(offers.data ?? []).filter((one) => says(f.pick(one.title), q)).slice(0, EACH).map((one): Other => ({
      key: `offer-${one.id}`, hue: 330, name: f.pick(one.title), sub: t('offer'), picture: <Icon name="ticket" size={30} weight={2.2} />, open: (press) => router.push('biz.offer-edit', { offerId: one.id }, press),
    })),
    ...(events.data?.items ?? []).filter((one) => says(f.pick(one.title), q)).slice(0, EACH).map((one): Other => ({
      key: `event-${one.id}`, hue: 262, name: f.pick(one.title), sub: t('event', { when: f.date(one.startsAt, 'short') }), picture: <Icon name="music" size={30} weight={2.2} />, open: (press) => router.push('biz.event-edit', { eventId: one.id }, press),
    })),
    ...(team.data?.members ?? []).filter((one) => says(one.person.name, q)).slice(0, EACH).map((one): Other => ({
      key: `member-${one.id}`, hue: 330, name: one.person.name, sub: t('member'), picture: <Icon name="user" size={30} weight={2.2} />, open: (press) => router.push('biz.team', {}, press),
    })),
  ];
  return { found, waits: bookings === undefined && menu.status === 'loading' };
}

function useOfTapi(q: string, world: boolean): Found {
  const t = useT(here);
  const f = useFormat();
  const on = world && q.length > 1;
  const venues = usePages('admin.venues.list', { q }, { enabled: on, keepPrevious: true });
  const people = usePages('admin.people.list', { q }, { enabled: on, keepPrevious: true });
  if (!on) return { found: [], waits: false };
  return {
    found: [
      ...(venues.data?.items ?? []).slice(0, EACH).map((one): Other => ({
        key: `venue-${one.id}`, hue: 38, name: one.name, sub: one.town ? `${t('venue')}, ${f.pick(one.town.name)}` : t('venue'), picture: <Icon name="shop" size={30} weight={2.2} />, open: (press) => router.push('admin.venue', { venueId: one.id }, press),
      })),
      ...(people.data?.items ?? []).slice(0, EACH).map((one): Other => ({
        key: `person-${one.id}`, hue: 203, name: one.name || one.email, sub: one.name ? one.email : t('person'), bare: true, picture: <Person name={one.name || one.email} id={one.id} avatar={null} size={62} silent />, open: (press) => router.push('admin.person', { personId: one.id }, press),
      })),
    ],
    waits: venues.status === 'loading' || people.status === 'loading',
  };
}
