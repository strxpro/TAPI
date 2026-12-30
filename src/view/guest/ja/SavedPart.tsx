/** Saved places and events, lists of them, and coupons. A part of „Profil” and a screen of its own. */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { data, useMutation, useProblem, useQuery } from '../../api';
import type { EventCard, Id, Me, VenueCard } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Chip, Empty, feel, Field, Icon, IconButton, Line, Offline, Photo, Problem, say, Segments, Wait } from '../../kit';
import { router } from '../../shell/app';
import { rememberEvents, rememberVenues } from '../miasto/known';
import { EventLine, VenueLine } from '../miasto/rows';
import { Group, Row, sayWhy } from '../ustawienia/parts';
import { COLLECTION_NAME, useCollections, type Collection } from './collections';
import { copy } from './copy';
import { Coupon } from './Coupon';
import './ja.css';

type Kept = { type: 'venue'; id: Id; at: number; card: VenueCard } | { type: 'event'; id: Id; at: number; card: EventCard };
type Part = 'places' | 'lists' | 'coupons';
const keyOf = ({ type, id }: Pick<Kept, 'type' | 'id'>) => `${type}-${id}`;

/** Remembered while the app is open. */
let part: Part = 'places';

export function SavedPart({ me }: { me: Me }) {
  const t = useT(copy);
  const [now, setNow] = useState(part);
  const [open, setOpen] = useState<string | null>(null);
  const saves = useQuery('saves.list');
  const claims = useQuery('coupons.mine', { status: 'active' });
  const problem = useProblem(saves.error, data.serverNow());
  const venues = saves.data?.venues;
  const events = saves.data?.events;
  useEffect(() => { if (venues) rememberVenues(venues); }, [venues]);
  useEffect(() => { if (events) rememberEvents(events); }, [events]);
  const live = claims.data?.items.filter(({ expiresAt }) => Date.parse(expiresAt) > data.serverNow()) ?? [];

  const body = () => {
    if (now === 'coupons') return <Coupons live={live} state={claims.status} again={claims.refetch} />;
    if (saves.status === 'loading') return <Wait rows={3} />;
    if (saves.status === 'error') return saves.error.code === 'offline' ? <Offline onAgain={saves.refetch} /> : <Problem title={problem?.title ?? ''} onAgain={saves.refetch}>{t('savedFailed')}</Problem>;
    return now === 'places' ? <Places venues={saves.data.venues} events={saves.data.events} /> : <Lists me={me} venues={saves.data.venues} open={open} onOpen={setOpen} />;
  };
  return (
    <>
      <Segments<Part> className="me-second" label={t('saved')} value={now} onChange={(next) => { setNow((part = next)); setOpen(null); }}
        options={[{ id: 'places', name: t('saved') }, { id: 'lists', name: t('collections') }, { id: 'coupons', name: t('coupons'), ...(live.length && { label: `${t('coupons')}, ${live.length}` }) }]} />
      <div key={`${now}${open ?? ''}`} className="me-stack k-quick">{body()}</div>
    </>
  );
}

function Places({ venues, events }: { venues: VenueCard[]; events: EventCard[] }) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const change = useMutation('saves.set');
  const busy = useRef(new Set<string>());
  /** Taken off on this visit, at the place where they stood: „Cofnij” waits there. */
  const [gone, setGone] = useState<Kept[]>([]);
  const kept: Kept[] = [
    ...events.map((card, at) => ({ type: 'event' as const, id: card.id, at, card })),
    ...venues.map((card, at) => ({ type: 'venue' as const, id: card.id, at: events.length + at, card })),
  ];
  // The bookmark on a row is the same one as everywhere: what has left the list since the last look is what was taken off.
  const before = useRef(kept);
  const list = kept.map(keyOf).join();
  useEffect(() => {
    const left = before.current.filter((one) => !kept.some((other) => keyOf(other) === keyOf(one)));
    before.current = kept;
    setGone((all) => [...all.filter((one) => !kept.some((other) => keyOf(other) === keyOf(one)) && !left.some((other) => keyOf(other) === keyOf(one))), ...left]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `list` is `kept`
  }, [list]);

  const all = [...kept];
  for (const one of [...gone].sort((a, b) => a.at - b.at)) if (!kept.some((other) => keyOf(other) === keyOf(one))) all.splice(Math.min(one.at, all.length), 0, one);
  if (!all.length) return <Empty title={words.empty.saved.title} next={{ name: words.buttons.findPlaces, onPress: () => router.select('guest.city') }}>{words.empty.saved.body}</Empty>;

  const restore = async (one: Kept) => {
    const key = keyOf(one);
    if (busy.current.has(key)) return;
    busy.current.add(key);
    const done = await change.run({ type: one.type, id: one.id, saved: true });
    busy.current.delete(key);
    if (!done.ok) return sayWhy(done.error);
    feel('klocek');
  };
  return all.map((one, i) => {
    const key = keyOf(one);
    const name = one.type === 'venue' ? one.card.name : f.pick(one.card.title);
    if (!kept.some((other) => keyOf(other) === key)) {
      return (
        <button key={key} type="button" className="me-gone k-quick" data-press="" aria-label={`${t('undo')}: ${name}`} onClick={() => void restore(one)}>
          <span><b>{name}</b><small>{t('gone')}</small></span><em>{t('undo')}</em>
        </button>
      );
    }
    return one.type === 'venue' ? <VenueLine key={key} venue={one.card} turn={i} /> : <EventLine key={key} event={one.card} now={data.serverNow()} turn={i} />;
  });
}

function Lists({ me, venues, open, onOpen }: { me: Me; venues: VenueCard[]; open: string | null; onOpen(id: string | null): void }) {
  const t = useT(copy);
  const lists = useCollections(me.id);
  const [name, setName] = useState<string | null>(null);
  const one = lists.all.find(({ id }) => id === open);
  if (one) return <List me={me} one={one} venues={venues} onClose={() => onOpen(null)} />;
  const make = () => {
    const clean = name?.trim();
    if (!clean) return feel('opor');
    feel('klocek');
    setName(null);
    onOpen(lists.add(clean));
  };
  return (
    <>
      <div className="me-lists">
        {lists.all.map((list, i) => {
          const inside = venues.filter(({ id }) => list.venues.includes(id));
          return (
            <button key={list.id} type="button" className="me-list k-rise" data-press="" style={{ '--turn': i } as CSSProperties} onClick={() => { feel('dotyk'); onOpen(list.id); }}>
              <span aria-hidden="true">{inside.length ? inside.slice(0, 3).map((venue) => <Photo key={venue.id} photo={venue.cover} />) : <Icon name="bookmark" size={20} />}</span>
              <b>{list.name}</b><small>{t('places', { count: inside.length })}</small>
            </button>
          );
        })}
        {name === null ? <button type="button" className="me-new" data-press="" onClick={() => { feel('dotyk'); setName(''); }}><Icon name="plus" size={19} />{t('newList')}</button> : null}
      </div>
      {name === null ? null : (
        <form className="me-make k-quick" onSubmit={(event) => { event.preventDefault(); make(); }}>
          <h3>{t('newList')}</h3>
          <Field label={t('listName')} placeholder={t('listExample')} value={name} onChange={setName} maxLength={COLLECTION_NAME} autoFocus enterKeyHint="done" />
          <Line><Button size="small" look="quiet" onPress={() => setName(null)}>{t('cancel')}</Button><Button size="small" disabled={!name.trim()} onPress={make}>{t('create')}</Button></Line>
        </form>
      )}
      <p className="u-note">{t('listsHere')}</p>
    </>
  );
}

function List({ me, one, venues, onClose }: { me: Me; one: Collection; venues: VenueCard[]; onClose(): void }) {
  const t = useT(copy);
  const lists = useCollections(me.id);
  const inside = venues.filter(({ id }) => one.venues.includes(id));
  const rest = venues.filter(({ id }) => !one.venues.includes(id));
  const remove = () => {
    const at = lists.all.findIndex(({ id }) => id === one.id);
    feel('cofnij');
    lists.remove(one.id);
    onClose();
    say(t('listGone', { name: one.name }), { undo: () => lists.restore(one, at) });
  };
  return (
    <>
      <header className="me-listhead">
        <IconButton icon="back" label={t('collections')} onPress={onClose} />
        <div><h3>{one.name}</h3><p>{t('places', { count: inside.length })}</p></div>
        <IconButton icon="trash" look="bare" label={t('listRemove', { name: one.name })} onPress={remove} />
      </header>
      {inside.length ? null : <p className="me-none">{rest.length ? t('listEmpty') : t('listNothing')}</p>}
      {inside.map((venue, i) => (
        <div key={venue.id} className="me-inside">
          <VenueLine venue={venue} turn={i} />
          <button type="button" data-press="" aria-label={t('listTake', { name: venue.name })} onClick={() => { feel('cofnij'); lists.put(one.id, venue.id, false); }}><Icon name="close" size={15} weight={2.2} /></button>
        </div>
      ))}
      {rest.length ? (
        <section className="u-group">
          <div className="u-group-head"><h2 className="k-eyebrow">{t('listAdd')}</h2></div>
          <div className="me-chips">{rest.map((venue) => <Chip key={venue.id} icon="plus" label={t('listPut', { name: venue.name })} onPress={() => { feel('klocek'); lists.put(one.id, venue.id, true); }}>{venue.name}</Chip>)}</div>
        </section>
      ) : null}
    </>
  );
}

function Coupons({ live, state, again }: { live: Parameters<typeof Coupon>[0]['claim'][]; state: 'loading' | 'error' | 'ready'; again(): void }) {
  const t = useT(copy);
  if (state === 'loading') return <Wait blocks={[1.8]} />;
  if (state === 'error') return <Problem onAgain={again}>{t('couponsFailed')}</Problem>;
  return (
    <>
      {live.map((claim) => <Coupon key={claim.id} claim={claim} onOver={again} />)}
      {live.length ? null : (
        <div className="me-dash"><b>{t('noCoupons')}</b><p>{t('noCouponsText')}</p><Button size="small" icon="scan" onPress={() => router.select('guest.tap')}>{t('scan')}</Button></div>
      )}
      <Group><Row onPress={(press) => router.push('guest.coupons', {}, press)}>{t('usedCoupons')}</Row></Group>
    </>
  );
}
