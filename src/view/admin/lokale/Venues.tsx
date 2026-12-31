import { useRef, useState } from 'react';
import { usePages, useQuery } from '../../api';
import type { AdminVenueRow, VenueStatus } from '../../api/contract';
import { Key } from '../../biz/dzis/Sun';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Chips, Empty, KIND_ICON, SearchField, VenueRow, Wait, type Press } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { More, Trouble, useSlow } from '../ludzie/shared';
import { Desk, Figure, Glance } from '../parts';
import { copy } from './copy';

type Which = VenueStatus | 'quiet';
const FILTERS = ['verified', 'quiet', 'pending', 'rejected', 'suspended', 'draft'] as const;

export default function Venues({ entryKey }: ScreenProps<'admin.venues'>) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const [typed, setTyped] = useState('');
  const [which, setWhich] = useState<Which | null>(null);
  const q = useSlow(typed.trim());
  const business = useQuery('admin.business.get');
  const venues = usePages('admin.venues.list', { ...(q && { q }), ...(which === 'quiet' ? { quiet: true } : which && { status: which }), limit: 30 }, { keepPrevious: true });
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);

  const open = (venue: AdminVenueRow) => (press: Press) => router.push('admin.venue', { venueId: venue.id }, press);
  /** What makes it different from the rest: the state first, then the taps. */
  const state = (venue: AdminVenueRow) =>
    venue.status === 'suspended' ? t('isSuspended') : venue.status !== 'verified' ? words.venue[venue.status].title : venue.hidden ? t('hidden') : t('taps', { count: venue.taps30 });
  const about = (venue: AdminVenueRow) => [words.venueKinds[venue.kind], venue.hasOwner ? words.plan[venue.plan].name : t('noOwner')].join(', ');
  const items = venues.data?.items ?? [];
  const quiet = business.data?.quietVenues.length ?? 0;

  const find = business.data;
  const only = (id: Which | null) => {
    setWhich(id);
    setTyped('');
  };
  return (
    <Desk
      name={t('list')}
      scrollRef={box}
      top={
        <>
          <div className="ap-now">
            <Figure value={find?.venues.public} unit={t('onMap')} />
            <Glance label={t('glance')} lines={[
              [{ icon: 'doc' }, t('catalog'), (press) => router.push('admin.catalog', {}, press)],
              [find && quiet, t('quietShort', { count: quiet }), () => only('quiet')],
              [find?.trials.length, t('trials', { count: find?.trials.length ?? 0 }), () => router.select('admin.business')],
            ]} />
          </div>
          <div className="ap-find">
            <SearchField label={t('search')} placeholder={t('searchHint')} value={typed} onChange={setTyped} clearLabel={t('clear')} inputMode="search" enterKeyHint="search" autoComplete="off" autoCapitalize="off" />
            <Key icon="plus" label={t('add')} onPress={(press) => router.push('admin.venue-new', {}, press)} />
          </div>
        </>
      }
    >
      <Chips<Which> line label={t('filter')} value={which ? [which] : []} onChange={(next) => setWhich(next.at(-1) ?? null)} options={FILTERS.map((id) => ({ id, name: t(id === 'quiet' ? 'quietOnes' : id) }))} />
      <div className="ap-venues">
        {venues.status === 'loading' ? <Wait rows={5} /> : venues.status === 'error' ? <Trouble error={venues.error} onAgain={venues.refetch} height={330} /> : items.length === 0 ? (
          <Empty title={t('noneTitle')} next={{ name: t('all'), onPress: () => only(null) }}>{t('none')}</Empty>
        ) : items.map((venue, turn) => (
          <VenueRow key={venue.id} id={venue.id} turn={turn} morph={`venue-${venue.id}`} name={venue.name} photo={venue.cover} icon={KIND_ICON[venue.kind]} kind={about(venue)}
            open={{ text: state(venue), now: venue.status === 'verified' && !venue.hidden && venue.taps30 > 0 }} label={`${venue.name}, ${state(venue)}`} onPress={open(venue)} />
        ))}
        {venues.status === 'ready' ? <More pages={venues} /> : null}
      </div>
    </Desk>
  );
}
