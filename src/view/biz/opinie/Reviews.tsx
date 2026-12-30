/** One number and people's own words. A reply is written right under them. */
import { useRef, useState, type CSSProperties } from 'react';
import { useMutation, usePages, useQuery } from '../../api';
import type { Review } from '../../api/contract';
import { TEXT } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Area, Button, Empty, feel, Icon, Line, PageHead, Person, say, Screen, Segments, Text, TextButton, Wait, Word } from '../../kit';
import { router, sheets, useBlock, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Refused, Trouble, useBiz, useWords } from '../lokal/common';
import { copy } from './copy';
import './opinie.css';

export default function Reviews({ entryKey }: ScreenProps<'biz.reviews'>) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const { venueId, owner, error, again } = useBiz();
  const [show, setShow] = useState<'all' | 'waiting'>('all');
  const [writing, setWriting] = useState<string | null>(null);
  const page = useQuery('venues.get', { venueId }, { enabled: venueId !== '' });
  const all = usePages('biz.reviews.list', { venueId, ...(show === 'waiting' && { unanswered: true }) }, { enabled: venueId !== '' });
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const back = () => router.back();
  const rating = page.data?.rating ?? null;

  if (error) return <Screen onClose={back}><PageHead bar={false} title={t('title')} /><Trouble error={error} onAgain={again} /></Screen>;
  if (all.status === 'loading' && !rating) return <Screen onClose={back}><PageHead bar={false} title={t('title')} /><Wait blocks={[1.6, 1, 1]} /></Screen>;
  if (all.status === 'error') return <Screen onClose={back}><PageHead bar={false} title={t('title')} /><Trouble error={all.error} onAgain={() => void all.refetch()} /></Screen>;
  const items = all.data?.items ?? [];
  if (all.status === 'ready' && show === 'all' && !items.length && !rating) {
    return <Screen onClose={back}><PageHead bar={false} title={t('title')} /><Empty title={w.empty.bizReviews.title}>{w.empty.bizReviews.body}</Empty></Screen>;
  }

  return (
    <Screen scroll scrollRef={box} onClose={back}>
      <PageHead bar={false} title={t('title')} />
      {rating ? (
        <div className="b-average k-rise" role="img" aria-label={`${t('average', { average: f.number(rating.average) })}, ${t('reviews', { count: rating.count })}`}>
          <Word lines={1}>{f.number(rating.average)}</Word>
          <span><Stars value={rating.average} size={17} />{t('reviews', { count: rating.count })}</span>
        </div>
      ) : null}
      <Segments label={t('title')} value={show} onChange={setShow} options={[{ id: 'all', name: t('all') }, { id: 'waiting', name: t('waiting') }]} />
      {all.status === 'loading' ? <Wait rows={4} height={360} /> : null}
      {all.status === 'ready' && !items.length ? <Empty title={show === 'waiting' ? t('allDone') : w.empty.bizReviews.title}>{show === 'waiting' ? t('allDoneText') : w.empty.bizReviews.body}</Empty> : null}
      {items.map((review, i) => (
        <One key={review.id} turn={Math.min(i, 5) + 1} entryKey={entryKey} review={review} venueId={venueId} owner={owner} open={writing === review.id} onOpen={(open) => setWriting(open ? review.id : null)} />
      ))}
      {all.moreError ? <Text kind="small" align="middle">{w.errors.offline.title}</Text> : null}
      {all.hasMore ? <Button look="quiet" busy={all.loadingMore} onPress={() => void all.loadMore()}>{t('more')}</Button> : null}
      <Text kind="note" align="middle" style={{ padding: '10px 24px 4px' }}>{w.legal.noPointsForReviews}</Text>
    </Screen>
  );
}

/** Five stars, as many of them full as were given. */
const Stars = ({ value, size }: { value: number; size: number }) => (
  <i className="b-stars" aria-hidden="true">{[1, 2, 3, 4, 5].map((at) => <Icon key={at} name="star" size={size} filled {...(at > Math.round(value) && { className: 'b-star-off' })} />)}</i>
);

function One({ turn, review, venueId, owner, open, onOpen, entryKey }: { turn: number; review: Review; venueId: string; owner: boolean; open: boolean; onOpen(open: boolean): void; entryKey: string }) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const [text, setText] = useState(review.reply?.text ?? '');
  const reply = useMutation('biz.reviews.reply');
  const dirty = open && text.trim() !== (review.reply?.text ?? '') && text.trim() !== '';
  // Half a reply is not lost by a slip of the thumb: the first "back" only stops.
  const warned = useRef(false);
  useBlock(entryKey, dirty, () => {
    if (warned.current) return false;
    warned.current = true;
    feel('opor');
    setTimeout(() => (warned.current = false), 2500);
    return true;
  });
  const send = async (value: string | null) => {
    const before = review.reply?.text ?? null;
    const done = await reply.run({ venueId, reviewId: review.id, text: value });
    if (!done.ok) return;
    feel(value === null ? 'dotyk' : 'zgoda');
    onOpen(false);
    if (value !== null) return say(t('sent'));
    setText('');
    say(t('removed'), before ? { undo: () => void reply.run({ venueId, reviewId: review.id, text: before }).then((again) => again.ok && setText(before)) } : {});
  };
  return (
    <article className="b-review k-rise" data-stars={review.stars} style={{ '--turn': turn } as CSSProperties}>
      <header>
        <Person name={review.author} id={review.id} size={36} silent />
        <span><b>{review.author}</b><small>{f.date(review.visitedOn, 'short')}</small></span>
        <span role="img" aria-label={t('stars', { stars: review.stars })}><Stars value={review.stars} size={14} /></span>
      </header>
      {review.text ? <p>{review.text}</p> : null}
      {review.reply && !open ? (
        <div className="b-review-reply k-quick"><b>{t('yours')}</b><p>{review.reply.text}</p></div>
      ) : null}
      {open ? (
        <div className="b-review-write k-quick">
          <Area label={t('placeholder')} rows={3} max={TEXT.reply} value={text} onChange={setText} autoFocus />
          {reply.error ? <Refused error={reply.error} /> : null}
          <Line>
            <Button look="quiet" size="small" onPress={() => { onOpen(false); setText(review.reply?.text ?? ''); }}>{t('cancel')}</Button>
            <Button size="small" busy={reply.busy} disabled={!text.trim() || text.trim() === review.reply?.text} onPress={() => void send(text.trim())}>{w.buttons.reply}</Button>
          </Line>
          {review.reply ? <TextButton onPress={() => void send(null)}>{t('remove')}</TextButton> : null}
        </div>
      ) : (
        <footer>
          {owner ? <button type="button" className="b-review-answer" data-press="" onClick={() => { feel('ugiecie'); onOpen(true); }}><Icon name={review.reply ? 'edit' : 'undo'} size={15} weight={2} />{review.reply ? t('change') : w.buttons.reply}</button> : <span />}
          <button type="button" className="b-review-report" data-press="" onClick={() => { feel('ugiecie'); sheets.open('report', { target: 'review', targetId: review.id }); }}>{t('report')}</button>
        </footer>
      )}
    </article>
  );
}
