/** What goes on here: the stories of the place, those of my friends from here, and what is coming. Whose they are is written under each. */
import { useEffect } from 'react';
import { data, useQuery, useSession } from '../../api';
import type { EventCard, VenueDetail } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Person, Wait, Wiersz, ZnakLokalu } from '../../kit';
import { router } from '../../shell/app';
import { rememberEvents } from '../miasto/known';
import { copy } from './copy';
import { capital } from './parts';

export function Going({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const f = useFormat();
  const signedIn = Boolean(useSession()?.me);
  const rings = useQuery('stories.list', { venueId: venue.id }, { enabled: venue.stories !== 'none' });
  const friends = useQuery('moments.at', { venueId: venue.id }, { enabled: signedIn }).data?.friends ?? [];
  const now = data.serverNow();
  const ring = rings.data?.find((one) => one.venue.id === venue.id);
  const live = ring?.stories.filter((one) => Date.parse(one.expiresAt) > now) ?? [];
  const last = live.at(-1);
  const { events } = venue;
  useEffect(() => rememberEvents(events), [events]);
  const waiting = venue.stories !== 'none' && rings.status === 'loading';
  if (!last && !events.length && !friends.length && !waiting) return null;
  const when = (event: EventCard) => (event.cancelled ? t('eventOff') : capital(f.moment(event.startsAt, { timeZone: event.timezone ?? venue.timezone, now })));
  return (
    <section className="l-part" data-part="going">
      <h2>{t('stories')}</h2>
      {waiting ? <Wait blocks={[0.8]} /> : null}
      <div className="l-rows">
        {last ? (
          <Wiersz
            morph={`stories-${venue.id}`} label={`${t('storyOf', { name: venue.name })}, ${f.pick(last.text)}`} arrow onPress={(press) => router.push('guest.stories', { venueId: venue.id }, press)}
            start={<span className="l-ring" data-seen={live.every((one) => one.seen) || undefined}><ZnakLokalu venue={venue} size={52} /></span>}
            sub={[t('storyOf', { name: venue.name }), f.relative(last.publishedAt, { now })].join(', ')}
          >{f.pick(last.text) || t('storyNew')}</Wiersz>
        ) : null}
        {friends.map(({ person, me, moments, allSeen }) => {
          const one = moments.at(-1);
          if (!one) return null;
          return (
            <Wiersz
              key={person.id} morph={`moments-${person.id}`} arrow onPress={(press) => router.push('guest.moments-here', { venueId: venue.id, personId: person.id }, press)}
              start={<span className="l-ring" data-seen={allSeen || undefined}><Person name={person.name} id={person.id} avatar={person.avatar} size={52} silent /></span>}
              sub={[me ? t('momentMine') : t('momentOf', { name: person.name }), f.relative(one.at, { now })].join(', ')}
            >{one.text || t('momentPhoto')}</Wiersz>
          );
        })}
        {events.map((event) => (
          <Wiersz
            key={event.id} hue={venue} kind={venue.kind} picture={event.cover ?? venue.cover} dim={event.cancelled} morph={`event-${event.id}`} arrow
            sub={[when(event), event.cancelled || event.priceGrosze === null ? null : event.priceGrosze === 0 ? t('free') : f.money(event.priceGrosze, event.currency ? { currency: event.currency } : {})].filter(Boolean).join(', ')}
            onPress={(press) => router.push('guest.event', { eventId: event.id }, press)}
          >{f.pick(event.title)}</Wiersz>
        ))}
      </div>
    </section>
  );
}
