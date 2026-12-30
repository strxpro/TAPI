/** The blocks of „Miasto”: a place in three shapes, an event, a story, and how a handful of them lies. */
import type { ReactNode } from 'react';
import type { EventCard, StoryRing, VenueCard } from '../../api/contract';
import { data } from '../../api';
import { Block, Line, Photo, Stack, Text, toneFor, Word, type Press, type Tone } from '../../kit';
import { useFormat, useLocale, useT, type Format } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router } from '../../shell/app';
import { copy } from './copy';
import { openEvent } from './known';
import { shortTime, usePlaceWords } from './hours';

export const openVenue = (venueId: string) => (press: Press) => router.push('guest.venue', { venueId }, press);

const LOW_SCREEN = window.innerHeight < 640;
/** `cup` is an arch without a picture. */
type Look = 'big' | 'round' | 'arch' | 'cup';

/** One place. The name is the picture; under it what it is good for right now. `quiet`: it has made room, only the name stays. */
export function VenueBlock({ venue, look, grow = 1, quiet = false }: { venue: VenueCard; look: Look; grow?: number; quiet?: boolean }) {
  const f = useFormat();
  const words = usePlaceWords()(venue);
  const { ad } = glossary[useLocale()].legal;
  const away = venue.distanceM === null ? null : f.distance(venue.distanceM);
  const common = {
    tone: toneFor(venue.id), grow, morph: `venue-${venue.id}`, onPress: openVenue(venue.id),
    label: [venue.name, words.line, away, venue.sponsored ? ad : null].filter(Boolean).join(', '),
  };
  // On a low screen a slice of a photo says nothing: the letters take its room.
  if (look === 'arch' && LOW_SCREEN) look = 'cup';
  const mark = venue.sponsored ? <Text kind="note" className="c-ad">{ad}</Text> : null;
  if (look === 'big')
    return (
      <Block {...common} radius={[44, 44, 86, 44]} pad="18px 20px 20px">
        <Word grow={1.4}>{venue.name}</Word>
        <div className="c-foot" style={{ flex: '1.8 1 0', maxWidth: '46%' }}>
          <Text as="div">{quiet ? null : <>{mark}{words.what ? <>{words.what}<br /></> : null}</>}{words.when}{away && !quiet ? <><br />{away}</> : null}</Text>
        </div>
        <Photo photo={venue.cover} shape="round" style={{ position: 'absolute', right: 12, bottom: 12, height: '52%', aspectRatio: 1 }} />
      </Block>
    );
  if (look === 'round' || look === 'cup')
    return (
      <Block {...common} shape={look === 'round' ? 'round' : 'arch'} pad="8% 9%" className="c-mid">
        {quiet ? null : <Text kind="small">{mark ?? words.what ?? '\u00a0'}</Text>}
        <Word align="middle" valign="middle" {...(quiet ? { grow: 1 } : { style: { flex: '0 1 76px', margin: '4px 0' } })}>{venue.name}</Word>
        {quiet ? null : <Text kind="small">{away ? `${words.when}, ${away}` : words.when}</Text>}
      </Block>
    );
  return (
    <Block {...common} shape="arch" pad={16}>
      <Word style={{ flex: `0 0 ${venue.name.length > 12 ? 88 : 64}px`, marginBottom: 6 }}>{venue.name}</Word>
      {quiet ? null : <Text kind="small">{mark}{words.line}{away ? <><br />{away}</> : null}</Text>}
      <Photo photo={venue.cover} shape="round" style={{ flex: 'none', width: 'calc(100% + 12px)', aspectRatio: 1, minHeight: 0, margin: 'auto -6px -6px' }} />
    </Block>
  );
}

/** Which place gets which block: the longest name needs the widest letters, otherwise the first comes first. */
export function seat(venues: readonly VenueCard[]): { big: VenueCard | undefined; rest: VenueCard[] } {
  const longest = [...venues].sort((a, b) => b.name.length - a.name.length)[0];
  const big = longest && longest.name.length > 12 ? longest : venues.find((venue) => venue.open.open && !venue.sponsored) ?? venues.find((venue) => !venue.sponsored) ?? venues[0];
  return { big, rest: venues.filter((venue) => venue !== big) };
}

export interface HandfulProps {
  venues: readonly VenueCard[];
  /** Three ways to lie, so that two handfuls in a row never look the same. */
  way: number;
  /** „Nie wiem” has been touched: it takes the room of the others. */
  rolling: boolean;
  dunno: ReactNode;
}

export function PlaceHandful({ venues, way, rolling, dunno }: HandfulProps) {
  const { big, rest } = seat(venues);
  const [one, two] = rest;
  const small = rolling ? 0.42 : 1;
  const wide = big ? <VenueBlock key={big.id} venue={big} look="big" quiet={rolling} grow={rolling ? 0.62 : 1.02} /> : null;
  if (way % 3 === 1 && one)
    return (
      <>
        <Line grow={rolling ? 1.6 : 1}>
          <VenueBlock key={one.id} venue={one} look="arch" quiet={rolling} grow={rolling ? 0.5 : 1} />
          <Stack grow={rolling ? 1.5 : 0.96}>
            {dunno}
            {two ? <VenueBlock key={two.id} venue={two} look="round" quiet={rolling} grow={rolling ? 0.7 : 1.95} /> : null}
          </Stack>
        </Line>
        {wide}
      </>
    );
  if (way % 3 === 2)
    return (
      <>
        <Line grow={rolling ? 1.5 : 0.33}>{dunno}</Line>
        {wide}
        {rest.length ? <Line grow={0.74 * small}>{rest.map((venue, i) => <VenueBlock key={venue.id} venue={venue} look={i ? 'round' : 'cup'} quiet={rolling} />)}</Line> : null}
      </>
    );
  return (
    <>
      {wide}
      <Line grow={rolling ? 1.6 : 1}>
        <Stack grow={rolling ? 1.6 : 1.04}>
          {one ? <VenueBlock key={one.id} venue={one} look="round" quiet={rolling} grow={rolling ? 0.7 : 1.86} /> : null}
          {dunno}
        </Stack>
        {two ? <VenueBlock key={two.id} venue={two} look="arch" quiet={rolling} grow={rolling ? 0.5 : 1} /> : null}
      </Line>
    </>
  );
}

/** The colours of a handful in the places where its blocks will be. */
export function stripsOf(venues: readonly VenueCard[], way: number): Tone[][] {
  const { big, rest } = seat(venues);
  const wide: Tone[][] = big ? [[toneFor(big.id)]] : [];
  const pair: Tone[] = rest.map((venue) => toneFor(venue.id));
  if (!pair.length) return [...wide, ['block']];
  return way % 3 === 1 ? [pair, ...wide] : [...wide, pair];
}

/* ─────────────────────────────────────────────────────── what goes on in the city ── */

const DAY_MS = 86_400_000;
/** „Dziś 20:00”, „Teraz”, „Jutro 18”. */
export function eventWhen(f: Format, event: Pick<EventCard, 'startsAt' | 'endsAt'>, now: number, nowWord: string): { day: string; time: string } {
  const start = Date.parse(event.startsAt);
  const on = start <= now && (event.endsAt === null || Date.parse(event.endsAt) > now);
  const day = on ? nowWord : f.day(event.startsAt, { now });
  // An exhibition ends in three weeks: its hour alone would say „today”.
  const long = event.endsAt !== null && Date.parse(event.endsAt) - now > DAY_MS;
  const time = on && event.endsAt ? (long ? f.date(event.endsAt, 'short') : shortTime(f, event.endsAt)) : f.time(event.startsAt);
  return { day: day.charAt(0).toUpperCase() + day.slice(1), time };
}
export const eventPrice = (f: Format, event: Pick<EventCard, 'priceGrosze'>, free: string): string | null =>
  event.priceGrosze === null ? null : event.priceGrosze === 0 ? free : f.money(event.priceGrosze);
export const isOn = (event: Pick<EventCard, 'startsAt' | 'endsAt'>, now: number): boolean =>
  Date.parse(event.startsAt) <= now && (event.endsAt === null || Date.parse(event.endsAt) > now);

export const eventTone = (event: Pick<EventCard, 'id' | 'venue'>): Tone => toneFor(event.venue?.id ?? event.id);

/** `under`: the day already stands above the block. */
export function EventBlock({ event, now, grow = 1.25, height, under = false }: { event: EventCard; now: number; grow?: number; height?: number; under?: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const { day, time } = eventWhen(f, event, now, t('nowOn'));
  const when = isOn(event, now) ? `${day}${event.endsAt ? ` ${t('till', { time })}` : ''}` : `${day} ${time}`;
  const title = f.pick(event.title);
  // Without a photo the place and the price take its room, and the letters grow.
  const price = eventPrice(f, event, t('free'));
  return (
    <Block tone={eventTone(event)} {...(height ? { height } : { grow })} morph={`event-${event.id}`} pad="18px 14px 14px" label={`${title}, ${when}, ${event.place.name}`}
      onPress={openEvent(event)}>
      <Text style={{ margin: '0 6px' }}>{under && !isOn(event, now) ? time : when}</Text>
      <div className="c-share" data-share="title" style={{ margin: '4px 6px 10px' }}><Word valign="middle">{title}</Word></div>
      {event.cover ? <Photo photo={event.cover} radius={32} grow={1.1} /> : <Text style={{ margin: '0 6px 6px' }}>{event.venue?.name ?? event.place.name}{price ? <><br />{price}</> : null}</Text>}
    </Block>
  );
}

export function StoryBlock({ ring, seen, grow = 1 }: { ring: StoryRing; seen: boolean; grow?: number }) {
  const t = useT(copy);
  const cover = [...ring.stories].reverse().find((story) => story.photo)?.photo ?? ring.venue.cover;
  return (
    <Block tone={toneFor(ring.venue.id)} grow={grow} morph={`story-${ring.venue.id}`} pad={0} label={t('storyOf', { name: ring.venue.name })}
      onPress={(press) => router.push('guest.stories', { venueId: ring.venue.id }, press)}>
      <div className="c-story">
        <Photo photo={cover} />
        <div className="c-story-ticks" data-seen={seen || undefined} aria-hidden="true">{ring.stories.map((story) => <i key={story.id} />)}</div>
        <span className="c-name"><Word height={ring.venue.name.length > 12 ? 52 : 34} align="middle" valign="middle">{ring.venue.name}</Word></span>
      </div>
    </Block>
  );
}

export const serverNow = (): number => data.serverNow();
