/**
 * What a stand or stickers cost. The one place that counts: the screen before the order, the demo, and the same rule in the
 * database (`order_bill`), fed with the same numbers from `PRICES`.
 */
import type { Grosze, PlanId } from '../api/contract';
import { PRICES, STICKER_ORDER } from './business';

export interface OrderAsk {
  kind: 'stand' | 'stickers';
  /** Stands: 1 or 3. Stickers: `STICKER_ORDER.min` to `max` in steps. */
  quantity: number;
  delivery: 'courier' | 'handover';
  plan: PlanId;
  /** `PlanState.by === 'paid'`. A trial is not a discount. */
  paid: boolean;
}
export interface OrderBill {
  itemsGrosze: Grosze;
  shippingGrosze: Grosze;
  /** `itemsGrosze + shippingGrosze`: send it as `expectGrosze`. */
  totalGrosze: Grosze;
  /** How much less than without the plan, the delivery included. */
  discountGrosze: Grosze;
  /** The plan the price is counted for: BASE when a bigger plan would not make it cheaper. */
  plan: PlanId;
  /** Stickers in the parcel. */
  stickers: number;
}

function priceFor({ kind, quantity, delivery }: OrderAsk, plan: PlanId): { items: Grosze; shipping: Grosze } {
  if (kind === 'stand') {
    const full = quantity === 3 ? PRICES.stand.three : PRICES.stand.one;
    return { items: Math.round((full * (100 - PRICES.standOffPercent[plan])) / 100), shipping: PRICES.stand[delivery] };
  }
  const { ten, firstTenFree, courier, handover } = PRICES.stickers;
  const tens = Math.max(0, quantity / STICKER_ORDER.step - (firstTenFree[plan] ? 1 : 0));
  return { items: tens * ten[plan], shipping: delivery === 'courier' ? courier[plan] : handover };
}

export function orderBill(ask: OrderAsk): OrderBill {
  const base = priceFor(ask, 'base');
  const own = priceFor(ask, ask.paid ? ask.plan : 'base');
  const before = base.items + base.shipping;
  // Ten stickers handed over cost nothing in BASE and 15 zł in PRO: whoever pays for a plan never pays more than without it.
  const cheaper = own.items + own.shipping < before;
  const { items, shipping } = cheaper ? own : base;
  return {
    itemsGrosze: items, shippingGrosze: shipping, totalGrosze: items + shipping, discountGrosze: before - items - shipping,
    plan: cheaper ? ask.plan : 'base', stickers: ask.kind === 'stand' ? STICKER_ORDER.withStand : ask.quantity,
  };
}

/** Quantities to choose from: 10, 20 … 100. */
export const STICKER_QUANTITIES: readonly number[] = Array.from(
  { length: (STICKER_ORDER.max - STICKER_ORDER.min) / STICKER_ORDER.step + 1 }, (_, i) => STICKER_ORDER.min + i * STICKER_ORDER.step,
);
