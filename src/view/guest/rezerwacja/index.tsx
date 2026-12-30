import { defineFeature } from '../../shell/routes';

export default defineFeature({
  routes: {
    'guest.claim': () => import('./Claim'),
    'guest.coupons': () => import('./Coupons'),
    'guest.booking': () => import('./Booking'),
    'guest.bookings': () => import('./Bookings'),
  },
  sheets: { book: () => import('./Book') },
});
