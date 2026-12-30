/** The reviews of a venue: sorted and filtered on the phone, from all of them. */
import { useEffect, useState } from 'react';
import { data, usePages } from '../../api';
import type { Review, VenueDetail } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Chips, Eyebrow, feel, Icon, SectionHead, TextButton, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import { copy } from './copy';
import { average, StarLine, Trouble } from './parts';

type Sort = 'newest' | 'best' | 'worst';
type Keep = 'anyStars' | 'only5' | 'from4' | 'from3';
const SORTS: readonly Sort[] = ['newest', 'best', 'worst'];
const KEEPS: readonly Keep[] = ['anyStars', 'only5', 'from4', 'from3'];
const LEAST: Record<Keep, number> = { anyStars: 1, only5: 5, from4: 4, from3: 3 };
const FEW = 3;

/** `few`: the first three, on the page of the venue. */
export function ReviewList({ venue, few = false }: { venue: VenueDetail; few?: boolean }) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  const list = usePages('reviews.list', { venueId: venue.id });
  const [open, setOpen] = useState(false);
  const [sort, setSort] = useState<Sort>('newest');
  const [keep, setKeep] = useState<Keep>('anyStars');
  const chosen = sort !== 'newest' || keep !== 'anyStars';
  // The server gives the newest first. Any other order is true only when all of them are here.
  const { hasMore, loadingMore, moreError, loadMore } = list;
  const reading = chosen && hasMore && !moreError;
  useEffect(() => {
    if (reading && !loadingMore) void loadMore();
  }, [reading, loadingMore, loadMore]);

  const f = useFormat();
  const total = venue.rating;
  const pill = (
    <button type="button" className="v-filter" data-press="" data-on={chosen || undefined} aria-expanded={open} onClick={() => { feel('dotyk'); setOpen(!open); }}>{t('filter')}<Icon name="down" size={13} weight={2.2} /></button>
  );
  const head = few || (list.data?.items.length ?? 0) > 1 ? (
    <SectionHead sub={few && total ? `${t('reviewsCount', { count: total.count })} · ${t('average', { average: average(f, total.average) })}` : undefined} aside={(list.data?.items.length ?? 0) > 1 ? pill : undefined}>{few ? t('reviews') : t('allReviews')}</SectionHead>
  ) : null;

  if (list.status === 'error') return <>{head}<Trouble error={list.error} onAgain={list.refetch} what="thing" /></>;
  if (list.status !== 'ready') return <>{head}<Wait blocks={[1, 1]} /></>;
  const all = list.data.items;
  const shown = all.filter((one) => one.stars >= LEAST[keep]);
  if (sort !== 'newest') shown.sort((a, b) => (sort === 'best' ? b.stars - a.stars : a.stars - b.stars));
  const items = few ? shown.slice(0, FEW) : shown;
  return (
    <>
      {head}
      {open ? (
        <div className="v-card v-filter-in k-quick">
          <Eyebrow>{t('sort')}</Eyebrow>
          <Chips label={t('sort')} value={[sort]} onChange={(next) => setSort(next.at(-1) ?? 'newest')} options={SORTS.map((id) => ({ id, name: t(id) }))} />
          <Eyebrow>{t('byStars')}</Eyebrow>
          <Chips label={t('byStars')} value={[keep]} onChange={(next) => setKeep(next.at(-1) ?? 'anyStars')} options={KEEPS.map((id) => ({ id, name: t(id) }))} />
        </div>
      ) : null}
      {reading ? <Wait blocks={[1, 1]} /> : items.map((review) => <ReviewCard key={review.id} review={review} venue={venue.name} />)}
      {!reading && !items.length ? <p className="v-none">{t(all.length ? 'noneSuch' : 'noReviews')}</p> : null}
      {few ? (
        shown.length > items.length || hasMore ? <Button look="quiet" arrow onPress={(press) => router.push('guest.reviews', { venueId: venue.id }, press)}>{t('allReviews')}</Button> : null
      ) : hasMore || moreError ? <Button look="quiet" busy={loadingMore} onPress={() => void loadMore()}>{moreError ? w.buttons.retry : t('more')}</Button> : null}
    </>
  );
}

/** Somebody's words: who, how many stars, when they were here. */
function ReviewCard({ review, venue }: { review: Review; venue: string }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  return (
    <article className="v-card v-review">
      <header>
        <span className="v-face" aria-hidden="true">{review.author.charAt(0)}</span>
        <p><b>{review.author}</b>{review.mine ? <span className="k-tag">{t('you')}</span> : null}<span className="v-ago">{f.relative(review.at, { now: data.serverNow() })}</span></p>
        <span className="v-review-stars" role="img" aria-label={t('starsOf', { stars: review.stars })}><StarLine value={review.stars} size={13} /></span>
      </header>
      {review.text ? <p className="v-review-text">{review.text}</p> : null}
      {review.reply ? <div className="v-reply"><b>{t('replyOf', { name: venue })}</b><p>{review.reply.text}</p></div> : null}
      <footer>
        <span>{w.legal.reviewVisit.replace('{date}', f.date(review.visitedOn))}</span>
        {review.mine ? null : <TextButton onPress={() => sheets.open('report', { target: 'review', targetId: review.id })}>{w.buttons.report}</TextButton>}
      </footer>
    </article>
  );
}
