/** The search: what was looked for lately, then places and events as they are typed. The filters are the ones of the city. */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { data as client, usePages, useProblem, useQuery } from '../../api';
import type { VenueCard } from '../../api/contract';
import { Button, Chip, Empty, feel, Icon, IconButton, Item, List, Offline, Problem, SearchField, SectionHead, Text, TextButton, Wait, type Press } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { LIST_NOTES } from '../../legal';
import { sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { openEvent } from '../miasto/known';
import { useNear } from '../miasto/near';
import { shutAdsLast } from '../miasto/order';
import { EventLine, openVenue, VenueLine } from '../miasto/rows';
import { copy, sorts } from './copy';
import { argsOf, comeBack, forgetSearches, howMany, NOTHING, rememberSearch, useRecent, useWanted, want } from './store';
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

export default function Search({ params, active }: SheetProps<'search'>) {
  const t = useT(copy);
  const s = useT(sorts);
  const f = useFormat();
  const w = glossary[useLocale()];
  const wanted = useWanted();
  const recent = useRecent();
  const near = useNear();
  const at = near.status === 'on' ? near.at : undefined;
  // A search asked for by another screen starts from its word.
  const asked = useRef(params.q);
  useEffect(() => {
    if (asked.current) want({ ...NOTHING, q: asked.current });
  }, []);

  const q = useSettled(wanted.q.trim().slice(0, LONGEST));
  const filters = howMany(wanted);
  const venues = usePages('venues.list', argsOf({ ...wanted, q }, at), { keepPrevious: true });
  const events = useQuery('events.list', { q, limit: 3, ...(at && { near: at }) }, { enabled: q.length > 1 && !filters, keepPrevious: false });
  const problem = useProblem(venues.error);
  const [why, setWhy] = useState(false);

  const items = venues.data?.items;
  const list = useDeferredValue(useMemo(() => items && shutAdsLast(items), [items]));
  const found = q && !filters ? events.data?.items ?? [] : [];
  const count = (list?.length ?? 0) + found.length;
  // Somebody who types the name of a place wants the place, then what goes on in it.
  const named = Boolean(q) && Boolean(list?.some((venue) => plain(venue.name).includes(plain(q))));

  // One result left is felt: the only answer.
  const before = useRef(count);
  useEffect(() => {
    if (count === 1 && before.current > 1) feel('zatrzask');
    before.current = count;
  }, [count]);

  const clear = () => {
    feel('cofnij');
    want(NOTHING);
  };
  /** A result opens; one step back leads here again. */
  const leaving = (go: (press: Press) => void) => (press: Press) => {
    rememberSearch(q);
    comeBack();
    go(press);
  };
  const now = client.serverNow();
  const happening = found.length ? (
    <>
      <SectionHead>{t('events')}</SectionHead>
      {found.map((event, i) => <EventLine key={event.id} event={event} now={now} turn={i} onOpen={leaving(openEvent(event))} />)}
    </>
  ) : null;

  return (
    <form className="q" noValidate onSubmit={(event) => { event.preventDefault(); rememberSearch(wanted.q); (document.activeElement as HTMLElement | null)?.blur(); }}>
      <h2 className="k-sr">{t('title')}</h2>
      <div className="q-head">
        <SearchField label={t('title')} placeholder={t('field')} clearLabel={t('clear')} enterKeyHint="search" autoComplete="off" maxLength={LONGEST} value={wanted.q} onChange={(value) => want({ q: value })} {...(!wanted.q && !filters && { 'data-autofocus': '' })} />
        <IconButton icon="filter" size={48} badge={filters || undefined} label={t('filters')} onPress={() => sheets.open('filters', {})} />
      </div>
      <div className="k-chips" data-line="" role="group" aria-label={t('filters')}>
        <Chip icon="clock" on={wanted.open} onPress={() => want({ open: !wanted.open })}>{t('open')}</Chip>
        <Chip icon="ticket" on={wanted.offer} onPress={() => want({ offer: !wanted.offer })}>{t('offer')}</Chip>
        <Chip icon="calendar" on={wanted.booking} onPress={() => want({ booking: !wanted.booking })}>{t('booking')}</Chip>
      </div>
      {!wanted.q && recent.length ? (
        <List title={t('recent')} aside={<TextButton onPress={() => { feel('cofnij'); forgetSearches(); }}>{t('clear')}</TextButton>}>
          {recent.map((word) => <Item key={word} icon="clock" onPress={() => want({ q: word })}>{word}</Item>)}
        </List>
      ) : null}
      {venues.status === 'loading' ? <Wait rows={5} />
        : venues.status === 'error' ? (venues.error.code === 'offline' ? <Offline onAgain={venues.refetch} /> : <Problem onAgain={venues.refetch}>{problem?.body}</Problem>)
          : count === 0 ? <Nothing onClear={clear} />
            : (
              <>
                <div className="c-line">
                  <p className="k-eyebrow" aria-live="polite">{venues.hasMore ? t('places') : t('results', { count })} · {s(wanted.sort)}</p>
                  {filters ? <TextButton onPress={clear}>{t('clear')}</TextButton> : null}
                </div>
                {named ? null : happening}
                {!named && happening && list?.length ? <SectionHead>{t('places')}</SectionHead> : null}
                {list?.map((venue, i) => <Result key={venue.id} venue={venue} turn={i} q={q} looks={active && i < 6} onOpen={leaving(openVenue(venue))} />)}
                {named ? happening : null}
                {venues.hasMore ? <Button look="quiet" onPress={() => void venues.loadMore()} busy={venues.refreshing}>{t('more')}</Button> : null}
                <div className="q-foot">
                  <TextButton onPress={() => setWhy(!why)}><span className="q-why" aria-expanded={why}><Icon name="info" size={15} />{t('whyOrder')}</span></TextButton>
                  {why ? <Text read>{f.pick(LIST_NOTES.ranking.text)}</Text> : null}
                </div>
              </>
            )}
    </form>
  );
}

function Result({ venue, q, looks, turn, onOpen }: { venue: VenueCard; q: string; looks: boolean; turn: number; onOpen(press: Press): void }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const needle = plain(q);
  // The place was found by something it serves: say by what, for how much.
  const known = plain([venue.name, w.venueKinds[venue.kind], venue.district ?? '', venue.address].join(' ')).includes(needle);
  const menu = useQuery('venues.menu', { venueId: venue.id }, { enabled: looks && needle.length > 2 && !known });
  const dish = needle.length > 2 && !known
    ? menu.data?.flatMap((section) => section.items).find((item) => item.available && plain(Object.values(item.name).join(' ')).includes(needle))
    : undefined;
  const served = dish ? (dish.priceGrosze === null ? f.pick(dish.name) : t('dish', { name: f.pick(dish.name), price: f.money(dish.priceGrosze) })) : null;
  return <VenueLine venue={venue} turn={turn} dish={served} onOpen={onOpen} />;
}

/** Never a dead end: the way out of the filters and three places that are really there. */
function Nothing({ onClear }: { onClear(): void }) {
  const t = useT(copy);
  const all = useQuery('venues.list', { limit: 12, openNow: true });
  // A way out, not an advertisement.
  const some = (all.data?.items ?? []).filter((venue) => !venue.sponsored).slice(0, 3);
  return (
    <>
      <Empty title={t('none')} next={{ name: t('clear'), onPress: onClear }}>{t('noneText')}</Empty>
      {some.length ? <SectionHead>{t('maybe')}</SectionHead> : null}
      {some.map((venue, i) => <VenueLine key={venue.id} venue={venue} turn={i} onOpen={(press) => { comeBack(); openVenue(venue)(press); }} />)}
    </>
  );
}
