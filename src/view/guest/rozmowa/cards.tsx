/** Things from the city inside a conversation, and what people say about time and place. A venue sent here is a small field of the grid. */
import { lazy, Suspense, useEffect, useState } from 'react';
import type { BookingRef, EventRef, Id, OfferRef, Person as Somebody, PlanCard, TalkEta, TalkHere, TalkSticker, VenueRef } from '../../api/contract';
import { useCountdown } from '../../api';
import { STICKERS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon, Kafel, PodpisLokalu, Wycinek, ZnakLokalu, pressOf, TextButton } from '../../kit';
import { onDraw, Spring, SPRINGS, wake } from '../../motion';
import { router, sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { coming } from '../ekipa/told';
import { useActs } from './acts';
import { copy } from './copy';
import { STICKER_ART } from './look';
import { firstName, serverNow, Twarz, useWords } from './parts';

const TILE = 148;
const LivePoint = lazy(() => import('./Point'));

export function VenueCard({ venue, note }: { venue: VenueRef; note?: string }) {
  const words = useWords();
  return (
    <Kafel
      height={TILE} title={venue.name} note={note ?? words.venueKinds[venue.kind]} logo={venue.logo ?? null} photo={venue.cover} kind={venue.kind} hue={venue} look="rzecz" field="full"
      morph={`venue-${venue.id}`} onPress={(press) => router.push('guest.venue', { venueId: venue.id }, press)}
    />
  );
}

export function PlanTile({ plan }: { plan: PlanCard }) {
  const t = useT(copy);
  const f = useFormat();
  const code = plan.shareCode;
  return (
    <Kafel
      height={TILE + 20} title={plan.name} note={code === null ? t('planGone') : `${f.day(plan.date, { now: serverNow() })}, ${t('stops', { count: plan.stops })}`} photo={plan.cover} hue="cafe" dim={code === null}
      onPress={(press) => (code === null ? feel('opor') : router.push('guest.plan', { shareCode: code }, press))}
    />
  );
}

export function EventTile({ event }: { event: EventRef }) {
  const t = useT(copy);
  const f = useFormat();
  const off = event.gone || event.cancelled;
  return (
    <Kafel
      height={TILE + 30} title={f.pick(event.title)} note={off ? t(event.gone ? 'eventGone' : 'cancelled') : `${f.moment(event.startsAt, { now: serverNow() })}, ${event.place}`}
      {...(event.venue && { logo: event.venue.logo ?? null, kind: event.venue.kind })} photo={event.cover} hue={event.venue ?? 'club'} dim={off}
      onPress={(press) => (event.gone ? feel('opor') : router.push('guest.event', { eventId: event.id }, press))}
    />
  );
}

export function OfferTile({ offer }: { offer: OfferRef }) {
  const t = useT(copy);
  const f = useFormat();
  const when = offer.live ? [offer.cost ? f.points(offer.cost) : t('free'), offer.validTo ? t('until', { when: f.date(offer.validTo, 'short') }) : null].filter(Boolean).join(', ') : t('offerOff');
  return (
    <div className="t-stub">
      <Kafel height={TILE} title={f.pick(offer.title)} note={`${offer.venue.name}. ${when}`} logo={offer.venue.logo ?? null} photo={offer.photo ?? offer.venue.cover} kind={offer.venue.kind} hue={offer.venue} field="full" look="rzecz" dim={!offer.live}
        onPress={() => (offer.live ? sheets.open('offer', { offerId: offer.id, venueId: offer.venue.id }) : feel('opor'))} />
    </div>
  );
}

export function BookingTile({ booking }: { booking: BookingRef }) {
  const t = useT(copy);
  const f = useFormat();
  const state = { waiting: t('bookWaiting'), on: t('bookOn'), off: t('bookOff'), past: t('bookPast') }[booking.state];
  return (
    <button
      type="button" className="t-table" data-press="" data-off={booking.state === 'off' || booking.state === 'past' || undefined} {...barwa(booking.venue)}
      onClick={() => { feel('dotyk'); if (booking.id) router.push('guest.booking', { bookingId: booking.id }); else router.push('guest.venue', { venueId: booking.venue.id }); }}
    >
      <PodpisLokalu venue={booking.venue} size={38} note={t('table')} />
      <span className="t-table-when"><strong>{f.time(booking.time)}</strong><span>{f.day(booking.date, { now: serverNow() })}<br />{t('party', { count: booking.party })}</span></span>
      <small><Icon name={booking.state === 'on' ? 'check' : booking.state === 'waiting' ? 'clock' : 'close'} size={15} weight={2.6} />{state}</small>
    </button>
  );
}

/* ─────────────────────────────────────────────────────── time and place ── */

/** So long after the promised hour nobody is on the way any more. */
const ON_THE_WAY_MS = 60 * 60_000;
/** „Będę o”. The pin of the person walks along the line as the minutes go; „Jestem” sets it down at the end. */
export function EtaCard({ messageId, at, eta, author, me }: { messageId: Id; at: string; eta: TalkEta; author: Somebody; me: boolean }) {
  const t = useT(copy);
  const c = useT(coming);
  const f = useFormat();
  const acts = useActs();
  const left = useCountdown(eta.arrivedAt ? null : eta.arriveAt);
  const [walk] = useState(() => new Spring(0, SPRINGS.soft));
  const [road, setRoad] = useState<HTMLSpanElement | null>(null);
  const whole = Math.max(60_000, Date.parse(eta.arriveAt) - Date.parse(at));
  const part = eta.arrivedAt ? 1 : Math.max(0.04, Math.min(0.94, 1 - left / whole));
  useEffect(() => {
    if (!road) return;
    const draw = () => {
      const pin = road.firstElementChild;
      if (pin instanceof HTMLElement) pin.style.transform = `translateX(${(walk.p * (road.clientWidth - pin.offsetWidth)).toFixed(1)}px)`;
      road.style.setProperty('--gone', walk.p.toFixed(4));
    };
    walk.to(part);
    draw();
    wake();
    return onDraw(draw);
  }, [road, walk, part]);
  useEffect(() => () => walk.stop(), [walk]);
  const minutes = Math.ceil(left / 60_000);
  const time = f.time(eta.arriveAt);
  // A few minutes late is still „any moment”.
  const later = !eta.arrivedAt && serverNow() - Date.parse(eta.arriveAt) > 5 * 60_000;
  return (
    <div className="t-eta" data-in={eta.arrivedAt ? '' : undefined}>
      <p>{eta.arrivedAt ? t('arrivedAt', { time: f.time(eta.arrivedAt) }) : me ? t('iWillBe') : t('willBe', { name: firstName(author.name || t('someone')) })}</p>
      <strong>{eta.arrivedAt ? t('arrived') : later ? time : minutes > 0 ? t('etaIn', { count: minutes }) : t('etaNow')}</strong>
      <span className="t-road" ref={setRoad} aria-hidden="true"><Twarz who={author} size={30} rim /><i /></span>
      <small>{[eta.arrivedAt ? null : later ? t('etaLate', { time }) : t('etaAt', { time }), eta.moved && !eta.arrivedAt ? t('etaMoved') : null].filter(Boolean).join(', ')}</small>
      {eta.venue ? <VenueLine venue={eta.venue} /> : null}
      {me && !eta.arrivedAt && acts.canWrite && serverNow() - Date.parse(eta.arriveAt) < ON_THE_WAY_MS ? (
        <>
        <div className="t-do">
          <button type="button" data-press="" onClick={() => { feel('klocek'); acts.moveEta(messageId, new Date(Math.max(Date.parse(eta.arriveAt), serverNow()) + 5 * 60_000).toISOString()); }}>{t('plusFive')}</button>
          <button type="button" data-press="" data-main="" onClick={() => { feel('stempel'); acts.moveEta(messageId, null); }}>{t('imThere')}</button>
        </div>
        <TextButton onPress={() => acts.never(messageId)}>{c('never')}</TextButton>
        </>
      ) : null}
    </div>
  );
}
const VenueLine = ({ venue }: { venue: VenueRef }) => (
  <button type="button" className="t-venue" data-press="" {...barwa(venue)} onClick={(event) => { feel('rosnie'); router.push('guest.venue', { venueId: venue.id }, pressOf(event, event.currentTarget)); }}>
    <PodpisLokalu venue={venue} size={34} end={<Icon name="next" size={16} weight={2.4} />} />
  </button>
);

export function HereCard({ here, author, me }: { here: TalkHere; author: Somebody; me: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const left = useCountdown(here.until);
  const who = me ? t('here') : t('hereName', { name: firstName(author.name || t('someone')) });
  if (here.venue) return <div className="t-here"><VenueCard venue={here.venue} note={who} /><span className="t-stands"><Twarz who={author} size={44} rim /></span></div>;
  const { point } = here;
  if (!point || left <= 0) return <p className="t-over"><Icon name="pin" size={20} />{t('hereOver')}</p>;
  return (
    <div className="t-point">
      <div className="t-map" role="img" aria-label={who}><Suspense fallback={null}><LivePoint at={point} who={author} /></Suspense></div>
      <p><b>{who}</b><small>{t('hereTill', { when: f.moment(here.until, { now: serverNow() }) })}</small></p>
      <button type="button" className="t-go" data-press="" onClick={() => { feel('dotyk'); sheets.open('way', { ...point, name: who, distanceM: null, ...(!me && author.id && { person: { id: author.id, name: firstName(author.name || t('someone')) } }) }); }}><Icon name="near" size={17} weight={2.2} />{t('route')}</button>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────── stickers ── */

/** A thing with a white edge on its own colour, tilted, with its word. One of a venue is its sign, the same way. */
export function Sticker({ sticker, size = 132 }: { sticker: TalkSticker; size?: number }) {
  const f = useFormat();
  if (sticker.venue) {
    return (
      <span className="t-sticker" {...barwa(sticker.venue)} style={{ width: size }} role="img" aria-label={sticker.venue.name}>
        <span className="t-sticker-sign"><ZnakLokalu venue={sticker.venue} size={Math.min(96, Math.round(size * 0.62))} rim /></span>
        <b>{sticker.venue.name}</b>
      </span>
    );
  }
  const art = sticker.key ? STICKER_ART[sticker.key] : undefined;
  if (!sticker.key || !art) return <span className="t-sticker" style={{ width: size }}><Icon name="spark" size={size / 2} /></span>;
  return (
    <span className="t-sticker" {...barwa(art.hue)} style={{ width: size }} role="img" aria-label={f.pick(STICKERS[sticker.key])}>
      <Wycinek cut={art.cut} size={size * 0.86} edge turn={art.turn} />
      <b>{f.pick(STICKERS[sticker.key])}</b>
    </span>
  );
}
