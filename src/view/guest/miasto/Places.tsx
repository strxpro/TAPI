/** Every place of the town as a list: the kind, the range, what is switched on, and one row for each. The filters are the ones of the search. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePages, useProblem, useTown } from '../../api';
import type { VenueCard } from '../../api/contract';
import { Button, Chip, Empty, feel, Icon, Kafel, Offline, Pasek, Problem, Screen, Siatka, TextButton, Wait, Wycinek, type Wielkosc } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router, sheets, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { argsOf, howMany, NO_FILTERS, NOTHING, useWanted, want } from '../szukaj/store';
import { sorts } from '../szukaj/copy';
import { useAskNear } from './askNear';
import { Bar } from './Bar';
import { copy } from './copy';
import { groupOf, GROUPS, type Group } from './groups';
import { forgetMe, useNear } from './near';
import { useMinute } from './hours';
import { openAt } from './moment';
import { shutAdsLast } from './order';
import { openVenue, useSave } from './rows';
import { words } from './words';
import './miasto.css';

const RANGES = ['0', '500', '1000', '3000'] as const;
type Range = (typeof RANGES)[number];
const SKY = 230;
const YELLOW = 91;

export default function Places({ params, entryKey, active }: ScreenProps<'guest.places'>) {
  const t = useT(copy);
  const o = useT(words);
  const s = useT(sorts);
  const f = useFormat();
  const w = glossary[useLocale()];
  const { town } = useTown();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const near = useNear();
  const askNear = useAskNear();
  const at = near.status === 'on' ? near.at : undefined;
  const wanted = useWanted();
  const filters = howMany(wanted);
  const [range, setRange] = useState<Range>('0');
  const poll = { pollMs: active ? 60_000 : (false as const), keepPrevious: true };
  const within = at && range !== '0' ? { withinM: Number(range) } : {};
  const venues = usePages('venues.list', { ...argsOf({ ...wanted, q: '' }, at), ...within, town: town.id }, poll);
  // The kinds to choose from do not change with the filters.
  const all = usePages('venues.list', { ...argsOf(NOTHING), town: town.id }, poll).data?.items;
  const problem = useProblem(venues.error);
  const { at: hour } = params;
  const now = useMinute(active);
  const list = useMemo(() => {
    const some = shutAdsLast(venues.data?.items ?? []);
    return hour ? some.filter((venue) => openAt(venue, Date.parse(hour), now) === true) : some;
  }, [venues.data, hour, now]);
  const one = groupOf(wanted.kinds);
  const groups = useMemo(() => GROUPS.filter((group) => group === one || all?.some(({ kind }) => group.kinds.includes(kind))), [all, one]);
  useLight(entryKey, one?.hue ?? SKY);
  useEffect(() => { if (!at) setRange('0'); }, [at]);

  const toggleNear = async () => {
    if (near.status === 'asking') return;
    if (near.status !== 'on') return void askNear();
    feel('cofnij');
    if (wanted.sort === 'near') want({ sort: 'smart' });
    forgetMe();
  };
  const off = useCallback((change: Parameters<typeof want>[0]) => () => { feel('cofnij'); want(change); }, []);
  /** Every filter that is on, by its name, and the way to switch it off. */
  const on: { name: string; off(): void }[] = [
    ...(hour ? [{ name: o('openAtTitle', { time: f.time(hour) }), off: () => { feel('cofnij'); router.setParams(entryKey, {}); } }] : []),
    ...(wanted.kinds.length && !one ? wanted.kinds.map((kind) => ({ name: w.venueKinds[kind], off: off({ kinds: wanted.kinds.filter((other) => other !== kind) }) })) : []),
    ...(wanted.district ? [{ name: wanted.district, off: off({ district: null }) }] : []),
    ...(wanted.sort !== 'smart' ? [{ name: s(wanted.sort), off: off({ sort: 'smart' }) }] : []),
    ...(wanted.price ? [{ name: o('cheap', { dots: '•'.repeat(wanted.price) }), off: off({ price: null }) }] : []),
    ...(wanted.open ? [{ name: o('openNow'), off: off({ open: false }) }] : []),
    ...(wanted.offer ? [{ name: o('withOffer'), off: off({ offer: false }) }] : []),
  ];
  const count = t('places', { count: list.length }).replace(/\d+/, (n) => (venues.hasMore ? `${n}+` : n));
  const ready = venues.status === 'ready';
  return (
    <Screen scroll scrollRef={box} ground="white" className="pl">
      <Bar title={ready ? count : one ? o(one.id) : o('placesTitle')} under={f.pick(town.name)}>
        <button type="button" className="pl-filter" data-press="" data-on={filters || undefined} {...barwa(YELLOW)} aria-label={filters ? t('filtersOn', { count: filters }) : t('filters')} onClick={() => { feel('dotyk'); sheets.open('filters', {}); }}>
          <Icon name="filter" size={18} weight={2.3} /><span>{o('filter')}</span>{filters ? <b key={filters} className="k-pop">{filters}</b> : null}
        </button>
      </Bar>
      {groups.length > 1 || one ? (
        <Pasek className="pl-kinds" label={t('kinds')} height={54} value={one ? one.id : wanted.kinds.length ? null : 'all'} onChange={(id) => want({ kinds: GROUPS.find((group) => group.id === id)?.kinds ?? [] })}
          options={[{ id: 'all', name: t('all'), short: BLANK, art: <Dots /> }, ...groups.map(optionOf)]} />
      ) : null}
      <div className="pl-tools">
        <Chip icon="near" on={Boolean(at)} disabled={near.status === 'asking'} onPress={() => void toggleNear()}>{t('nearMe')}</Chip>
        <Chip icon="calendar" on={wanted.booking} onPress={() => want({ booking: !wanted.booking })}>{t('booking')}</Chip>
      </div>
      {at ? <Pasek label={o('range')} value={range} onChange={setRange} options={RANGES.map((id) => ({ id, name: id === '0' ? o('rangeAll') : f.distance(Number(id)) }))} /> : null}
      {on.length ? <div className="od-on">{on.map(({ name, off: away }) => <button key={name} type="button" data-press="" aria-label={o('off', { name })} onClick={away}>{name}<Icon name="close" size={14} weight={2.6} /></button>)}</div> : null}
      {venues.status === 'loading' ? <Wait blocks={[[1.2, 1], [1, 1.2], [1.1, 1]]} height={210} /> : venues.status === 'error' ? (
        venues.error.code === 'offline' ? <Offline onAgain={venues.refetch} /> : <Problem onAgain={venues.refetch}>{problem?.body}</Problem>
      ) : (
        <>
          <Siatka label={count}>{list.map((venue) => <Place key={venue.id} venue={venue} />)}</Siatka>
          {list.length ? null : <Empty title={hour ? o('noneAt') : t('noneText')} next={{ name: w.buttons.clear, onPress: () => { feel('cofnij'); setRange('0'); want(NO_FILTERS); if (hour) router.setParams(entryKey, {}); } }} />}
          {venues.hasMore ? <Button look="soft" busy={venues.loadingMore} onPress={() => void venues.loadMore()}>{t('more')}</Button> : null}
          {venues.moreError ? <p className="od-say">{problem?.title}<TextButton onPress={() => void venues.loadMore()}>{w.buttons.retry}</TextButton></p> : null}
        </>
      )}
    </Screen>
  );

  function optionOf({ id, hue, thing }: Group) {
    return { id, name: o(id), short: BLANK, hue, art: <Wycinek cut={thing} size={36} /> };
  }
}

/** Narrow, a category shows its thing and no word. */
const BLANK = '\u200b';
const Dots = () => <svg width="22" height="22" viewBox="0 0 22 22" fill="currentColor" aria-hidden="true"><circle cx="6" cy="6" r="4" /><circle cx="16" cy="6" r="4" /><circle cx="6" cy="16" r="4" /><circle cx="16" cy="16" r="4" /></svg>;

/** One place as a field: its name with its sign on clean colour, its thing or its photograph below. */
function Place({ venue, size }: { venue: VenueCard; /** Given by the grid. */ size?: Wielkosc }) {
  const t = useT(copy);
  const o = useT(words);
  const f = useFormat();
  const w = glossary[useLocale()];
  const save = useSave('venue', venue);
  const open = f.open(venue.open);
  const away = venue.distanceM === null ? null : f.distance(venue.distanceM);
  const rating = venue.rating?.average.toLocaleString(f.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const tags = [venue.sponsored ? w.legal.ad : null, venue.mine ? o('yours') : null, venue.isNew ? o('fresh') : null, venue.takesBookings ? o('bookOnline') : null].filter(Boolean) as string[];
  return (
    <Kafel
      title={venue.name} logo={venue.logo ?? null} photo={venue.cover} kind={venue.kind} hue={venue} dim={!venue.open.open} morph={`venue-${venue.id}`} {...(size && { size })}
      note={open} label={[venue.name, ...tags, w.venueKinds[venue.kind], open, rating ? o('whyRated', { rating }) : null, away].filter(Boolean).join(', ')}
      corner={<button type="button" className="pl-save" data-press="" aria-pressed={venue.saved} aria-busy={save.busy || undefined} aria-label={t(venue.saved ? 'unsaveNamed' : 'saveNamed', { name: venue.name })} onClick={save.toggle}><Icon name="bookmark" size={20} weight={2.2} filled={venue.saved} /></button>}
      onPress={openVenue(venue)}
    >
      <span className="pl-more">
        {rating ? <b><Icon name="star" size={13} filled />{rating}</b> : null}
        <span>{away ?? venue.district ?? w.venueKinds[venue.kind]}</span>
        {venue.priceLevel ? <span aria-hidden="true">{'•'.repeat(venue.priceLevel)}</span> : null}
      </span>
      {tags.length ? <span className="pl-tags">{tags.map((tag) => <i key={tag}>{tag}</i>)}</span> : null}
    </Kafel>
  );
}
