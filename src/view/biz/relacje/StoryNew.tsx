/** One story on the whole screen: big enough to judge the photo before it goes out. */
import { TEXT } from '../../config/business';
import { useT } from '../../i18n/core';
import { Empty, say, Screen, Wait } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Input, LeaveAsk, Title, Trouble, useBiz, useLeave, useWords } from '../lokal/common';
import { StoryGo, StoryKinds, StoryLife, StoryLook, StoryRest, useStory } from './Composer';
import { copy } from './copy';
import './relacje.css';

export default function StoryNew({ entryKey }: ScreenProps<'biz.story-new'>) {
  const t = useT(copy);
  const w = useWords();
  const { venue, owner, error, again } = useBiz();
  const story = useStory();
  const leave = useLeave(entryKey, story.dirty);
  const back = () => router.back();
  const head = { left: <Title>{t('newStory')}</Title>, onClose: back };

  if (error) return <Screen {...head}><Trouble error={error} onAgain={again} /></Screen>;
  if (!venue) return <Screen {...head}><Wait blocks={[4, 1]} /></Screen>;
  if (story.shut) {
    const plan = story.shut === 'plan';
    return (
      <Screen {...head}>
        <Empty title={plan ? t('planTitle') : t('story')} {...(plan && owner && { next: { name: t('plans'), onPress: () => router.push('biz.plan') } })}>
          {story.shut === 'flag' ? w.errors.not_allowed.off.title : plan ? (owner ? t('planText') : `${t('planText')} ${t('planStaff')}`) : t('state')}
        </Empty>
      </Screen>
    );
  }
  const footer = leave.asking
    ? <LeaveAsk onDrop={() => (story.forget(), leave.go())} onStay={leave.stay} />
    : <StoryGo story={story} onDone={() => (leave.go(), say(t('out')))} />;
  return (
    <Screen {...head} scroll footer={footer}>
      <StoryLook story={story} big />
      <StoryKinds story={story} row />
      <StoryRest story={story} />
      <Input bare label={t('sentence')} example={t('example')} value={story.text} max={TEXT.story} onChange={story.write} />
      <StoryLife story={story} />
      <p className="b-hint">{t('ad')}</p>
    </Screen>
  );
}
