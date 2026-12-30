import { useRef } from 'react';
import { data, useCountdown, usePages } from '../../api';
import type { Claim } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, feel, Item, List, PageHead, Photo, Screen, SectionHead, Wait } from '../../kit';
import { pressOf } from '../../kit/press';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { SignedOut } from './SignedOut';
import { Trouble } from '../lokal/parts';
import { copy } from './copy';
import { COUPON } from '../../config/business';
import '../lokal/lokal.css';
import './rezerwacja.css';

export default function Coupons({ entryKey }: ScreenProps<'guest.coupons'>) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const list = usePages('coupons.mine');
  const frame = { onClose: () => void router.back(), scrollRef: box, left: ' ' };
  const head = <PageHead bar={false} title={t('coupons')} />;
  if (list.status === 'error') {
    return <Screen {...frame}>{head}{list.error.code === 'not_signed_in' ? <SignedOut reason="coupon" title={t('noCoupons')} /> : <Trouble error={list.error} onAgain={list.refetch} what="thing" />}</Screen>;
  }
  if (list.status === 'loading') return <Screen {...frame}>{head}<Wait rows={7} /></Screen>;
  const all = list.data.items;
  if (!all.length) return <Screen {...frame}>{head}<Empty title={t('noCoupons')} next={{ name: w.buttons.show, onPress: () => router.push('guest.points') }}>{w.empty.coupons.body}</Empty></Screen>;
  const live = all.filter((claim) => claim.status === 'active' && Date.parse(claim.expiresAt) > data.serverNow());
  const past = all.filter((claim) => !live.includes(claim));
  return (
    <Screen {...frame} scroll>
      {head}
      {live.map((claim) => <Live key={claim.id} claim={claim} onOver={list.refetch} />)}
      {live.length ? null : <Empty title={t('noCoupons')} next={{ name: w.buttons.show, onPress: () => router.push('guest.points') }}>{w.empty.coupons.body}</Empty>}
      {past.length ? <><SectionHead>{t('past')}</SectionHead><List>
        {past.map((claim) => (
          <Item key={claim.id} arrow={false} start={<Photo photo={claim.venue.cover} size={44} radius={12} shape="soft" />} sub={`${claim.venue.name}, ${f.day(claim.createdAt, { now: data.serverNow() })}`} end={w.claim[claim.status]} morph={`claim-${claim.id}`} onPress={(press) => router.push('guest.claim', { claimId: claim.id }, press)}>{f.pick(claim.title)}</Item>
        ))}
      </List></> : null}
      {list.hasMore || list.moreError ? <Button look="quiet" busy={list.loadingMore} onPress={() => void list.loadMore()}>{list.moreError ? w.buttons.retry : t('showMore')}</Button> : null}
    </Screen>
  );
}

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
      type="button" className="v-card v-coupon b-live k-rise" data-press="" data-morph={morph} aria-label={`${f.pick(claim.title)}, ${claim.venue.name}, ${f.countdown(left)}`}
      onPointerDown={() => feel('ugiecie')} onClick={(event) => router.push('guest.claim', { claimId: claim.id }, pressOf(event, event.currentTarget, morph))}
    >
      <span className="v-coupon-head">
        <span><span className="k-eyebrow" data-acc="">{claim.venue.name}</span><b>{f.pick(claim.title)}</b></span>
        <span className="v-clock" data-on=""><b>{f.countdown(left)}</b></span>
      </span>
      <span className="v-code"><span>{t('showStaff')}</span><b>{claim.code}</b><i><i style={{ transform: `scaleX(${Math.min(1, left / (COUPON.minutes * 60_000)).toFixed(3)})` }} /></i></span>
    </button>
  );
}
