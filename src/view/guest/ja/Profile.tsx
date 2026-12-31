/** „Twoje dane”: photo, name, nick, phone and year of birth. What has been touched shows a dot until it is saved or taken back. */
import { useEffect, useRef, useState } from 'react';
import { data, describeError, isApiError, useMutation, useProblem, useQuery, useSession, type ApiError } from '../../api';
import { asApiError } from '../../api/client';
import { getPhoto, open as phone } from '../../feel/bridge';
import { cleanHandle, HANDLE, INTERESTS, isHandle, TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Field, Line, Person, SheetHead, TextButton, useAct } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { Group, Row } from '../ustawienia/parts';
import { copy } from './copy';
import './ja.css';

type Key = 'name' | 'handle' | 'phone' | 'born';
const MIN_AGE = 16;
/** Long enough for a finger to reach the next letter. */
const PAUSE_MS = 350;

export default function Profile({ close }: SheetProps<'profile'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const me = useSession()?.me;
  const [draft, setDraft] = useState<Partial<Record<Key, string>>>({});
  const update = useMutation('profile.update');
  const problem = useProblem(update.error, data.serverNow());

  const was: Record<Key, string> = { name: me?.name ?? '', handle: me?.handle ?? '', phone: me?.phone ?? '', born: me?.birthYear ? String(me.birthYear) : '' };
  const now = { ...was, ...draft };
  const handle = cleanHandle(now.handle);
  const clean: Record<Key, string> = { name: now.name.trim(), handle, phone: now.phone.trim(), born: now.born.trim() };
  const changed = (Object.keys(was) as Key[]).filter((key) => clean[key] !== was[key]);

  // Whether the nick is free, asked once the fingers have stopped.
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setAsked(handle), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [handle]);
  const ask = handle !== '' && handle !== was.handle && isHandle(handle);
  const answer = useQuery('profile.checkHandle', { handle: asked }, { enabled: ask && asked === handle }).data?.state;
  const free = ask && asked === handle && (answer === 'free' || answer === 'mine');

  const year = new Date(data.serverNow()).getFullYear();
  const wrong: Partial<Record<Key, string>> = {
    ...(!clean.name && { name: words.fields.required }),
    ...(handle && handle !== was.handle && (!isHandle(handle) ? { handle: t('handleFormat') } : answer === 'taken' && asked === handle ? { handle: t('handleTaken') } : {})),
    ...(clean.phone && !/^\+?[\d\s()-]{9,20}$/.test(clean.phone) && { phone: t('phoneBad') }),
    ...(clean.born && (!/^(19|20)\d\d$/.test(clean.born) ? { born: t('bornBad') } : year - Number(clean.born) < MIN_AGE ? { born: t('bornYoung') } : {})),
  };
  const refused: Partial<Record<Key, string>> = isApiError(update.error, 'too_soon') ? { handle: t('handleSoon') } : isApiError(update.error, 'conflict') ? { handle: t('handleTaken') } : (problem?.fields ?? {});
  const bad = changed.some((key) => wrong[key]);

  const save = useAct(async () => {
    const has = (key: Key) => changed.includes(key);
    const done = await update.run({
      ...(has('name') && { name: clean.name }), ...(has('handle') && { handle: handle || null }), ...(has('phone') && { phone: clean.phone || null }), ...(has('born') && { birthYear: clean.born ? Number(clean.born) : null }),
    });
    if (done.ok) setDraft({});
    return done;
  }, { done: t('saved2') });
  if (!me) return null;

  const field = (key: Key) => ({
    value: now[key],
    onChange: (value: string) => setDraft((before) => ({ ...before, [key]: value })),
    error: (draft[key] !== undefined && wrong[key]) || (update.error && refused[key]) || undefined,
    end: changed.includes(key) ? <i className="me-dot k-pop" role="img" aria-label={t('changed')} {...barwa(37)} /> : undefined,
  });
  const likes = me.interests.map((id) => f.pick(INTERESTS[id].name)).join(', ');
  return (
    <div className="me-form">
      <SheetHead title={t('yourProfile')} />
      <Photo />
      <Field label={t('name')} {...field('name')} autoComplete="given-name" autoCapitalize="words" maxLength={TEXT.personName} hint={t('nameHint')} enterKeyHint="next" />
      <Field label={t('handle')} {...field('handle')} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={HANDLE.max + 1} hint={free ? t('handleFree') : t('handleHint')} />
      <Field label={t('phone')} {...field('phone')} type="tel" inputMode="tel" autoComplete="tel" maxLength={20} hint={t('phoneHint')} />
      <Field label={t('born')} {...field('born')} inputMode="numeric" autoComplete="bday-year" maxLength={4} hint={t('bornHint')} />
      {changed.length || save.state !== 'idle' ? (
        <div className="me-savebar k-quick">
          <Line>
            {changed.length ? <Button size="small" look="soft" onPress={() => { feel('cofnij'); update.reset?.(); save.reset(); setDraft({}); }}>{t('back2')}</Button> : null}
            <Button size="small" act={save} disabled={bad}>{t('save')}</Button>
          </Line>
        </div>
      ) : null}
      <Group note={t('since', { date: f.date(me.createdAt) })}>
        <Row icon="mail" hue={37} sub={me.email} onPress={() => sheets.open('new-email', {})}>{t('email')}</Row>
        <Row icon="star" hue={78} sub={likes || t('likesPick')} onPress={(press) => { close(); router.push('guest.interests', {}, press); }}>{t('likes')}</Row>
      </Group>
    </div>
  );
}

/** The photo is kept at once: there is nothing to compare it with in a field. */
function Photo() {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const me = useSession()?.me;
  const [taking, setTaking] = useState(false);
  const [trouble, setTrouble] = useState<ApiError | null>(null);
  const [noAccess, setNoAccess] = useState<'cameraPhoto' | 'photos' | null>(null);
  const running = useRef(false);
  const update = useMutation('profile.update');
  if (!me) return null;
  const set = async (from: 'camera' | 'library' | null) => {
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
      const done = await update.run({ avatar });
      if (done.ok) feel('zgoda');
      else setTrouble(done.error);
    } catch (error) {
      setTrouble(asApiError(error));
    } finally {
      running.current = false;
      setTaking(false);
    }
  };
  const why = trouble ? describeError(trouble, undefined, data.serverNow()) : null;
  return (
    <>
      <div className="me-photo">
        <span data-busy={taking || undefined}><Person name={me.name || '?'} id={me.id} avatar={me.avatar} size={96} silent /></span>
        <div role="group" aria-label={t('photo')}>
          <Button size="small" look="soft" icon="camera" disabled={taking} onPress={() => void set('camera')}>{t('camera')}</Button>
          <Button size="small" look="soft" icon="image" disabled={taking} onPress={() => void set('library')}>{t('library')}</Button>
          {me.avatar ? <TextButton disabled={taking} onPress={() => void set(null)}>{t('noPhoto')}</TextButton> : null}
        </div>
      </div>
      {(why || noAccess) && (
        <div role="alert" className="me-trouble">
          <p>{noAccess ? words.permissions[noAccess].off : `${why?.title}. ${why?.body}`}</p>
          {noAccess && <TextButton onPress={() => void phone.settings()}>{words.buttons.openSettings}</TextButton>}
        </div>
      )}
    </>
  );
}
