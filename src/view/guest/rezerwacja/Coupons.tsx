import { useRef } from 'react';
import { data, useCountdown, usePages } from '../../api';
import type { Claim } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Empty, Item, List, Photo, Screen, Text, toneFor, Wait, Word } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { SignedOut } from './SignedOut';
import { Trouble } from '../lokal/parts';
import { copy } from './copy';

export default function Coupons({ entryKey }: ScreenProps<'guest.coupons'>) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const list = usePages('coupons.mine');
  const frame = { onClose: () => void router.back(), scrollRef: box, left: t('coupons') };
  if (list.status === 'error') {
    return <Screen {...frame}>{list.error.code === 'not_signed_in' ? <SignedOut reason="coupon" title={t('noCoupons')} /> : <Trouble error={list.error} onAgain={list.refetch} what="thing" />}</Screen>;
  }
  if (list.status === 'loading') return <Screen {...frame}><Wait rows={7} /></Screen>;
  const all = list.data.items;
  if (!all.length) return <Screen {...frame}><Empty title={t('noCoupons')} next={{ name: w.buttons.show, onPress: () => router.push('guest.points') }}>{w.empty.coupons.body}</Empty></Screen>;
  const live = all.filter((claim) => claim.status === 'active' && Date.parse(claim.expiresAt) > data.serverNow());
  const past = all.filter((claim) => !live.includes(claim));
  return (
    <Screen {...frame} scroll>
      {live.map((claim) => <Live key={claim.id} claim={claim} onOver={list.refetch} />)}
      {live.length ? null : <Empty height={300} title={t('noCoupons')} next={{ name: w.buttons.show, onPress: () => router.push('guest.points') }}>{w.empty.coupons.body}</Empty>}
      <List title={t('past')}>
        {past.map((claim) => (
          <Item key={claim.id} start={<Photo photo={claim.venue.cover} size={44} shape="round" />} sub={`${claim.venue.name}, ${f.day(claim.createdAt, { now: data.serverNow() })}`} end={w.claim[claim.status]} morph={`claim-${claim.id}`} onPress={(press) => router.push('guest.claim', { claimId: claim.id }, press)}>{f.pick(claim.title)}</Item>
        ))}
      </List>
      {list.hasMore || list.moreError ? <Button tone="block" busy={list.loadingMore} onPress={() => void list.loadMore()}>{list.moreError ? w.buttons.retry : t('showMore')}</Button> : null}
    </Screen>
  );
}

function Live({ claim, onOver }: { claim: Claim; onOver(): void }) {
  const f = useFormat();
  const left = useCountdown(claim.expiresAt);
  const told = useRef(false);
  if (left === 0 && !told.current) {
    told.current = true;
    queueMicrotask(onOver);
  }
  return (
    <Block tone={toneFor(claim.venue.id)} height={340} morph={`claim-${claim.id}`} label={`${f.pick(claim.title)}, ${claim.venue.name}, ${f.countdown(left)}`} onPress={(press) => router.push('guest.claim', { claimId: claim.id }, press)}>
      <Text>{claim.venue.name}</Text>
      <Word valign="middle" heading={1}>{f.countdown(left)}</Word>
      <Text kind="row">{f.pick(claim.title)}</Text>
    </Block>
  );
}
