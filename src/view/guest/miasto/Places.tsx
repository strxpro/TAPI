/** Every place of the town as a list: the kind, the range, what is switched on, and one row for each. The filters are the ones of the search. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePages, useProblem, useTown } from '../../api';
import type { VenueKind } from '../../api/contract';
import { Button, Chip, Empty, feel, Icon, Offline, Pasek, Problem, Screen, SheetHead, SwitchRow, TextButton, Wait } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { VENUE_KINDS } from '../../config/business';
import { router, sheets, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { argsOf, howMany, NO_FILTERS, NOTHING, useWanted, want } from '../szukaj/store';
import { sorts } from '../szukaj/copy';
import { useAskNear } from './askNear';
import { copy } from './copy';
import { forgetMe, useNear } from './near';
import { useMinute } from './hours';
import { openAt } from './moment';
import { shutAdsLast } from './order';
import { VenueLine } from './rows';
import { words } from './words';
import './miasto.css';

const RANGES = ['0', '500', '1000', '3000'] as const;
type Range = (typeof RANGES)[number];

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
  const kinds = useMemo(() => {
    const there = new Set(all?.map((venue) => venue.kind));
    return (Object.keys(VENUE_KINDS) as VenueKind[]).filter((kind) => there.has(kind) || wanted.kinds.includes(kind));
  }, [all, wanted.kinds]);
  const one = wanted.kinds.length === 1 ? wanted.kinds[0]! : null;
  useLight(entryKey, one ?? 230);
  useEffect(() => { if (!at) setRange('0'); }, [at]);

  const pick = (chosen: readonly VenueKind[]) => want({ kinds: chosen });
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
    ...(wanted.kinds.length > 1 ? wanted.kinds.map((kind) => ({ name: w.venueKinds[kind], off: off({ kinds: wanted.kinds.filter((other) => other !== kind) }) })) : []),
    ...(wanted.district ? [{ name: wanted.district, off: off({ district: null }) }] : []),
    ...(wanted.sort !== 'smart' ? [{ name: s(wanted.sort), off: off({ sort: 'smart' }) }] : []),
    ...(wanted.price ? [{ name: o('cheap', { dots: '•'.repeat(wanted.price) }), off: off({ price: null }) }] : []),
    ...(wanted.open ? [{ name: o('openNow'), off: off({ open: false }) }] : []),
    ...(wanted.offer ? [{ name: o('withOffer'), off: off({ offer: false }) }] : []),
  ];
  const count = t('places', { count: list.length }).replace(/\d+/, (n) => (venues.hasMore ? `${n}+` : n));
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()} left={<span className="k-eyebrow">{f.pick(town.name)}</span>} nav>
      <SheetHead title={one ? w.venueKinds[one] : o('placesTitle')} sub={venues.status === 'ready' ? count : undefined} />
      <div className="k-chips" data-line="" role="group" aria-label={t('kinds')}>
        <Chip on={!wanted.kinds.length} onPress={() => pick([])}>{t('all')}</Chip>
        {kinds.map((kind) => <Chip key={kind} on={wanted.kinds.includes(kind)} onPress={() => pick(wanted.kinds.includes(kind) && one ? [] : [kind])}>{w.venueKinds[kind]}</Chip>)}
      </div>
      <div className="od-tools">
        <Chip icon="near" on={Boolean(at)} disabled={near.status === 'asking'} onPress={() => void toggleNear()}>{t('nearMe')}</Chip>
        <button type="button" className="c-sort" data-press="" aria-label={filters ? t('filtersOn', { count: filters }) : t('filters')} onClick={() => { feel('dotyk'); sheets.open('filters', {}); }}>
          <Icon name="filter" size={15} weight={2.3} />{s(wanted.sort)}{filters ? <b key={filters} className="k-pop">{filters}</b> : null}
        </button>
      </div>
      {at ? <Pasek label={o('range')} value={range} onChange={setRange} options={RANGES.map((id) => ({ id, name: id === '0' ? o('rangeAll') : f.distance(Number(id)) }))} /> : null}
      <SwitchRow value={wanted.booking} onChange={(booking) => want({ booking })}>{t('booking')}</SwitchRow>
      {on.length ? <div className="od-on">{on.map(({ name, off: away }) => <button key={name} type="button" data-press="" aria-label={o('off', { name })} onClick={away}>{name}<Icon name="close" size={14} weight={2.6} /></button>)}</div> : null}
      {venues.status === 'loading' ? <Wait blocks={[1, 1, 1, 1]} /> : venues.status === 'error' ? (
        venues.error.code === 'offline' ? <Offline onAgain={venues.refetch} /> : <Problem onAgain={venues.refetch}>{problem?.body}</Problem>
      ) : (
        <>
          {list.map((venue, i) => <VenueLine key={venue.id} venue={venue} turn={i} />)}
          {list.length ? null : <Empty title={hour ? o('noneAt') : t('noneText')} next={{ name: w.buttons.clear, onPress: () => { feel('cofnij'); setRange('0'); want(NO_FILTERS); if (hour) router.setParams(entryKey, {}); } }} />}
          {venues.hasMore ? <Button look="soft" busy={venues.loadingMore} onPress={() => void venues.loadMore()}>{t('more')}</Button> : null}
          {venues.moreError ? <p className="od-say">{problem?.title}<TextButton onPress={() => void venues.loadMore()}>{w.buttons.retry}</TextButton></p> : null}
        </>
      )}
    </Screen>
  );
}
