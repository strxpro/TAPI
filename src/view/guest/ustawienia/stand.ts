import type { Stand, StandOrder } from '../../api/contract';

/** Whether a venue still has no stand of ours. Its own printed code is listed among the stands from the first day. */
export const wantsStand = ({ stands, orders }: { stands: readonly Pick<Stand, 'type'>[]; orders: readonly Pick<StandOrder, 'status' | 'kind'>[] }): boolean =>
  !stands.some(({ type }) => type === 'stand') && !orders.some(({ status, kind }) => kind !== 'stickers' && status !== 'cancelled');
