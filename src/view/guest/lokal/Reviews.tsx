import { useRef } from 'react';
import { useQuery } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Empty, PageHead, Screen, Text, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { knownVenue } from '../miasto/known';
import { copy } from './copy';
import { average, StarLine, Trouble } from './parts';
import { ReviewList } from './ReviewList';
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
  const frame = { onClose: () => void router.back(), scrollRef: box, left: venue.data?.name ?? knownVenue(venueId)?.name ?? ' ' };
  if (venue.status === 'error') return <Screen {...frame}><Trouble error={venue.error} onAgain={venue.refetch} /></Screen>;
  if (venue.status !== 'ready') return <Screen {...frame}><Wait blocks={[1.2, 1, 1, 1]} /></Screen>;
  const { rating } = venue.data;
  return (
    <Screen {...frame} scroll>
      <PageHead bar={false} title={t('reviews')} />
      {rating ? (
        <div className="v-score">
          <b aria-label={t('starsOf', { stars: average(f, rating.average) })}>{average(f, rating.average)}</b>
          <div><StarLine value={rating.average} size={20} /><Text kind="small">{t('reviewsCount', { count: rating.count })}</Text></div>
        </div>
      ) : <Empty title={t('noReviews')}>{w.empty.reviews.body}</Empty>}
      <WriteReview venue={venue.data} whyNot />
      {rating ? <ReviewList venue={venue.data} /> : null}
      <p className="v-small">{w.legal.reviewCheck} {w.legal.noPointsForReviews}</p>
    </Screen>
  );
}
