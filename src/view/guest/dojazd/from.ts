/** Where the way begins: the guest, when the phone may say it; otherwise the middle of the town, and then it is said out loud. */
import type { LatLng, Town } from '../../api/contract';
import { cityOf } from '../../map/cities';
import { useMe, type Whereabouts } from '../mapa/me';

export interface Start extends Whereabouts {
  from: LatLng;
  /** Nobody knows where the guest is. */
  middle: boolean;
}
export function useStart(town: Town, watching: boolean, every?: number): Start {
  const where = useMe(town, watching, every);
  return { ...where, from: where.me ?? cityOf(town).center, middle: !where.me };
}
