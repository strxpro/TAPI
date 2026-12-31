import type { VenueRef } from '../../api/contract';
import { ZnakLokalu } from '../../kit';

/** The top of a screen that belongs to a venue: its logo and its name, as in the bar of its page. */
export function Named({ venue }: { venue: Pick<VenueRef, 'id' | 'name' | 'kind' | 'hue' | 'logo'> | null | undefined }) {
  if (!venue) return <> </>;
  return <span className="l-named"><ZnakLokalu venue={venue} size={40} /><span>{venue.name}</span></span>;
}
