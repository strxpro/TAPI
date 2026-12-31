import type { VenueCard } from '@tapi/api/contract';
import { hueFor } from '@tapi/theme/tokens';

/** The sample place that opens the page. Real places come as the list gives them, open ones first. */
const OPENER = 'mlask';
const near = (a: number, b: number): boolean => Math.min(Math.abs(a - b), 360 - Math.abs(a - b)) < 24;

export const inOrder = (places: readonly VenueCard[]): VenueCard[] =>
  [...places].sort((a, b) => Number(b.slug === OPENER) - Number(a.slug === OPENER) || Number(b.open.open) - Number(a.open.open));

/** Places for big windows: with a picture, a short name, open ones first, and each in another paint. */
export function chosen(places: readonly VenueCard[], most: number): VenueCard[] {
  const good = places.filter((place) => place.cover && !place.sponsored && place.name.length < 11);
  const first: VenueCard[] = [];
  for (const place of good) if (!first.some((one) => near(hueFor(one), hueFor(place)))) first.push(place);
  return [...first, ...good.filter((place) => !first.includes(place))].slice(0, most);
}
