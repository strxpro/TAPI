/** Tables that are ahead, coupons that still run and whether points can be had in this town, asked for in one way by the board and by the rooms. */
import { data, useQuery, useTown } from '../../api';

export function useTables(own: boolean) {
  const list = useQuery('bookings.mine', { when: 'upcoming' }, { enabled: own });
  const now = data.serverNow();
  return { list, ahead: list.data?.items.filter(({ status, endsAt }) => (status === 'confirmed' || status === 'pending') && Date.parse(endsAt) > now) };
}

export function useCoupons(own: boolean) {
  const list = useQuery('coupons.mine', { status: 'active' }, { enabled: own });
  const now = data.serverNow();
  return { list, live: list.data?.items.filter(({ expiresAt }) => Date.parse(expiresAt) > now) };
}

/** Whether any venue of the town on screen is in TAPI: only there a phone has something to be held to. `undefined`: not known yet. */
export function useJoined(): boolean | undefined {
  const { town } = useTown();
  return useQuery('venues.pins', { town: town.id }).data?.some((pin) => !pin.listed);
}
