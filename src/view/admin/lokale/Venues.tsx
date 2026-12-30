import { useRef, useState } from 'react';
import { usePages, useQuery } from '../../api';
import type { AdminVenueRow, VenueStatus } from '../../api/contract';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Chips, Count, Empty, Field, Item, Line, List, Pair, Photo, Screen, Stack, Text, TextButton, toneFor, Wait, Word } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { More, Trouble, useSlow } from '../ludzie/shared';
import { copy } from './copy';

type Which = VenueStatus | 'quiet';
/** This few and every venue gets a block with its name. */
const FEW = 3;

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

  const open = (venue: AdminVenueRow) => (press: Parameters<typeof router.push>[2]) => router.push('admin.venue', { venueId: venue.id }, press);
  /** What makes it different from the rest: the state first, then the taps. */
  const state = (venue: AdminVenueRow) =>
    venue.status === 'suspended' ? t('isSuspended') : venue.status !== 'verified' ? words.venue[venue.status].title : venue.hidden ? t('hidden') : t('taps', { count: venue.taps30 });
  const about = (venue: AdminVenueRow) => [words.venueKinds[venue.kind], venue.hasOwner ? words.plan[venue.plan].name : t('noOwner')].join(', ');
  const items = venues.data?.items ?? [];
  const quiet = business.data?.quietVenues.length ?? 0;

  return (
    <Screen scroll scrollRef={box}>
      <Block tone="number" grow={0} pad={0}>
        <Field tone="number" look="word" label={t('search')} value={typed} onChange={setTyped} type="text" inputMode="search" role="searchbox" enterKeyHint="search" autoComplete="off" autoCapitalize="off" spellCheck={false}
          {...(typed && { end: <TextButton onPress={() => setTyped('')}>{t('clear')}</TextButton> })} />
      </Block>
      {typed ? null : (
        <Line height={196}>
          <Block tone={which === 'quiet' ? 'block' : 'lime'} grow={1.45} pad="18px 22px" onPress={() => setWhich(null)} label={`${business.data?.venues.public ?? ''} ${t('onMap')}. ${t('all')}`}>
            {business.data ? <Count value={business.data.venues.public} valign="middle" style={{ marginBottom: 8 }} /> : business.error ? <Word valign="middle" style={{ marginBottom: 8 }}>{t('list')}</Word> : <Wait blocks={[1]} />}
            <Text kind="small">{t('onMap')}</Text>
          </Block>
          <Stack>
            <Block tone="action" pad="14px 20px" morph="venue-new" onPress={(press) => router.push('admin.venue-new', undefined, press)}><Word valign="middle">{t('add')}</Word></Block>
            {quiet > 0 ? (
              <Block tone={which === 'quiet' ? 'active' : 'open'} grow={1.35} pad="14px 20px" label={`${quiet} ${t('quiet', { count: quiet })}. ${t('quietShow')}`} onPress={() => setWhich(which === 'quiet' ? null : 'quiet')}>
                <Count value={quiet} valign="middle" style={{ marginBottom: 5 }} />
                <Text kind="note">{t('quiet', { count: quiet })}</Text>
              </Block>
            ) : null}
          </Stack>
        </Line>
      )}
      <Chips<VenueStatus> line label={t('filter')} value={which && which !== 'quiet' ? [which] : []} onChange={(next) => setWhich(next.at(-1) ?? null)}
        options={(['verified', 'pending', 'rejected', 'suspended', 'draft'] as const).map((id) => ({ id, name: t(id) }))} />
      {venues.status === 'loading' ? <Wait rows={8} /> : venues.status === 'error' ? <Trouble error={venues.error} onAgain={venues.refetch} height={330} /> : items.length === 0 ? (
        <Empty height={300} title={t('noneTitle')} next={{ name: t('all'), onPress: () => { setTyped(''); setWhich(null); } }}>{t('none')}</Empty>
      ) : items.length <= FEW && !venues.hasMore ? (
        items.map((venue) => (
          <Block key={venue.id} tone={toneFor(venue.id)} height={items.length === 1 ? 280 : 172} morph={`venue-${venue.id}`} label={`${venue.name}, ${state(venue)}`} onPress={open(venue)}>
            <Word valign="middle" style={{ marginBottom: 8 }}>{venue.name}</Word>
            <Pair kind="small"><span>{about(venue)}</span><span>{state(venue)}</span></Pair>
          </Block>
        ))
      ) : (
        <List tone="card" label={t('list')}>
          {items.map((venue) => (
            <Item key={venue.id} morph={`venue-${venue.id}`} strong={venue.status === 'suspended'} sub={about(venue)} end={state(venue)} onPress={open(venue)}
              start={<Face venue={venue} />}>
              {venue.name}
            </Item>
          ))}
        </List>
      )}
      {venues.status === 'ready' ? <More pages={venues} /> : null}
    </Screen>
  );
}

/** A photo, or the venue's own colour with its first letter. */
function Face({ venue }: { venue: AdminVenueRow }) {
  return venue.cover ? <Photo photo={venue.cover} size={48} radius={16} /> : (
    <span data-tone={toneFor(venue.id)} aria-hidden="true" style={{ width: 48, height: 48, borderRadius: 16, display: 'grid', background: 'var(--f)', color: 'var(--i)', padding: 9 }}>
      <Word align="middle" valign="middle" lines={1}>{venue.name.slice(0, 1).toUpperCase()}</Word>
    </span>
  );
}
