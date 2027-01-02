/** One reward as big as the phone: the thing, what it is, and one button. Taken, it becomes the coupon for the bar. */
import { useState } from 'react';
import { data, isApiError, requireSession, useCountdown, useMutation, useProblem, useQuery, useSession } from '../../api';
import type { Offer } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, feel, Nazwa, Offline, PodpisLokalu, pressOf, Problem, Rzecz, Screen, Wait } from '../../kit';
import { router } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { useWhom, useWindow, usePrices } from '../lokal/OfferBlock';
import { rememberClaim } from '../rezerwacja/known';
import { known } from './known';
import { copy } from './sklepCopy';
import './sklep.css';

export default function Nagroda({ params, entryKey, active }: ScreenProps<'guest.reward'>) {
  const t = useT(copy);
  const [first] = useState(() => known(params.offerId));
  const venue = useQuery('venues.get', { venueId: params.venueId }, { enabled: active });
  const offer = venue.data ? venue.data.offers.find(({ id }) => id === params.offerId) : first;
  const onClose = () => void router.back();
  useLight(entryKey, offer?.venue ?? null);
  if (!offer) return (
    <Screen onClose={onClose} ground="white">
      {venue.status === 'loading' ? <Wait blocks={[2, 1, 0.5]} /> : venue.status === 'error' ? (venue.error.code === 'offline' ? <Offline onAgain={venue.refetch} /> : <Problem title={t('failed')} onAgain={venue.refetch}>{t('again')}</Problem>)
        : <Empty icon="crown" title={t('offerGone')} next={{ name: t('toShop'), onPress: () => router.replace('guest.shop', {}) }}>{t('offerGoneText')}</Empty>}
    </Screen>
  );
  return <div className="sh-room" {...barwa(offer.venue)}><One offer={offer} onClose={onClose} /></div>;
}

function One({ offer, onClose }: { offer: Offer; onClose(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const facts = [
    useWhom(offer), usePrices(offer.reward), offer.reward.type === 'percent' ? w.legal.alcoholExcluded : null, f.pick(offer.terms) || null, useWindow(offer),
    offer.validTo ? t('until', { date: f.date(offer.validTo, 'long', { now: data.serverNow() }) }) : null, offer.left ? t('few', { count: offer.left }) : null,
  ].filter((fact): fact is string => Boolean(fact));
  const { venue } = offer;
  // A short phone gives its height to the words: the name, the place and the button stand on one screen.
  const size = Math.round(Math.max(130, Math.min(innerWidth * 0.66, innerHeight - 500)));
  return (
    <Screen ground="full" scroll onClose={onClose} footer={<Take offer={offer} />}>
      <div className="sh-big"><Rzecz picture={offer.photo ?? venue.cover} kind={venue.kind} size={size} /></div>
      <Nazwa as="h1" max={52} lines={3}>{f.pick(offer.title)}</Nazwa>
      <div className="sh-where">
        <button type="button" className="sh-venue" data-press="" data-morph={`venue-${venue.id}`} aria-label={`${t('venue')}: ${venue.name}`} onClick={(event) => { feel('rosnie'); router.push('guest.venue', { venueId: venue.id }, pressOf(event, event.currentTarget, `venue-${venue.id}`)); }}>
          <PodpisLokalu venue={venue} size={44} />
        </button>
        {offer.cost && offer.my.why === 'sign_in' ? <em>{f.points(offer.cost)}</em> : null}
      </div>
      {facts.length ? <ul className="sh-facts">{facts.map((fact) => <li key={fact}>{fact}</li>)}</ul> : null}
    </Screen>
  );
}

/** The one button: takes the reward, or does what stands between it and the person. */
function Take({ offer }: { offer: Offer }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const session = useSession();
  const own = Boolean(session?.me?.termsAccepted && !session.me.blocked);
  const claim = useMutation('coupons.claim', { reason: 'coupon' });
  const problem = useProblem(claim.error, data.serverNow());
  const balance = useQuery('points.get', {}, { enabled: own }).data?.balance;
  const open = useQuery('coupons.mine', { status: 'active' }, { enabled: own }).data?.items.find((one) => Date.parse(one.expiresAt) > data.serverNow());
  const left = useCountdown(open?.expiresAt ?? null);
  const { cost, my } = offer;
  const show = (claimId: string) => router.replace('guest.claim', { claimId });
  if (open && left > 0) {
    if (open.offerId === offer.id) return <Button onPress={() => show(open.id)}>{t('show', { time: f.countdown(left) })}</Button>;
    if (my.why === 'other_active') return <><p className="sh-why">{t('oneByOne')}</p><Button onPress={() => show(open.id)}>{t('openOther')}</Button></>;
  }
  if (my.why === 'sign_in') return <Button onPress={() => void requireSession(() => undefined, 'coupon')}>{t('joinTake')}</Button>;
  if (my.why === 'points') {
    return (
      <>
        <p className="sh-why"><b>{t('whole', { have: f.number(balance ?? 0), cost: f.points(cost) })}</b></p>
        <span className="sh-bar"><i style={{ transform: `scaleX(${Math.min(1, (balance ?? 0) / cost).toFixed(3)})` }} /></span>
        <Button onPress={(press) => router.push('guest.points', {}, press)}>{t('earn')}</Button>
      </>
    );
  }
  if (my.why === 'tap') return <Button icon="scan" onPress={() => router.select('guest.tap')}>{t('tap')}</Button>;
  if (my.why) return <><p className="sh-why"><b>{w.offerWhy[my.why]}</b></p><Button look="soft" onPress={(press) => router.push('guest.venue', { venueId: offer.venue.id }, press)}>{t('venue')}</Button></>;
  const take = async () => {
    const done = await claim.run({ offerId: offer.id });
    if (done.ok) {
      rememberClaim(done.value);
      feel('pekniecie');
      return show(done.value.id);
    }
    if (isApiError(done.error, 'conflict') && done.error.details.id) show(done.error.details.id);
  };
  return (
    <>
      {problem && !isApiError(claim.error, 'conflict') ? <p className="sh-why" role="alert"><b>{problem.title}.</b> {problem.body}</p> : null}
      <Button busy={claim.busy} onPress={() => void take()}>{cost ? t('take', { points: f.points(cost) }) : t('takeFree')}</Button>
    </>
  );
}
