import type { VenueCard } from '../../api/contract';

/** Real places first, the invented ones of the demo behind them; the order inside both stays. */
export const realFirst = (venues: readonly VenueCard[]): VenueCard[] => [...venues.filter(({ sample }) => !sample), ...venues.filter(({ sample }) => sample)];

/** A paid place stands first while it is open. Shut, it waits behind everything that is open: nobody is sent to a closed door. */
export function shutAdsLast(venues: readonly VenueCard[]): VenueCard[] {
  const shut = venues.filter((venue) => venue.sponsored && !venue.open.open);
  if (!shut.length) return [...venues];
  const rest = venues.filter((venue) => !shut.includes(venue));
  const closed = rest.findIndex((venue) => !venue.open.open);
  const at = closed < 0 ? rest.length : closed;
  return [...rest.slice(0, at), ...shut, ...rest.slice(at)];
}
