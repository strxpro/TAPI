/** Every place of the town as a list: one row of kinds, what else is switched on, and the places. Everything finer waits in the filters, the same as in the search. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePages, useProblem, useTown } from '../../api';
import type { VenueKind } from '../../api/contract';
import { Button, Empty, feel, Icon, Offline, Pasek, Problem, Screen, TextButton, Wait, Wycinek } from '../../kit';
import { calm } from '../../motion';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router, sheets, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { capital, useParts } from '../szukaj/parts';
import { argsOf, howMany, NO_FILTERS, NOTHING, useWanted, want } from '../szukaj/store';
import { Band, useWide } from './Band';
import { Bar } from './Bar';
import { copy } from './copy';
import { Deck } from './Deck';
import { groupOf, GROUPS } from './groups';
import { useNear } from './near';
import { useMinute } from './hours';
import { openAt } from './moment';
import { realFirst, shutAdsLast } from './order';
import { words } from './words';
import './miasto.css';

/** One after another, one at a time, or on the map. */
type Way = 'list' | 'deck' | 'map';
/** Chosen once, it stays for the next lists of this visit. */
let lately: Exclude<Way, 'map'> = 'list';
const SKY = 230;
const YELLOW = 91;
/** So close to now it is now, ms. */
const SOON = 600_000;

export default function Places({ params, entryKey, active }: ScreenProps<'guest.places'>) {
  const t = useT(copy);
  const o = useT(words);
  const f = useFormat();
  const w = glossary[useLocale()];
  const { town } = useTown();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const near = useNear();
  const at = near.status === 'on' ? near.at : undefined;
  const wanted = useWanted();
  const filters = howMany(wanted);
  const [way, setWay] = useState(lately);
  const wide = useWide();
  const poll = { pollMs: active ? 60_000 : (false as const), keepPrevious: true };
  const venues = usePages('venues.list', { ...argsOf({ ...wanted, q: '' }, at), town: town.id }, poll);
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

  // The kind has its own row; everything else that is on stands here by its name, and a touch switches it off.
  const on = useParts({ ...wanted, q: '', at: hour ?? null }).filter(({ key }) => key !== one?.id && key !== 'at' && key !== 'open');
  const whenOpen = hour ?? (wanted.open ? '' : null);
  const off = (change: Partial<typeof wanted>) => {
    feel('cofnij');
    if ('at' in change) router.setParams(entryKey, {});
    else want(change);
  };
  const more = useCallback(() => void (venues.loadingMore || venues.moreError || venues.loadMore()), [venues.loadingMore, venues.moreError, venues.loadMore]);
  const turnTo = (next: Way) => {
    if (next === 'map') return router.open({ name: 'guest.map', params: one ? { kind: one.id } : {} });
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
          <Icon name="filter" size={18} weight={2.6} /><small>{o('filter')}</small>{filters ? <b key={filters} className="k-pop">{filters}</b> : null}
        </button>
      </Bar>
      {groups.length > 1 || one ? (
        <div className="ms-kinds" role="radiogroup" aria-label={t('kinds')}>
          <button type="button" role="radio" data-press="" aria-checked={!wanted.kinds.length} onClick={() => choose([])}><b>{t('all')}</b></button>
          {groups.map((group) => (
            <button key={group.id} type="button" role="radio" data-press="" aria-checked={group === one} {...barwa(group.hue)} onClick={(event) => { choose(group.kinds); event.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); }}>
              <Wycinek cut={group.thing} size={36} /><b>{o(group.id)}</b>
            </button>
          ))}
        </div>
      ) : null}
      <div className="ms-when"><Pasek label={o('when')} value={whenOpen === null ? 'all' : 'open'} height={44} options={[{ id: 'open', name: hour && Date.parse(hour) - now > SOON ? o('openAtHour', { time: f.time(hour) }) : o('openNow') }, { id: 'all', name: o('wayAll') }]}
        onChange={(next) => {
          if (hour) router.setParams(entryKey, {});
          want({ open: next === 'open' });
        }} /></div>
      {on.length ? <div className="od-on">{on.map((part) => <button key={part.key} type="button" data-press="" aria-label={o('off', { name: part.name })} onClick={() => off(part.off)}>{capital(part.name)}<Icon name="close" size={14} weight={2.6} /></button>)}</div> : null}
      {venues.status === 'loading' ? <Wait blocks={[[1.2, 1], [1, 1.2], [1.1, 1]]} height={210} /> : venues.status === 'error' ? (
        venues.error.code === 'offline' ? <Offline onAgain={venues.refetch} /> : <Problem onAgain={venues.refetch}>{problem?.body}</Problem>
      ) : (
        <>
          {!list.length ? null : way === 'deck' ? <Deck venues={list} of={JSON.stringify([town.id, wanted, hour])} hasMore={venues.hasMore} onMore={more} /> : <ul className="ml" aria-label={count}>{list.map((venue, i) => <Band key={venue.id} venue={venue} turn={i} width={wide} />)}</ul>}
          {list.length ? null : !filters && !hour ? <Empty title={o('quiet', { town: f.pick(town.name) })} next={{ name: w.buttons.back, onPress: () => { feel('cofnij'); void router.back(); } }}>{o('nonePlaces')}</Empty> : <Empty title={hour ? o('noneAt') : t('noneText')} next={{ name: w.buttons.clear, onPress: () => { feel('cofnij'); want(NO_FILTERS); if (hour) router.setParams(entryKey, {}); } }} />}
          {venues.hasMore && way === 'list' ? <Button look="soft" busy={venues.loadingMore} onPress={() => void venues.loadMore()}>{t('more')}</Button> : null}
          {venues.moreError ? <p className="od-say">{problem?.title}<TextButton onPress={() => void venues.loadMore()}>{w.buttons.retry}</TextButton></p> : null}
          {list.length ? <div className="ms-ways" data-way={way}><Pasek label={o('ways')} value={way} onChange={turnTo} height={46} options={[{ id: 'list', name: o('wayList') }, { id: 'deck', name: o('wayDeck') }, { id: 'map', name: o('wayMap') }]} /></div> : null}
        </>
      )}
    </Screen>
  );
}
