import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlanId } from '../api/contract';
import { PRICES } from './business';
import { STICKER_QUANTITIES, orderBill, type OrderAsk } from './orders';

const stickers = (quantity: number, plan: PlanId, delivery: OrderAsk['delivery'] = 'courier', paid = plan !== 'base') => orderBill({ kind: 'stickers', quantity, delivery, plan, paid });

test('stickers cost what the first app said', () => {
  assert.equal(stickers(10, 'base').totalGrosze, 3_000);
  assert.equal(stickers(30, 'base').totalGrosze, 2 * 2_500 + 3_000);
  assert.equal(stickers(10, 'pro').totalGrosze, 1_500);
  assert.equal(stickers(30, 'pro').totalGrosze, 4_500);
  assert.equal(stickers(10, 'vip').totalGrosze, 0);
  assert.equal(stickers(100, 'vip').totalGrosze, 9 * 800);
});

test('a plan never makes anything dearer, and a trial changes nothing', () => {
  for (const kind of ['stand', 'stickers'] as const) {
    for (const quantity of kind === 'stand' ? [1, 3] : STICKER_QUANTITIES) {
      for (const delivery of ['courier', 'handover'] as const) {
        const base = orderBill({ kind, quantity, delivery, plan: 'base', paid: false });
        assert.equal(base.discountGrosze, 0);
        for (const plan of ['pro', 'vip'] as const) {
          assert.deepEqual(orderBill({ kind, quantity, delivery, plan, paid: false }), base);
          const bill = orderBill({ kind, quantity, delivery, plan, paid: true });
          assert.ok(bill.totalGrosze <= base.totalGrosze);
          assert.equal(bill.totalGrosze + bill.discountGrosze, base.totalGrosze);
          assert.ok(Number.isInteger(bill.itemsGrosze) && bill.itemsGrosze >= 0);
        }
      }
    }
  }
});

test('a stand is half the price in PRO and comes with ten stickers', () => {
  const bill = orderBill({ kind: 'stand', quantity: 1, delivery: 'handover', plan: 'pro', paid: true });
  assert.equal(bill.itemsGrosze, PRICES.stand.one / 2);
  assert.equal(bill.stickers, 10);
});
