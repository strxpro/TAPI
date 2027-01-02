import { defineFeature } from '../../shell/routes';

export default defineFeature({
  routes: {
    'guest.claim': () => import('./Claim'),
    'guest.booking': () => import('./Booking'),
  },
  sheets: { book: () => import('./Book') },
});
