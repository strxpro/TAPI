import type { Claim, Offer } from '../../contract';
import { COUPON } from '../../../config/business';
import { Check, fail, forUsers, newCode, newId, newToken, newest, notAllowed, notFound, overLimit, page, type Handlers } from '../context';
import type { ClaimRow } from '../schema';
import { DAY, iso, ms } from '../time';
import { audienceOf, claimUntil, keepOf } from '../rules/audience';
import { claimView, giveBack } from '../rules/coupons';
import { openState, windowSpans } from '../rules/hours';
import { balanceOf } from '../rules/people';
import {
  CLAIMS_WINDOW, activeClaims, claimBlock, distanceM, isPublic, offerStatus, offerView, publicVenues, shortClaim, visibleOffers,
} from '../rules/venues';
import { checkTown } from '../towns';
import { checkNear } from './city';

export const coupons: Handlers = {
  'coupons.list'(ctx, args) {
    const check = new Check();
    const near = checkNear(check, 'near', args.near);
    const town = checkTown(check, args.town);
    check.done();
    const rows = publicVenues(ctx, town)
      .filter((venue) => args.venueId === undefined || venue.id === args.venueId)
      .flatMap((venue) => visibleOffers(ctx, venue).map((offer) => ({ venue, createdAt: offer.createdAt, view: offerView(ctx, venue, offer) })))
      .filter(({ view }) => !args.claimable || view.my.canClaim);
    const balance = ctx.me ? balanceOf(ctx, ctx.me.id) : 0;
    /** Ready to take, then missing only the right hour or a tap, then more expensive, sold out and not for me last. */
    const rank = ({ my, cost, left }: Offer): number => (left === 0 || my.why === 'first_only' ? 3 : my.canClaim ? 0 : cost <= balance ? 1 : 2);
    rows.sort((a, b) =>
      rank(a.view) - rank(b.view) || (near ? distanceM(near, a.venue) - distanceM(near, b.venue) : 0) || a.view.cost - b.view.cost || newest<{ id: string; at: string }>((row) => row.at)({ id: a.view.id, at: a.createdAt }, { id: b.view.id, at: b.createdAt }));
    return page(rows, args, ({ view }) => view.id, ({ view }) => view);
  },

  ...forUsers({
    'coupons.claim'(ctx, { offerId }) {
      const offer = ctx.db.get('offers', offerId);
      const venue = offer ? ctx.db.get('venues', offer.venueId) : undefined;
      if (!offer || !venue || offer.removedAt !== null || !isPublic(venue)) return notFound();
      const active = activeClaims(ctx, ctx.me.id);
      const mine = active.find((claim) => claim.offerId === offer.id);
      if (mine) return claimView(ctx, mine);
      const status = offerStatus(ctx, offer);
      if (status === 'ended') return fail('expired', { at: offer.validTo });
      if (status !== 'live' && status !== 'sold_out') return notFound();

      switch (claimBlock(ctx, venue, offer)) {
        case null: break;
        case 'sold_out': return fail('full', { left: 0 });
        case 'closed': return fail('closed', { opensAt: openState(venue, ctx.now).opensAt });
        case 'window': {
          const next = offer.window ? windowSpans(offer.window, ctx.now, venue.timezone).find(({ start }) => start > ctx.now) : undefined;
          return fail('closed', { opensAt: next ? iso(next.start) : null });
        }
        case 'other_active': return fail('conflict', { reason: 'already_open', id: shortClaim(active)?.id ?? null });
        case 'used': return overLimit('offer_per_guest', offer.perGuest ?? 1);
        case 'day_limit': {
          const today = ctx.db.by('claims', 'personId', ctx.me.id).filter((row) => row.createdAt > iso(ctx.now - CLAIMS_WINDOW)).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
          const oldest = today[today.length - COUPON.perDay];
          return overLimit('claims', COUPON.perDay, oldest ? iso(ms(oldest.createdAt) + CLAIMS_WINDOW) : null);
        }
        case 'tap': return notAllowed('needs_tap');
        case 'first_only':
        case 'visits': return notAllowed('audience');
        case 'points': return fail('no_points', { need: offer.cost, have: balanceOf(ctx, ctx.me.id) });
        case 'sign_in': return fail('not_signed_in', {});
      }

      const audience = audienceOf(offer);
      const claim = ctx.db.put('claims', {
        id: newId(ctx), personId: ctx.me.id, offerId: offer.id, venueId: venue.id, title: offer.title, terms: offer.terms, reward: offer.reward,
        cost: offer.cost, keep: keepOf(offer), window: offer.window, crew: audience.type === 'crew' ? audience.people : null, token: newToken(ctx),
        // Longer than the longest coupon lives, so that two of them never carry the same letters.
        code: newCode(ctx, COUPON.codeLength, (code) => ctx.db.by('claims', 'code', code).some((row) => row.createdAt > iso(ctx.now - (COUPON.weekDays + 1) * DAY))),
        status: 'active', createdAt: ctx.at, expiresAt: iso(claimUntil(venue, offer, ctx.now)), extended: false, usedAt: null, usedBy: null,
      });
      if (offer.cost > 0) {
        ctx.db.put('ledger', { id: newId(ctx), personId: ctx.me.id, at: ctx.at, points: -offer.cost, reason: 'claim', venueId: venue.id, note: null });
      }
      return claimView(ctx, claim);
    },
    'coupons.status'(ctx, { claimId }) {
      const claim = ctx.db.get('claims', claimId);
      return claim?.personId === ctx.me.id ? claimView(ctx, claim) : notFound();
    },
    'coupons.cancel'(ctx, { claimId }): Claim {
      const claim: ClaimRow | undefined = ctx.db.get('claims', claimId);
      if (!claim || claim.personId !== ctx.me.id) return notFound();
      if (claim.status === 'used') return fail('already_used', { at: claim.usedAt });
      if (claim.status === 'expired') return fail('expired', { at: claim.expiresAt });
      return claimView(ctx, claim.status === 'cancelled' ? claim : giveBack(ctx, claim, 'cancelled', ctx.at));
    },
    'coupons.mine'(ctx, args) {
      const rows = ctx.db.by('claims', 'personId', ctx.me.id).filter((row) => args.status === undefined || row.status === args.status).sort(newest((row) => row.createdAt));
      return page(rows, args, (row) => row.id, (row) => claimView(ctx, row));
    },
  }),
};
