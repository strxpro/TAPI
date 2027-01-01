import { useRef } from 'react';
import { data, useCountdown, usePages } from '../../api';
import type { Claim } from '../../api/contract';
import { COUPON } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, feel, PageHead, PodpisLokalu, Rzecz, Screen, Wait, Wiersz } from '../../kit';
import { pressOf } from '../../kit/press';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { capital, Trouble } from '../lokal/parts';
import { SignedOut } from './SignedOut';
import { copy } from './copy';
import '../lokal/lokal.css';
import './rezerwacja.css';

export default function Coupons({ entryKey }: ScreenProps<'guest.coupons'>) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const list = usePages('coupons.mine');
  const frame = { onClose: () => void router.back(), scrollRef: box, ground: 'white' as const, left: ' ' };
  const head = <PageHead bar={false} title={t('coupons')} />;
  if (list.status === 'error') {
    return <Screen {...frame}>{head}{list.error.code === 'not_signed_in' ? <SignedOut reason="coupon" title={t('noCoupons')} /> : <Trouble error={list.error} onAgain={list.refetch} what="thing" />}</Screen>;
  }
  if (list.status === 'loading') return <Screen {...frame}>{head}<Wait rows={7} /></Screen>;
  const none = <Empty icon="ticket" title={t('noCoupons')} next={{ name: t('seeRewards'), onPress: () => router.push('guest.points') }}>{w.empty.coupons.body}</Empty>;
  const all = list.data.items;
  if (!all.length) return <Screen {...frame}>{head}{none}</Screen>;
  const live = all.filter((claim) => claim.status === 'active' && Date.parse(claim.expiresAt) > data.serverNow());
  const past = all.filter((claim) => !live.includes(claim));
  return (
    <Screen {...frame} scroll>
      {head}
      {live.length ? live.map((claim) => <Live key={claim.id} claim={claim} onOver={list.refetch} />) : none}
      {past.length ? (
        <section className="l-part">
          <h2>{t('past')}</h2>
          <div className="l-rows">
            {past.map((claim) => (
              <Wiersz key={claim.id} hue={claim.venue} kind={claim.venue.kind} picture={claim.venue.cover} arrow={false} dim={claim.status !== 'used'} morph={`claim-${claim.id}`}
                sub={`${claim.venue.name}, ${f.day(claim.createdAt, { now: data.serverNow() })}, ${w.claim[claim.status].toLowerCase()}`} onPress={(press) => router.push('guest.claim', { claimId: claim.id }, press)}>{capital(f.pick(claim.title))}</Wiersz>
            ))}
          </div>
        </section>
      ) : null}
      {list.hasMore || list.moreError ? <Button look="soft" busy={list.loadingMore} onPress={() => void list.loadMore()}>{list.moreError ? w.buttons.retry : t('showMore')}</Button> : null}
    </Screen>
  );
}

/** A coupon that can be shown now: the same ticket as on the page of the venue, with its code on it. */
function Live({ claim, onOver }: { claim: Claim; onOver(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const left = useCountdown(claim.expiresAt);
  const told = useRef(false);
  if (left === 0 && !told.current) {
    told.current = true;
    queueMicrotask(onOver);
  }
  const morph = `claim-${claim.id}`;
  return (
    <button
      type="button" className="b-live" {...barwa(claim.venue)} data-press="" data-morph={morph} aria-label={`${f.pick(claim.title)}, ${claim.venue.name}, ${f.countdown(left)}`}
      onPointerDown={() => feel('ugiecie')} onClick={(event) => router.push('guest.claim', { claimId: claim.id }, pressOf(event, event.currentTarget, morph))}
    >
      <span className="b-live-head"><PodpisLokalu venue={claim.venue} size={40} /><b className="b-live-clock">{f.countdown(left)}</b></span>
      <span className="b-live-what"><b>{f.pick(claim.title)}</b><Rzecz picture={claim.venue.cover} kind={claim.venue.kind} hue={claim.venue} size={92} /></span>
      <span className="b-live-code"><small>{t('showStaff')}</small><b>{claim.code}</b><i><i style={{ transform: `scaleX(${Math.min(1, left / (COUPON.minutes * 60_000)).toFixed(3)})` }} /></i></span>
    </button>
  );
}
