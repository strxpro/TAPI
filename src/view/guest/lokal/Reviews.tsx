import { useRef } from 'react';
import { usePages, useQuery } from '../../api';
import type { Review } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Empty, Screen, Text, TextButton, toneFor, Wait, Word } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { knownVenue } from '../miasto/known';
import { copy } from './copy';
import { Trouble } from './parts';
import { WriteReview } from './Stars';
import './lokal.css';

export default function Reviews({ params, entryKey }: ScreenProps<'guest.reviews'>) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const { venueId } = params;
  const venue = useQuery('venues.get', { venueId });
  const list = usePages('reviews.list', { venueId });
  const rating = venue.data?.rating ?? null;
  const frame = { tone: toneFor(venueId), onClose: () => void router.back(), scrollRef: box, left: venue.data?.name ?? knownVenue(venueId)?.name ?? ' ' };
  const failed = list.status === 'error' ? list : venue.status === 'error' ? venue : null;
  if (failed) return <Screen {...frame}><Trouble error={failed.error} onAgain={failed.refetch} tone="tint" /></Screen>;
  if (list.status !== 'ready' || venue.status !== 'ready') return <Screen {...frame}><Wait blocks={[1.2, 1, 1, 1]} tone="tint" /></Screen>;
  const items = list.data.items;
  return (
    <Screen {...frame} scroll>
      {rating ? (
        <>
          <Word heading={1} height={188} style={{ margin: '0 14px' }} label={t('starsOf', { stars: f.number(rating.average) })}>{f.number(rating.average)}</Word>
          <Text style={{ margin: '8px 18px 12px' }}>{t('reviewsCount', { count: rating.count })}</Text>
        </>
      ) : <Empty height={300} tone="tint" title={t('noReviews')}>{w.empty.reviews.body}</Empty>}
      <WriteReview venue={venue.data} whyNot />
      {items.map((review) => <One key={review.id} review={review} venue={venue.data.name} />)}
      {list.hasMore || list.moreError ? <Button tone="tint" busy={list.loadingMore} onPress={() => void list.loadMore()}>{list.moreError ? w.buttons.retry : t('more')}</Button> : null}
      <div className="v-quiet"><Text read>{w.legal.reviewCheck} {w.legal.noPointsForReviews}</Text></div>
    </Screen>
  );
}

/** Somebody else's voice: light letters, the stars as one number, the day of the visit. */
function One({ review, venue }: { review: Review; venue: string }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  return (
    <Block tone="tint" grow={0} pad="18px 20px 12px" role="article">
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: review.text ? 14 : 4 }}>
        <Word height={64} grow={0} style={{ width: 52, flex: 'none' }} label={t('starsOf', { stars: review.stars })} align="middle" valign="middle">{review.stars}</Word>
        <div>
          <Text kind="body">{review.author}</Text>
          <Text kind="note">{w.legal.reviewVisit.replace('{date}', f.date(review.visitedOn))}</Text>
        </div>
      </div>
      {review.text ? <Text kind="quote">{review.text}</Text> : null}
      {review.reply ? (
        <Block tone="deep" grow={0} radius={26} pad="14px 18px 16px" style={{ marginTop: 16 }}>
          <Text kind="note">{t('replyOf', { name: venue })}</Text>
          <Text kind="small" style={{ marginTop: 6 }}>{review.reply.text}</Text>
        </Block>
      ) : null}
      {review.mine ? <div style={{ height: 8 }} /> : <div className="k-text k-note" style={{ alignSelf: 'flex-end' }}><TextButton onPress={() => sheets.open('report', { target: 'review', targetId: review.id })}>{w.buttons.report}</TextButton></div>}
    </Block>
  );
}
