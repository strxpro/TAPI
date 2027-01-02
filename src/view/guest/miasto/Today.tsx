/**
 * „Dziś dla Ciebie”: at most five cards a day, each with one reason and one button, and then it is over until tomorrow. Which ones is
 * decided by the server (`today.cards`), from what is really there, so a quiet town has two and the counter says two.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '../../api';
import type { EventCard, TodayCard, VenueCard } from '../../api/contract';
import { INTERESTS } from '../../config/business';
import { Button, feel, Icon, Nazwa, Pietro, pressOf, Rzecz, TextButton, Wait, widthOf, Wycinek, ZnakLokalu, type Press } from '../../kit';
import { THINGS } from '../../kit/samples';
import { clamp, onDraw, rubber, Spring, SPRINGS, useDrag } from '../../motion';
import { tie, useFormat, useT } from '../../i18n/core';
import { router, sheets } from '../../shell/app';
import { barwa, type Barwa } from '../../theme';
import { startFrom } from '../rezerwacja/draft';
import { NOTHING, want } from '../szukaj/store';
import type { City, Room } from './data';
import { useGoing } from './going';
import { dyeOf, openEvent } from './known';
import { WISHES } from './groups';
import { Likes } from './Likes';
import { eventWhen, openVenue } from './rows';
import { words } from './words';
import './today.css';

/** How much of the next card looks in, and the gap before it, px. */
const PEEK = 26;
const GAP = 10;
const ENOUGH = 0.3;
/** Of the reason, px. */
const LETTERS = 40;
/** Each card leans its own way while it goes, degrees. */
const LEAN = 4;
/** Where somebody stopped today, for the way back from a place. */
let last = { of: '', at: 0 };

export const Today = memo(function Today({ city, room, hue, edge }: { city: City; room: Room; hue: number; edge?: 'tilt' }) {
  const t = useT(words);
  const all = useQuery('today.cards', city.args, { pollMs: false, keepPrevious: true });
  const cards = all.data?.cards ?? [];
  const of = `${city.town.id} ${all.data?.date ?? city.today}`;
  const most = cards.length;
  const [at, setAt] = useState(() => (last.of === of ? last.at : 0));
  const [pos] = useState(() => new Spring(at, SPRINGS.swipe));
  const box = useRef<HTMLDivElement>(null);
  const wide = room.width - 40 - PEEK;
  const high = clamp(room.height * 0.48, 330, 416) * (1 + (room.zoom - 1) * 0.5);
  const step = wide + GAP;
  const now = clamp(at, 0, most);

  // Another day or fewer cards than before.
  useEffect(() => {
    if (!all.data) return;
    const next = last.of === of ? clamp(last.at, 0, most) : 0;
    last = { of, at: next };
    pos.set(next);
    setAt(next);
  }, [of, most, all.data, pos]);
  const draw = useCallback(() => {
    box.current?.toggleAttribute('data-moving', pos.p !== Math.round(pos.p));
    for (const card of box.current?.children ?? []) {
      if (!(card instanceof HTMLElement) || card.dataset.k === undefined) continue;
      const d = Number(card.dataset.k) - pos.p;
      card.style.visibility = Math.abs(d) < 1.6 ? 'visible' : 'hidden';
      card.style.transform = `translate(${(d * step).toFixed(1)}px,${(Math.abs(d) * 12).toFixed(1)}px) rotate(${(d * LEAN).toFixed(2)}deg)`;
    }
    const near = clamp(Math.round(pos.p), 0, most);
    setAt((was) => (was === near ? was : near));
  }, [pos, step, most]);
  useLayoutEffect(draw);
  useEffect(() => onDraw(draw), [draw]);
  useEffect(() => () => pos.stop(), [pos]);

  const go = (next: number, velocity?: number) => {
    const goal = clamp(next, 0, most);
    last = { of, at: goal };
    if (goal !== Math.round(pos.t)) feel(goal === most ? 'kres' : 'zatrzask');
    pos.tune(SPRINGS.swipe).to(goal, velocity);
  };
  const from = useRef(0);
  const drag = useDrag({
    axis: 'x', slop: 7, disabled: !most,
    onStart: () => { pos.stop(); from.current = pos.p; },
    onMove: ({ dx }) => {
      const p = from.current - dx / step;
      pos.set(p < 0 ? -rubber(-p * step, step) / step : p > most ? most + rubber((p - most) * step, step) / step : p);
    },
    onEnd: ({ vx }) => {
      const was = Math.round(from.current);
      go(clamp(Math.abs(vx) > 250 ? was - Math.sign(vx) : Math.abs(pos.p - was) > ENOUGH ? was + Math.sign(pos.p - was) : was, was - 1, was + 1), -vx / step);
    },
  });
  const places = () => {
    feel('rosnie');
    want(NOTHING);
    router.push('guest.places');
  };
  return (
    <Pietro hue={hue} title={t('todayFor')} full={false} id="today" {...(edge && { edge })}>
      {all.status === 'loading' ? <div className="tc" style={{ height: high }}><Wait blocks={[1]} height={high} /></div> : (
        <div ref={box} className="tc" role="group" aria-roledescription="carousel" aria-label={t('todayFor')} {...drag} style={{ ...drag.style, height: high }}
          onKeyDown={(event) => { const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key]; if (by) { event.preventDefault(); go(Math.round(pos.t) + by); } }}>
          {cards.map((card, k) => (Math.abs(k - now) <= 1 ? <One key={`${card.why} ${('venue' in card && card.venue?.id) || ('event' in card && card.event?.id)}`} card={card} k={k} here={k === now} now={city.now} wide={wide} high={high} /> : null))}
          {most - now <= 1 ? <End k={most} here={now === most} wide={wide} high={high} empty={!most} /> : null}
        </div>
      )}
      <div className="tc-foot">
        <button type="button" className="od-hidden" disabled={now === 0} onClick={() => go(now - 1)}>{t('cardBack')}</button>
        <b role="status">{most ? (now < most ? t('deckAt', { at: now + 1, all: most }) : t('todaySeen', { count: most })) : ''}</b>
        <button type="button" className="od-hidden" disabled={now === most} onClick={() => go(now + 1)}>{t('cardNext')}</button>
        <TextButton onPress={places}>{t('all')}</TextButton>
      </div>
    </Pietro>
  );
});

interface Told { /** The reason. */ big: string; /** Of what. */ name: string; small: string; hue: Barwa; open(press: Press): void; morph: string; act: ReactNode; venue: VenueCard | null; event: EventCard | null }

function One({ card, k, here, now, wide, high }: { card: TodayCard; k: number; here: boolean; now: number; wide: number; high: number }) {
  const { big, name, small, hue, open, morph, act, venue, event } = useTold(card, now);
  const el = useRef<HTMLElement>(null);
  const place = venue ?? event?.venue ?? null;
  const size = Math.min(wide * 0.74, high - 166 - (widthOf(big) * LETTERS > wide - 40 ? 84 : 42));
  return (
    <article ref={el} className="tc-card" data-k={k} data-morph={morph} inert={!here} {...barwa(hue)} style={{ width: wide, height: high }}>
      <button type="button" className="tc-in" data-press="" aria-label={[big, small, name].filter(Boolean).join('. ')} onClick={(press) => { feel('rosnie'); open(pressOf(press, el.current ?? press.currentTarget, morph)); }}>
        <Nazwa as="h3" max={LETTERS} lines={2} width={wide - 40} height={84}>{big}</Nazwa>
        <span className="tc-pic"><Rzecz picture={event?.cover ?? place?.cover ?? null} {...(place && { kind: place.kind })} hue={hue} size={size} /></span>
        <span className="tc-who">{place ? <ZnakLokalu venue={place} size={42} /> : <Icon name="pin" size={26} weight={2.2} />}<span><b>{name}</b><small>{small}</small></span></span>
      </button>
      {act}
    </article>
  );
}

function useTold(card: TodayCard, now: number): Told {
  const t = useT(words);
  const f = useFormat();
  const event = card.why === 'event' || card.why === 'friends' ? card.event : null;
  const venue = 'venue' in card ? card.venue : null;
  const ours = venue
    ? { venue, event: null, name: venue.name, hue: venue, open: openVenue(venue), morph: `venue-${venue.id}` }
    : event ? { venue: null, event, name: event.venue?.name ?? event.place.name, hue: dyeOf(event.id), open: openEvent(event), morph: `event-${event.id}` }
    : { venue: null, event: null, name: '', hue: 232, open: () => undefined, morph: 'none' };
  const whenOf = (one: EventCard) => {
    const { day, time } = eventWhen(f, one, now, { now: t('goesOn'), till: (till) => t('goesTill', { time: till }) });
    return `${day}, ${time}`;
  };
  const wish = venue && WISHES.find(({ kinds }) => kinds.includes(venue.kind));
  switch (card.why) {
    case 'table': return { ...ours, big: t('tableAt', { time: f.time(card.time) }), small: [f.day(card.date, { now }), t('company', { count: card.party })].join(', '), act: <Take card={card} /> };
    case 'event': return { ...ours, big: f.pick(card.event.title), small: whenOf(card.event), act: <Go event={card.event} word={t('goingWord')} /> };
    case 'friends': {
      const first = card.person.name.split(' ')[0]!;
      if (card.event) return { ...ours, big: card.others ? t('friendsGo', { name: first, count: card.others }) : t('friendGoes', { name: first }), name: f.pick(card.event.title), small: whenOf(card.event), act: <Go event={card.event} word={t('goingToo')} /> };
      return { ...ours, big: card.others ? t('friendsHere', { name: first, count: card.others }) : t('friendHere', { name: first }), small: venue ? f.open(venue.open) : '',
        act: venue ? <Button icon="route" onPress={() => void sheets.open('way', { lat: venue.lat, lng: venue.lng, name: venue.name, distanceM: venue.distanceM })}>{t('comeBy')}</Button> : null };
    }
    case 'new': return { ...ours, big: t('newHere'), small: tie(f.pick(card.venue.tagline)), act: <Button onPress={openVenue(card.venue)}>{t('see')}</Button> };
    case 'liked': return {
      ...ours, big: card.interest ? t('youLike', { kind: f.pick(INTERESTS[card.interest].name).toLocaleLowerCase(f.locale) }) : t('wellRated', { rating: (card.venue.rating?.average ?? 5).toLocaleString(f.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }),
      small: f.open(card.venue.open), act: <Button onPress={openVenue(card.venue)}>{t('see')}</Button>,
    };
    case 'address': return { ...ours, big: wish ? t('goodFor', { what: t(`want_${wish.id}` as 'want_sweet') }) : t('goodAddress'), small: f.open(card.venue.open), act: <Button icon="user" onPress={(press) => router.push('guest.cards', { venueId: card.venue.id }, press)}>{t('businessCard')}</Button> };
  }
}

/** The table opens with this hour and two chairs already chosen: one touch more asks for it. */
function Take({ card }: { card: Extract<TodayCard, { why: 'table' }> }) {
  const t = useT(words);
  const [asked, setAsked] = useState<string | null>(null);
  if (asked) return <Button icon="check" onPress={(press) => router.push('guest.booking', { bookingId: asked }, press)}>{t('askedSee')}</Button>;
  return <Button icon="calendar" onPress={() => {
    startFrom({ venueId: card.venue.id, date: card.date, party: card.party, time: card.time });
    void sheets.ask('book', { venueId: card.venue.id, date: card.date }).then((booked) => booked && setAsked(booked.bookingId));
  }}>{t('takeTable')}</Button>;
}

function Go({ event, word }: { event: EventCard; word: string }) {
  const t = useT(words);
  const { on, busy, toggle } = useGoing(event);
  return <Button look={on ? 'soft' : 'main'} busy={busy} {...(on && { icon: 'check' })} onPress={toggle}>{on ? t('youGo') : word}</Button>;
}

/** The last card: the day is over, and here is the way to make tomorrow's better. */
function End({ k, here, wide, high, empty }: { k: number; here: boolean; wide: number; high: number; empty: boolean }) {
  const t = useT(words);
  return (
    <article className="tc-card tc-end" data-k={k} inert={!here} style={{ width: wide, height: high }}>
      <Nazwa as="h3" max={40} lines={3} width={wide - 40} height={122}>{t(empty ? 'todayNone' : 'todayEnd')}</Nazwa>
      <p>{t('todayNext')}</p>
      <span className="tc-pic"><Wycinek cut={THINGS.latarnia} size={Math.max(60, high - 300)} /></span>
      <Likes />
      <button type="button" className="od-line" data-press="" onClick={() => { feel('dotyk'); router.push('guest.cards', {}); }}><Icon name="user" size={19} /><span>{t('cardsAll')}</span><Icon name="next" size={16} weight={2.6} /></button>
    </article>
  );
}
