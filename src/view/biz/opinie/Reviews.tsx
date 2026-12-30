/** One number and people's own words. A reply is written right under them. */
import { useRef, useState } from 'react';
import { useMutation, usePages, useQuery } from '../../api';
import type { Review } from '../../api/contract';
import { TEXT } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Area, Button, Choice, Empty, feel, Pair, say, Screen, Text, TextButton, Wait, Word } from '../../kit';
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

  if (error) return <Screen left={t('title')} onClose={back}><Trouble error={error} onAgain={again} /></Screen>;
  if (all.status === 'loading' && !rating) return <Screen left={t('title')} onClose={back}><Wait blocks={[1.6, 1, 1]} /></Screen>;
  if (all.status === 'error') return <Screen left={t('title')} onClose={back}><Trouble error={all.error} onAgain={() => void all.refetch()} /></Screen>;
  const items = all.data?.items ?? [];
  if (all.status === 'ready' && show === 'all' && !items.length && !rating) {
    return <Screen left={t('title')} onClose={back}><Empty title={w.empty.bizReviews.title}>{w.empty.bizReviews.body}</Empty></Screen>;
  }

  return (
    <Screen scroll scrollRef={box} left={rating ? t('reviews', { count: rating.count }) : t('title')} onClose={back}>
      {rating ? (
        <div className="b-average" role="img" aria-label={t('average', { average: f.number(rating.average) })}>
          <Word height={178} valign="middle" lines={1}>{f.number(rating.average)}</Word>
        </div>
      ) : null}
      <Choice label={t('title')} height={62} value={show} onChange={setShow} options={[{ id: 'all', name: t('all') }, { id: 'waiting', name: t('waiting') }]} />
      {all.status === 'loading' ? <Wait rows={4} height={360} /> : null}
      {all.status === 'ready' && !items.length ? <Empty height={260} title={show === 'waiting' ? t('allDone') : w.empty.bizReviews.title}>{show === 'waiting' ? t('allDoneText') : w.empty.bizReviews.body}</Empty> : null}
      {items.map((review) => (
        <One key={review.id} entryKey={entryKey} review={review} venueId={venueId} owner={owner} open={writing === review.id} onOpen={(open) => setWriting(open ? review.id : null)} />
      ))}
      {all.moreError ? <Text kind="small" align="middle">{w.errors.offline.title}</Text> : null}
      {all.hasMore ? <Button tone="block" busy={all.loadingMore} onPress={() => void all.loadMore()}>{t('more')}</Button> : null}
      <Text kind="note" align="middle" style={{ padding: '10px 24px 4px' }}>{w.legal.noPointsForReviews}</Text>
    </Screen>
  );
}

function One({ review, venueId, owner, open, onOpen, entryKey }: { review: Review; venueId: string; owner: boolean; open: boolean; onOpen(open: boolean): void; entryKey: string }) {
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
    <article className="b-review b-own-in" data-tone="card" data-stars={review.stars}>
      <div className="b-review-top">
        <span className="b-review-stars" role="img" aria-label={t('stars', { stars: review.stars })}>{review.stars}</span>
        <Pair kind="small"><span>{review.author}</span><span>{f.date(review.visitedOn, 'short')}</span></Pair>
      </div>
      {review.text ? <Text kind="quote">{review.text}</Text> : null}
      {review.reply && !open ? (
        <div><div className="b-review-reply" data-tone="tint">
          <Text kind="note">{t('yours')}</Text>
          <Text kind="small">{review.reply.text}</Text>
        </div></div>
      ) : null}
      {open ? (
        <>
          <Area label={t('placeholder')} tone="tint" rows={3} max={TEXT.reply} value={text} onChange={setText} autoFocus />
          {reply.error ? <Refused error={reply.error} /> : null}
          <Button busy={reply.busy} disabled={!text.trim() || text.trim() === review.reply?.text} onPress={() => void send(text.trim())}>{w.buttons.reply}</Button>
          <div className="b-review-row">
            <TextButton onPress={() => { onOpen(false); setText(review.reply?.text ?? ''); }}>{t('cancel')}</TextButton>
            {review.reply ? <TextButton onPress={() => void send(null)}>{t('remove')}</TextButton> : null}
          </div>
        </>
      ) : (
        <>
          {owner && !review.reply ? <Button tone="yes" onPress={() => onOpen(true)}>{w.buttons.reply}</Button> : null}
          <div className="b-review-row k-text k-small">
            {owner && review.reply ? <TextButton onPress={() => onOpen(true)}><u>{t('change')}</u></TextButton> : <span />}
            <TextButton onPress={() => sheets.open('report', { target: 'review', targetId: review.id })}><u>{t('report')}</u></TextButton>
          </div>
        </>
      )}
    </article>
  );
}
