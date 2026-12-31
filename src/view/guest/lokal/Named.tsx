import type { VenueRef } from '../../api/contract';
import { Nazwa, ZnakLokalu } from '../../kit';

/** The top of a screen that belongs to a venue: its logo and its name, as in the bar of its page. */
export function Named({ venue }: { venue: Pick<VenueRef, 'id' | 'name' | 'kind' | 'hue' | 'logo'> | null | undefined }) {
  if (!venue) return <> </>;
  return <div className="l-named"><ZnakLokalu venue={venue} size={40} /><div><Nazwa as="b" max={23} lines={2} height={46}>{venue.name}</Nazwa></div></div>;
}
