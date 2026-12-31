import type { DateKey, Id } from '../../api/contract';
import { defineFeature } from '../../shell/routes';

declare module '../../shell/sheets' {
  interface SheetMap {
    'biz-booking': { params: { bookingId: Id; date: DateKey }; result: void };
    'biz-booking-new': { params: { date: DateKey }; result: void };
    /** The words the guest gets with a refusal. */
    'biz-reason': { params: { what: 'decline' | 'cancel' | 'undo' }; result: { text: string } };
  }
}

export default defineFeature({
  routes: { 'biz.bookings': () => import('./Bookings'), 'biz.booking-settings': () => import('./Rules') },
  sheets: { 'biz-booking': () => import('./Booking'), 'biz-booking-new': () => import('./NewBooking'), 'biz-reason': () => import('./Reason') },
});
