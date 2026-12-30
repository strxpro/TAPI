import type { OfferInput } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    /** The coupon as a guest will see it, before anybody else does. */
    'biz-offer-look': { params: { offer: Omit<OfferInput, 'photo'>; venueId: string }; result: void };
  }
}

export default defineFeature({
  routes: { 'biz.offers': () => import('./Offers'), 'biz.offer-edit': () => import('./OfferEdit') },
  sheets: { 'biz-offer-look': () => import('./Look') },
});
