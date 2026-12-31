/** Every place of the town as a list: the kind, the range, what is switched on, and one row for each. The filters are the ones of the search. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePages, useProblem, useTown } from '../../api';
import type { VenueKind } from '../../api/contract';
import { Button, Chip, Empty, feel, Icon, Offline, Pasek, Problem, Screen, TextButton, Wait, Wycinek } from '../../kit';
import { calm } from '../../motion';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router, sheets, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { argsOf, howMany, NO_FILTERS, NOTHING, useWanted, want } from '../szukaj/store';
import { sorts } from '../szukaj/copy';
import { useAskNear } from './askNear';
import { Band, useWide } from './Band';
import { Bar } from './Bar';
import { copy } from './copy';
import { Deck } from './Deck';
import { groupOf, GROUPS } from './groups';
import { forgetMe, useNear } from './near';
import { useMinute } from './hours';
import { openAt } from './moment';
import { realFirst, shutAdsLast } from './order';
import { words } from './words';
import './miasto.css';

const RANGES = ['0', '500', '1000', '3000'] as const;
type Range = (typeof RANGES)[number];
/** One after another, one at a time, or on the map. */
type Way = 'list' | 'deck' | 'map';
/** Chosen once, it stays for the next lists of this visit. */
let lately: Exclude<Way, 'map'> = 'list';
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
  const [way, setWay] = useState(lately);
  const wide = useWide();
  const poll = { pollMs: active ? 60_000 : (false as const), keepPrevious: true };
  const within = at && range !== '0' ? { withinM: Number(range) } : {};
  const venues = usePages('venues.list', { ...argsOf({ ...wanted, q: '' }, at), ...within, town: town.id }, poll);
  // The kinds to choose from do not change with the filters.
  const all = usePages('venues.list', { ...argsOf(NOTHING), town: town.id }, poll).data?.items;
  const problem = useProblem(venues.error);
  const { at: hour } = params;
  const now = useMinute(active);
  const list = useMemo(() => {
    const all = shutAdsLast(venues.data?.items ?? []);
    const some = wanted.sort === 'smart' ? realFirst(all) : all;
    return hour ? some.filter((venue) => openAt(venue, Date.parse(hour), now) === true) : some;
  }, [venues.data, hour, now, wanted.sort]);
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
  const more = useCallback(() => void (venues.loadingMore || venues.moreError || venues.loadMore()), [venues.loadingMore, venues.moreError, venues.loadMore]);
  const turnTo = (next: Way) => {
    if (next === 'map') return router.select('guest.map');
    lately = next;
    setWay(next);
  };
  const choose = (kinds: readonly VenueKind[]) => { feel('zatrzask'); want({ kinds }); };
  const count = t('places', { count: list.length }).replace(/\d+/, (n) => (venues.hasMore ? `${n}+` : n));
  const ready = venues.status === 'ready';
  return (
    <Screen scroll scrollRef={box} ground="white" className="ms">
      <Bar title={ready ? count : one ? o(one.id) : o('placesTitle')} under={f.pick(town.name)}>
        <button type="button" className="ms-filter" data-press="" data-on={filters || undefined} {...barwa(YELLOW)} aria-label={filters ? t('filtersOn', { count: filters }) : t('filters')} onClick={() => { feel('dotyk'); sheets.open('filters', {}); }}>
          <Icon name="filter" size={18} weight={2.3} /><span>{o('filter')}</span>{filters ? <b key={filters} className="k-pop">{filters}</b> : null}
        </button>
      </Bar>
      {groups.length > 1 || one ? (
        <div className="ms-kinds" role="radiogroup" aria-label={t('kinds')}>
          <button type="button" role="radio" data-press="" aria-checked={!wanted.kinds.length} aria-label={t('all')} onClick={() => choose([])}>{wanted.kinds.length ? <Dots /> : <b>{t('all')}</b>}</button>
          {groups.map((group) => (
            <button key={group.id} type="button" role="radio" data-press="" aria-checked={group === one} aria-label={o(group.id)} {...barwa(group.hue)} onClick={(event) => { choose(group.kinds); event.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); }}>
              <Wycinek cut={group.thing} size={36} />{group === one ? <b>{o(group.id)}</b> : null}
            </button>
          ))}
        </div>
      ) : null}
      <div className="ms-tools">
        <Chip icon="near" on={Boolean(at)} disabled={near.status === 'asking'} onPress={() => void toggleNear()}>{t('nearMe')}</Chip>
        {wanted.booking || (venues.data?.items ?? []).some((venue) => venue.takesBookings) ? <Chip icon="calendar" on={wanted.booking} onPress={() => want({ booking: !wanted.booking })}>{t('booking')}</Chip> : null}
      </div>
      {at ? <Pasek label={o('range')} value={range} onChange={setRange} options={RANGES.map((id) => ({ id, name: id === '0' ? o('rangeAll') : f.distance(Number(id)) }))} /> : null}
      {on.length ? <div className="od-on">{on.map(({ name, off: away }) => <button key={name} type="button" data-press="" aria-label={o('off', { name })} onClick={away}>{name}<Icon name="close" size={14} weight={2.6} /></button>)}</div> : null}
      {venues.status === 'loading' ? <Wait blocks={[[1.2, 1], [1, 1.2], [1.1, 1]]} height={210} /> : venues.status === 'error' ? (
        venues.error.code === 'offline' ? <Offline onAgain={venues.refetch} /> : <Problem onAgain={venues.refetch}>{problem?.body}</Problem>
      ) : (
        <>
          {list.length ? <Pasek label={o('ways')} value={way} onChange={turnTo} even options={[{ id: 'list', name: o('wayList'), icon: 'more' }, { id: 'deck', name: o('wayDeck'), icon: 'image' }, { id: 'map', name: o('wayMap'), icon: 'map' }]} /> : null}
          {!list.length ? null : way === 'deck' ? <Deck venues={list} of={JSON.stringify([town.id, wanted, range, hour])} hasMore={venues.hasMore} onMore={more} /> : <ul className="ml" aria-label={count}>{list.map((venue, i) => <Band key={venue.id} venue={venue} turn={i} width={wide} />)}</ul>}
          {list.length ? null : !filters && !hour && range === '0' ? <Empty title={o('quiet', { town: f.pick(town.name) })} next={{ name: w.buttons.back, onPress: () => { feel('cofnij'); void router.back(); } }}>{o('nonePlaces')}</Empty> : <Empty title={hour ? o('noneAt') : t('noneText')} next={{ name: w.buttons.clear, onPress: () => { feel('cofnij'); setRange('0'); want(NO_FILTERS); if (hour) router.setParams(entryKey, {}); } }} />}
          {venues.hasMore && way === 'list' ? <Button look="soft" busy={venues.loadingMore} onPress={() => void venues.loadMore()}>{t('more')}</Button> : null}
          {venues.moreError ? <p className="od-say">{problem?.title}<TextButton onPress={() => void venues.loadMore()}>{w.buttons.retry}</TextButton></p> : null}
        </>
      )}
    </Screen>
  );
}

const Dots = () => <svg width="22" height="22" viewBox="0 0 22 22" fill="currentColor" aria-hidden="true"><circle cx="6" cy="6" r="4" /><circle cx="16" cy="6" r="4" /><circle cx="6" cy="16" r="4" /><circle cx="16" cy="16" r="4" /></svg>;
