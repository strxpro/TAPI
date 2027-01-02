import { defineFeature } from '../../shell/routes';

export default defineFeature({
  routes: {
    'guest.saved': () => import('./Saved'),
    'guest.interests': () => import('./Interests'),
    'guest.points': () => import('./Poziom').then(({ PointsScreen }) => ({ default: PointsScreen })),
    // One list for both, whichever a message or a link asks for.
    'guest.coupons': () => import('./Kieszen').then(({ PocketScreen }) => ({ default: PocketScreen })),
    'guest.bookings': () => import('./Kieszen').then(({ PocketScreen }) => ({ default: PocketScreen })),
  },
  cards: {
    points: () => import('./Plansza'), saved: () => import('./Kept'), level: () => import('./Poziom'), rewards: () => import('../nagrody/Sklep'),
    album: () => import('./Album'), coupons: () => import('./Kieszen'), plans: () => import('./Plany'),
  },
  sheets: { worlds: () => import('./WorldsSheet') },
});
