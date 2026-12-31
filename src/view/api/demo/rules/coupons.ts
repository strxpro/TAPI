import type { Claim } from '../../contract';
import { newId, type Ctx } from '../context';
import type { ClaimRow } from '../schema';
import { keepOf } from './audience';
import { notify } from './notify';
import { refById } from './venues';

export function claimView(ctx: Ctx, claim: ClaimRow): Claim {
  const active = claim.status === 'active';
  const venue = refById(ctx, claim.venueId);
  if (!venue) throw new Error(`claim ${claim.id} without a venue`);
  return {
    id: claim.id, status: claim.status, offerId: claim.offerId, title: claim.title, terms: claim.terms, reward: claim.reward, venue,
    cost: claim.cost, token: active ? claim.token : null, code: active ? claim.code : null, createdAt: claim.createdAt, expiresAt: claim.expiresAt,
    usedAt: claim.usedAt, refunded: claim.cost > 0 && (claim.status === 'expired' || claim.status === 'cancelled'),
    keep: keepOf(claim), window: claim.window ?? null, crew: claim.crew ?? null,
  };
}

/** Ends an active coupon that was not used. The points come back in the same moment. */
export function giveBack(ctx: Ctx, claim: ClaimRow, status: 'expired' | 'cancelled', at: string): ClaimRow {
  const closed = ctx.db.patch('claims', claim.id, { status });
  if (claim.personId !== null && claim.cost > 0) {
    ctx.db.put('ledger', { id: newId(ctx), personId: claim.personId, at, points: claim.cost, reason: 'refund', venueId: claim.venueId, note: null });
  }
  return closed;
}

export function expireCoupons(ctx: Ctx): void {
  for (const claim of ctx.db.by('claims', 'status', 'active')) {
    if (claim.expiresAt > ctx.at) continue;
    giveBack(ctx, claim, 'expired', claim.expiresAt);
    if (claim.personId !== null && claim.cost > 0) {
      notify(ctx, {
        to: claim.personId, kind: 'claim_refunded', link: { to: 'points' }, at: claim.expiresAt,
        vars: (locale) => ({ points: claim.cost, offer: claim.title[locale] || claim.title.pl }),
      });
    }
  }
}
