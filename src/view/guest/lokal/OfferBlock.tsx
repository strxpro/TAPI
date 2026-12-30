import { useRef, useState } from 'react';
import { isApiError, requireSession, useMutation, useProblem, useQuery, useSession, data } from '../../api';
import type { Offer, OfferReward } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, feel, Hold, Pair, Text, Word } from '../../kit';
import { router } from '../../shell/app';
import { rememberClaim } from '../rezerwacja/known';
import { copy } from './copy';

/** The three prices the law wants beside a lower price. `null` when nothing is cheaper. */
export function usePrices(reward: OfferReward): string | null {
  const t = useT(copy);
  const f = useFormat();
  return reward.type === 'price' ? t('prices', { regular: f.money(reward.regularGrosze), lowest: f.money(reward.lowest30Grosze) }) : null;
}

/** „Działa pon., wt., 07:30–11:00” */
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
  grow?: number;
  height?: number;
  /** Only the name and the price in points: the room went to somebody else. */
  short?: boolean;
  /** In the sheet: the coupon was taken, close before the next screen. */
  onTaken?(claimId: string): void;
  /** Tapped when it cannot be held: the sheet says more. Left out in the sheet itself. */
  onMore?(): void;
}

/** The offer is the button: hold it, it fills and becomes the code. When it cannot be taken it says why. */
export function OfferBlock({ offer, grow = 1, height, short = false, onTaken, onMore }: OfferBlockProps) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const claim = useMutation('coupons.claim', { reason: 'coupon' });
  const problem = useProblem(claim.error, data.serverNow());
  const prices = usePrices(offer.reward);
  const signedIn = Boolean(useSession()?.me);
  /** The coupon that is open right now: for this offer it is shown, for another one it stands in the way. */
  const waiting = useQuery('coupons.mine', { status: 'active' }, { enabled: signedIn }).data?.items.find((one) => Date.parse(one.expiresAt) > data.serverNow());
  const mine = waiting?.offerId === offer.id;
  const lack = useWhy(offer);
  const why = mine ? t('showCoupon') : lack;
  const morph = `offer-${offer.id}`;
  const moved = useRef(false);
  /** From the full hold until the code covers this screen: the block stays the one that was held. */
  const [taking, setTaking] = useState(false);
  const title = f.pick(offer.title);
  const cost = offer.cost ? f.points(offer.cost) : w.beside.free;
  const size = { grow, ...(height !== undefined && { height }) };

  const open = (claimId: string) => {
    if (moved.current) return;
    moved.current = true;
    setTimeout(() => {
      moved.current = false;
      setTaking(false);
    }, 800);
    if (onTaken) return onTaken(claimId);
    const rect = [...document.querySelectorAll(`[data-morph="${CSS.escape(morph)}"]`)].at(-1)?.getBoundingClientRect();
    router.push('guest.claim', { claimId }, rect ? { morph: { id: morph, rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } } } : {});
  };
  const take = async () => {
    setTaking(true);
    const done = await claim.run({ offerId: offer.id });
    if (done.ok) {
      rememberClaim(done.value);
      open(done.value.id);
      return true;
    }
    if (isApiError(done.error, 'conflict') && done.error.details.id) {
      open(done.error.details.id);
      return true;
    }
    if (done.error) feel('odmowa');
    // Nothing was taken: the block empties at once.
    setTaking(false);
    return false;
  };

  const about = problem ? `${problem.title}. ${problem.body}` : [prices, f.pick(offer.terms)].filter(Boolean).join('. ').replace('..', '.');
  if ((offer.my.canClaim && !mine) || taking) {
    return (
      <Hold {...size} morph={morph} pad={short ? '14px 22px 16px' : '18px 22px 20px'} label={t('claimFor', { title, points: cost })} busy={claim.busy} onDone={take}>
        {/* Little room: what went wrong stands where the name was, the button still says the rest. */}
        {short && problem ? <div className="k-mid" style={{ flex: 1 }}><Text kind="note" lines={3}>{about}</Text></div> : <Word valign="middle" heading={2}>{title}</Word>}
        {about && (short ? prices && !problem : true) ? <Text kind="note" lines={3} style={{ flex: 'none', marginTop: 8 }}>{about}</Text> : null}
        <Pair kind={short ? 'small' : 'sub'} className="v-offer-foot"><span>{cost}</span><span>{t('hold')}</span></Pair>
      </Hold>
    );
  }
  const step = () => {
    if (offer.my.why === 'sign_in') return void requireSession(() => undefined, 'coupon');
    if (waiting) return open(waiting.id);
    if (offer.my.why === 'tap') return router.select('guest.tap');
    onMore?.();
  };
  const acts = offer.my.why === 'sign_in' || Boolean(waiting) || offer.my.why === 'tap' || Boolean(onMore);
  return (
    <Block tone="flip" {...size} morph={morph} pad={short ? '14px 22px 16px' : '18px 22px 20px'} label={`${title}. ${cost}. ${why ?? ''}`} {...(acts && { onPress: step })}>
      <Word valign="middle" heading={2}>{title}</Word>
      {about && (!short || prices) ? <Text kind="note" lines={3} style={{ flex: 'none', marginTop: 8 }}>{about}</Text> : null}
      <Pair kind="small" className="v-offer-foot"><span>{cost}</span><span>{why}</span></Pair>
    </Block>
  );
}
