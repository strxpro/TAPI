/** The page of a venue: its photograph, one card with everything needed to go there, the coupon, and the rest below. */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useQuery } from '../../api';
import type { VenueCard, VenueDetail } from '../../api/contract';
import { open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, IconButton, KIND_ICON, Photo, Screen, toneFor, Wait, Word } from '../../kit';
import { pressOf } from '../../kit/press';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { knownVenue } from '../miasto/known';
import { copy } from './copy';
import { OfferBlock } from './OfferBlock';
import { average, StarLine, todayAt, Trouble, useKeep, useMetres, useOpenWords, weekdayOf } from './parts';
import { Rest } from './Rest';
import { Together } from './Together';
import './lokal.css';

/** The card first, the whole venue a moment later, on the same places. */
type Shown = VenueCard & Partial<VenueDetail>;
const isWhole = (venue: Shown): venue is VenueDetail => venue.offers !== undefined;

export default function Venue({ params, entryKey, active }: ScreenProps<'guest.venue'>) {
  const venue = useQuery('venues.get', params);
  const id = 'venueId' in params ? params.venueId : venue.data?.id;
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  // The card that was touched already said the name, the photo and the hours.
  const card = id ? knownVenue(id) : null;
  const shown: Shown | null = venue.data ?? card;

  if (venue.status === 'error' || (venue.status !== 'loading' && !shown)) {
    return (
      <Screen onClose={() => void router.back()} {...(card && { left: card.name })}>
        <Trouble error={venue.error} onAgain={venue.refetch} />
      </Screen>
    );
  }
  return (
    <Screen scroll nav={false} scrollRef={box} className="v-page">
      <Bar box={box} name={shown?.name ?? ''} scanned={Boolean(shown?.my?.nextTapAt)} />
      {shown ? <Page venue={shown} active={active} refetch={venue.refetch} /> : (
        <>
          <div className="v-hero" data-wait="" />
          <div className="v-lap"><Wait blocks={[1.9, 1.4, 0.9]} /></div>
        </>
      )}
    </Screen>
  );
}

/** The way back stays under the finger: over the photograph alone, further down on a small bar with the name. */
function Bar({ box, name, scanned }: { box: RefObject<HTMLDivElement | null>; name: string; scanned: boolean }) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  const [away, setAway] = useState(false);
  useEffect(() => {
    const view = box.current;
    if (!view) return;
    let now = false;
    const look = () => {
      const next = view.scrollTop > (now ? 250 : 274);
      if (next !== now) setAway((now = next));
    };
    look();
    view.addEventListener('scroll', look, { passive: true });
    return () => view.removeEventListener('scroll', look);
  }, [box]);
  return (
    <div className="v-bar" data-on={away || undefined}>
      <div>
        <IconButton icon="back" look="glass" label={w.buttons.back} onPress={() => void router.back()} />
        <span className="v-bar-name" aria-hidden="true">{name}</span>
        {scanned ? <span className="v-scanned k-pop"><Icon name="check" size={13} weight={2.8} />{t('scanned')}</span> : null}
      </div>
    </div>
  );
}

function Page({ venue, active, refetch }: { venue: Shown; active: boolean; refetch(): void }) {
  const t = useT(copy);
  const whole = isWhole(venue);
  const offer = venue.offers?.find((one) => one.id === venue.offer?.id) ?? venue.offers?.find((one) => one.my.canClaim) ?? venue.offers?.[0];
  const photos = venue.photos?.length ?? 0;
  return (
    <>
      <button
        type="button" className="v-hero" data-tone={toneFor(venue.id)} data-morph={`photos-${venue.id}`} data-press="" aria-label={t('photosOf', { name: venue.name })} disabled={!photos}
        onClick={(event) => router.push('guest.photos', { venueId: venue.id }, pressOf(event, event.currentTarget, `photos-${venue.id}`))}
      >
        {/* Twice the same picture: only the part above the card travels, so it never lands over the card. */}
        {venue.cover ? <><Photo photo={venue.cover} /><span className="v-hero-top" data-share="photo"><Photo photo={venue.cover} /></span></> : <Icon name={KIND_ICON[venue.kind]} size={64} weight={1.3} />}
        {photos > 1 ? <span className="v-count"><Icon name="image" size={13} weight={2} />{photos}</span> : null}
      </button>
      <Card venue={venue} refetch={refetch} />
      {offer ? <OfferBlock offer={offer} onMore={() => sheets.open('offer', { offerId: offer.id, venueId: venue.id })} />
        : whole ? null : <Wait blocks={venue.offer ? [1.5, 1] : [1]} />}
      {whole ? <><Together venue={venue} /><Rest venue={venue} shownOffer={offer?.id} active={active} /></> : null}
    </>
  );
}

/** The white card that laps over the photograph. */
function Card({ venue, refetch }: { venue: Shown; refetch(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const open = useOpenWords(venue, refetch);
  const keep = useKeep(venue);
  const metres = useMetres(venue);
  const [hours, setHours] = useState(false);
  const whole = isWhole(venue);
  const { rating, priceLevel, phone: number } = venue;
  const website = venue.links?.website;
  const known = venue.open.why !== 'no_hours';
  const [first = '', ...others] = open.text.split(' ');
  return (
    <section className="v-card v-lap v-main">
      <div className="v-top">
        <p className="k-eyebrow">{[w.venueKinds[venue.kind], venue.district].filter(Boolean).join(' · ')}</p>
        <button type="button" className="v-tool" data-press="" aria-pressed={venue.saved} onClick={keep}>
          <Icon key={String(venue.saved)} name="bookmark" size={15} filled={venue.saved} {...(venue.saved && { className: 'k-pop' })} />{t(venue.saved ? 'saved' : 'save')}
        </button>
        <button type="button" className="v-tool" data-press="" aria-label={t('more3')} onClick={() => { feel('dotyk'); sheets.open('venue-more', { venueId: venue.id }); }}><Icon name="more" size={17} weight={2.6} /></button>
      </div>
      {venue.preview ? <p className="v-only"><Icon name="eye" size={14} />{t('onlyYou')}</p> : null}
      <Word heading={1} className="v-name">{venue.name}</Word>
      {rating || priceLevel || venue.sponsored ? (
        <button type="button" className="v-rating" data-press="" disabled={!rating} onClick={(event) => router.push('guest.reviews', { venueId: venue.id }, pressOf(event, event.currentTarget))}>
          {rating ? <><b>{average(f, rating.average)}</b><StarLine value={rating.average} /><span>{t('reviewsCount', { count: rating.count })}</span></> : null}
          {priceLevel ? <span className="k-price" role="img" aria-label={t('price', { level: priceLevel })}>{[1, 2, 3].map((n) => <i key={n} data-on={n <= priceLevel || undefined} />)}</span> : null}
          {venue.sponsored ? <span className="k-tag">{w.legal.ad}</span> : null}
        </button>
      ) : null}
      <button type="button" className="v-open" data-press="" data-now={open.now || undefined} aria-expanded={hours} disabled={!whole || !known} onClick={() => { feel('dotyk'); setHours(!hours); }}>
        <b>{first}</b><span>{others.join(' ')}</span>{known ? <Icon name="down" size={15} weight={2} /> : null}
      </button>
      {hours && whole ? <Week venue={venue} /> : null}
      <div className="v-do">
        <Button icon="pin" onPress={() => void phone.maps(venue.lat, venue.lng)}>{t('route')}</Button>
        {number ? <Button look="quiet" icon="phone" onPress={() => void phone.phone(number)}>{t('call')}</Button> : null}
        {website ? <IconButton icon="globe" size={50} label={t('site')} onPress={() => void phone.url(website)} /> : null}
      </div>
      <p className="v-where"><Icon name="pin" size={14} /><span>{venue.address}{metres === null ? null : ` · ${f.distance(metres)}`}</span></p>
    </section>
  );
}

/** The week, and the days that are different. */
function Week({ venue }: { venue: VenueDetail }) {
  const f = useFormat();
  const today = todayAt(venue);
  const day = weekdayOf(today);
  return (
    <dl className="v-week">
      {f.week(venue.week).map((line) => (
        <div key={line.from} data-on={(day >= line.from && day <= line.to) || undefined}><dt>{line.days}</dt><dd>{line.hours}</dd></div>
      ))}
      {venue.exceptions.slice(0, 4).map((one) => (
        <div key={one.date} data-on={one.date === today || undefined}><dt>{f.date(one.date, 'long')}{one.note ? `, ${f.pick(one.note)}` : ''}</dt><dd>{f.dayHours(one.ranges)}</dd></div>
      ))}
    </dl>
  );
}
