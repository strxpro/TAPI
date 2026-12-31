/** Stories of one friend, made here. The photograph in the frame, whose it is and when above it, an answer below: it goes to our conversation. */
import { useEffect, useMemo, useState } from 'react';
import { data, useMutation, useQuery } from '../../api';
import type { Moment } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, feel, Field, Hold, IconButton, Person, Photo, Screen, Steps, Text, useAct, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { copy } from './copy';
import { Trouble } from './parts';
import './lokal.css';

const alive = (moments: readonly Moment[]): Moment[] => moments.filter((one) => Date.parse(one.until) > data.serverNow());

export default function Moments({ params, entryKey, active }: ScreenProps<'guest.moments-here'>) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const found = useQuery('moments.at', { venueId: params.venueId });
  const venue = useQuery('venues.get', { venueId: params.venueId }).data;
  const ring = found.data?.friends.find((one) => one.person.id === params.personId);
  const list = useMemo(() => alive(ring?.moments ?? []), [ring]);
  const [at, setAt] = useState<number | null>(null);
  const now = Math.min(at ?? Math.max(0, list.findIndex((one) => !one.seen)), list.length - 1);
  const one = list[now];
  const seen = useMutation('moments.seen');
  const remove = useMutation('moments.remove');
  const [text, setText] = useState('');
  const reply = useMutation('moments.reply', { reason: 'crew' });
  const send = useAct(async () => {
    if (!one || !text.trim()) return false;
    const done = await reply.run({ momentId: one.id, text: text.trim() });
    if (done.ok) setText('');
    return done;
  }, { done: t('replied') });
  useLight(entryKey, params.personId.length ? { id: params.personId } : null);
  const { run } = seen;
  const id = one && !one.seen && !ring?.me ? one.id : null;
  useEffect(() => {
    if (id && active) void run({ momentIds: [id] });
  }, [id, active, run]);

  const close = () => void router.back();
  const frame = { onClose: close, ground: 'full' as const, className: 'l-moment' };
  const room = barwa({ id: params.personId });
  if (found.status === 'error') return <div className="l-room" {...room}><Screen {...frame}><Trouble error={found.error} onAgain={found.refetch} what="thing" /></Screen></div>;
  if (found.status !== 'ready') return <div className="l-room" {...room}><Screen {...frame}><Wait blocks={[2]} /></Screen></div>;
  if (!ring || !one) return <div className="l-room" {...room}><Screen {...frame}><Empty title={t('momentGone')} next={{ name: w.buttons.back, onPress: close }}>{t('momentGoneText')}</Empty></Screen></div>;
  const step = (by: 1 | -1) => () => {
    const next = now + by;
    if (next < 0) return feel('opor');
    feel('przeskok');
    if (next >= list.length) return close();
    setAt(next);
  };
  const { person, me } = ring;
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
    <div className="l-room" {...room}>
      <Screen
        {...frame}
        left={<span className="l-whose"><Person name={person.name} id={person.id} avatar={person.avatar} size={44} silent /><span><b>{me ? t('momentMine') : person.name}</b><small>{[venue?.name, f.relative(one.at, { now: data.serverNow() })].filter(Boolean).join(', ')}</small></span></span>}
        footer={me ? <Hold label={t('momentRemove')} onDone={drop}>{t('momentRemove')}</Hold> : (
          <div className="l-answer">
            <Field label={t('answer', { name: person.name })} value={text} onChange={setText} maxLength={500} />
            <Button act={send} disabled={!text.trim()}>{t('send')}</Button>
          </div>
        )}
      >
        {list.length > 1 ? <Steps at={now + 1} of={list.length} label={t('photo', { at: now + 1, all: list.length })} /> : null}
        <div className="l-moment-frame" data-share="photo">
          {one.photo ? <Photo key={one.id} photo={one.photo} {...(one.text && { alt: one.text })} radius={0} style={{ width: '100%', height: '100%' }} /> : <p>{one.text}</p>}
          <button type="button" data-side="back" aria-label={t('momentBack')} onClick={step(-1)} />
          <button type="button" data-side="next" aria-label={t('momentNext')} onClick={step(1)} />
          {me ? null : <IconButton icon="flag" look="glass" label={w.buttons.report} onPress={() => sheets.open('report-social', { target: 'moment', targetId: one.id })} />}
        </div>
        {one.photo && one.text ? <Text>{one.text}</Text> : null}
      </Screen>
    </div>
  );
}
