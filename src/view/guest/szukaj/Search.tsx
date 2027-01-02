/** The search. Empty, it asks what for in four pictures; with letters it says what they may mean, then the places and events, each with the reason. */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { data as client, usePages, useProblem, useQuery, useSession, useTown } from '../../api';
import { DIET_WORDS } from '../../api/diet';
import { Button, Empty, feel, Icon, Offline, pressOf, Problem, SearchField, Text, TextButton, Wait, Wycinek, type Press } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { LIST_NOTES } from '../../legal';
import { router, sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { findAll } from '../lokal/menu-find';
import { GROUPS, groupsIn } from '../miasto/groups';
import { openEvent } from '../miasto/known';
import { isoOf, openAt } from '../miasto/moment';
import { useNear } from '../miasto/near';
import { shutAdsLast } from '../miasto/order';
import { openVenue } from '../miasto/rows';
import { words } from '../miasto/words';
import { bringWish, isWish } from '../plan/wish';
import { copy, sorts } from './copy';
import { capital, useParts } from './parts';
import { OtherFound, type Other } from './found';
import { plain, says } from './letters';
import { useDoorNames, useOthers } from './Others';
import { EventFound, Hints, PlaceFound } from './rows';
import { argsOf, CLOSE, comeBack, forgetSearches, howMany, listUnder, NOTHING, rememberSearch, useHourOf, useRecent, useWanted, want, type Wanted } from './store';
import { SHOWN } from './things';
import { Tile } from './Tile';
import './szukaj.css';

/** The letters settle before anybody is asked. */
const PAUSE_MS = 240;
const LONGEST = 100;
/** „Na wieczór”: at this hour of today, unless it is later already. */
const EVENING = 19;

function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (!value) return setSettled('');
    const timer = setTimeout(() => setSettled(value), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return value ? settled : '';
}

export default function Search({ params, active, close }: SheetProps<'search'>) {
  const t = useT(copy);
  const s = useT(sorts);
  const o = useT(words);
  const f = useFormat();
  const w = glossary[useLocale()];
  const { town } = useTown();
  const wanted = useWanted();
  const near = useNear();
  const at = near.status === 'on' ? near.at : undefined;
  const [list] = useState(listUnder);
  useHourOf(list);
  // A search asked for by another screen starts from its word.
  const asked = useRef(params.q);
  useEffect(() => {
    if (asked.current) want({ ...NOTHING, q: asked.current });
  }, []);

  const q = useSettled(wanted.q.trim().slice(0, LONGEST));
  const filters = howMany(wanted) + (wanted.at ? 1 : 0);
  const idle = !wanted.q.trim() && !filters;
  const venues = usePages('venues.list', { ...argsOf({ ...wanted, q }, at), town: town.id }, { enabled: Boolean(q) || filters > 0, keepPrevious: true });
  // „Kawa” is a name of a kind too: its places are the same ones that stand under it on the table.
  const meant = q.length > 2 && !wanted.kinds.length ? GROUPS.find((group) => says(o(group.id), q)) : undefined;
  const alike = useQuery('venues.list', { ...argsOf({ ...wanted, q: '', kinds: meant?.kinds ?? [] }, at), town: town.id, limit: 50 }, { enabled: meant !== undefined }).data?.items;
  const events = useQuery('events.list', { q, town: town.id, limit: 3, ...(at && { near: at }) }, { enabled: q.length > 1 && !filters, keepPrevious: false });
  const hints = useQuery('search.suggest', { q, town: town.id }, { enabled: q.length > 1, keepPrevious: true });
  const problem = useProblem(venues.error);
  const more = useProblem(venues.moreError);
  const [why, setWhy] = useState(false);
  const parts = useParts(wanted);
  const others = useOthers(q, !filters);

  const now = client.serverNow();
  const items = venues.data?.items;
  const { at: hour } = wanted;
  const found = useDeferredValue(useMemo(() => {
    const of = meant && items ? (alike ?? []).filter(({ id }) => items.every((one) => one.id !== id)) : [];
    const all = items && shutAdsLast([...items, ...of]);
    return hour ? all?.filter((venue) => openAt(venue, Date.parse(hour), client.serverNow()) === true) : all;
  }, [items, alike, meant, hour]));
  const happening = q && !filters ? (events.data?.items ?? []) : [];
  const count = (found?.length ?? 0) + happening.length + others.length;
  // Somebody who types the name of a place wants the place, then what goes on in it.
  const named = Boolean(q) && Boolean(found?.some((venue) => plain(venue.name).includes(plain(q))));

  // One result left is felt: the only answer.
  const before = useRef(count);
  useEffect(() => {
    if (count === 1 && before.current > 1) feel('zatrzask');
    before.current = count;
  }, [count]);

  /** A result opens; one step back leads here again. */
  const leaving = (go: (press: Press) => void) => (press: Press) => {
    rememberSearch(q);
    comeBack();
    go(press);
  };
  const goPlan = (text: string) => (press?: Press) => {
    if (text) rememberSearch(text);
    bringWish(text);
    router.push('guest.planner', {}, press);
  };
  const eventRows = happening.length ? (
    <>
      <h3>{t('events')}</h3>
      {happening.map((event, i) => <EventFound key={event.id} event={event} q={q} now={now} turn={i} onOpen={leaving(openEvent(event))} />)}
    </>
  ) : null;
  const row = (one: Other, i: number) => <OtherFound key={one.key} one={one} q={q} turn={i} onOpen={one.stays ? (press) => { close(); one.open(press); } : leaving(one.open)} />;
  const rewards = others.filter(({ key }) => key.startsWith('offer-'));
  // Each of the rest says itself what it is, so they need no headline.
  const otherRows = others.length ? <>{others.filter((one) => !rewards.includes(one)).map(row)}{rewards.length ? <h3>{t('rewards')}</h3> : null}{rewards.map(row)}</> : null;

  return (
    <form className="q" noValidate onSubmit={(event) => { event.preventDefault(); rememberSearch(wanted.q); (document.activeElement as HTMLElement | null)?.blur(); }}>
      <h2 className="k-sr">{t('title')}</h2>
      <div className="q-head">
        <button type="button" className="q-round" data-press="" aria-label={w.buttons.back} onClick={() => { feel('dotyk'); close(); }}><Icon name="back" size={22} weight={2.6} /></button>
        <SearchField label={t('title')} placeholder={t('field')} clearLabel={t('clear')} enterKeyHint="search" autoComplete="off" maxLength={LONGEST} value={wanted.q} onChange={(value) => want({ q: value })} {...(idle && { 'data-autofocus': '' })} />
        <button type="button" className="q-round q-filter" data-press="" data-on={filters || undefined} {...barwa(91)} aria-label={t('openFilters')} onClick={() => { feel('dotyk'); (document.activeElement as HTMLElement | null)?.blur(); sheets.open('filters', {}); }}>
          <Icon name="filter" size={18} weight={2.6} /><small>{t('filters')}</small>{filters ? <b key={filters} className="k-pop">{filters}</b> : null}
        </button>
      </div>
      {parts.length ? (
        <div className="q-on">
          {parts.map((part) => <button key={part.key} type="button" data-press="" aria-label={t('off', { name: part.name })} onClick={() => { feel('cofnij'); want(part.off); }}>{capital(part.name)}<Icon name="close" size={14} weight={2.6} /></button>)}
        </div>
      ) : null}
      {idle ? <Idle onPlan={goPlan('')} close={close} /> : (
        <>
          {isWish(wanted.q) ? (
            <button type="button" className="q-wish k-rise" data-press="" {...barwa(SHOWN.plan.hue)} onClick={() => { feel('rosnie'); goPlan(wanted.q)(); }}>
              <span><b>{t('planFrom')}</b><small>{wanted.q.trim()}</small></span><Icon name="arrow" size={22} weight={2.4} />
            </button>
          ) : null}
          {q.length > 1 ? <Hints all={hints.data ?? []} q={q} /> : null}
          {venues.status === 'loading' ? <Wait rows={5} />
            : venues.status === 'error' ? (venues.error.code === 'offline' ? <Offline onAgain={venues.refetch} /> : <Problem onAgain={venues.refetch}>{problem?.body}</Problem>)
              : count === 0 ? <Nothing q={isWish(wanted.q) ? '' : q} filtered={filters > 0} />
                : (
                  <>
                    <p className="q-count" aria-live="polite">{venues.hasMore ? t('places') : t('results', { count })}{found?.length ? <span>{t('inTown', { town: f.pick(town.name), sort: s(wanted.sort).toLocaleLowerCase() })}</span> : null}</p>
                    {named ? null : <>{otherRows}{eventRows}</>}
                    {!named && (otherRows || eventRows) && found?.length ? <h3>{t('places')}</h3> : null}
                    {found?.map((venue, i) => <PlaceFound key={venue.id} venue={venue} q={q} turn={i} looks={active && i < 6} onOpen={leaving(openVenue(venue))} />)}
                    {named ? <>{otherRows}{eventRows}</> : null}
                    {venues.moreError ? <p className="f-note" role="alert">{more?.title ?? t('moreFailed')}</p> : null}
                    {venues.hasMore ? <Button look="soft" onPress={() => void venues.loadMore()} busy={venues.loadingMore}>{t('more')}</Button> : null}
                    {found?.length ? <div className="q-foot">
                      <TextButton onPress={() => setWhy(!why)}><span className="q-why" aria-expanded={why}><Icon name="info" size={15} />{t('whyOrder')}</span></TextButton>
                      {why ? <Text read>{f.pick(LIST_NOTES.ranking.text)}</Text> : null}
                    </div> : null}
                  </>
                )}
        </>
      )}
    </form>
  );
}

/** Before the first letter: four questions people really have, a day to plan, and what was here before. */
function Idle({ onPlan, close }: { onPlan(press: Press): void; close(): void }) {
  const t = useT(copy);
  const { town } = useTown();
  const near = useNear();
  const recent = useRecent();
  const me = useSession()?.me;
  const kept = useQuery('saves.list', { ...(near.status === 'on' && { near: near.at }) }, { enabled: Boolean(me) }).data?.venues ?? [];
  const look = (change: Partial<Wanted>) => (press: Press) => {
    want({ ...NOTHING, ...change });
    if (listUnder()) return close();
    router.push('guest.places', change.at ? { at: change.at } : {}, press);
  };
  const evening = () => {
    const now = client.serverNow();
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: town.timezone, hour: '2-digit', hourCycle: 'h23' }).format(now));
    const minute = Number(new Intl.DateTimeFormat('en-GB', { timeZone: town.timezone, minute: '2-digit' }).format(now));
    return hour < EVENING ? { at: isoOf(now + ((EVENING - hour) * 60 - minute) * 60_000) } : { open: true };
  };
  return (
    <>
      <div className="q-tiles">
        <Tile {...SHOWN.open} name={t('askOpen')} size={86} onPress={look({ open: true })} />
        <Tile {...SHOWN.offer} name={t('askOffer')} size={92} onPress={look({ offer: true })} />
        <Tile {...SHOWN.cheap} name={t('askCheap')} size={88} onPress={look({ price: 1, ...(near.status === 'on' ? { sort: 'near' as const, within: CLOSE } : { sort: 'cheap' as const }) })} />
        <Tile {...SHOWN.booking} name={t('askTable')} size={92} onPress={(press) => look({ booking: true, ...evening() })(press)} />
      </div>
      <button type="button" className="q-plan" data-press="" {...barwa(SHOWN.plan.hue)} onClick={(event) => { feel('rosnie'); onPlan(pressOf(event, event.currentTarget)); }}>
        <span><b>{t('plan')}</b><small>{t('planText')}</small></span><span aria-hidden="true"><Wycinek cut={SHOWN.plan.cut} size={108} /></span>
      </button>
      {recent.length ? (
        <>
          <div className="q-title"><h3>{t('recent')}</h3><TextButton onPress={() => { feel('cofnij'); forgetSearches(); }}>{t('clear')}</TextButton></div>
          <div className="k-chips q-recent">{recent.map((word) => <button key={word} type="button" data-press="" onClick={() => { feel('wybor'); want({ q: word }); }}>{word}</button>)}</div>
        </>
      ) : null}
      {kept.length ? (
        <>
          <div className="q-title"><h3>{t('saved')}</h3><TextButton onPress={() => router.push('guest.saved')}>{t('savedAll')}</TextButton></div>
          {kept.slice(0, 3).map((venue, i) => <PlaceFound key={venue.id} venue={venue} turn={i} onOpen={(press) => { comeBack(); openVenue(venue)(press); }} />)}
        </>
      ) : null}
      {recent.length || kept.length ? null : <Kinds />}
    </>
  );
}

/** Somebody who has not been here yet: the kinds of the town, each a door to its list. */
function Kinds() {
  const o = useT(words);
  const { town } = useTown();
  const venues = useQuery('venues.list', { town: town.id, limit: 50 }).data?.items ?? [];
  return (
    <div className="f-kinds">
      {groupsIn(venues).map((group) => (
        <button key={group.id} type="button" data-press="" {...barwa(group.hue)} onClick={() => { feel('zatrzask'); want({ ...NOTHING, kinds: group.kinds }); }}>
          <Wycinek cut={group.thing} size={38} /><b>{o(group.id)}</b>
        </button>
      ))}
    </div>
  );
}

/** Never a dead end: the way out of the filters and three places that are really open. Without `q` the words were a wish, not a name. */
function Nothing({ q, filtered }: { q: string; filtered: boolean }) {
  const t = useT(copy);
  const { town } = useTown();
  const all = useQuery('venues.list', { town: town.id, limit: 12, openNow: true });
  const doors = useDoorNames();
  const known = useQuery('venues.list', { town: town.id, limit: 50 }, { enabled: q.length > 3 }).data?.items;
  // A slip of the finger: the nearest name of a place here, or of a part of the app.
  const meant = q.length > 3 && known ? [...findAll(q, [...known.map(({ name }) => name), ...doors], (name) => ({ name, rest: '' })).keys()][0] : undefined;
  // A kind of food, not a name: nobody here has marked such dishes. Vegetarian is the nearest to vegan.
  const food = plain(q).length > 3 && Object.values(DIET_WORDS).some((said) => plain(said).split(' ').some((word) => word.startsWith(plain(q))));
  const vegan = food && plain(DIET_WORDS.vegan).split(' ').some((word) => word.startsWith(plain(q))) && !plain(DIET_WORDS.vegetarian).includes(plain(q));
  const away = vegan ? { name: t('tryVege'), onPress: () => { feel('zatrzask'); want({ q: t('vege') }); } } : { name: t('clear'), onPress: () => { feel('cofnij'); want(NOTHING); } };
  // A way out, not an advertisement.
  const some = (all.data?.items ?? []).filter((venue) => !venue.sponsored).slice(0, 3);
  return (
    <>
      {meant && !food ? <button type="button" className="q-wish k-rise" data-press="" {...barwa(SHOWN.offer.hue)} onClick={() => { feel('zatrzask'); want({ q: meant }); }}><span><b>{t('meant', { name: meant })}</b></span><Icon name="arrow" size={22} weight={2.4} /></button> : q || filtered ? <Empty title={filtered ? t('nothing') : food ? t('noFood') : t('unknown', { q })} next={away}>{t(filtered ? 'nothingText' : food ? 'noFoodText' : 'unknownText')}</Empty> : null}
      {some.length ? <h3>{t(q || filtered ? 'maybe' : 'askOpen')}</h3> : null}
      {some.map((venue, i) => <PlaceFound key={venue.id} venue={venue} turn={i} onOpen={(press) => { comeBack(); openVenue(venue)(press); }} />)}
    </>
  );
}
