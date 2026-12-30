import { useRef, useState } from 'react';
import { data, describeError, useMutation, useProblem, useSession, type ApiError } from '../../api';
import { asApiError } from '../../api/client';
import { getPhoto, open as phone } from '../../feel/bridge';
import { TEXT } from '../../config/business';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Field, Person, say, SheetHead, TextButton } from '../../kit';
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
    <div className="me-form">
      <SheetHead title={t('yourProfile')} />
      <div className="me-photo">
        <span data-busy={taking || undefined}><Person name={name.trim() || '?'} id={me.id} avatar={me.avatar} size={88} silent /></span>
        <div role="group" aria-label={t('photo')}>
          <Button size="small" look="soft" icon="camera" disabled={taking} onPress={() => void setPhoto('camera')}>{t('camera')}</Button>
          <Button size="small" look="soft" icon="image" disabled={taking} onPress={() => void setPhoto('library')}>{t('library')}</Button>
          {me.avatar ? <TextButton disabled={taking} onPress={() => void setPhoto(null)}>{t('noPhoto')}</TextButton> : null}
        </div>
      </div>
      {(why || noAccess) && (
        <div role="alert" className="me-trouble">
          <p>{noAccess ? words.permissions[noAccess].off : `${why?.title}. ${why?.body}`}</p>
          {noAccess && <TextButton onPress={() => void phone.settings()}>{words.buttons.openSettings}</TextButton>}
        </div>
      )}
      <Field label={t('name')} value={name} onChange={setTyped} autoComplete="given-name" autoCapitalize="words" maxLength={TEXT.personName} hint={t('nameHint')} error={problem ? (problem.fields.name ?? `${problem.title}. ${problem.body}`) : name.trim() ? undefined : words.fields.required} enterKeyHint="done" />
      <Button busy={saveName.busy} disabled={!name.trim()} onPress={() => void save()}>{changed ? t('save') : t('ready')}</Button>
    </div>
  );
}
