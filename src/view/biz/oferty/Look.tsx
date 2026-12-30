import { useT } from '../../i18n/core';
import { Text, toneFor, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { OfferBlock } from '../../guest/lokal/OfferBlock';
import { useBiz } from '../lokal/common';
import { copy } from './copy';

/** Drawn by the guest's own block. It cannot be held: there is nothing to give yet. */
export default function Look({ params: { offer, venueId } }: SheetProps<'biz-offer-look'>) {
  const t = useT(copy);
  const { venue } = useBiz();
  return (
    <div className="b-hug" style={{ gap: 14 }}>
      <div style={{ padding: '12px 74px 0 14px' }}><Word heading={1} height={56}>{t('look')}</Word></div>
      <div data-world="guest" data-tone={toneFor(venueId)} className="b-look" inert>
        <OfferBlock height={300} offer={{
          id: 'look', venue: { id: venueId, slug: venue?.slug ?? '', name: venue?.name ?? '', kind: venue?.kind ?? 'other', cover: null },
          title: offer.title, terms: offer.terms, reward: offer.reward, photo: null, cost: offer.cost, validTo: offer.validTo, window: offer.window, left: offer.stock, my: { canClaim: true, why: null },
        }} />
      </div>
      <Text kind="small" className="b-note">{t('lookText')}</Text>
    </div>
  );
}
