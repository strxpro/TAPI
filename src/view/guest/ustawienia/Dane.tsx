/** „Twoje dane” in the colour of the person: the face, the name in big letters, and under them what is needed less often. */
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { data, describeError, isApiError, useMutation, useProblem, useQuery, useSession, type ApiError } from '../../api';
import { asApiError } from '../../api/client';
import { cleanHandle, HANDLE, INTERESTS, isHandle, TEXT } from '../../config/business';
import { getPhoto, open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, Line, Person, TextButton, useAct } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy as ja } from '../ja/copy';
import { copy } from './copy';
import { Row } from './parts';
import { Pole, Written } from './Pole';

type Key = 'name' | 'handle' | 'phone' | 'born';
const MIN_AGE = 16;
/** Long enough for a finger to reach the next letter. */
const PAUSE_MS = 350;

export default function Dane({ close }: SheetProps<'my-data'>) {
  const t = useT(ja);
  const s = useT(copy);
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

  const put = (key: Key) => (value: string) => setDraft((before) => ({ ...before, [key]: value }));
  const whyNot = (key: Key) => (draft[key] !== undefined && wrong[key]) || (update.error && refused[key]) || undefined;
  const mark = (key: Key) => (changed.includes(key) ? <i className="u-touched k-pop" role="img" aria-label={t('changed')} /> : null);
  const line = (key: Key) => ({ label: t(key), value: now[key], onChange: put(key), wrong: whyNot(key), mark: mark(key) });
  const likes = me.interests.map((id) => f.pick(INTERESTS[id].name)).join(', ');
  return (
    <Pole hue={{ id: me.id }} className="u-me">
      <Face />
      <div className="u-me-name">
        <Written label={t('name')} value={now.name} onChange={put('name')} max={TEXT.personName} wrong={whyNot('name')} autoComplete="given-name" autoCapitalize="words" enterKeyHint="done" />
        <p role={whyNot('name') ? 'alert' : undefined}>{mark('name')}{whyNot('name') ?? t('nameHint')}</p>
      </div>
      <div className="u-lines">
        <Told {...line('handle')} sign="@" hint={free ? t('handleFree') : t('handleHint')} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={HANDLE.max + 1} />
        <Told {...line('phone')} hint={t('phoneHint')} type="tel" inputMode="tel" autoComplete="tel" maxLength={20} />
        <Told {...line('born')} hint={t('bornHint')} inputMode="numeric" autoComplete="bday-year" maxLength={4} />
        <Row icon="mail" hue={37} sub={me.email} onPress={() => sheets.open('new-email', {})}>{t('email')}</Row>
        <Row icon="star" hue={78} sub={likes || t('likesPick')} onPress={(press) => { close(); router.push('guest.interests', {}, press); }}>{t('likes')}</Row>
      </div>
      <p className="u-me-since">{t('since', { date: f.date(me.createdAt) })}</p>
      {changed.length || save.state !== 'idle' ? (
        <div className="sheet-foot u-keep me-savebar k-quick" aria-label={s('yours')}>
          <Line>
            {changed.length ? <Button size="small" look="soft" onPress={() => { feel('cofnij'); update.reset?.(); save.reset(); setDraft({}); }}>{t('back2')}</Button> : null}
            <Button size="small" act={save} disabled={bad}>{t('save')}</Button>
          </Line>
        </div>
      ) : null}
    </Pole>
  );
}

/** A line of a letter: what it is on the left, what has been written on the right, no box around it. */
function Told({ label, value, onChange, hint, wrong, mark, sign, ...rest }: Omit<ComponentProps<'input'>, 'onChange' | 'value'> & { label: string; value: string; onChange(value: string): void; hint: string; wrong: string | undefined; mark: ReactNode; sign?: string }) {
  const s = useT(copy);
  return (
    <label className="u-told" data-wrong={wrong ? '' : undefined}>
      <span><b>{label}</b>{mark}<span>{sign && value ? <i aria-hidden="true">{sign}</i> : null}<input {...rest} aria-label={label} aria-invalid={wrong ? true : undefined} value={value} placeholder={s('fillIn')} size={Math.max(8, value.length)} onChange={(event) => onChange(event.target.value)} /></span></span>
      <small role={wrong ? 'alert' : undefined}>{wrong ?? hint}</small>
    </label>
  );
}

/** The photo is kept at once: there is nothing to compare it with. A touch on the face shows where it may come from. */
function Face() {
  const t = useT(ja);
  const words = glossary[useLocale()];
  const me = useSession()?.me;
  const [choosing, setChoosing] = useState(false);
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
      if (done.ok) {
        feel('zgoda');
        setChoosing(false);
      } else setTrouble(done.error);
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
      <button type="button" className="u-face" data-press="" data-busy={taking || undefined} aria-label={t('photo')} aria-expanded={choosing} onClick={() => { feel('dotyk'); setChoosing(!choosing); }}>
        <Person name={me.name || '?'} id={me.id} avatar={me.avatar} size={132} silent />
        <i aria-hidden="true"><Icon name={choosing ? 'close' : 'camera'} size={20} weight={2.3} /></i>
      </button>
      {choosing ? (
        <div className="u-from k-quick" role="group" aria-label={t('photo')}>
          <Button size="small" look="soft" icon="camera" disabled={taking} onPress={() => void set('camera')}>{t('camera')}</Button>
          <Button size="small" look="soft" icon="image" disabled={taking} onPress={() => void set('library')}>{t('library')}</Button>
          {me.avatar ? <TextButton disabled={taking} onPress={() => void set(null)}>{t('noPhoto')}</TextButton> : null}
        </div>
      ) : null}
      {why || noAccess ? (
        <div role="alert">
          <p>{noAccess ? words.permissions[noAccess].off : `${why?.title}. ${why?.body}`}</p>
          {noAccess ? <TextButton onPress={() => void phone.settings()}>{words.buttons.openSettings}</TextButton> : null}
        </div>
      ) : null}
    </>
  );
}
