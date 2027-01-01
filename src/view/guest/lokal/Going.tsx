/** What goes on here: the story of the place and those of my friends who are here, as windows with a ring, and what is coming. Whose they are is written under each. */
import { useEffect } from 'react';
import { data, useQuery, useSession } from '../../api';
import type { EventCard, VenueDetail } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { feel, Okno, Otoczka, Person, pressOf, Wiersz, ZnakLokalu } from '../../kit';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { THEME_HUE } from '../rozmowa/look';
import { rememberEvents } from '../miasto/known';
import { useSeen } from '../miasto/seen';
import { momentIn, storyIn, useRelacja } from '../miasto/told';
import { copy } from './copy';
import { Floor } from './Floor';
import { first } from './InviteCrew';
import { capital } from './parts';

/** The one of the place is the biggest, its neighbours are never of one size. */
const SIZES = [158, 124, 140, 112, 132] as const;

export function Going({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const f = useFormat();
  const signedIn = Boolean(useSession()?.me);
  const told = useRelacja(venue.id);
  const friends = useQuery('moments.at', { venueId: venue.id }, { enabled: signedIn }).data?.friends ?? [];
  const now = data.serverNow();
  const { events } = venue;
  useEffect(() => rememberEvents(events), [events]);
  const known = useSeen();
  const last = told && storyIn(told.ring, known);
  if (!told && !events.length && !friends.length) return null;
  const when = (event: EventCard) => (event.cancelled ? t('eventOff') : capital(f.moment(event.startsAt, { timeZone: event.timezone ?? venue.timezone, now })));
  const from = told ? 0 : 1;
  return (
    <Floor part="going" edge="torn">
      <h2>{t('stories')}</h2>
      {told || friends.length ? (
        <div className="l-stories">
          {told && last ? (
            <button
              type="button" data-press="" data-morph={`stories-${venue.id}`} aria-label={`${t('storyOf', { name: venue.name })}, ${f.pick(last.text)}`}
              onClick={(event) => { feel('dotyk'); router.push('guest.stories', { venueId: venue.id }, pressOf(event, event.currentTarget)); }}
            >
              <span className="l-story-pic" data-share="photo"><Okno photo={last.photo} kind={venue.kind} size={SIZES[0]} cut={null} /><Otoczka size={SIZES[0]} parts={told.parts} fresh={told.fresh} runs={`going-${venue.id}`} /><ZnakLokalu venue={venue} size={50} rim /></span>
              <b>{f.pick(last.text) || t('storyNew')}</b>
              <small>{f.relative(last.publishedAt, { now })}</small>
            </button>
          ) : null}
          {friends.map((ring, i) => {
            const one = momentIn(ring);
            if (!one) return null;
            const { person, me, moments } = ring;
            const size = SIZES[(i + from) % SIZES.length]!;
            const whose = me ? t('momentMine') : t('momentOf', { name: person.name });
            return (
              <button
                key={person.id} type="button" data-press="" data-morph={`moments-${person.id}`} aria-label={`${whose}, ${one.text || t('momentPhoto')}`} {...barwa(one.theme ? THEME_HUE[one.theme] : { id: person.id })}
                onClick={(event) => { feel('dotyk'); router.push('guest.moments-here', { venueId: venue.id, personId: person.id }, pressOf(event, event.currentTarget)); }}
              >
                <span className="l-story-pic" data-words={one.photo ? undefined : ''} data-share="photo">
                  <Okno photo={one.photo} size={size} cut={null} />{one.photo ? null : <q>{one.text}</q>}
                  <Otoczka size={size} parts={moments.length} fresh={moments.filter((seen) => !seen.seen).length} runs={`going-${person.id}`} late={(i + 1) * 260} /><Person name={person.name} id={person.id} avatar={person.avatar} size={46} silent />
                </span>
                <b>{me ? t('momentMine') : first(person.name)}</b>
                <small>{f.relative(one.at, { now })}</small>
              </button>
            );
          })}
        </div>
      ) : null}
      {events.length ? (
        <div className="l-rows">
          {events.map((event) => (
            <Wiersz
              key={event.id} hue={venue} kind={venue.kind} picture={event.cover ?? venue.cover} dim={event.cancelled} morph={`event-${event.id}`} arrow
              sub={[when(event), event.cancelled || event.priceGrosze === null ? null : event.priceGrosze === 0 ? t('free') : f.money(event.priceGrosze, event.currency ? { currency: event.currency } : {})].filter(Boolean).join(', ')}
              onPress={(press) => router.push('guest.event', { eventId: event.id }, press)}
            >{f.pick(event.title)}</Wiersz>
          ))}
        </div>
      ) : null}
    </Floor>
  );
}
