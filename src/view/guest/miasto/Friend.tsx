/** Stories of one friend: the picture in its frame, whose it is and when it goes away above, an answer below. Only friends see them, for a day. */
import { useEffect, useMemo, useState } from 'react';
import { data, useMutation, useProblem, useQuery } from '../../api';
import type { Moment, MomentRing } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, feel, Field, Hold, Offline, Icon, Person, Problem, Screen, useAct, Wait, ZnakLokalu } from '../../kit';
import { router } from '../../shell/app';
import { useNoAvatar } from '../../shell/bar';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { Show } from './Show';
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
  useNoAvatar(entryKey);
  const close = () => void router.back();
  if (all.status === 'loading') return <Screen onClose={close}><Wait blocks={[2]} /></Screen>;
  if (all.status === 'error') return <Screen onClose={close}>{all.error.code === 'offline' ? <Offline onAgain={all.refetch} /> : <Problem onAgain={all.refetch}>{problem?.body}</Problem>}</Screen>;
  if (!ring || !one) return <Screen onClose={close}><Empty title={t('storyGone')} next={{ name: w.buttons.back, onPress: close }}>{o('friendGone')}</Empty></Screen>;
  const { person, me } = ring;
  const step = (by: 1 | -1) => {
    const next = now + by;
    if (next < 0) return feel('kres');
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
    <Show
      hue={hue} id={one.id} photo={one.photo} text={one.text ?? ''} at={now} of={list.length} onClose={close} onStep={step}
      head={<span className="s-who"><Person name={person.name} id={person.id} avatar={person.avatar} size={44} silent /><span><b>{me ? o('yoursStory') : person.name}</b><small>{[me ? null : o('ofFriend'), f.relative(one.at, { now: data.serverNow() })].filter(Boolean).join(', ')}</small></span></span>}
    >
      {one.venue ? <button type="button" className="s-at" data-press="" onClick={() => { feel('dotyk'); router.push('guest.venue', { venueId: one.venue!.id }); }}><ZnakLokalu venue={one.venue} size={30} />{one.venue.name}<Icon name="next" size={15} weight={2.6} /></button> : null}
      {me ? <Hold label={o('momentDrop')} onDone={drop}>{o('momentDrop')}</Hold> : (
        <div className="s-answer">
          <Field label={o('answer', { name: person.name })} value={text} onChange={setText} maxLength={500} />
          <Button act={send} disabled={!text.trim()}>{o('answerSend')}</Button>
        </div>
      )}
    </Show>
  );
}
