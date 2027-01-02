/**
 * „Zapisane”: one list of places, events and plans, each with its picture and with a full bookmark that takes it off.
 * Collections and followed venues lie under „Więcej”. A room of the panel and a screen of its own.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { data, useMutation, useQuery } from '../../api';
import type { EventCard, FollowedVenue, PlanCard, VenueCard } from '../../api/contract';
import { useFormat, useLocale, useT, type Format, type T } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Empty, feel, Icon, IconButton, Pasek, pressOf, TextButton, Wiersz, ZnakLokalu } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { CardProps } from '../../shell/cards';
import { barwa } from '../../theme';
import { openEvent, rememberEvents, rememberVenues } from '../miasto/known';
import { VenueLine } from '../miasto/rows';
import { Group, Row, sayWhy } from '../ustawienia/parts';
import { copy } from './copy';
import { Lists } from './Lists';
import { Fold, Going, Outside, Trouble, Who } from './parts';

type Part = 'all' | 'places' | 'events' | 'plans';
const KINDS = [['places', 'kPlaces'], ['events', 'kEvents'], ['plans', 'kPlans']] as const satisfies readonly (readonly [Part, string])[];

/** Remembered while the app is open. */
let last: Part = 'all';

export default function KeptCard({ session, part }: CardProps & { part?: Part }) {
  const t = useT(copy);
  const { me } = session;
  if (!me?.termsAccepted || me.blocked) return part === 'plans' ? <Outside session={session} title={t('plansTitle')} text={t('noPlansText')} reason="plan" /> : <Outside session={session} title={t('savedTitle')} text={t('savedStranger')} reason="save" />;
  return <>{me.deletion ? <Going deletion={me.deletion} /> : null}<Kept personId={me.id} part={part} /></>;
}

function Kept({ personId, part }: { personId: string; part: Part | undefined }) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const [chosen, setChosen] = useState(() => (last = part ?? last));
  const saves = useQuery('saves.list');
  const plans = useQuery('plans.mine');
  const follows = useQuery('follows.list').data;
  const known = useQuery('profile.counts').data;
  const { venues, events } = saves.data ?? {};
  useEffect(() => { if (venues) rememberVenues(venues); }, [venues]);
  useEffect(() => { if (events) rememberEvents(events); }, [events]);
  const places = useShelf<VenueCard>('venue', venues ?? []);
  const dates = useShelf<EventCard>('event', events ?? []);
  if (saves.status !== 'ready') return <Trouble list={saves} />;
  if (plans.status === 'loading') return <Trouble list={plans} />;
  const trips = plans.data?.items ?? [];
  const count = { places: venues?.length ?? 0, events: events?.length ?? 0, plans: Math.max(known?.plans ?? 0, trips.length) };
  const rows: Record<Exclude<Part, 'all'>, ReactNode[]> = {
    places: places.all.map(({ card, off }, i) => off ? <Gone key={card.id} name={card.name} onPress={() => void places.set(card, true, i)} /> : <VenueLine key={card.id} venue={card} onSave={() => void places.set(card, false, i)} />),
    events: dates.all.map(({ card, off }, i) => <EventRow key={card.id} event={card} off={off} onSet={(saved) => void dates.set(card, saved, i)} />),
    plans: [...trips.map((plan) => <PlanRow key={plan.id} plan={plan} />), plans.data?.cursor ? <Row key="all" icon="route" hue={244} onPress={(press) => router.push('guest.plans', {}, press)}>{t('allPlans')}</Row> : null].filter(Boolean),
  };
  const kinds = KINDS.filter(([id]) => rows[id].length);
  // A choice between one thing and the same thing is not a choice.
  const now = kinds.length > 1 && kinds.some(([id]) => id === chosen) ? chosen : 'all';
  const options = [['all', 'kAll'] as const, ...kinds].map(([id, name]) => {
    const many = id === 'all' ? count.places + count.events + count.plans : count[id];
    return { id, name: t(name), hue: 293, note: String(many), label: `${t(name)}, ${many}` };
  });
  return (
    <div className="me-card">
      {kinds.length > 1 ? <Pasek<Part> label={t('saved')} value={now} height={54} onChange={(next) => setChosen((last = next))} options={options} /> : null}
      {kinds.length ? <div key={now} className="me-kept k-quick">{kinds.map(([id]) => (now === 'all' || now === id ? rows[id] : null))}</div>
        : <Empty icon="bookmark" title={words.empty.saved.title} next={{ name: words.buttons.findPlaces, onPress: () => router.select('guest.city') }}>{words.empty.saved.body}</Empty>}
      <Group title={t('more')}>
        <Row icon="route" hue={244} onPress={(press) => router.push('guest.planner', {}, press)}>{t('planDay')}</Row>
        <Fold title={t('kLists')} icon="box" hue={293}><Lists personId={personId} /></Fold>
        {follows?.items.length ? <Fold title={t('kFollows')} icon="bell" hue={172} value={String(follows.items.length)}><Follows /></Fold> : null}
      </Group>
    </div>
  );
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

function Gone({ name, onPress }: { name: string; onPress(): void }) {
  const t = useT(copy);
  return (
    <button type="button" className="me-gone k-quick" aria-label={`${t('undo')}: ${name}`} onClick={() => { feel('dotyk'); onPress(); }}>
      <b>{name}</b><small>{t('gone')}</small><em><Icon name="undo" size={16} weight={2.4} />{t('undo')}</em>
    </button>
  );
}

function EventRow({ event, off, onSet }: { event: EventCard; off: boolean; onSet(saved: boolean): void }) {
  const t = useT(copy);
  const f = useFormat();
  const title = f.pick(event.title);
  if (off) return <Gone name={title} onPress={() => onSet(true)} />;
  const zone = event.timezone ? { timeZone: event.timezone } : {};
  const when = `${f.day(event.startsAt, { now: data.serverNow(), ...zone })}, ${f.time(event.startsAt, zone)}`;
  return (
    <div className="me-line">
      <Wiersz picture={event.cover} kind={event.venue?.kind ?? 'culture'} hue={event.venue ?? 'culture'} morph={`event-${event.id}`} dim={event.cancelled} onPress={openEvent(event)}
        sub={<><span className="me-when">{event.cancelled ? `${when}, ${t('called')}` : when}</span>{event.venue ? <Who venue={event.venue} /> : event.place.name}</>}>
        {title}
      </Wiersz>
      <IconButton icon="bookmark" look="bare" size={44} on label={t('takeOff', { name: title })} onPress={() => onSet(false)} />
    </div>
  );
}

function PlanRow({ plan }: { plan: PlanCard }) {
  const t = useT(copy);
  const f = useFormat();
  return (
    <Wiersz picture={plan.cover} kind="culture" morph={`plan-${plan.id}`} arrow sub={`${f.day(plan.date, { now: data.serverNow() })}, ${t('stops', { count: plan.stops })}`} onPress={(press) => router.push('guest.plan', { planId: plan.id }, press)}>
      {plan.name}
    </Wiersz>
  );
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
      <div key={venue.id} className="me-follow">
        <button type="button" className="me-follow-main" data-press="" {...barwa(venue)} onClick={(event) => { feel('dotyk'); rememberVenues([venue]); router.push('guest.venue', { venueId: venue.id }, pressOf(event, event.currentTarget)); }}>
          <ZnakLokalu venue={venue} size={56} />
          <span><b>{venue.name}</b><small>{news?.isNew ? <i>{t('fresh')}</i> : null}{newsOf(t, f, one)}</small></span>
        </button>
        <IconButton icon="bell" look="bare" on={one.notify} label={t('ring', { name: venue.name })} onPress={() => void ring(one)} />
        <TextButton label={t('inviteTo', { name: venue.name })} onPress={() => sheets.open('venue-invite', { venueId: venue.id })}>{t('inviteCrew')}</TextButton>
        <TextButton label={t('unfollow', { name: venue.name })} onPress={() => void set(one, false, i)}>{t('unfollowIt')}</TextButton>
      </div>
    );
  });
}
