/** How a coupon looks and speaks in the business world: its colour, its sign and who it is for. */
import type { OfferAudience, OfferReward } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Icon } from '../../kit';
import { HUE } from '../dzis/Sun';
import { copy } from './copy';

export const REWARD_HUE: Record<OfferReward['type'], number> = { gift: HUE.coupons, price: HUE.points, percent: HUE.guests };

/** „−20 %”, „12,50 zł” or a ticket: the biggest thing on the coupon after its name. */
export function Sign({ reward }: { reward: OfferReward }) {
  const f = useFormat();
  if (reward.type === 'percent') return <span className="of-sign">{`−${reward.percent}%`}</span>;
  if (reward.type === 'price' && reward.priceGrosze) return <span className="of-sign">{f.money(reward.priceGrosze)}</span>;
  return <span className="of-sign" aria-hidden="true"><Icon name="ticket" size={34} weight={2.2} /></span>;
}

/** „Za 300 pkt”, „Za pierwsze stuknięcie”, „Od 3. wizyty”. */
export function useWho(): (audience: OfferAudience, cost: number) => string {
  const t = useT(copy);
  const f = useFormat();
  return (audience, cost) => {
    switch (audience.type) {
      case 'points': return t('forCost', { points: f.points(cost) });
      case 'every_tap': return t('everyTap');
      case 'first_tap': return t('firstTap');
      case 'visits': return t('visits', { count: audience.from });
      case 'crew': return t('crew', { count: audience.people });
    }
  };
}
