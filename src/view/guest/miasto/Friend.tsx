/** Stories of one friend: the picture in its frame, whose it is and when it goes away above, an answer below. Only friends see them, for a day. */
import { useEffect, useMemo, useState } from 'react';
import { data, useMutation, useProblem, useQuery } from '../../api';
import type { Moment, MomentRing } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, feel, Field, Hold, Offline, Person, Photo, Problem, Screen, Steps, useAct, Wait } from '../../kit';
import { router } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { copy } from './copy';
import { words } from './words';
import './miasto.css';

const alive = (ring: MomentRing | null | undefined): readonly Moment[] => (ring?.moments ?? []).filter((one) => Date.parse(one.until) > data.serverNow());

export default function Friend({ params, entryKey, active }: ScreenProps<'guest.moments'>) {
  const t = useT(copy);
  const o = useT(words);
  const f = useFormat();
  const w = glossary[useLocale()];
  const all = useQuery('moments.circles', {});
  const problem = useProblem(all.error);
  const ring = all.data?.mine?.person.id === params.personId ? all.data.mine : all.data?.circles.flatMap((one) => (one.of === 'friend' ? [one.ring] : [])).find(({ person }) => person.id === params.personId);
  const list = useMemo(() => alive(ring), [ring]);
  const [at, setAt] = useState<number | null>(null);
  const now = Math.min(at ?? Math.max(0, list.findIndex((one) => !one.seen)), list.length - 1);
  const one = list[now];
  const { run: tell } = useMutation('moments.seen');
  const remove = useMutation('moments.remove');
  const reply = useMutation('moments.reply', { reason: 'crew' });
  const [text, setText] = useState('');
  const send = useAct(async () => {
    if (!one || !text.trim()) return false;
    const done = await reply.run({ momentId: one.id, text: text.trim() });
    if (done.ok) setText('');
    return done;
  }, { done: o('answered') });
  const id = one && !one.seen && !ring?.me ? one.id : null;
  useEffect(() => { if (id && active) void tell({ momentIds: [id] }); }, [id, active, tell]);
  const hue = useMemo(() => ({ id: params.personId }), [params.personId]);
  useLight(entryKey, hue);
  const close = () => void router.back();
  if (all.status === 'loading') return <Screen onClose={close}><Wait blocks={[2]} /></Screen>;
  if (all.status === 'error') return <Screen onClose={close}>{all.error.code === 'offline' ? <Offline onAgain={all.refetch} /> : <Problem onAgain={all.refetch}>{problem?.body}</Problem>}</Screen>;
  if (!ring || !one) return <Screen onClose={close}><Empty title={t('storyGone')} next={{ name: w.buttons.back, onPress: close }}>{o('friendGone')}</Empty></Screen>;
  const { person, me } = ring;
  const step = (by: 1 | -1) => () => {
    const next = now + by;
    if (next < 0) return feel('opor');
    feel('przeskok');
    if (next >= list.length) return close();
    setAt(next);
  };
  const drop = async (): Promise<boolean> => {
    const done = await remove.run({ momentId: one.id });
    if (done.ok) {
      feel('cofnij');
      if (list.length < 2) close();
      else setAt(Math.max(0, now - 1));
    }
    return done.ok;
  };
  return (
    <div className="od-friend" {...barwa(hue)}>
      <Screen
        onClose={close}
        left={<span className="od-whose"><Person name={person.name} id={person.id} avatar={person.avatar} size={44} silent /><span><b>{me ? o('yoursStory') : person.name}</b><small>{[me ? null : o('ofFriend'), f.relative(one.at, { now: data.serverNow() })].filter(Boolean).join(' · ')}</small></span></span>}
        footer={me ? <Hold label={o('momentDrop')} onDone={drop}>{o('momentDrop')}</Hold> : (
          <div className="od-answer">
            <Field label={o('answer', { name: person.name })} value={text} onChange={setText} maxLength={500} />
            <Button act={send} disabled={!text.trim()}>{o('answerSend')}</Button>
          </div>
        )}
      >
        {list.length > 1 ? <Steps at={now + 1} of={list.length} label={t('storyPlace', { index: now + 1, count: list.length })} /> : null}
        <div className="od-moment">
          {one.photo ? <Photo key={one.id} photo={one.photo} {...(one.text && { alt: one.text })} radius={0} style={{ width: '100%', height: '100%' }} /> : <p>{one.text}</p>}
          <button type="button" data-side="back" aria-label={t('storyBack')} onClick={step(-1)} />
          <button type="button" data-side="next" aria-label={t('storyNext')} onClick={step(1)} />
        </div>
        {one.photo && one.text ? <p className="od-under">{one.text}</p> : null}
        {one.venue ? <Button look="soft" icon="pin" onPress={(press) => router.push('guest.venue', { venueId: one.venue!.id }, press)}>{one.venue.name}</Button> : null}
      </Screen>
    </div>
  );
}
