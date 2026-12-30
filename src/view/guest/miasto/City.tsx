/** „Odkrywaj”: what to do now. A greeting, the search, the planner, what goes on today, places nearby and the calendar. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { data as client, useProblem, useQuery, usePages, useSession } from '../../api';
import type { EventCard, VenueKind } from '../../api/contract';
import { Block, Button, Chip, Empty, feel, Icon, IconButton, Offline, PageHead, Problem, Rail, say, Screen, SectionHead, SwitchRow, Wait, type Press } from '../../kit';
import { dateKey, useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { CITY, VENUE_KINDS } from '../../config/business';
import { calm } from '../../motion';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { argsOf, howMany, NO_FILTERS, NOTHING, useWanted, want } from '../szukaj/store';
import { sorts } from '../szukaj/copy';
import { useAskNear } from './askNear';
import { copy } from './copy';
import { useMinute } from './hours';
import { rememberEvents, rememberVenues } from './known';
import { forgetMe, useNear } from './near';
import { shutAdsLast } from './order';
import { EventLine, EventTile, isOn, StoryTile, VenueLine } from './rows';
import { isSeen, useSeen } from './seen';
import { Surprise } from './Surprise';
import { weekendOf } from './weekend';
import './miasto.css';

/** Rows of a list before "Pokaż wszystkie". */
const FIRST = 6;
const EVENTS = 4;
type When = 'all' | 'tomorrow' | 'weekend' | 'later' | 'free';

export default function City({ entryKey, active }: ScreenProps<'guest.city'>) {
  const t = useT(copy);
  const s = useT(sorts);
  const f = useFormat();
  const w = glossary[useLocale()];
  const now = useMinute(active);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const near = useNear();
  const askNear = useAskNear();
  const at = near.status === 'on' ? near.at : undefined;
  const session = useSession();
  const flags = session?.flags;
  const poll = { pollMs: active ? 60_000 : (false as const), keepPrevious: true };
  const wanted = useWanted();
  const filters = howMany(wanted);
  const venues = usePages('venues.list', argsOf({ ...wanted, q: '' }, at), poll);
  // Names to draw from and kinds to choose from do not change with the filters.
  const everything = usePages('venues.list', argsOf(NOTHING, at), poll);
  const events = useQuery('events.list', { limit: 30, ...(at && { near: at }) }, poll);
  const stories = useQuery('stories.list', { ...(at && { near: at }) }, poll);
  const problem = useProblem(venues.error);
  const seen = useSeen();
  const [whole, setWhole] = useState(false);
  const [when, setWhen] = useState<When>('all');

  useEffect(() => router.onReselect((tab) => {
    if (tab === 'guest.city') box.current?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
  }), []);

  const items = venues.data?.items;
  const list = useMemo(() => (items ? shutAdsLast(items) : []), [items]);
  const all = everything.data?.items;
  useEffect(() => { if (all) rememberVenues(all); }, [all]);
  const happening = events.data?.items;
  useEffect(() => { if (happening) rememberEvents(happening); }, [happening]);
  const kinds = useMemo(() => {
    const there = new Set(all?.map((venue) => venue.kind));
    return (Object.keys(VENUE_KINDS) as VenueKind[]).filter((kind) => there.has(kind) || wanted.kinds.includes(kind));
  }, [all, wanted.kinds]);

  const today = dateKey(now);
  const [saturday, sunday] = weekendOf(today);
  const live = (happening ?? []).filter((one) => !one.cancelled);
  const todays = live.filter((one) => isOn(one, now) || dateKey(one.startsAt) === today).slice(0, 8);
  const rings = flags?.stories === false ? [] : [...(stories.data ?? [])].sort((a, b) => Number(isSeen(a, seen)) - Number(isSeen(b, seen))).slice(0, 8);
  const fits = (one: EventCard, which: When): boolean => {
    const day = dateKey(one.startsAt);
    if (day <= today) return false;
    if (which === 'tomorrow') return f.daysAway(one.startsAt, { now }) === 1;
    if (which === 'weekend') return day >= saturday && day <= sunday;
    if (which === 'later') return f.daysAway(one.startsAt, { now }) >= 7;
    return which === 'all' || one.priceGrosze === 0;
  };
  const upcoming = live.filter((one) => fits(one, 'all'));
  const chosen = upcoming.filter((one) => fits(one, when));

  const toggleNear = async () => {
    if (near.status === 'asking') return;
    if (near.status !== 'on') return void askNear();
    feel('cofnij');
    if (wanted.sort === 'near') want({ sort: 'smart' });
    forgetMe();
  };
  const openSearch = () => {
    feel('dotyk');
    want({ q: '' });
    sheets.open('search', {});
  };
  const openFilters = () => sheets.open('filters', {});
  const pick = (kind: VenueKind | null) => {
    setWhole(false);
    want({ kinds: kind ? [kind] : [] });
  };

  const old = venues.status === 'ready' && venues.old && venues.at ? f.time(new Date(client.toServer(venues.at)).toISOString()) : null;
  const iso = new Date(now).toISOString();
  const weekday = new Intl.DateTimeFormat(f.locale, { weekday: 'long', timeZone: 'Europe/Warsaw' }).format(now);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Warsaw' }).format(now));
  const name = session?.me?.name?.split(' ')[0];
  const placesText = t('places', { count: list.length }).replace(/\d+/, (n) => (venues.hasMore ? `${n}+` : n));
  const line = items ? t(at ? 'around' : 'inCity', { places: placesText, city: CITY.name }) : CITY.name;
  const sortPill = (
    <button type="button" className="c-sort" data-press="" aria-label={filters ? t('filtersOn', { count: filters }) : t('filters')} onClick={() => { feel('dotyk'); openFilters(); }}>
      <Icon name="filter" size={13} weight={2.3} />{s(wanted.sort)}{filters ? <b key={filters} className="k-pop">{filters}</b> : null}
    </button>
  );

  const feed = () => {
    if (venues.status === 'loading') return <Wait blocks={[0.95, 1.9, [1, 1], 1, 1]} />;
    if (venues.status === 'error') return venues.error.code === 'offline' ? <Offline onAgain={venues.refetch} /> : <Problem onAgain={venues.refetch}>{problem?.body}</Problem>;
    if (!list.length && !filters && !live.length) return <Empty title={t('emptyTitle')} next={{ name: t('map'), onPress: () => router.select('guest.map') }}>{t('emptyText')}</Empty>;
    const shown = whole ? list : list.slice(0, FIRST);
    return (
      <>
        {flags?.planner !== false ? <Planner title={t('planTitle')} badge={t('planBadge')} onPress={(press) => router.push('guest.planner', {}, press)}>{t('planText')}</Planner> : null}

        {todays.length || rings.length ? (
          <>
            <SectionHead live aside={todays.length + rings.length}>{t('today')}</SectionHead>
            <Rail label={t('today')}>
              {todays.map((event, i) => <EventTile key={event.id} event={event} now={now} turn={i} />)}
              {rings.map((ring, i) => <StoryTile key={ring.venue.id} ring={ring} seen={isSeen(ring, seen)} turn={todays.length + i} />)}
            </Rail>
          </>
        ) : null}

        <SectionHead aside={<Chip icon="near" on={Boolean(at)} disabled={near.status === 'asking'} onPress={() => void toggleNear()}>{t('nearMe')}</Chip>}>{t(at ? 'near' : 'far')}</SectionHead>
        <div className="k-chips" data-line="" role="group" aria-label={t('kinds')}>
          <Chip on={!wanted.kinds.length} onPress={() => pick(null)}>{t('all')}</Chip>
          {kinds.map((kind) => <Chip key={kind} on={wanted.kinds.includes(kind)} onPress={() => pick(wanted.kinds.includes(kind) ? null : kind)}>{w.venueKinds[kind]}</Chip>)}
        </div>
        <SwitchRow value={wanted.booking} onChange={(booking) => want({ booking })}>{t('booking')}</SwitchRow>
        {shown.map((venue, i) => <VenueLine key={venue.id} venue={venue} turn={i} />)}
        {list.length ? null : <Empty title={t('noneText')} next={{ name: w.buttons.clear, onPress: () => { feel('cofnij'); want(NO_FILTERS); } }} />}
        {list.length > FIRST ? (
          <Button look="quiet" onPress={() => { if (!whole && venues.hasMore) void venues.loadMore(); setWhole(!whole); }}>{whole ? t('fewer') : `${t('more')} (${venues.hasMore ? `${list.length}+` : list.length})`}</Button>
        ) : null}
        {whole && venues.hasMore ? <Button look="quiet" busy={venues.refreshing} onPress={() => void venues.loadMore()}>{w.buttons.show}</Button> : null}
        {all?.length ? <Surprise venues={all} beside={shown} near={at} active={active} /> : null}

        {upcoming.length ? (
          <>
            <SectionHead aside={upcoming.length}>{t('upcoming')}</SectionHead>
            <div className="k-chips" data-line="" role="group" aria-label={t('eventsWhen')}>
              {([['all', 'eventsAll'], ['tomorrow', 'eventsTomorrow'], ['weekend', 'eventsWeekend'], ['later', 'eventsLater'], ['free', 'eventsFree']] as const).map(([id, word]) => (
                <Chip key={id} on={when === id} onPress={() => setWhen(id)}>{t(word)}</Chip>
              ))}
            </div>
            {chosen.slice(0, EVENTS).map((event, i) => <EventLine key={event.id} event={event} now={now} turn={i} />)}
            {chosen.length ? null : <p className="c-none">{t('eventsNoneThen')}</p>}
            <Button look="quiet" icon="calendar" morph="events" onPress={(press) => router.push('guest.events', {}, press)}>{t('eventsMore')}</Button>
          </>
        ) : null}
      </>
    );
  };

  return (
    <Screen scroll scrollRef={box}>
      <PageHead
        eyebrow={old ? <>{venues.error?.code === 'offline' ? <><Icon name="offline" size={13} />{t('offline')} · </> : null}{t('asOf', { time: old })}</> : `${weekday}, ${f.time(iso)} · ${CITY.name}`}
        title={name ? t('hello', { name }) : t(hour >= 5 && hour < 18 ? 'morning' : 'evening')}
        small={line} tool={<IconButton icon="search" size={36} label={t('search')} onPress={openSearch} />} end={sortPill}
      />
      <div className="c-find">
        <button type="button" className="k-search c-field" data-press="" aria-label={t('search')} onClick={openSearch}><Icon name="search" size={17} /><span>{t('searchHint')}</span></button>
        <IconButton icon="filter" size={48} badge={filters || undefined} label={filters ? t('filtersOn', { count: filters }) : t('filters')} onPress={openFilters} />
      </div>
      <div className="c-line"><p className="k-eyebrow">{line}</p>{sortPill}</div>
      {feed()}
    </Screen>
  );
}

/** The way to the planner. The one card on the screen that wears the accent. */
function Planner({ title, badge, children, onPress }: { title: string; badge: string; children: string; onPress(press: Press): void }) {
  return (
    <Block className="c-plan" morph="planner" pad="16px 18px" onPress={onPress} label={`${title}. ${children}`}>
      <div className="c-plan-in">
        <div>
          <p className="c-plan-title"><span className="c-plan-badge">{badge}</span><span>{title}</span></p>
          <p className="c-plan-text">{children}</p>
        </div>
        <span className="c-plan-arrow"><Icon name="arrow" size={16} weight={2.4} /></span>
      </div>
    </Block>
  );
}
