/**
 * What the touched block already said, so a booking or a coupon keeps its colour, its hour and its name
 * while the server is asked. Lists are read from the memory of the data layer: it forgets them with the person.
 */
import { data } from '../../api';
import type { Booking, Claim, Id } from '../../api/contract';

let booked: Booking | null = null;
let taken: Claim | null = null;
export const rememberBooking = (booking: Booking): void => void (booked = booking);
export const rememberClaim = (claim: Claim): void => void (taken = claim);

export function knownBooking(id: Id): Booking | null {
  for (const when of ['upcoming', 'past'] as const) {
    for (const paged of [false, true]) {
      const found = data.peek('bookings.mine', { when }, paged).data?.items.find((one) => one.id === id);
      if (found) return found;
    }
  }
  return booked?.id === id ? booked : null;
}

export function knownClaim(id: Id): Claim | null {
  const found = data.peek('coupons.mine', {}, true).data?.items.find((one) => one.id === id)
    ?? data.peek('coupons.mine', { status: 'active' }).data?.items.find((one) => one.id === id);
  return found ?? (taken?.id === id ? taken : null);
}
