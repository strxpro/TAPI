import { useRef } from 'react';
import { useQuery } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { PageHead, Pinezki, Screen, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { knownVenue } from '../miasto/known';
import { copy } from './copy';
import { Named } from './Named';
import { average, Trouble } from './parts';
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
  const known = venue.data ?? knownVenue(venueId);
  useLight(entryKey, known);
  const frame = { ground: 'white' as const, onClose: () => void router.back(), scrollRef: box, left: <Named venue={known} /> };
  const body = () => {
    if (venue.status === 'error') return <Trouble error={venue.error} onAgain={venue.refetch} />;
    if (venue.status !== 'ready') return <Wait blocks={[1.2, 1, 1, 1]} />;
    const { rating } = venue.data;
    return (
      <>
        <PageHead bar={false} title={t('reviews')} />
        {rating ? (
          <p className="l-score"><b aria-label={t('starsOf', { stars: average(f, rating.average) })}>{average(f, rating.average)}</b><Pinezki value={rating.average} size={25} /><small>{t('reviewsCount', { count: rating.count })}</small></p>
        ) : <p className="l-none">{w.empty.reviews.body}</p>}
        <WriteReview venue={venue.data} />
        {rating ? <ReviewList venue={venue.data} /> : null}
        <p className="l-given">{w.legal.reviewCheck} {w.legal.noPointsForReviews}</p>
      </>
    );
  };
  return <div className="l-room" {...(known && barwa(known))}><Screen {...frame} scroll>{body()}</Screen></div>;
}
