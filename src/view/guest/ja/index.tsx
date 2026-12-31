import { defineFeature } from '../../shell/routes';

export default defineFeature({
  routes: {
    'guest.saved': () => import('./Saved'),
    'guest.interests': () => import('./Interests'),
  },
  cards: {
    points: () => import('./Plansza'), saved: () => import('./Kept'), level: () => import('./Poziom'), rewards: () => import('./Rewards'),
    album: () => import('./Album'), coupons: () => import('./Kieszen'), plans: () => import('./Plany'),
  },
  sheets: { worlds: () => import('./WorldsSheet') },
});
