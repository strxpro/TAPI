import { useMemo } from 'react';
import { usePages } from '../../api';
import type { VenueKind } from '../../api/contract';
import { Button, Chip, Eyebrow, OptionCard, Segments, SheetHead, SwitchRow, TextButton, feel } from '../../kit';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { CITY, VENUE_KINDS } from '../../config/business';
import type { SheetProps } from '../../shell/sheets';
import { useAskNear } from '../miasto/askNear';
import { useNear } from '../miasto/near';
import { copy, sorts } from './copy';
import { argsOf, howMany, NO_FILTERS, NOTHING, useWanted, want, type Sort } from './store';
import './szukaj.css';

export default function Filters({ close }: SheetProps<'filters'>) {
  const t = useT(copy);
  const s = useT(sorts);
  const w = glossary[useLocale()];
  const wanted = useWanted();
  const near = useNear();
  const askNear = useAskNear();
  const at = near.status === 'on' ? near.at : undefined;
  const all = usePages('venues.list', argsOf(NOTHING, at), { keepPrevious: true });
  const found = usePages('venues.list', argsOf(wanted, at), { keepPrevious: true });

  const items = all.data?.items;
  const { kinds, districts } = useMemo(() => {
    const there = new Set(items?.map((venue) => venue.kind));
    const counted = new Map<string, number>();
    for (const { district } of items ?? []) if (district) counted.set(district, (counted.get(district) ?? 0) + 1);
    return {
      kinds: (Object.keys(VENUE_KINDS) as VenueKind[]).filter((kind) => there.has(kind)),
      districts: [...counted].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    };
  }, [items]);
  /** A count is shown only when every place has been counted. */
  const dot = (count: number) => (all.hasMore ? null : <i className="q-dot">{count}</i>);

  const sort = async (id: Sort) => {
    if (id === 'near' && near.status !== 'on' && !(await askNear())) return;
    want({ sort: id });
  };
  const count = found.data?.items.length ?? 0;
  const result = !found.data || found.hasMore ? t('showMore') : count ? t('show', { count }) : t('showNone');

  return (
    <div className="q-filters">
      <SheetHead title={t('filters')} action={howMany(wanted) ? <TextButton onPress={() => { feel('cofnij'); want(NO_FILTERS); }}>{t('clear')}</TextButton> : null} />
      <Eyebrow>{t('kinds')}</Eyebrow>
      <div className="k-chips" role="group" aria-label={t('kinds')}>
        <Chip on={!wanted.kinds.length} onPress={() => want({ kinds: [] })}>{t('all')}</Chip>
        {kinds.map((kind) => {
          const on = wanted.kinds.includes(kind);
          return <Chip key={kind} on={on} onPress={() => want({ kinds: on ? wanted.kinds.filter((one) => one !== kind) : [...wanted.kinds, kind] })}>{w.venueKinds[kind]}</Chip>;
        })}
      </div>
      {districts.length > 1 ? (
        <>
          <Eyebrow>{t('district')}</Eyebrow>
          <div className="k-chips q-districts" role="group" aria-label={t('district')}>
            <Chip on={!wanted.district} onPress={() => want({ district: null })}>{dot(items?.length ?? 0)}{t('wholeCity', { city: CITY.name })}</Chip>
            {districts.map(([name, many]) => (
              <Chip key={name} on={wanted.district === name} onPress={() => want({ district: wanted.district === name ? null : name })}>{dot(many)}{name}</Chip>
            ))}
          </div>
        </>
      ) : null}
      <Eyebrow>{t('sort')}</Eyebrow>
      <div className="q-options" role="radiogroup" aria-label={t('sort')}>
        {(['smart', 'near', 'rating', 'new'] as const).map((id) => (
          <OptionCard key={id} id={id} value={wanted.sort === id} disabled={id === 'near' && near.status === 'asking'} sub={t(`${id}Sub`)} onPress={() => void sort(id)}>{s(id)}</OptionCard>
        ))}
      </div>
      <Eyebrow>{t('price')}</Eyebrow>
      <Segments
        label={t('price')} value={String(wanted.price ?? 0) as '0' | '1' | '2'} onChange={(price) => want({ price: price === '0' ? null : price === '1' ? 1 : 2 })}
        options={[{ id: '0', name: t('anyPrice') }, { id: '1', name: '●', label: t('cheap') }, { id: '2', name: '● ●', label: t('middle') }]}
      />
      <div className="q-options q-switches">
        <SwitchRow value={wanted.open} sub={t('openSub')} onChange={(open) => want({ open })}>{t('open')}</SwitchRow>
        <SwitchRow value={wanted.booking} sub={t('bookingSub')} onChange={(booking) => want({ booking })}>{t('booking')}</SwitchRow>
        <SwitchRow value={wanted.offer} sub={t('offerSub')} onChange={(offer) => want({ offer })}>{t('offer')}</SwitchRow>
      </div>
      <div className="q-apply"><Button disabled={Boolean(found.data) && !count} onPress={() => close()}>{result}</Button></div>
    </div>
  );
}
