/** A new story: the picture is the whole screen, one sentence under it, and the rest only for those who want it. */
import { useState } from 'react';
import { useT } from '../../i18n/core';
import { Empty, feel, TextButton, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Part, Sun } from '../dzis/Sun';
import { Trouble, useBiz, useWords } from '../lokal/common';
import { StoryField, StoryGo, StoryGoals, StoryLife, StoryTrouble, useStory } from './Composer';
import { copy } from './copy';
import { DayTakes } from './Day';
import './relacje.css';

export default function StoryNew(_: ScreenProps<'biz.story-new'>) {
  const t = useT(copy);
  const w = useWords();
  const { venue, owner, error, again } = useBiz();
  const story = useStory();
  const [back, setBack] = useState(story.dirty);
  const frame = { name: t('newStory'), help: 'biz.story-new', onClose: () => router.back() } as const;

  if (error) return <Sun {...frame} top={<Trouble error={error} onAgain={again} />} />;
  if (!venue) return <Sun {...frame} top={<Wait blocks={[4, 1]} />} />;
  if (story.shut) {
    const plan = story.shut === 'plan';
    return (
      <Sun {...frame} top={
        <Empty title={plan ? t('planTitle') : t('story')} {...(plan && owner && { next: { name: t('plans'), onPress: () => router.push('biz.plan') } })}>
          {story.shut === 'flag' ? w.errors.not_allowed.off.title : plan ? (owner ? t('planText') : `${t('planText')} ${t('planStaff')}`) : t('state')}
        </Empty>
      } />
    );
  }
  // What has just gone out opens at once: from there it goes to Instagram too.
  const go = async () => {
    if (story.busy || story.out) return;
    const storyId = await story.send();
    if (storyId === null) return;
    router.back();
    sheets.open('biz-story', { storyId, fresh: true });
  };
  return (
    <Sun {...frame} footer={<StoryGo story={story} onGo={() => void go()} />} top={
      <>
        <StoryField story={story} venue={venue} />
        {back && story.dirty ? <div className="r-back"><span>{t('draftBack')}</span><TextButton onPress={() => { feel('cofnij'); story.desk.forget(); setBack(false); }}>{t('anew')}</TextButton></div> : null}
        <StoryTrouble story={story} onAgain={() => void go()} />
      </>
    }>
      {story.goals.length > 1 ? <Part title={t('attach')}><StoryGoals story={story} venue={venue} /></Part> : null}
      <Part title={t('hours')}><StoryLife story={story} /></Part>
      {story.draft.film || story.draft.preview ? null : (
        <Part title={t('day')}>
          <DayTakes venueId={venue.id} busy={story.draft.coming !== null} onRecord={() => void story.desk.take('film')} />
          <p className="b-hint">{t('dayHint')}</p>
        </Part>
      )}
    </Sun>
  );
}
