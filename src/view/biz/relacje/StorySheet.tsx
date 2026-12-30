/** A story that is out, or was: as the guest sees it, and the way to take it down. */
import { data, useMutation, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { feel, Hold, Photo, say, SheetHead, toneFor, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Refused, useBiz } from '../lokal/common';
import { copy } from './copy';
import './relacje.css';

export default function StorySheet({ params: { storyId }, close }: SheetProps<'biz-story'>) {
  const t = useT(copy);
  const f = useFormat();
  const { venueId, venue } = useBiz();
  const list = useQuery('biz.stories.list', { venueId }, { enabled: venueId !== '' });
  const remove = useMutation('biz.stories.remove');
  const story = list.data?.find(({ id }) => id === storyId);
  if (!story) return list.status === 'loading' ? <Wait height={420} blocks={[4, 1]} /> : <SheetHead title={t('gone')} />;
  const text = f.pick(story.text);
  const drop = async () => {
    const done = await remove.run({ venueId, storyId });
    if (!done.ok) return false;
    feel('klocek');
    close();
    say(t('removed'));
    return true;
  };
  const left = f.duration(Math.max(1, Math.round((Date.parse(story.expiresAt) - data.serverNow()) / 60_000)));
  return (
    <div className="b-hug">
      <SheetHead eyebrow={story.live ? t('left', { time: left }) : t('over')} title={t('story')} />
      <div className="r-look" data-big="" data-tone={toneFor(venueId)} data-photo={story.photo ? '' : undefined}>
        {story.photo ? <Photo photo={story.photo} alt={text} /> : null}
        <div className="r-look-words">
          <span className="r-look-place">{[venue?.name, venue?.district].filter(Boolean).join(' · ')}</span>
          {text ? <p>{text}</p> : null}
        </div>
      </div>
      <p className="b-hint b-mid">{t('views', { count: story.views })}</p>
      {remove.error ? <Refused error={remove.error} /> : null}
      {story.live ? <Hold tone="card" busy={remove.busy} label={t('remove')} onDone={drop}><b className="b-hold">{t('remove')}</b></Hold> : null}
    </div>
  );
}
