/** The page of a venue. Its colour, logo and photograph at the top; everything needed to go there on the first screen; the rest below. */
import { useEffect, useRef } from 'react';
import { useQuery } from '../../api';
import type { VenueDetail } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Okno, Pinezki, Screen, Wait } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import { preload, type ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { knownVenue } from '../miasto/known';
import { showBooking } from '../rezerwacja/table';
import { Card, rollTo } from './Card';
import { copy } from './copy';
import { Crew } from './Crew';
import { Floor } from './Floor';
import { Going } from './Going';
import { Google } from './Google';
import { Head, useTravel, type Shown } from './Head';
import { Hours } from './Hours';
import { Letter } from './Letter';
import { Listing, Ways } from './Listing';
import { hasMenuPart, MenuPart } from './MenuPart';
import { Missing } from './Missing';
import { Pile } from './Pile';
import { average, Trouble } from './parts';
import { Place } from './Place';
import { ReviewList } from './ReviewList';
import { Rewards } from './Rewards';
import { WriteReview } from './Stars';
import { canBook, Table } from './Table';
import './lokal.css';

/** The card first, the whole venue a moment later, on the same places. */
const isWhole = (venue: Shown): venue is VenueDetail => venue.offers !== undefined;

export default function Venue({ params, entryKey, active }: ScreenProps<'guest.venue'>) {
  const venue = useQuery('venues.get', 'venueId' in params ? { venueId: params.venueId } : params);
  const id = 'venueId' in params ? params.venueId : venue.data?.id;
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  // The card that was touched already said the name, the photo and the hours.
  const card = id ? knownVenue(id) : null;
  const shown: Shown | null = venue.data ?? card;
  useLight(entryKey, shown);
  const travel = useTravel(box, shown !== null);
  // The first photograph grows out of its frame, not out of an empty field.
  // From a notification: straight to the answer, once.
  const toLetters = 'letters' in params && params.letters === true;
  const asked = useRef(false);
  const ready = venue.data !== undefined;
  useEffect(() => {
    if (!toLetters || !ready || !id || asked.current) return;
    asked.current = true;
    sheets.open('letter', { venueId: id });
  }, [toLetters, ready, id]);
  const pictures = Boolean(venue.data?.photos.length);
  useEffect(() => void (pictures && preload('guest.photos')), [pictures]);
  // The ring promises a story: its screen is there before the finger.
  const told = shown !== null && shown.stories !== 'none';
  useEffect(() => void (told && preload('guest.stories')), [told]);

  if (venue.status === 'error' || (venue.status !== 'loading' && !shown)) {
    return (
      <Screen ground="white" onClose={() => void router.back()} {...(card && { left: card.name })}>
        <Trouble error={venue.error} onAgain={venue.refetch} />
      </Screen>
    );
  }
  return (
    <div className="l-room" {...(shown && barwa(shown))}>
      <Screen scroll scrollRef={box} className="l-page">
        {shown ? <Head venue={shown} box={box} travel={travel} /> : <div className="l-waiting"><span className="l-frame"><Okno photo={null} open={0.93} corner={36} /></span></div>}
        <article ref={travel.card} className="l-card">
          {shown ? <Page venue={shown} active={active} refetch={venue.refetch} roll={(part) => rollTo(box.current, part)} /> : <Wait blocks={[0.5, 0.7, 0.8, 1.4]} />}
        </article>
      </Screen>
    </div>
  );
}

function Page({ venue, active, refetch, roll }: { venue: Shown; active: boolean; refetch(): void; roll(part: string): void }) {
  const whole = isWhole(venue) ? venue : null;
  const onTable = () => {
    if (whole?.booking) return roll('table');
    void sheets.ask('book', { venueId: venue.id }).then((booked) => booked && showBooking(booked.bookingId));
  };
  return (
    <>
      <Card venue={venue} refetch={refetch} onHours={() => roll('hours')} onTable={onTable} {...(whole && hasMenuPart(whole) && { onMenu: () => roll('menu') })} />
      <Pile venue={venue} />
      {venue.listed ? null : <Letter venue={venue} />}
      <Words venue={venue} />
      {whole ? (
        <>
          {/* Nobody reads letters there, but a call and an invitation work at once: they come before anything to read. */}
          {whole.listed ? <Letter venue={whole} /> : <><Missing venue={whole} /><Rewards venue={whole} /></>}
          {canBook(whole) ? <Table venue={whole} /> : null}
          {hasMenuPart(whole) ? <MenuPart venue={whole} /> : null}
          <Going venue={whole} />
          <Crew venue={whole} />
          {whole.listed ? null : <Opinions venue={whole} />}
          <Google venue={whole} />
          <Hours venue={whole} />
          <Place venue={whole} active={active} />
          {whole.listing ? <Listing venue={whole} listing={whole.listing} /> : null}
        </>
      ) : <Wait blocks={[1.1, 1.4, 1]} />}
    </>
  );
}

/** One sentence about the place, a few more for those who read, and what to expect. */
function Words({ venue }: { venue: Shown }) {
  const f = useFormat();
  const w = glossary[useLocale()];
  const line = f.pick(venue.tagline);
  const about = venue.about ? f.pick(venue.about) : '';
  const traits = venue.traits ?? [];
  const ways = isWhole(venue) && (venue.listing?.booking?.note || venue.listing?.booking?.url) ? <Ways venue={venue} /> : null;
  if (!line && !about && !traits.length && !ways) return null;
  return (
    <Floor part="words" edge="torn">
      {line ? <p className="l-line">{line}</p> : null}
      {about && about !== line ? <p className="l-about">{about}</p> : null}
      {traits.length ? <ul className="l-traits">{traits.map((trait) => <li key={trait}>{w.traits[trait]}</li>)}</ul> : null}
      {ways}
    </Floor>
  );
}

function Opinions({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const f = useFormat();
  const { rating } = venue;
  return (
    <Floor part="reviews" edge="wave">
      <h2>{t('reviews')}</h2>
      {rating ? (
        <>
          <p className="l-score"><b>{average(f, rating.average)}</b><span><Pinezki value={rating.average} size={25} label={t('starsOf', { stars: average(f, rating.average) })} /><small>{t('reviewsCount', { count: rating.count })}</small></span></p>
          <ReviewList venue={venue} few />
        </>
      ) : <p className="l-none">{t('noReviews')}</p>}
      <WriteReview venue={venue} />
    </Floor>
  );
}
