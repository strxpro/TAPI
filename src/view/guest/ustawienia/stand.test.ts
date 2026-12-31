import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wantsStand } from './stand';

const qr = { type: 'qr' } as const;

test('a new venue has only its printed code: the stand is offered', () => {
  assert.equal(wantsStand({ stands: [qr], orders: [] }), true);
  assert.equal(wantsStand({ stands: [], orders: [] }), true);
});

test('a stand on the table, or one on its way, ends the offer; a cancelled order or stickers do not', () => {
  assert.equal(wantsStand({ stands: [qr, { type: 'stand' }], orders: [] }), false);
  assert.equal(wantsStand({ stands: [qr], orders: [{ status: 'shipped' }] }), false);
  assert.equal(wantsStand({ stands: [qr], orders: [{ status: 'cancelled' }] }), true);
  assert.equal(wantsStand({ stands: [qr, { type: 'sticker' }], orders: [{ status: 'delivered', kind: 'stickers' }] }), true);
});
