import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { data as client, usePages, useProblem, useQuery } from '../../api';
import type { EventCard, VenueCard, VenueKind } from '../../api/contract';
import { Block, Button, Chips, Empty, feel, Field, Offline, Photo, Problem, Stack, Text, TextButton, toneFor, Wait, Word } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { VENUE_KINDS } from '../../config/business';
import { LIST_NOTES } from '../../legal';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { usePlaceWords } from '../miasto/hours';
import { openEvent, rememberVenues } from '../miasto/known';
import { useNear } from '../miasto/near';
import { shutAdsLast } from '../miasto/order';
import { eventTone } from '../miasto/Places';
import { comeBack, NOTHING, useWanted, want, type Filter, type Wanted } from './store';
import './szukaj.css';

/** The letters settle before anybody is asked. */
const PAUSE_MS = 240;
const LONGEST = 100;

/** Without accents and capitals, the same way the server compares. */
const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/gi, 'l').toLowerCase();

function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (!value) return setSettled('');
    const timer = setTimeout(() => setSettled(value), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return value ? settled : '';
}

const argsOf = ({ kinds, filters }: Wanted, q: string) => ({
  ...(q && { q }),
  ...(kinds.length > 0 && { kinds: [...kinds] }),
  ...(filters.includes('open') && { openNow: true }),
  ...(filters.includes('offer') && { hasOffer: true }),
  ...(filters.includes('booking') && { takesBookings: true }),
  ...(filters.includes('cheap') && { maxPriceLevel: 1 as const }),
});

/** The fewer there are, the bigger each one is. */
const heightFor = (count: number): number => (count <= 1 ? 320 : count === 2 ? 216 : count === 3 ? 156 : count <= 6 ? 112 : 88);

export default function Search({ params, active }: SheetProps<'search'>) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const wanted = useWanted();
  const near = useNear();
  const at = near.status === 'on' ? { near: near.at } : {};
  // A search asked for by another screen starts from its word.
  const asked = useRef(params.q);
  useEffect(() => {
    if (asked.current) want({ ...NOTHING, q: asked.current });
  }, []);

  const q = useSettled(wanted.q.trim().slice(0, LONGEST));
  const args = argsOf(wanted, q);
  const venues = usePages('venues.list', { ...args, ...at }, { keepPrevious: true });
  const events = useQuery('events.list', { q, limit: 3, ...at }, { enabled: q.length > 1 && !wanted.kinds.length && !wanted.filters.length, keepPrevious: false });
  const pins = useQuery('venues.pins', {});
  const problem = useProblem(venues.error);
  const [why, setWhy] = useState(false);

  const kinds = useMemo(() => {
    const counted = new Map<VenueKind, number>();
    for (const pin of pins.data ?? []) counted.set(pin.kind, (counted.get(pin.kind) ?? 0) + 1);
    return (Object.keys(VENUE_KINDS) as VenueKind[]).filter((kind) => counted.has(kind) || wanted.kinds.includes(kind)).map((id) => ({ id, name: w.venueKinds[id] }));
  }, [pins.data, wanted.kinds, w]);

  const items = venues.data?.items;
  const list = useDeferredValue(useMemo(() => items && shutAdsLast(items), [items]));
  const found = q && !wanted.kinds.length && !wanted.filters.length ? events.data?.items ?? [] : [];
  const count = (list?.length ?? 0) + found.length;
  const busy = Boolean(wanted.q || wanted.kinds.length || wanted.filters.length);
  const height = heightFor(count);
  // Somebody who types the name of a place wants the place, then what goes on in it.
  const named = Boolean(q) && Boolean(list?.some((venue) => plain(venue.name).includes(plain(q))));
  const happening = found.map((event) => <EventResult key={event.id} event={event} height={height} />);

  // The number of results is felt when it changes to one: the only answer.
  const before = useRef(count);
  useEffect(() => {
    if (count === 1 && before.current > 1) feel('zatrzask');
    before.current = count;
  }, [count]);

  const clear = () => {
    feel('cofnij');
    want(NOTHING);
  };

  return (
    <form className="q" role="search" noValidate onSubmit={(event) => { event.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}>
      <h2 className="c-hidden">{t('title')}</h2>
      <div className="q-head">
        <Field look="word" label={t('field')} type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={LONGEST} value={wanted.q} onChange={(value) => want({ q: value })} {...(!busy && { 'data-autofocus': '' })} />
      </div>
      {kinds.length ? <Chips line label={t('kinds')} options={kinds} value={wanted.kinds} onChange={(next) => want({ kinds: next })} /> : null}
      <Chips
        line
        label={t('filters')}
        options={[{ id: 'open', name: t('open') }, { id: 'offer', name: t('offer') }, { id: 'booking', name: t('booking') }, { id: 'cheap', name: t('cheap') }]}
        value={wanted.filters}
        onChange={(next: Filter[]) => want({ filters: next })}
      />
      {venues.status === 'loading' ? <Wait blocks={[1, 1, 1, 1]} height={420} />
        : venues.status === 'error' ? (venues.error.code === 'offline' ? <Offline height={320} onAgain={venues.refetch} /> : <Problem height={320} onAgain={venues.refetch}>{problem?.body}</Problem>)
          : count === 0 ? <Nothing onClear={clear} />
            : (
              <>
                <Text as="div" kind="small" className="q-line">
                  <span aria-live="polite">{venues.hasMore ? '' : t('places', { count })}</span>
                  {busy ? <TextButton onPress={clear}>{t('clear')}</TextButton> : null}
                </Text>
                <Stack>
                  {named ? null : happening}
                  {list?.map((venue, i) => <VenueResult key={venue.id} venue={venue} height={height} q={q} looks={active && i < 6} />)}
                  {named ? happening : null}
                </Stack>
                {venues.hasMore ? <Button tone="block" onPress={() => void venues.loadMore()} busy={venues.refreshing}>{t('more')}</Button> : null}
                <div className="q-foot">
                  <Text kind="small"><TextButton onPress={() => setWhy(!why)}>{t('whyOrder')}</TextButton></Text>
                  {why ? <Text read style={{ marginTop: 8 }}>{f.pick(LIST_NOTES.ranking.text)}</Text> : null}
                </div>
              </>
            )}
    </form>
  );
}

function VenueResult({ venue, height, q, looks }: { venue: VenueCard; height: number; q: string; looks: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const words = usePlaceWords()(venue);
  const needle = plain(q);
  // The place was found by something it serves: say by what, for how much.
  const known = plain([venue.name, w.venueKinds[venue.kind], venue.district ?? '', venue.address].join(' ')).includes(needle);
  const menu = useQuery('venues.menu', { venueId: venue.id }, { enabled: looks && needle.length > 2 && !known });
  const dish = needle.length > 2 && !known
    ? menu.data?.flatMap((section) => section.items).find((item) => item.available && plain(Object.values(item.name).join(' ')).includes(needle))
    : undefined;
  const served = dish ? (dish.priceGrosze === null ? f.pick(dish.name) : t('dish', { name: f.pick(dish.name), price: f.money(dish.priceGrosze) })) : null;
  const away = venue.distanceM === null ? null : f.distance(venue.distanceM);
  const big = height > 200;
  const side = served ?? words.line;
  return (
    <Block
      tone={toneFor(venue.id)} height={venue.sponsored ? Math.max(height, 112) : height} pad={big ? '18px 20px' : '12px 18px'} radius={big ? 44 : 34} morph={`venue-${venue.id}`}
      label={[venue.name, served, words.line, away, venue.sponsored ? w.legal.ad : null].filter(Boolean).join(', ')}
      onPress={(press) => { comeBack(); rememberVenues([venue]); router.push('guest.venue', { venueId: venue.id }, press); }}
    >
      {big ? (
        <>
          <Word grow={1.4}>{venue.name}</Word>
          <div className="q-row" style={{ alignItems: 'flex-end' }}>
            <Text style={{ alignSelf: 'flex-end', flex: 1, maxWidth: 'none' }}>{venue.sponsored ? <>{w.legal.ad}<br /></> : null}{side}{away ? <><br />{away}</> : null}</Text>
            <Photo photo={venue.cover} shape="round" style={{ flex: 'none', height: '100%', aspectRatio: 1 }} />
          </div>
        </>
      ) : (
        <div className="q-row">
          <Word valign="middle">{venue.name}</Word>
          <Text kind="small" align="end">{venue.sponsored ? <>{w.legal.ad}<br /></> : null}{side}{away ? <><br />{away}</> : null}</Text>
        </div>
      )}
    </Block>
  );
}

function EventResult({ event, height }: { event: EventCard; height: number }) {
  const f = useFormat();
  const title = f.pick(event.title);
  const when = f.moment(event.startsAt, { now: client.serverNow() });
  const big = height > 200;
  return (
    <Block tone={eventTone(event)} height={Math.max(112, height)} pad={big ? '18px 20px' : '12px 18px'} radius={big ? 44 : 34} morph={`event-${event.id}`} label={`${title}, ${when}`}
      onPress={(press) => { comeBack(); openEvent(event)(press); }}>
      {big ? <Text>{when}</Text> : null}
      <div className="q-row">
        <div className="c-share" data-share="title"><Word valign="middle">{title}</Word></div>
        {big ? null : <Text kind="small" align="end">{when}</Text>}
      </div>
      {big ? <Photo photo={event.cover} radius={30} grow={1.1} style={{ margin: '10px -8px -6px' }} /> : null}
    </Block>
  );
}

/** Never a dead end: the way out of the filters and three places that are really there. */
function Nothing({ onClear }: { onClear(): void }) {
  const t = useT(copy);
  const all = useQuery('venues.list', { limit: 12 });
  // A way out, not an advertisement: what is open now comes first.
  const some = [...(all.data?.items ?? [])].filter((venue) => !venue.sponsored).sort((a, b) => Number(b.open.open) - Number(a.open.open)).slice(0, 3);
  return (
    <>
      <Empty height={300} title={t('none')} next={{ name: t('clear'), onPress: onClear }}>{t('noneText')}</Empty>
      {some.length ? <Text className="q-line">{t('maybe')}</Text> : null}
      {some.map((venue) => <VenueResult key={venue.id} venue={venue} height={88} q="" looks={false} />)}
    </>
  );
}
