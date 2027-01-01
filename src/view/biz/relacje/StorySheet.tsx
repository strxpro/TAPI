/** A story that is out, or was: as the guest sees it, the way to Instagram as a picture, and the way to take it down. */
import { useState } from 'react';
import { data, useMutation, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { shareImage } from '../../feel/bridge';
import { Button, feel, Hold, Photo, say, SheetHead, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { goalOf, StoryLook } from '../../guest/relacje/Look';
import { Refused, useBiz } from '../lokal/common';
import { storyImage } from '../silnik/story';
import { copy } from './copy';
import { FilmAgain } from './FilmAgain';
import { justOut } from './media';
import './relacje.css';

export default function StorySheet({ params: { storyId, fresh }, close }: SheetProps<'biz-story'>) {
  const t = useT(copy);
  const f = useFormat();
  const { venueId, venue } = useBiz();
  const list = useQuery('biz.stories.list', { venueId }, { enabled: venueId !== '' });
  const remove = useMutation('biz.stories.remove');
  const [making, setMaking] = useState(false);
  // What went out from this phone a moment ago is known before the list is asked again, and so is its picture.
  const own = justOut(storyId);
  const story = list.data?.find(({ id }) => id === storyId) ?? (fresh ? own?.story : undefined);
  if (!story || !venue) return list.status === 'loading' || !venue ? <Wait height={420} blocks={[4, 1]} /> : <SheetHead title={t('gone')} />;
  const text = f.pick(story.text);
  /** The picture is made in the phone, 1080 × 1920, and the phone asks where it should go. */
  const share = async () => {
    if (making) return;
    setMaking(true);
    try {
      await shareImage(await storyImage({ venue, text, photo: story.photo }), 'relacja');
    } catch {
      feel('odmowa');
      say(t('noImage'), { urgent: true });
    } finally {
      setMaking(false);
    }
  };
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
      <SheetHead eyebrow={story.live ? t('left', { time: left }) : t('over')} title={t(fresh ? 'out' : 'story')} />
      <div className="r-seen">
        <StoryLook venue={venue} text={text} goal={goalOf(story.action)} when={f.relative(story.publishedAt, { now: data.serverNow() })}
          picture={story.photo ? <>{own?.url ? <img src={own.url} alt={text} /> : <Photo photo={story.photo} alt={text} radius={0} />}{story.video ? <FilmAgain film={story.video} /> : null}</> : null} />
      </div>
      {story.video ? <p className="b-hint b-mid">{t('quietStart')}</p> : null}
      {fresh ? null : <p className="b-hint b-mid">{t('views', { count: story.views })}</p>}
      <Button icon="share" busy={making} onPress={() => void share()}>{t('share')}</Button>
      {remove.error ? <Refused error={remove.error} /> : null}
      {story.live ? <Hold tone="card" busy={remove.busy} label={t('remove')} onDone={drop}><b className="b-hold">{t('remove')}</b></Hold> : null}
    </div>
  );
}
