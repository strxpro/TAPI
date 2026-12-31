/** What was found, one row for each: the thing in its colour with the sign of the place on the edge, the name with the typed letters marked, and why it is here. */
import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { highlight, useQuery } from '../../api';
import type { EventCard, MenuItem, MenuSection, Suggestion, VenueCard } from '../../api/contract';
import { DIET_WORDS } from '../../api/diet';
import { TRAITS } from '../../config/business';
import { feel, Icon, Photo, pressOf, Wycinek, ZnakLokalu, type Cut, type Press } from '../../kit';
import { cutOf } from '../../kit/okno/picture';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { barwa } from '../../theme';
import { findAll } from '../lokal/menu-find';
import { GROUPS } from '../miasto/groups';
import { Halo } from '../miasto/Halo';
import { eventPrice, EVENT_ICON, eventWhen, useSave } from '../miasto/rows';
import { words as town } from '../miasto/words';
import { copy } from './copy';
import { want, type Wanted } from './store';

/** Without accents and capitals, the way the server compares. */
export const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/gi, 'l').toLowerCase();

/** The letters that were typed, underlined. */
export function Marked({ children, q }: { children: string; q: string }) {
  if (q.length < 2) return children;
  return highlight(children, q).map(({ text, hit }, i): ReactNode => (hit ? <mark key={i}>{text}</mark> : text));
}
const turned = (turn: number) => ({ '--turn': Math.min(turn, 8) }) as CSSProperties;

/** So many dishes stand under a place that was found by its menu. */
const DISHES = 3;
/** What it serves of that. A word that names a whole section („pizza”) means the section first, not a dish with that word for children. */
function servedOf(menu: readonly MenuSection[], q: string): MenuItem[] {
  const all = menu.flatMap(({ name, items }) => items.filter(({ available, alcohol }) => available && !alcohol).map((dish) => ({ dish, section: Object.values(name).join(' ') })));
  const hits = findAll(q, all, ({ dish, section }) => ({ name: Object.values(dish.name).join(' '), rest: [section, ...Object.values(dish.note), ...dish.diet.map((diet) => DIET_WORDS[diet])].join(' ') }));
  const found = all.filter((one) => hits.has(one) && !hits.get(one)!.slip);
  const rank = ({ dish, section }: (typeof all)[number]) => (plain(section).includes(plain(q)) ? 0 : plain(Object.values(dish.name).join(' ')).includes(plain(q)) ? 1 : 2);
  return found.sort((a, b) => rank(a) - rank(b)).map(({ dish }) => dish);
}

export interface PlaceFoundProps {
  venue: VenueCard;
  q?: string;
  turn?: number;
  /** Near the top: worth asking what on the menu was meant. */
  looks?: boolean;
  onOpen(press: Press): void;
}
export function PlaceFound({ venue, q = '', turn = 0, looks = false, onOpen }: PlaceFoundProps) {
  const t = useT(copy);
  const o = useT(town);
  const f = useFormat();
  const w = glossary[useLocale()];
  const save = useSave('venue', venue);
  const needle = plain(q);
  const kind = w.venueKinds[venue.kind];
  // Found by something it serves: say by what, for how much.
  const known = plain([venue.name, kind, venue.district ?? '', venue.address, ...(venue.traits ?? []).map((trait) => f.pick(TRAITS[trait].name))].join(' ')).includes(needle);
  const menu = useQuery('venues.menu', { venueId: venue.id }, { enabled: looks && needle.length > 2 && !known });
  const serves = useMemo(() => (needle.length > 2 && !known ? servedOf(menu.data ?? [], q) : []), [menu.data, needle, known, q]);
  const priceOf = (dish: MenuItem) => (dish.priceGrosze === null ? null : f.money(dish.priceGrosze, { currency: venue.currency ?? 'PLN' }));
  const served = serves.slice(0, DISHES).map((dish) => (dish.priceGrosze === null ? f.pick(dish.name) : t('dish', { name: f.pick(dish.name), price: priceOf(dish)! }))).join(', ');
  const open = f.open(venue.open);
  const away = venue.distanceM === null ? venue.district : f.distance(venue.distanceM);
  const mark = venue.sponsored ? w.legal.ad : venue.mine ? o('yours') : venue.isNew ? o('fresh') : null;
  const cut = cutOf(venue.cover);
  const morph = `venue-${venue.id}`;
  return (
    <div className="q-row k-rise" style={turned(turn)} data-shut={!venue.open.open || undefined} {...barwa(venue)}>
      <button
        type="button" className="q-in" data-press="" data-morph={morph} aria-label={[venue.name, served, mark, kind, open, away].filter(Boolean).join(', ')}
        onClick={(event) => { feel('rosnie'); onOpen(pressOf(event, event.currentTarget, morph)); }}
      >
        <span className="q-pic">
          <Halo venue={venue} size={76} shape="znak" line={3.5} gap={2} ground={venue} spot="find" />
          <i>{cut || !venue.cover ? <Wycinek cut={cut} kind={venue.kind} size={58} /> : <Photo photo={venue.cover} />}</i>
          <ZnakLokalu venue={venue} size={30} rim />
        </span>
        <span className="q-text">
          <b><Marked q={q}>{venue.name}</Marked>{mark ? <em>{mark}</em> : null}</b>
          <span><Marked q={q}>{kind}</Marked>{away ? <>, <Marked q={q}>{away}</Marked></> : null}</span>
          <small>{open}</small>
          {serves.slice(0, DISHES).map((dish) => <span key={dish.id} className="q-dish"><i><Marked q={q}>{f.pick(dish.name)}</Marked></i>{priceOf(dish)}</span>)}
          {serves.length > DISHES ? <small>{t('dishes', { count: serves.length - DISHES })}</small> : null}
        </span>
      </button>
      <button type="button" className="q-save" data-press="" aria-pressed={venue.saved} aria-busy={save.busy || undefined} aria-label={t(venue.saved ? 'unsave' : 'save', { name: venue.name })} onClick={save.toggle}><Icon name="bookmark" size={21} weight={2.2} filled={venue.saved} /></button>
    </div>
  );
}

const EVENT_HUE: Record<EventCard['kind'], number> = { music: 330, party: 291, food: 38, art: 210, market: 156, film: 262, workshop: 91, other: 230 };
export function EventFound({ event, q, turn = 0, now, onOpen }: { event: EventCard; q: string; turn?: number; now: number; onOpen(press: Press): void }) {
  const o = useT(town);
  const f = useFormat();
  const { day, time } = eventWhen(f, event, now, { now: o('goesOn'), till: (hour) => o('goesTill', { time: hour }) });
  const when = `${day}, ${time}`;
  const cut = cutOf(event.cover);
  const title = f.pick(event.title);
  const price = eventPrice(f, event, o('free'));
  const place = event.venue?.name ?? event.place.name;
  const morph = `event-${event.id}`;
  return (
    <div className="q-row k-rise" style={turned(turn)} {...barwa(EVENT_HUE[event.kind])}>
      <button type="button" className="q-in" data-press="" data-morph={morph} aria-label={[title, when, place, price].filter(Boolean).join(', ')} onClick={(press) => { feel('rosnie'); onOpen(pressOf(press, press.currentTarget, morph)); }}>
        <span className="q-pic"><i>{cut ? <Wycinek cut={cut} size={58} /> : event.cover ? <Photo photo={event.cover} /> : <Icon name={EVENT_ICON[event.kind]} size={30} weight={2.2} />}</i></span>
        <span className="q-text">
          <b><Marked q={q}>{title}</Marked></b>
          <span>{when}</span>
          <small>{[place, price].filter(Boolean).join(', ')}</small>
        </span>
      </button>
    </div>
  );
}

interface Hint { key: string; name: string; type: string; count: number; hue: number; cut: Cut | null; change: Partial<Wanted> }
/** A kind, a feature or a district the letters may mean: a touch narrows the list to it. */
export function Hints({ all, q }: { all: readonly Suggestion[]; q: string }) {
  const t = useT(copy);
  const o = useT(town);
  const f = useFormat();
  const w = glossary[useLocale()];
  const hints = all.flatMap((one): Hint[] => {
    if (one.type === 'kind') {
      const group = GROUPS.find(({ kinds }) => kinds.includes(one.kind))!;
      return [{ key: one.kind, name: w.venueKinds[one.kind], type: t('kind'), count: one.count, hue: group.hue, cut: group.thing, change: { kinds: [one.kind] } }];
    }
    if (one.type === 'trait') return [{ key: one.trait, name: f.pick(TRAITS[one.trait].name), type: t('trait'), count: one.count, hue: 156, cut: null, change: { traits: [one.trait] } }];
    if (one.type === 'district') return [{ key: one.district, name: one.district, type: t('district'), count: one.count, hue: 230, cut: null, change: { district: one.district } }];
    return [];
  });
  if (!hints.length) return null;
  return (
    <div className="q-hints" role="group" aria-label={t('hints')}>
      {hints.map(({ key, name, type, count, hue, cut, change }) => (
        <button key={key} type="button" data-press="" {...barwa(hue)} onClick={() => { feel('zatrzask'); want({ ...change, q: '' }); }}>
          {cut ? <Wycinek cut={cut} size={34} /> : <Icon name={type === t('district') ? 'pin' : 'spark'} size={21} weight={2.3} />}
          <span><b><Marked q={q}>{name}</Marked></b><small>{type}, {o('places', { count })}</small></span>
        </button>
      ))}
    </div>
  );
}
