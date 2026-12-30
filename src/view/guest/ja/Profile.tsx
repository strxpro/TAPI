import { useRef, useState } from 'react';
import { data, describeError, useMutation, useProblem, useSession, type ApiError } from '../../api';
import { asApiError } from '../../api/client';
import { getPhoto, open as phone } from '../../feel/bridge';
import { TEXT } from '../../config/business';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, feel, Field, Line, Person, say, Text, TextButton, toneFor, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import './ja.css';

export default function Profile({ close }: SheetProps<'profile'>) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const me = useSession()?.me;
  const [typed, setTyped] = useState<string | null>(null);
  const [taking, setTaking] = useState(false);
  const [trouble, setTrouble] = useState<ApiError | null>(null);
  const [noAccess, setNoAccess] = useState<'cameraPhoto' | 'photos' | null>(null);
  const running = useRef(false);
  const saveName = useMutation('profile.update');
  const savePhoto = useMutation('profile.update');
  const problem = useProblem(saveName.error, data.serverNow());
  if (!me) return null;
  const name = typed ?? me.name;
  const changed = name.trim() !== me.name && name.trim() !== '';

  const setPhoto = async (from: 'camera' | 'library' | null) => {
    if (running.current) return;
    running.current = true;
    setTaking(true);
    setTrouble(null);
    setNoAccess(null);
    try {
      let avatar = null;
      if (from) {
        const photo = await getPhoto({ from, square: true, maxEdge: 800 });
        if (photo.status === 'denied') setNoAccess(from === 'camera' ? 'cameraPhoto' : 'photos');
        if (photo.status !== 'photo') return;
        avatar = (await data.engine.media.upload(photo.file, 'avatar')).ref;
      }
      const done = await savePhoto.run({ avatar });
      if (done.ok) feel('zgoda');
      else setTrouble(done.error);
    } catch (error) {
      setTrouble(asApiError(error));
    } finally {
      running.current = false;
      setTaking(false);
    }
  };
  const save = async () => {
    if (!changed) return close();
    const done = await saveName.run({ name: name.trim() });
    if (!done.ok) return feel('odmowa');
    feel('zgoda');
    say(words.done.changesSaved);
    close();
  };
  const why = trouble ? describeError(trouble, undefined, data.serverNow()) : null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--gap)' }}>
      {/* The person is the block: the photo fills it, and without one the name does, letter by letter as it is typed. */}
      <Block height={250} tone={toneFor(me.id)} role="group" pad={me.avatar ? 0 : '22px 74px 22px 22px'} className={`me-face${taking ? ' k-breathe' : ''}`}>
        <h2 className="k-sr">{t('profile')}</h2>
        {me.avatar ? <Person name={me.name} id={me.id} avatar={me.avatar} size={250} silent /> : <span aria-hidden="true"><Word valign="middle" lines={1}>{name.trim().split(/\s+/)[0] || '?'}</Word></span>}
      </Block>
      <Line height={72}>
        <Block pad="16px 14px" disabled={taking} onPress={() => void setPhoto('camera')}><Word align="middle" valign="middle">{t('camera')}</Word></Block>
        <Block pad="16px 14px" disabled={taking} onPress={() => void setPhoto('library')}><Word align="middle" valign="middle">{t('library')}</Word></Block>
        {me.avatar ? <Block pad="16px 14px" disabled={taking} onPress={() => void setPhoto(null)}><Word align="middle" valign="middle">{t('noPhoto')}</Word></Block> : null}
      </Line>
      {(why || noAccess) && (
        <div role="alert" style={{ padding: '8px 16px' }}>
          <Text kind="small">{noAccess ? words.permissions[noAccess].off : `${why?.title}. ${why?.body}`}</Text>
          {noAccess && <Text kind="small" as="div"><TextButton onPress={() => void phone.settings()}>{words.buttons.openSettings}</TextButton></Text>}
        </div>
      )}
      <Field label={t('name')} value={name} onChange={setTyped} autoComplete="given-name" autoCapitalize="words" maxLength={TEXT.personName} hint={t('nameHint')} error={problem ? (problem.fields.name ?? `${problem.title}. ${problem.body}`) : name.trim() ? undefined : words.fields.required} enterKeyHint="done" />
      <Button busy={saveName.busy} disabled={!name.trim()} onPress={() => void save()}>{changed ? t('save') : t('ready')}</Button>
    </div>
  );
}
