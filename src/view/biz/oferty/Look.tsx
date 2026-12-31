import { useT } from '../../i18n/core';
import { SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { OfferBlock } from '../../guest/lokal/OfferBlock';
import { useBiz, useGuestSide } from '../lokal/common';
import { copy } from './copy';

/** Drawn by the guest's own block. It cannot be held: there is nothing to give yet. */
export default function Look({ params: { offer, venueId } }: SheetProps<'biz-offer-look'>) {
  const t = useT(copy);
  const { venue } = useBiz();
  const guest = useGuestSide();
  return (
    <div className="b-hug">
      <SheetHead title={t('look')} />
      <div {...guest} className="b-look" inert>
        <OfferBlock offer={{
          id: 'look', venue: { id: venueId, slug: venue?.slug ?? '', name: venue?.name ?? '', kind: venue?.kind ?? 'other', cover: null },
          title: offer.title, terms: offer.terms, reward: offer.reward, photo: null, cost: offer.cost, validTo: offer.validTo, window: offer.window, ...(offer.audience && { audience: offer.audience }), ...(offer.keep && { keep: offer.keep }), left: offer.stock, my: { canClaim: true, why: null },
        }} />
      </div>
      {offer.cost ? <p className="b-hint">{t('lookText')}</p> : null}
    </div>
  );
}
