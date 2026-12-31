import type { VenueDetail } from '../../api/contract';
import { POINTS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Wiersz } from '../../kit';
import { sheets } from '../../shell/app';
import { copy } from './copy';
import { Floor, papersFor } from './Floor';
import { OfferBlock } from './OfferBlock';

/** What a visit gives: the coupon, the points, then the other coupons in rows. */
export function Rewards({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const f = useFormat();
  const first = venue.offers.find((one) => one.id === venue.offer?.id) ?? venue.offers.find((one) => one.my.canClaim) ?? venue.offers[0];
  const rest = venue.offers.filter((one) => one !== first);
  const again = venue.my.lastVisitAt !== null || venue.visits > 0;
  const gain = POINTS.visit + (again ? 0 : POINTS.firstVisit);
  const open = (offerId: string) => sheets.open('offer', { offerId, venueId: venue.id });
  return (
    <Floor part="rewards" edge="holes" paint="full" hue={papersFor(venue).far}>
      <h2>{t('reward')}</h2>
      {first ? <OfferBlock offer={first} onMore={() => open(first.id)} /> : null}
      <p className="l-gain"><b>+{gain}</b><span>{venue.my.nextTapAt ? t('gainDone', { when: f.moment(venue.my.nextTapAt, { timeZone: venue.timezone }) }) : t(again ? 'gainAgain' : 'gainFirst')}</span></p>
      {rest.length ? (
        <div className="l-rows">
          {rest.map((offer) => (
            <Wiersz key={offer.id} hue={venue} kind={venue.kind} picture={offer.photo ?? venue.cover} end={offer.cost ? f.points(offer.cost) : t('free')} dim={offer.my.why === 'points' || offer.my.why === 'sold_out'} morph={`more-${offer.id}`} onPress={() => open(offer.id)}
              {...(!offer.cost ? { sub: t('couponScan') } : f.pick(offer.terms) ? { sub: f.pick(offer.terms) } : {})}>{f.pick(offer.title)}</Wiersz>
          ))}
        </div>
      ) : null}
    </Floor>
  );
}
