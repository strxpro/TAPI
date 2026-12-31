/** One story on the whole screen: written straight on what the guest will see. */
import { useT } from '../../i18n/core';
import { Empty, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Part, Sun } from '../dzis/Sun';
import { LeaveAsk, Trouble, useBiz, useLeave, useWords } from '../lokal/common';
import { StoryGo, StoryKinds, StoryLife, StoryLook, StoryRest, useStory } from './Composer';
import { copy } from './copy';
import { DayTakes } from './Day';
import './relacje.css';

export default function StoryNew({ entryKey }: ScreenProps<'biz.story-new'>) {
  const t = useT(copy);
  const w = useWords();
  const { venue, owner, error, again } = useBiz();
  const story = useStory();
  const leave = useLeave(entryKey, story.dirty);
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
    leave.go();
    sheets.open('biz-story', { storyId, fresh: true });
  };
  const footer = leave.asking
    ? <LeaveAsk onDrop={() => (story.forget(), leave.go())} onStay={leave.stay} />
    : <StoryGo story={story} onGo={() => void go()} />;
  return (
    <Sun {...frame} footer={footer} top={<><StoryLook story={story} /><StoryRest story={story} onAgain={() => void go()} /></>}>
      <Part title={t('attach')}><StoryKinds story={story} /></Part>
      <Part title={t('hours')}><StoryLife story={story} /></Part>
      {story.picked.film || story.picked.preview ? null : (
        <Part title={t('day')}>
          <DayTakes venueId={venue.id} busy={story.picked.coming !== null} onRecord={() => void story.picked.take('film')} />
          <p className="b-hint">{t('dayHint')}</p>
        </Part>
      )}
      <p className="su-text">{t('ad')}</p>
    </Sun>
  );
}
