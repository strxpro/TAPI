import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { data, useMutation, useProblem } from '../../api';
import type { Review, VenueDetail } from '../../api/contract';
import { TEXT } from '../../config/business';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Area, Button, feel, Icon, Line, say, Text, TextButton } from '../../kit';
import { useDrag } from '../../motion';
import { copy } from './copy';
import { StarLine } from './parts';

type Rating = Review['stars'];
const ALL: readonly Rating[] = [1, 2, 3, 4, 5];

/** Five squares with a star. They light up under a finger that slides across them; the last one it touched stays. */
export function Stars({ value, onChange }: { value: Rating | null; onChange(value: Rating): void }) {
  const t = useT(copy);
  const row = useRef<HTMLDivElement>(null);
  const now = useRef(value);
  now.current = value;
  const at = (x: number): Rating => {
    const box = row.current?.getBoundingClientRect();
    const part = box ? (x - box.x) / box.width : 0;
    return (Math.min(5, Math.max(1, Math.ceil(part * 5))) as Rating);
  };
  const pick = (star: Rating) => {
    if (star === now.current) return;
    feel('przeskok');
    now.current = star;
    onChange(star);
  };
  const drag = useDrag({ axis: 'x', slop: 4, onMove: ({ x }) => pick(at(x)), onEnd: () => feel('klocek') });
  const keys = (event: KeyboardEvent) => {
    const by = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (!by) return;
    event.preventDefault();
    pick(Math.min(5, Math.max(1, (value ?? 0) + by)) as Rating);
  };
  return (
    <div
      ref={row} className="v-stars" role="slider" tabIndex={0} aria-label={t('stars')} aria-valuemin={1} aria-valuemax={5} aria-valuenow={value ?? undefined}
      aria-valuetext={value ? t('starsOf', { stars: value }) : ''} onKeyDown={keys} onPointerDown={drag.onPointerDown}
      onClick={(event) => pick(at(event.clientX))}
    >
      {ALL.map((star) => (
        <span key={star} data-on={(value !== null && star <= value) || undefined}><Icon name="star" size={21} filled weight={1.2} /></span>
      ))}
    </div>
  );
}

/** Only for somebody who was here. The finger gives the stars, then a few words. */
export function WriteReview({ venue, whyNot = false }: { venue: VenueDetail; whyNot?: boolean }) {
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

  if (!canReview && !mine) return whyNot ? <p className="v-none">{t('onlyGuests')}</p> : null;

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
      <section className="v-own" data-mine="">
        <div className="v-own-head"><h3>{t('edit')}</h3><StarLine value={mine.stars} size={15} /></div>
        {mine.text ? <p className="v-review-text">{mine.text}</p> : null}
        <Button look="soft" size="small" icon="edit" label={t('changeMine')} onPress={() => setOpen(true)}>{t('change')}</Button>
      </section>
    );
  }
  return (
    <section className="v-own">
      <div className="v-own-head"><h3>{t(mine ? 'edit' : 'write')}</h3>{stars ? <b className="k-quick" key={stars}>{stars}/5</b> : null}</div>
      <Stars value={stars} onChange={(star) => { setStars(star); setOpen(true); }} />
      {open ? (
        <div className="v-own-more k-quick">
          <Area label={t('wordsHint')} value={text} onChange={setText} max={TEXT.review} rows={3} hint={short ? t('letters', { count: TEXT.reviewMin - length }) : w.legal.noPointsForReviews} error={problem ? (problem.fields.text ?? `${problem.title}. ${problem.body}`) : undefined} />
          <Button busy={save.busy} disabled={!stars || length < TEXT.reviewMin} onPress={() => void send()}>{t(length < TEXT.reviewMin ? 'fewWords' : 'publish')}</Button>
          {mine ? (
            asking ? (
              <div role="alert" className="v-own-more">
                <Text kind="small">{w.ask.removeReview.title} {w.ask.removeReview.body}</Text>
                <Line><Button look="quiet" onPress={() => setAsking(false)}>{w.buttons.keep}</Button><Button look="soft" busy={remove.busy} onPress={() => void drop()}>{w.buttons.remove}</Button></Line>
              </div>
            ) : (
              <div className="v-own-foot"><TextButton onPress={() => setOpen(false)}>{w.buttons.close}</TextButton><TextButton onPress={() => setAsking(true)}>{w.buttons.remove}</TextButton></div>
            )
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
