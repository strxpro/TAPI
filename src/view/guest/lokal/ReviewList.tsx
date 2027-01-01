/** The reviews of a venue: sorted and filtered on the phone, from all of them. */
import { useEffect, useState } from 'react';
import { usePages } from '../../api';
import type { Review, VenueDetail } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Pasek, Pinezki, TextButton, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import { copy } from './copy';
import { Trouble } from './parts';

type Sort = 'newest' | 'best' | 'worst';
type Keep = 'anyStars' | 'only5' | 'from4' | 'from3';
const SORTS: readonly Sort[] = ['newest', 'best', 'worst'];
const KEEPS: readonly Keep[] = ['anyStars', 'only5', 'from4', 'from3'];
const LEAST: Record<Keep, number> = { anyStars: 1, only5: 5, from4: 4, from3: 3 };
const FEW = 3;

/** `few`: the newest three, on the page of the venue. Sorting them waits on the page with all of them. */
export function ReviewList({ venue, few = false }: { venue: VenueDetail; few?: boolean }) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  const list = usePages('reviews.list', { venueId: venue.id });
  const [sort, setSort] = useState<Sort>('newest');
  const [keep, setKeep] = useState<Keep>('anyStars');
  const chosen = sort !== 'newest' || keep !== 'anyStars';
  // The server gives the newest first. Any other order is true only when all of them are here.
  const { hasMore, loadingMore, moreError, loadMore } = list;
  const reading = chosen && hasMore && !moreError;
  useEffect(() => {
    if (reading && !loadingMore) void loadMore();
  }, [reading, loadingMore, loadMore]);

  if (list.status === 'error') return <Trouble error={list.error} onAgain={list.refetch} what="thing" />;
  if (list.status !== 'ready') return <Wait blocks={[0.8, 0.8]} />;
  const all = list.data.items;
  const shown = all.filter((one) => one.stars >= LEAST[keep]);
  if (sort !== 'newest') shown.sort((a, b) => (sort === 'best' ? b.stars - a.stars : a.stars - b.stars));
  const items = few ? shown.slice(0, FEW) : shown;
  return (
    <>
      {!few && all.length > 1 ? <Pasek label={t('sort')} value={sort} onChange={setSort} options={SORTS.map((id) => ({ id, name: t(id) }))} /> : null}
      {!few && all.length > 1 ? (
        <div className="l-diets" role="radiogroup" aria-label={t('byStars')}>
          {KEEPS.map((id) => <button key={id} type="button" role="radio" data-press="" aria-checked={keep === id} onClick={() => setKeep(id)}>{t(id)}</button>)}
        </div>
      ) : null}
      {reading ? <Wait blocks={[0.8, 0.8]} /> : <div className="l-reviews">{items.map((review) => <ReviewCard key={review.id} review={review} venue={venue.name} />)}</div>}
      {!reading && !items.length ? <p className="l-none">{t(all.length ? 'noneSuch' : 'noReviews')}</p> : null}
      {few ? (
        shown.length > items.length || hasMore ? <Button look="soft" arrow onPress={(press) => router.push('guest.reviews', { venueId: venue.id }, press)}>{t('allReviews')}</Button> : null
      ) : hasMore || moreError ? <Button look="soft" busy={loadingMore} onPress={() => void loadMore()}>{moreError ? w.buttons.retry : t('more')}</Button> : null}
    </>
  );
}

/** Somebody's words, who said them, when they were here, and what the venue answered. */
function ReviewCard({ review, venue }: { review: Review; venue: string }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  return (
    <article className="l-review">
      {review.text ? <p className="l-review-text">{review.text}</p> : null}
      <p className="l-review-who">
        <b>{review.mine ? t('you') : review.author}</b><Pinezki value={review.stars} size={15} label={t('starsOf', { stars: review.stars })} />
        {review.mine ? null : <TextButton onPress={() => sheets.open('report', { target: 'review', targetId: review.id })}>{w.buttons.report}</TextButton>}
      </p>
      <small>{w.legal.reviewVisit.replace('{date}', f.date(review.visitedOn))}, {t('writtenOn', { date: f.date(review.at) })}</small>
      {review.reply ? <div className="l-reply"><b>{t('replyOf', { name: venue })}</b><p>{review.reply.text}</p></div> : null}
    </article>
  );
}
