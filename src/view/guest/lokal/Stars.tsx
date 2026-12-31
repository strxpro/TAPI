import { useEffect, useState } from 'react';
import { data, useMutation, useProblem } from '../../api';
import type { Review, VenueDetail } from '../../api/contract';
import { TEXT } from '../../config/business';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Area, Button, feel, Line, Ocena, Pinezki, say, Text, TextButton } from '../../kit';
import { router } from '../../shell/app';
import { copy } from './copy';

type Rating = Review['stars'];
const isRating = (value: number): value is Rating => value >= 1 && value <= 5;

/** Only for somebody who was here. The finger gives the rating, then a few words. */
export function WriteReview({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  const { canReview, review: mine } = venue.my;
  const [open, setOpen] = useState(false);
  const [stars, setStars] = useState<Rating | null>(mine?.stars ?? null);
  const [text, setText] = useState(mine?.text ?? '');
  const [asking, setAsking] = useState(false);
  const save = useMutation('reviews.save', { reason: 'review' });
  const remove = useMutation('reviews.remove');
  const problem = useProblem(save.error ?? remove.error, data.serverNow());
  useEffect(() => {
    if (open) return;
    setStars(mine?.stars ?? null);
    setText(mine?.text ?? '');
  }, [mine, open]);

  if (!canReview && !mine) return <p className="l-note"><span>{t('onlyGuests')}</span><TextButton onPress={() => router.select('guest.tap')}>{t('scan')}</TextButton></p>;

  const length = text.trim().length;
  const short = length > 0 && length < TEXT.reviewMin;
  const send = async () => {
    if (!stars || length < TEXT.reviewMin) return feel('opor');
    const done = await save.run({ venueId: venue.id, stars, text: text.trim() });
    if (done.ok) {
      feel('stempel');
      setOpen(false);
      say(w.done.reviewLive);
    } else if (done.error) feel('odmowa');
  };
  const drop = async () => {
    if (!mine) return;
    const done = await remove.run({ reviewId: mine.id });
    setAsking(false);
    if (done.ok) {
      feel('cofnij');
      setOpen(false);
      say(w.done.removed);
    }
  };

  if (mine && !open) {
    return (
      <div className="l-own" data-mine="">
        <h3>{t('edit')}</h3>
        <Pinezki value={mine.stars} size={26} label={t('starsOf', { stars: mine.stars })} />
        {mine.text ? <p className="l-review-text">{mine.text}</p> : null}
        <Button look="soft" icon="edit" label={t('changeMine')} onPress={() => setOpen(true)}>{t('change')}</Button>
      </div>
    );
  }
  return (
    <div className="l-own">
      {mine || !stars ? <h3>{t(mine ? 'edit' : 'write')}</h3> : null}
      <Ocena label={t('stars')} value={stars ?? 0} onChange={(value) => { if (isRating(value)) { setStars(value); setOpen(true); } }} />
      {open ? (
        <div className="l-own-more k-quick">
          <Area label={t('wordsHint')} value={text} onChange={setText} max={TEXT.review} rows={3} hint={short ? t('letters', { count: TEXT.reviewMin - length }) : w.legal.noPointsForReviews} error={problem ? (problem.fields.text ?? `${problem.title}. ${problem.body}`) : undefined} />
          <Button busy={save.busy} disabled={!stars || length < TEXT.reviewMin} onPress={() => void send()}>{t(length < TEXT.reviewMin ? 'fewWords' : 'publish')}</Button>
          {mine ? (
            asking ? (
              <div role="alert" className="l-own-more">
                <Text kind="small">{w.ask.removeReview.title} {w.ask.removeReview.body}</Text>
                <Line><Button look="line" onPress={() => setAsking(false)}>{w.buttons.keep}</Button><Button look="soft" busy={remove.busy} onPress={() => void drop()}>{w.buttons.remove}</Button></Line>
              </div>
            ) : (
              <div className="l-own-foot"><TextButton onPress={() => setOpen(false)}>{w.buttons.close}</TextButton><TextButton onPress={() => setAsking(true)}>{w.buttons.remove}</TextButton></div>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
