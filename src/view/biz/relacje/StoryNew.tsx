/** One photo and one sentence, seen at once the way a guest will see them. */
import { useEffect, useState } from 'react';
import { isApiError, useMutation, usePages, useQuery, useSession } from '../../api';
import type { Id, StoryInput } from '../../api/contract';
import { findAlcohol, LIMITS, PLANS, TEXT } from '../../config/business';
import { storage } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Chips, Choice, Empty, feel, Hold, say, Screen, Text, toneFor, Wait, Word } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { LeaveAsk, noText, PhotoSource, Refused, Trouble, useBiz, useLeave, usePhoto, useWords, Write } from '../lokal/common';
import { copy } from './copy';
import './relacje.css';

type Hours = StoryInput['hours'];

export default function StoryNew({ entryKey }: ScreenProps<'biz.story-new'>) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const locale = useLocale();
  const { venueId, venue, owner, error, again } = useBiz();
  const flag = useSession()?.flags.stories ?? true;
  const offers = useQuery('biz.offers.list', { venueId }, { enabled: venueId !== '' });
  const events = usePages('biz.events.list', { venueId, when: 'upcoming' }, { enabled: venueId !== '' });
  const draft = `biz.story.${venueId}`;
  const [text, setText] = useState(() => storage.get(draft) ?? '');
  const [hours, setHours] = useState<Hours>(24);
  const [link, setLink] = useState<string>('none');
  const picked = usePhoto('story');
  const publish = useMutation('biz.stories.publish');
  const dirty = Boolean(text.trim() || picked.preview);
  const leave = useLeave(entryKey, dirty);
  useEffect(() => {
    if (venueId) storage.set(draft, text || null);
  }, [draft, venueId, text]);
  const back = () => router.back();

  if (error) return <Screen left={t('story')} onClose={back}><Trouble error={error} onAgain={again} /></Screen>;
  if (!venue) return <Screen left={t('story')} onClose={back}><Wait blocks={[4, 1]} /></Screen>;
  const refused = publish.error;
  const byPlan = PLANS[venue.plan].liveStories === 0 || (isApiError(refused, 'not_allowed') && refused.details.reason === 'plan');
  if (byPlan || venue.status !== 'verified' || !flag) {
    const plan = venue.status === 'verified' && flag;
    return (
      <Screen left={t('story')} onClose={back}>
        <Empty title={plan ? t('planTitle') : t('story')} {...(plan && owner && { next: { name: t('plans'), onPress: () => router.push('biz.plan') } })}>
          {!flag ? w.errors.not_allowed.off.title : plan ? (owner ? t('planText') : `${t('planText')} ${t('planStaff')}`) : t('state')}
        </Empty>
      </Screen>
    );
  }

  const spirit = findAlcohol(text)[0];
  const links: { id: string; name: string; to: 'offer' | 'event'; of: Id }[] = [
    ...(offers.data ?? []).filter(({ status }) => status === 'live').map((offer) => ({ id: `offer-${offer.id}`, name: f.pick(offer.title), to: 'offer' as const, of: offer.id })),
    ...(events.data?.items ?? []).filter(({ cancelled }) => !cancelled).map((event) => ({ id: `event-${event.id}`, name: f.pick(event.title), to: 'event' as const, of: event.id })),
  ];
  const send = async () => {
    const action = links.find(({ id }) => id === link);
    const said = text.trim();
    const done = await publish.run({ venueId, story: { photo: picked.photo, text: { ...noText(), pl: said, ...(locale !== 'pl' && { [locale]: said }) }, hours, action: action ? { to: action.to, id: action.of } : null } });
    if (!done.ok) {
      feel('odmowa');
      return;
    }
    feel('oferta');
    storage.set(draft, null);
    leave.go();
    say(t('out'));
  };
  const ready = Boolean(picked.photo || (text.trim() && !picked.preview)) && !spirit;

  return (
    <Screen tone={toneFor(venueId)} left={t('story')} onClose={back} footer={leave.asking ? <LeaveAsk busy={false} onDrop={() => (storage.set(draft, null), leave.go())} onSave={leave.go} can /> : undefined}>
      <div className="b-own">
      <div className="b-scene" data-plain={!picked.preview || undefined}>
        {picked.preview ? <img src={picked.preview} alt="" className={picked.busy ? 'b-sending' : undefined} /> : null}
        <div className="b-line" data-tone={picked.preview ? toneFor(venueId) : 'tint'}>
          <Write label={t('sentence')} value={text} max={TEXT.story} onChange={setText} />
        </div>
        {picked.preview ? <button type="button" className="b-swap k-text k-small" data-tone={toneFor(venueId)} data-press="" onClick={() => (feel('dotyk'), picked.clear())}>{t('change')}</button> : null}
      </div>
      {spirit ? <Text kind="small"><span role="alert">{t('alcohol', { word: spirit })}</span></Text> : null}
      {!picked.preview || picked.failed ? <PhotoSource picked={picked} height={84} quiet /> : null}
      <Choice label={t('hours')} height={64} value={String(hours)} onChange={(id) => setHours(Number(id) as Hours)} options={LIMITS.storyHours.map((n) => ({ id: String(n), name: t('hour', { hours: n }) }))} />
      {links.length ? <Chips line max={1} label={t('attach')} value={[link]} onChange={(next) => setLink(next.at(-1) ?? 'none')} options={[{ id: 'none', name: t('none') }, ...links.map(({ id, name }) => ({ id, name }))]} /> : null}
      {refused ? <Refused error={refused} /> : null}
      <Hold tone="flip" height={92} pad="16px 22px" busy={publish.busy} disabled={!ready} label={t('publishLabel', { hours })} onDone={() => void send()}><Word align="middle" valign="middle">{picked.busy ? w.state.loading : t('hold')}</Word></Hold>
      <Text kind="note" align="middle">{t('ad')}</Text>
      </div>
    </Screen>
  );
}
