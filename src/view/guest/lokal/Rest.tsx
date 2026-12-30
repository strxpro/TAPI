/** What is under the coupon, in the order of the first design: stories, menu, reviews, near by, address. */
import { useEffect } from 'react';
import { data, useQuery } from '../../api';
import type { EventCard as EventData, VenueDetail } from '../../api/contract';
import { open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Item, List, Rail, SectionHead, Text, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import { rememberEvents, rememberVenues } from '../miasto/known';
import { VenueTile } from './Near';
import { copy } from './copy';
import { Moment } from './Moment';
import { ReviewList } from './ReviewList';
import { WriteReview } from './Stars';
import { DishRow } from './Dish';

const FIRST_DISHES = 5;
const NEAR_M = 1200;

export function Rest({ venue, shownOffer, active }: { venue: VenueDetail; shownOffer: string | undefined; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const { website, instagram, facebook, googleReview } = venue.links;
  const more = venue.offers.filter((offer) => offer.id !== shownOffer);
  const about = [f.pick(venue.tagline), f.pick(venue.about)].filter(Boolean);
  return (
    <>
      <Moments venue={venue} />
      {more.length ? (
        <>
          <SectionHead>{t('moreOffers')}</SectionHead>
          <List>
            {more.map((offer) => (
              <Item key={offer.id} icon="ticket" sub={offer.cost ? f.points(offer.cost) : w.beside.free} morph={`more-${offer.id}`} onPress={() => sheets.open('offer', { offerId: offer.id, venueId: venue.id })}>{f.pick(offer.title)}</Item>
            ))}
          </List>
        </>
      ) : null}
      {venue.hasMenu ? <MenuCard venue={venue} /> : null}
      {venue.rating ? <ReviewList venue={venue} few /> : <><SectionHead>{t('reviews')}</SectionHead><p className="v-none">{t('noReviews')}</p></>}
      <WriteReview venue={venue} whyNot />
      {about.length ? (
        <>
          <SectionHead>{t('about')}</SectionHead>
          <div className="v-card v-about">{about.map((text) => <Text key={text} read>{text}</Text>)}</div>
        </>
      ) : null}
      <Near venue={venue} active={active} />
      <List>
        <Item icon="pin" sub={venue.address} onPress={() => void phone.maps(venue.lat, venue.lng)}>{t('address')}</Item>
        {venue.phone ? <Item icon="phone" sub={venue.phone} onPress={() => void phone.phone(venue.phone ?? '')}>{t('phone')}</Item> : null}
        {website ? <Item icon="globe" sub={new URL(website).hostname.replace('www.', '')} onPress={() => void phone.url(website)}>{t('site')}</Item> : null}
        {instagram ? <Item icon="image" onPress={() => void phone.url(instagram)}>Instagram</Item> : null}
        {facebook ? <Item icon="people" onPress={() => void phone.url(facebook)}>Facebook</Item> : null}
        {googleReview ? <Item icon="star" onPress={() => void phone.url(googleReview)}>{t('googleReview')}</Item> : null}
      </List>
    </>
  );
}

/** The story of the day first, then what is coming, on one line. */
function Moments({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const f = useFormat();
  const rings = useQuery('stories.list', { venueId: venue.id }, { enabled: venue.stories !== 'none' });
  const stories = rings.data?.find((ring) => ring.venue.id === venue.id)?.stories ?? [];
  const { events } = venue;
  useEffect(() => rememberEvents(events), [events]);
  const waiting = venue.stories !== 'none' && rings.status === 'loading';
  if (!stories.length && !events.length && !waiting) return null;
  const now = data.serverNow();
  const when = (event: EventData) => (event.cancelled ? t('eventOff') : f.moment(event.startsAt, { timeZone: venue.timezone, now }));
  return (
    <>
      <SectionHead>{t('stories')}</SectionHead>
      <Rail label={t('stories')}>
        {waiting ? <div className="v-moment-wait"><Wait blocks={[1.76]} /></div> : null}
        {stories.map((story, i) => (
          <Moment
            key={story.id} id={venue.id} photo={story.photo ?? venue.cover} title={f.pick(story.text)} tag={f.relative(story.publishedAt, { now })} seen={story.seen} story turn={i}
            morph={`stories-${venue.id}-${i}`} onPress={(press) => router.push('guest.stories', { venueId: venue.id }, press)}
          />
        ))}
        {events.map((event, i) => (
          <Moment
            key={event.id} id={venue.id} photo={event.cover ?? venue.cover} title={f.pick(event.title)} tag={when(event)} turn={stories.length + i} seen={event.cancelled}
            morph={`event-${event.id}`} onPress={(press) => router.push('guest.event', { eventId: event.id }, press)}
          />
        ))}
      </Rail>
    </>
  );
}

/** The first dishes on one card; the whole card list is one touch away. */
function MenuCard({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const menu = useQuery('venues.menu', { venueId: venue.id });
  const dishes = (menu.data ?? []).flatMap((section) => section.items).filter((dish) => dish.available);
  return (
    <>
      <SectionHead>{t('menu')}</SectionHead>
      <div className="v-card v-menu" data-part="menu">
        {menu.status === 'loading' ? <Wait blocks={[0.6, 0.6, 0.6]} /> : <ul>{dishes.slice(0, FIRST_DISHES).map((dish) => <DishRow key={dish.id} dish={dish} short />)}</ul>}
        <Button look="soft" size="small" arrow onPress={(press) => router.push('guest.menu', { venueId: venue.id }, press)}>{t('wholeMenu')}</Button>
      </div>
    </>
  );
}

/** Where to go from here. Only places the city really has near by. */
function Near({ venue, active }: { venue: VenueDetail; active: boolean }) {
  const t = useT(copy);
  const near = useQuery('venues.list', { near: { lat: venue.lat, lng: venue.lng }, withinM: NEAR_M, sort: 'near', limit: 7 }, { enabled: active });
  const items = (near.data?.items ?? []).filter((one) => one.id !== venue.id).slice(0, 6);
  if (!items.length) return null;
  return (
    <>
      <SectionHead sub={t('nearSub', { name: venue.name })}>{t('near')}</SectionHead>
      <Rail label={t('near')}>
        {items.map((one, i) => (
          <VenueTile key={one.id} venue={one} turn={i} onPress={(press) => { rememberVenues([one]); router.push('guest.venue', { venueId: one.id }, press); }} />
        ))}
      </Rail>
    </>
  );
}
