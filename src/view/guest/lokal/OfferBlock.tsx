import { useRef } from 'react';
import { isApiError, requireSession, useMutation, useCountdown, useProblem, useQuery, useSession, data } from '../../api';
import type { Offer, OfferReward } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Slide } from '../../kit';
import { COUPON } from '../../config/business';
import { router } from '../../shell/app';
import { rememberClaim } from '../rezerwacja/known';
import { copy } from './copy';

/** The three prices the law wants beside a lower price. `null` when nothing is cheaper. */
export function usePrices(reward: OfferReward): string | null {
  const t = useT(copy);
  const f = useFormat();
  return reward.type === 'price' ? t('prices', { regular: f.money(reward.regularGrosze), lowest: f.money(reward.lowest30Grosze) }) : null;
}

/** "Działa pon., wt., 07:30–11:00" */
export function useWindow(offer: Offer): string | null {
  const t = useT(copy);
  const f = useFormat();
  if (!offer.window) return null;
  const { days, from, to } = offer.window;
  const hours = f.hours({ open: from, close: to });
  return days.length === 7 ? t('windowDaily', { hours }) : t('windowFrom', { days: days.map((day) => f.weekday(day, 'short')).join(', '), hours });
}

/** What is missing, in words, and what a tap then does. */
function useWhy(offer: Offer) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const when = useWindow(offer);
  const { why } = offer.my;
  if (!why) return null;
  if (why === 'points') {
    const have = data.peek('points.get', {}).data?.balance;
    const missing = have === undefined ? 0 : offer.cost - have;
    return missing > 0 ? t('missing', { points: f.points(missing) }) : w.offerWhy.points;
  }
  if (why === 'window' && when) return when;
  if (why === 'sign_in') return t('signIn');
  return w.offerWhy[why];
}

export interface OfferBlockProps {
  offer: Offer;
  /** In the sheet: the coupon was taken, close before the next screen. */
  onTaken?(claimId: string): void;
  /** What it costs and when it works, in full. Left out in the sheet itself. */
  onMore?(): void;
  /** @deprecated The card knows its height. Goes when biz/oferty/Look.tsx stops passing it. */
  height?: number;
}

/** The coupon: what it is, how long it will live, and the slider that takes it. Once taken, its code stands here. */
export function OfferBlock({ offer, onTaken, onMore }: OfferBlockProps) {
  const t = useT(copy);
  const f = useFormat();
  const claim = useMutation('coupons.claim', { reason: 'coupon' });
  const problem = useProblem(claim.error, data.serverNow());
  const prices = usePrices(offer.reward);
  const signedIn = Boolean(useSession()?.me);
  /** The coupon that is open right now: for this offer it is shown, for another one it stands in the way. */
  const open = useQuery('coupons.mine', { status: 'active' }, { enabled: signedIn }).data?.items.find((one) => Date.parse(one.expiresAt) > data.serverNow());
  const left = useCountdown(open?.expiresAt ?? null);
  const waiting = left > 0 ? open : undefined;
  const mine = waiting?.offerId === offer.id ? waiting : undefined;
  const lack = useWhy(offer);
  const morph = `offer-${offer.id}`;
  const moved = useRef(false);
  const title = f.pick(offer.title);
  const cost = offer.cost ? f.points(offer.cost) : null;
  const { why } = offer.my;

  const show = (claimId: string) => {
    if (moved.current) return;
    moved.current = true;
    setTimeout(() => { moved.current = false; }, 800);
    if (onTaken) return onTaken(claimId);
    const rect = [...document.querySelectorAll(`[data-morph="${CSS.escape(morph)}"]`)].at(-1)?.getBoundingClientRect();
    router.push('guest.claim', { claimId }, rect ? { morph: { id: morph, rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } } } : {});
  };
  const take = async (): Promise<boolean> => {
    if (why === 'sign_in') {
      // Signing in is not yet a decision to spend points: the slider goes back and is moved once more.
      void requireSession(() => undefined, 'coupon');
      return false;
    }
    const done = await claim.run({ offerId: offer.id });
    if (done.ok) {
      rememberClaim(done.value);
      show(done.value.id);
      return true;
    }
    if (isApiError(done.error, 'conflict') && done.error.details.id) {
      show(done.error.details.id);
      return true;
    }
    if (done.error) feel('odmowa');
    return false;
  };

  const terms = [prices, f.pick(offer.terms)].filter(Boolean).join('. ').replace('..', '.');
  const have = data.peek('points.get', {}).data?.balance;
  return (
    <section className="v-card v-coupon" data-morph={morph} data-got={mine ? '' : undefined}>
      <div className="v-coupon-head">
        <div>
          <p className="k-eyebrow" data-acc="">{cost ? t('couponFor', { points: cost }) : t('couponScan')}</p>
          <h2>{title}</h2>
        </div>
        <p className="v-clock" data-on={mine ? '' : undefined}><b>{mine ? f.countdown(left) : f.countdown(COUPON.minutes * 60_000)}</b><span className="k-eyebrow">{t('min')}</span></p>
      </div>
      {terms ? <p className="v-terms">{terms}</p> : null}
      {problem ? <p className="v-terms" role="alert"><b>{problem.title}. {problem.body}</b></p> : null}
      {mine ? (
        <button type="button" className="v-code k-pop" data-press="" aria-label={t('codeOf', { code: mine.code ?? '' })} onClick={() => { feel('ugiecie'); show(mine.id); }}>
          <span>{t('codeShow')}</span>
          <b>{mine.code}</b>
          <i><i style={{ transform: `scaleX(${Math.min(1, left / (COUPON.minutes * 60_000)).toFixed(3)})` }} /></i>
        </button>
      ) : offer.my.canClaim || why === 'sign_in' ? (
        <Slide label={why === 'sign_in' ? t('signIn') : t('claimFor', { title, points: cost ?? t('couponScan') })} busy={claim.busy} onDone={take}>{t(why === 'sign_in' ? 'slideSignIn' : 'slide')}</Slide>
      ) : waiting ? (
        <Button look="soft" arrow onPress={() => show(waiting.id)}>{t('otherOpen')}</Button>
      ) : why === 'tap' ? (
        <Button look="soft" icon="scan" onPress={() => router.select('guest.tap')}>{lack ?? ''}</Button>
      ) : (
        <button type="button" className="v-lack" data-press="" disabled={!onMore} onClick={() => { feel('dotyk'); onMore?.(); }}>
          <span>{lack ?? ''}</span>
          {why === 'points' && have !== undefined ? <i><i style={{ transform: `scaleX(${Math.min(1, have / offer.cost).toFixed(3)})` }} /></i> : null}
        </button>
      )}
    </section>
  );
}
