import { useRef } from 'react';
import { data, isApiError, requireSession, useCountdown, useMutation, useProblem, useQuery, useSession } from '../../api';
import type { Offer, OfferReward } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Kupon, TextButton } from '../../kit';
import { calm } from '../../motion';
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

/** Whom it is for, when not for everybody: a first visit, a later one, a whole table. */
export function useWhom({ audience }: Pick<Offer, 'audience'>): string | null {
  const t = useT(copy);
  if (audience?.type === 'first_tap') return t('forFirst');
  if (audience?.type === 'visits') return t('forVisits', { from: audience.from });
  return audience?.type === 'crew' ? t('forCrew', { count: audience.people }) : null;
}

/** Why it cannot be taken now, in words. */
function useWhy(offer: Offer, have: number | undefined): string | null {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const when = useWindow(offer);
  const { why } = offer.my;
  if (!why || why === 'sign_in') return null;
  if (why === 'points') {
    const missing = have === undefined ? 0 : offer.cost - have;
    return missing > 0 ? t('missing', { points: f.points(missing) }) : w.offerWhy.points;
  }
  if (why === 'window' && when) return when;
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

/** The stub has fallen and the code is read; then the screen for the bar comes. */
const READ_MS = 1150;

/** The coupon with a stub to tear off. Once taken, its code stands on it and a touch shows it big. */
export function OfferBlock({ offer, onTaken, onMore }: OfferBlockProps) {
  const t = useT(copy);
  const f = useFormat();
  const claim = useMutation('coupons.claim', { reason: 'coupon' });
  const problem = useProblem(claim.error, data.serverNow());
  const prices = usePrices(offer.reward);
  const whom = useWhom(offer);
  const signedIn = Boolean(useSession()?.me);
  /** The coupon that is open right now: for this offer it is shown, for another one it stands in the way. */
  const open = useQuery('coupons.mine', { status: 'active' }, { enabled: signedIn }).data?.items.find((one) => Date.parse(one.expiresAt) > data.serverNow());
  const have = useQuery('points.get', {}, { enabled: signedIn }).data?.balance;
  const left = useCountdown(open?.expiresAt ?? null);
  const waiting = left > 0 ? open : undefined;
  const mine = waiting?.offerId === offer.id ? waiting : undefined;
  const lack = useWhy(offer, have);
  const morph = `offer-${offer.id}`;
  const moved = useRef(false);
  const title = f.pick(offer.title);
  const { why } = offer.my;

  const show = (claimId: string) => {
    if (moved.current) return;
    moved.current = true;
    setTimeout(() => { moved.current = false; }, 800);
    if (onTaken) return onTaken(claimId);
    const rect = [...document.querySelectorAll(`[data-morph="${CSS.escape(morph)}"]`)].at(-1)?.getBoundingClientRect();
    router.push('guest.claim', { claimId }, rect ? { morph: { id: morph, rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } } } : {});
  };
  const take = async (): Promise<unknown> => {
    if (why === 'sign_in') {
      // Signing in is not yet a decision to spend points: the stub goes back and is torn once more.
      await requireSession(() => undefined, 'coupon');
      return false;
    }
    if (!offer.my.canClaim) {
      feel('odmowa');
      return false;
    }
    const done = await claim.run({ offerId: offer.id });
    if (done.ok) {
      rememberClaim(done.value);
      setTimeout(() => show(done.value.id), calm() ? 500 : READ_MS);
      return true;
    }
    if (isApiError(done.error, 'conflict') && done.error.details.id) {
      show(done.error.details.id);
      return false;
    }
    return done;
  };
  const terms = [whom, prices, f.pick(offer.terms)].filter(Boolean).join('. ').replace('..', '.');
  const code = mine?.code ?? null;
  return (
    <div className="l-coupon" data-got={mine ? '' : undefined}>
      <div data-morph={morph} onClick={mine ? () => show(mine.id) : undefined}>
        <Kupon
          key={mine ? 'mine' : 'free'}
          title={title} terms={terms} cost={offer.cost} have={why === 'points' ? (have ?? null) : null} hue={offer.venue} kind={offer.venue.kind}
          picture={offer.photo ?? offer.venue.cover} code={code} onTear={take}
        />
      </div>
      {mine ? <Button look="full" icon="qr" onPress={() => show(mine.id)}>{t('showBar', { time: f.countdown(left) })}</Button>
        : waiting ? <Button look="soft" arrow onPress={() => show(waiting.id)}>{t('otherOpen')}</Button>
          : problem && !isApiError(claim.error, 'conflict') ? <p className="l-note" role="alert"><b>{problem.title}.</b> {problem.body}</p>
            : why === 'tap' ? <Button look="soft" icon="scan" onPress={() => router.select('guest.tap')}>{lack ?? ''}</Button>
              : lack ? <p className="l-note"><b>{lack}</b>{onMore ? <TextButton onPress={onMore}>{t('details')}</TextButton> : null}</p>
                : <p className="l-note"><span>{t('tearHint')}</span>{onMore ? <TextButton onPress={onMore}>{t('details')}</TextButton> : null}</p>}
    </div>
  );
}
