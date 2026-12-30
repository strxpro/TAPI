import { data, useMutation, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { feel, Hold, Pair, Photo, say, Text, toneFor, Wait, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Refused, useBiz } from '../lokal/common';
import { copy } from './copy';
import './relacje.css';

export default function StorySheet({ params: { storyId }, close }: SheetProps<'biz-story'>) {
  const t = useT(copy);
  const f = useFormat();
  const { venueId } = useBiz();
  const list = useQuery('biz.stories.list', { venueId }, { enabled: venueId !== '' });
  const remove = useMutation('biz.stories.remove');
  const story = list.data?.find(({ id }) => id === storyId);
  if (!story) return list.status === 'loading' ? <Wait height={420} blocks={[4, 1]} /> : <Word heading={1} height={150}>{t('gone')}</Word>;
  const text = f.pick(story.text);
  const drop = async () => {
    const done = await remove.run({ venueId, storyId });
    if (!done.ok) return;
    feel('odmowa');
    close();
    say(t('removed'));
  };
  return (
    <div className="b-hug" style={{ gap: 10 }}>
      <h1 className="k-sr">{t('story')}</h1>
      <div className="b-scene" data-tone={toneFor(venueId)} data-plain={!story.photo || undefined} style={{ flex: 'none', height: 380 }}>
        {story.photo ? <Photo photo={story.photo} alt={text} radius={40} /> : null}
        {text ? <div className="b-line" data-tone={story.photo ? toneFor(venueId) : 'tint'}><Word valign="middle">{text}</Word></div> : null}
      </div>
      <Pair kind="small"><span>{story.live ? t('left', { time: f.duration(Math.max(1, Math.round((Date.parse(story.expiresAt) - data.serverNow()) / 60_000))) }) : t('over')}</span><span>{t('views', { count: story.views })}</span></Pair>
      {remove.error ? <Refused error={remove.error} /> : null}
      {story.live ? <Hold tone="no" height={84} pad="14px 20px" busy={remove.busy} label={t('remove')} onDone={() => void drop()}><Word align="middle" valign="middle">{t('remove')}</Word></Hold> : <Text kind="note"> </Text>}
    </div>
  );
}
