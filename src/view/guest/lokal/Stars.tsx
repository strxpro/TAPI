import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { data, useMutation, useProblem } from '../../api';
import type { Review, VenueDetail } from '../../api/contract';
import { TEXT } from '../../config/business';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Area, Block, Button, feel, Line, say, Text, TextButton, Word, type BlockHandle } from '../../kit';
import { SPRINGS, useDrag } from '../../motion';
import { copy } from './copy';

type Rating = Review['stars'];
const ALL: readonly Rating[] = [1, 2, 3, 4, 5];

/** Five blocks. They swell under a finger that slides across them; the last one it touched stays. */
export function Stars({ value, onChange, height = 92 }: { value: Rating | null; onChange(value: Rating): void; height?: number }) {
  const t = useT(copy);
  const row = useRef<HTMLDivElement>(null);
  const blocks = useRef<(BlockHandle | null)[]>([]);
  const now = useRef(value);
  now.current = value;
  const at = (x: number): Rating => {
    const box = row.current?.getBoundingClientRect();
    const part = box ? (x - box.x) / box.width : 0;
    return (Math.min(5, Math.max(1, Math.ceil(part * 5))) as Rating);
  };
  const swell = (star: Rating | null) => blocks.current.forEach((block, i) => block?.scale(star === i + 1 ? 1.55 : 1, star === null ? SPRINGS.release : SPRINGS.press));
  const pick = (star: Rating) => {
    if (star === now.current) return;
    feel('przeskok');
    now.current = star;
    onChange(star);
  };
  const drag = useDrag({
    axis: 'x',
    slop: 4,
    onMove: ({ x }) => {
      const star = at(x);
      if (star !== now.current) swell(star);
      pick(star);
    },
    onEnd: () => {
      swell(null);
      feel('klocek');
    },
  });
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
      onClick={(event) => {
        const star = at(event.clientX);
        swell(star);
        setTimeout(() => swell(null), 130);
        pick(star);
      }}
    >
      <Line height={height}>
        {ALL.map((star) => (
          <Block key={star} ref={(handle) => { blocks.current[star - 1] = handle; }} tone={value !== null && star <= value ? 'flip' : 'deep'} pad="14px 8px" radius={30}>
            <Word align="middle" valign="middle" max={110}>{star}</Word>
          </Block>
        ))}
      </Line>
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

  if (!canReview && !mine) return whyNot ? <div className="v-quiet"><Text kind="small">{t('onlyGuests')}</Text></div> : null;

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
    return <Block tone="tint" height={76} pad="14px 18px" onPress={() => setOpen(true)}><Word align="middle" valign="middle">{t('change')}</Word></Block>;
  }
  return (
    <Block tone="tint" grow={0} pad={18}>
      <Word heading={2} height={64} style={{ marginBottom: 14 }}>{t('howWasIt')}</Word>
      <Stars value={stars} onChange={(star) => { setStars(star); setOpen(true); }} />
      {open ? (
        <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
          <Area tone="deep" label={t('yourWords')} value={text} onChange={setText} max={TEXT.review} rows={3} hint={short ? t('letters', { count: TEXT.reviewMin - length }) : w.legal.noPointsForReviews} error={problem ? (problem.fields.text ?? `${problem.title}. ${problem.body}`) : undefined} />
          <Button tone="flip" busy={save.busy} disabled={!stars || length < TEXT.reviewMin} onPress={() => void send()}>{t('publish')}</Button>
          {mine ? (
            asking ? (
              <div role="alert" style={{ display: 'grid', gap: 8, paddingTop: 8 }}>
                <Text kind="small">{w.ask.removeReview.title} {w.ask.removeReview.body}</Text>
                <Line height={60}><Button grow={1} tone="deep" onPress={() => setAsking(false)}>{w.buttons.keep}</Button><Button grow={1} tone="deep" busy={remove.busy} onPress={() => void drop()}>{w.buttons.remove}</Button></Line>
              </div>
            ) : (
              <div className="k-pair k-text k-small" style={{ padding: '0 8px' }}><TextButton onPress={() => setOpen(false)}>{w.buttons.close}</TextButton><TextButton onPress={() => setAsking(true)}>{w.buttons.remove}</TextButton></div>
            )
          ) : null}
        </div>
      ) : null}
    </Block>
  );
}
