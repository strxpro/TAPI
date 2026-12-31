import type { Id } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/routes' {
  interface RouteParams {
    /** The page of the venue, drawn by the guest's own screen. */
    'biz.preview': Record<never, never>;
  }
}
declare module '../../shell/sheets' {
  interface SheetMap {
    /** The logo: picked, set in its square with a finger, seen in every size, saved. */
    'venue-logo': { params: Record<never, never>; result: void };
    /** One photo in its window: the frame, the zoom, the thing in front. */
    'photo-look': { params: { photoId: Id }; result: void };
  }
}

export default defineFeature({
  routes: {
    'biz.venue': () => import('./Venue'),
    'biz.card': () => import('./Card'),
    'biz.photos': () => import('./Photos'),
    'biz.hours': () => import('./Hours'),
    'biz.preview': () => import('./Preview'),
  },
  sheets: { 'venue-logo': () => import('./LogoSheet'), 'photo-look': () => import('./LookSheet') },
});
