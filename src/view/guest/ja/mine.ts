/** Tables that are ahead and coupons that still run, asked for in one way by the board and by the room. */
import { data, useQuery } from '../../api';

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
