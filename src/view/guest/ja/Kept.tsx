/** „Zapisane”: places, events, collections, followed venues with their news, coupons and plans. A card of the panel and a screen of its own. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { data, useMutation, useQuery, type ApiError } from '../../api';
import type { EventCard, FollowedVenue, Me, PlanCard, VenueCard } from '../../api/contract';
import { useFormat, useLocale, useT, type Format, type T } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, feel, Icon, IconButton, Offline, pressOf, Problem, Rzecz, TextButton, Wait, Wiersz, Wycinek, ZnakLokalu, type IconName } from '../../kit';
import { cutOf } from '../../kit/okno/picture';
import { walk } from '../../kit/Pasek';
import { router, sheets } from '../../shell/app';
import type { CardProps } from '../../shell/cards';
import { barwa } from '../../theme';
import { openEvent, rememberEvents, rememberVenues } from '../miasto/known';
import { Row, sayWhy } from '../ustawienia/parts';
import { copy } from './copy';
import { Coupon } from './Coupon';
import { Lists } from './Lists';
import { Going, Outside, Who } from './parts';

type Part = 'places' | 'events' | 'lists' | 'follows' | 'coupons' | 'plans';
const PARTS = [
  ['places', 'kPlaces', 'bookmark', 172], ['events', 'kEvents', 'calendar', 318], ['lists', 'kLists', 'box', 250], ['follows', 'kFollows', 'bell', 37], ['coupons', 'kCoupons', 'ticket', 78], ['plans', 'kPlans', 'route', 293],
] as const satisfies readonly (readonly [Part, string, IconName, number])[];

/** Remembered while the app is open. */
let last: Part = 'places';

export default function KeptCard({ session }: CardProps) {
  const t = useT(copy);
  const { me } = session;
  if (!me?.termsAccepted || me.blocked) return <Outside session={session} title={t('savedTitle')} text={t('savedStranger')} reason="save" />;
  return <>{me.deletion ? <Going deletion={me.deletion} /> : null}<Kept me={me} /></>;
}

export function Kept({ me }: { me: Me }) {
  const t = useT(copy);
  const [now, setNow] = useState(last);
  const counts = useQuery('profile.counts').data;
  const follows = useQuery('follows.list').data;
  const count = { places: counts?.savedVenues, events: counts?.savedEvents, lists: counts?.collections, follows: follows?.items.length, coupons: counts?.coupons, plans: counts?.plans };
  return (
    <div className="me-card">
      <div className="me-drawers" role="radiogroup" aria-label={t('saved')} onKeyDown={walk}>
        {PARTS.map(([id, name, icon, hue]) => (
          <button key={id} type="button" role="radio" aria-checked={id === now} aria-label={count[id] === undefined ? t(name) : `${t(name)}, ${count[id]}`} tabIndex={id === now ? 0 : -1} data-press="" {...barwa(hue)} onClick={() => { feel('wybor'); setNow((last = id)); }}>
            <Icon name={icon} size={20} weight={2.4} />{/* Not known yet is not zero. */}<b>{count[id]}</b><span>{t(name)}</span>
          </button>
        ))}
      </div>
      <div key={now} className="me-kept k-quick">
        {now === 'places' ? <Places /> : now === 'events' ? <Events /> : now === 'lists' ? <Lists me={me} /> : now === 'follows' ? <Follows /> : now === 'coupons' ? <Coupons /> : <Plans />}
      </div>
    </div>
  );
}

/** Waiting, no network, or a failure, in one place for all the lists. */
export function Trouble({ list, rows = 3 }: { list: { status: 'loading' | 'error' | 'ready'; error: ApiError | null; refetch(): void }; rows?: number }) {
  const t = useT(copy);
  if (list.status === 'loading') return <Wait rows={rows} />;
  return list.error?.code === 'offline' ? <Offline onAgain={list.refetch} /> : <Problem title={t('savedFailed')} onAgain={list.refetch}>{t('again')}</Problem>;
}

/** What was taken off stays where it stood, with „Cofnij” in its place, until the list is left. */
function useShelf<C extends { id: string }>(type: 'venue' | 'event', list: readonly C[]) {
  const change = useMutation('saves.set');
  const busy = useRef(new Set<string>());
  const [gone, setGone] = useState<{ at: number; card: C }[]>([]);
  const set = async (card: C, saved: boolean, at: number) => {
    if (busy.current.has(card.id)) return;
    busy.current.add(card.id);
    const done = await change.run({ type, id: card.id, saved });
    busy.current.delete(card.id);
    if (!done.ok) return sayWhy(done.error);
    feel(saved ? 'zatrzask' : 'cofnij');
    if (!saved) setGone((all) => [...all.filter((one) => one.card.id !== card.id), { at, card }]);
  };
  const here = new Set(list.map(({ id }) => id));
  const all = list.map((card) => ({ card, off: false }));
  for (const { at, card } of [...gone].sort((a, b) => a.at - b.at)) if (!here.has(card.id)) all.splice(Math.min(at, all.length), 0, { card, off: true });
  return { all, set };
}

const Off = ({ label, onPress }: { label: string; onPress(): void }) => (
  <button type="button" className="me-off" aria-label={label} onClick={() => { feel('dotyk'); onPress(); }}><Icon name="close" size={16} weight={2.6} /></button>
);
function Gone({ name, onPress }: { name: string; onPress(): void }) {
  const t = useT(copy);
  return (
    <button type="button" className="me-gone k-quick" aria-label={`${t('undo')}: ${name}`} onClick={() => { feel('dotyk'); onPress(); }}>
      <b>{name}</b><small>{t('gone')}</small><em><Icon name="undo" size={16} weight={2.4} />{t('undo')}</em>
    </button>
  );
}

/* ─────────────────────────────────────────────────────── places and events ── */

function Places() {
  const f = useFormat();
  const t = useT(copy);
  const words = glossary[useLocale()];
  const list = useQuery('saves.list');
  const venues = list.data?.venues;
  useEffect(() => { if (venues) rememberVenues(venues); }, [venues]);
  const { all, set } = useShelf<VenueCard>('venue', venues ?? []);
  if (list.status !== 'ready') return <Trouble list={list} />;
  if (!all.length) return <Empty icon="bookmark" title={words.empty.saved.title} next={{ name: words.buttons.findPlaces, onPress: () => router.select('guest.city') }}>{words.empty.saved.body}</Empty>;
  return (
    <div className="me-grid">
      {all.map(({ card, off }, i) => {
        if (off) return <Gone key={card.id} name={card.name} onPress={() => void set(card, true, i)} />;
        const cut = card.visits > 0 ? cutOf(card.cover) : null;
        return (
          <div key={card.id} className="me-keep" {...barwa(card)}>
            <button type="button" data-press="" data-morph={`venue-${card.id}`} onClick={(event) => { feel('dotyk'); router.push('guest.venue', { venueId: card.id }, pressOf(event, event.currentTarget, `venue-${card.id}`)); }}>
              <span className="me-keep-thing">{cut ? <Wycinek cut={cut} kind={card.kind} size={100} edge /> : <Rzecz picture={card.cover} kind={card.kind} hue={card} size={100} field />}</span>
              <span className="me-keep-name"><ZnakLokalu venue={card} size={28} /><b>{card.name}</b></span>
              {card.rating || card.district ? <small className="me-keep-where">{card.rating ? <span><Icon name="star" size={13} weight={2.6} />{card.rating.average.toLocaleString(f.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span> : null}{card.district ? <span>{card.district}</span> : null}</small> : null}
              <small data-open={card.open.open || undefined}>{f.open(card.open)}</small>
            </button>
            <Off label={t('takeOff', { name: card.name })} onPress={() => void set(card, false, i)} />
          </div>
        );
      })}
    </div>
  );
}

function Events() {
  const t = useT(copy);
  const f = useFormat();
  const list = useQuery('saves.list');
  const events = list.data?.events;
  useEffect(() => { if (events) rememberEvents(events); }, [events]);
  const { all, set } = useShelf<EventCard>('event', events ?? []);
  if (list.status !== 'ready') return <Trouble list={list} />;
  if (!all.length) return <Empty icon="calendar" title={t('noEvents')} next={{ name: t('findEvents'), onPress: () => router.push('guest.events') }}>{t('noEventsText')}</Empty>;
  return all.map(({ card, off }, i) => {
    const title = f.pick(card.title);
    if (off) return <Gone key={card.id} name={title} onPress={() => void set(card, true, i)} />;
    const zone = card.timezone ? { timeZone: card.timezone } : {};
    const when = `${f.day(card.startsAt, { now: data.serverNow(), ...zone })}, ${f.time(card.startsAt, zone)}`;
    return (
      <div key={card.id} className="me-line">
        <Wiersz picture={card.cover} kind={card.venue?.kind ?? 'culture'} hue={card.venue ?? 'culture'} morph={`event-${card.id}`} dim={card.cancelled} onPress={openEvent(card)}
          sub={<><span className="me-when">{card.cancelled ? `${when}, ${t('called')}` : when}</span>{card.venue ? <Who venue={card.venue} /> : card.place.name}</>}>
          {title}
        </Wiersz>
        <Off label={t('takeOff', { name: title })} onPress={() => void set(card, false, i)} />
      </div>
    );
  });
}

/* ────────────────────────────────────────────────────────── followed venues ── */

const newsOf = (t: T<(typeof copy)['pl']>, f: Format, { news }: FollowedVenue): string =>
  !news ? t('quiet') : news.kind === 'story' || !news.title ? t('newStory') : t(news.kind === 'offer' ? 'newOffer' : 'newEvent', { title: f.pick(news.title) });

function Follows() {
  const t = useT(copy);
  const f = useFormat();
  const list = useQuery('follows.list');
  const change = useMutation('follows.set', {
    optimistic: (patch, { venueId, notify }) => {
      if (notify !== undefined) patch('follows.list', (now) => ({ ...now, items: now.items.map((one) => (one.venue.id === venueId ? { ...one, notify } : one)) }));
    },
  });
  const { run: seen } = useMutation('follows.seen');
  const fresh = list.data?.fresh ?? 0;
  const seenOnce = useRef(false);
  useEffect(() => { if (fresh) seenOnce.current = true; }, [fresh]);
  // „Nowe” goes out when the person leaves the list, not under their eyes.
  useEffect(() => () => { if (seenOnce.current) void seen({}); }, [seen]);
  const [gone, setGone] = useState<{ at: number; one: FollowedVenue }[]>([]);
  if (list.status !== 'ready') return <Trouble list={list} />;
  const here = list.data.items;
  const all = here.map((one) => ({ one, off: false }));
  for (const { at, one } of [...gone].sort((a, b) => a.at - b.at)) if (!here.some(({ venue }) => venue.id === one.venue.id)) all.splice(Math.min(at, all.length), 0, { one, off: true });
  if (!all.length) return <Empty icon="bell" title={t('noFollows')} next={{ name: t('findPlaces'), onPress: () => router.select('guest.city') }}>{t('noFollowsText')}</Empty>;
  const set = async (one: FollowedVenue, following: boolean, at: number) => {
    const done = await change.run({ venueId: one.venue.id, following, ...(following && { notify: one.notify }) });
    if (!done.ok) return sayWhy(done.error);
    feel(following ? 'zatrzask' : 'cofnij');
    if (!following) setGone((before) => [...before.filter(({ one: { venue } }) => venue.id !== one.venue.id), { at, one }]);
  };
  const ring = async (one: FollowedVenue) => {
    feel(one.notify ? 'dotyk' : 'wybor');
    const done = await change.run({ venueId: one.venue.id, following: true, notify: !one.notify });
    if (!done.ok) sayWhy(done.error);
  };
  return all.map(({ one, off }, i) => {
    const { venue, news } = one;
    if (off) return <Gone key={venue.id} name={venue.name} onPress={() => void set(one, true, i)} />;
    return (
      <div key={venue.id} className="me-follow" {...barwa(venue)}>
        <button type="button" className="me-follow-main" data-press="" onClick={(event) => { feel('dotyk'); rememberVenues([venue]); router.push('guest.venue', { venueId: venue.id }, pressOf(event, event.currentTarget)); }}>
          <ZnakLokalu venue={venue} size={56} />
          <span><b>{venue.name}</b><small>{news?.isNew ? <i>{t('fresh')}</i> : null}{newsOf(t, f, one)}</small></span>
        </button>
        <IconButton icon="bell" look="bare" on={one.notify} label={t('ring', { name: venue.name })} onPress={() => void ring(one)} />
        <Off label={t('unfollow', { name: venue.name })} onPress={() => void set(one, false, i)} />
        <TextButton label={t('inviteTo', { name: venue.name })} onPress={() => sheets.open('venue-invite', { venueId: venue.id })}>{t('inviteCrew')}</TextButton>
      </div>
    );
  });
}

/* ──────────────────────────────────────────────────────── coupons and plans ── */

/** `brief`: something else stands above, so nothing at all is said in one line. */
export function Coupons({ brief = false }: { brief?: boolean }) {
  const t = useT(copy);
  const list = useQuery('coupons.mine', { status: 'active' });
  if (list.status !== 'ready') return <Trouble list={list} rows={2} />;
  const live = list.data.items.filter(({ expiresAt }) => Date.parse(expiresAt) > data.serverNow());
  return (
    <>
      {live.map((claim) => <Coupon key={claim.id} claim={claim} onOver={list.refetch} />)}
      {live.length ? null : brief ? <Row icon="plus" hue={62} onPress={() => router.select('guest.tap')} value={t('scan')}>{t('noCoupons')}</Row> : <Empty icon="ticket" title={t('noCoupons')} next={{ name: t('scan'), onPress: () => router.select('guest.tap') }}>{t('noCouponsText')}</Empty>}
      <Row icon="ticket" hue={78} onPress={(press) => router.push('guest.coupons', {}, press)}>{t('usedCoupons')}</Row>
    </>
  );
}

export function Plans() {
  const t = useT(copy);
  const list = useQuery('plans.mine');
  if (list.status !== 'ready') return <Trouble list={list} />;
  const { items } = list.data;
  if (!items.length) return <Empty icon="route" title={t('noPlans')} next={{ name: t('planDay'), onPress: () => router.push('guest.planner') }}>{t('noPlansText')}</Empty>;
  return (
    <>
      {items.slice(0, 6).map((plan) => <PlanRow key={plan.id} plan={plan} />)}
      {items.length > 6 ? <Row icon="route" onPress={(press) => router.push('guest.plans', {}, press)}>{t('allPlans')}</Row> : null}
      <Button size="small" look="soft" icon="plus" onPress={() => router.push('guest.planner')}>{t('planDay')}</Button>
    </>
  );
}
function PlanRow({ plan }: { plan: PlanCard }): ReactNode {
  const t = useT(copy);
  const f = useFormat();
  return (
    <Wiersz picture={plan.cover} kind="culture" morph={`plan-${plan.id}`} arrow sub={`${f.day(plan.date, { now: data.serverNow() })}, ${t('stops', { count: plan.stops })}`} onPress={(press) => router.push('guest.plan', { planId: plan.id }, press)}>
      {plan.name}
    </Wiersz>
  );
}
