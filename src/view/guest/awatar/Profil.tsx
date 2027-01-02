/** „Twój profil”: my face and three ways to change it, what others see of me, and what only I see. Every field keeps itself. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { data, describeError, isApiError, useMedia, useMutation, useProblem, useQuery, useSession, useTown, type ApiError } from '../../api';
import { asApiError } from '../../api/client';
import type { Me, Person as Somebody } from '../../api/contract';
import { isFace } from '../../config/face';
import { cleanHandle, HANDLE, INTERESTS, isHandle, LEVELS, TEXT } from '../../config/business';
import { getPhoto, open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Area, BusyPin, Button, feel, Field, Icon, Pasek, pressOf, Screen, TextButton, useAct, type IconName } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa, hueFor } from '../../theme';
import { copy as heard } from '../rejestracja/copy';
import { Twarz } from '../rozmowa/parts';
import { Group, Row } from '../ustawienia/parts';
import { copy } from './copy';
import { useKept, type Kept } from './kept';
import { plainFor } from './recipe';
import '../rozmowa/talk.css';
import './profil.css';

const MIN_AGE = 16;
const OLDEST = '1900-01-01';
const PAUSE_MS = 350;
const firstWord = (name: string): string => name.trim().split(/\s+/)[0] || name;

export default function Profil({ params: { at }, entryKey }: ScreenProps<'guest.profile'>) {
  const t = useT(copy);
  const f = useFormat();
  const me = useSession()?.me;
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const hue = hueFor({ id: me?.id ?? '' });
  useLight(entryKey, hue);
  if (!me) return null;
  return (
    <div className="pr" {...barwa(hue)}>
      <Screen ground="glow" scroll scrollRef={box} onClose={() => router.back()} left={t('profile')}>
        <Face me={me} />
        <div className="pr-paper">
          <Shown me={me} at={at} />
          <Private me={me} />
          <More me={me} />
          <p className="pr-since">{t('since', { date: f.date(me.createdAt) })}</p>
        </div>
      </Screen>
    </div>
  );
}

/* ───────────────────────────────────────────────────────── the face ── */

type Way = 'camera' | 'library' | 'off';

function Face({ me }: { me: Me }) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const [busy, setBusy] = useState<Way | null>(null);
  const [trouble, setTrouble] = useState<ApiError | null>(null);
  const [closed, setClosed] = useState<'cameraPhoto' | 'photos' | null>(null);
  const running = useRef(false);
  const update = useMutation('profile.update');
  const drawn = useMedia(useMemo(() => me.look ?? plainFor(me.id), [me.look, me.id])).url;
  const size = window.innerHeight < 720 ? 116 : 152;

  /** A photo is kept at once: there is nothing to compare it with. */
  const take = async (way: Way) => {
    if (running.current) return;
    running.current = true;
    setTrouble(null);
    setClosed(null);
    setBusy(way);
    try {
      let change: { avatar: string | null } | { look: null } = isFace(me.avatar) ? { look: null } : { avatar: null };
      if (way !== 'off') {
        const photo = await getPhoto({ from: way, square: true, maxEdge: 800 });
        if (photo.status === 'denied') setClosed(way === 'camera' ? 'cameraPhoto' : 'photos');
        if (photo.status !== 'photo') return;
        change = { avatar: (await data.engine.media.upload(photo.file, 'avatar')).ref };
      }
      const done = await update.run(change);
      if (done.ok) feel(way === 'off' ? 'cofnij' : 'naklejka');
      else setTrouble(done.error);
    } catch (error) {
      setTrouble(asApiError(error));
    } finally {
      running.current = false;
      setBusy(null);
    }
  };
  const why = trouble ? describeError(trouble, undefined, data.serverNow()) : null;
  const tile = (way: 'camera' | 'library', icon: IconName) => (
    <button type="button" data-press="" aria-busy={busy === way || undefined} onClick={() => { feel('dotyk'); void take(way); }}>
      <span>{busy === way ? <BusyPin size={26} /> : <Icon name={icon} size={30} weight={2} />}</span><b>{t(way)}</b>
    </button>
  );
  return (
    <section className="pr-face">
      <span key={me.avatar} className="k-pop" data-morph={`person-${me.id}`}><Twarz who={me} size={size} /></span>
      <div className="pr-ways" role="group" aria-label={t('face1')}>
        {tile('camera', 'camera')}
        {tile('library', 'image')}
        <button type="button" data-main="" data-press="" onClick={(event) => { feel('klocek'); router.push('guest.avatar', {}, pressOf(event, event.currentTarget)); }}>
          <span>{drawn ? <img src={drawn} alt="" draggable={false} /> : null}</span><b>{t(me.look ? 'redraw' : 'draw')}</b>
        </button>
      </div>
      {why || closed ? (
        <div className="pr-trouble" role="alert">
          <p>{closed ? words.permissions[closed].off : `${why?.title}. ${why?.body}`}</p>
          {closed ? <TextButton onPress={() => void phone.settings()}>{words.buttons.openSettings}</TextButton> : null}
        </div>
      ) : null}
      {me.avatar ? <TextButton disabled={busy !== null} onPress={() => void take('off')}>{t(isFace(me.avatar) ? 'noFace' : 'noPhoto')}</TextButton> : null}
    </section>
  );
}

/* ──────────────────────────────────────────────────────── the fields ── */

/** One thing about me, sent when it is ready. */
function useMine(me: Me, key: 'name' | 'surname' | 'about' | 'phone' | 'birthday', check?: (clean: string) => string | undefined): Kept {
  const update = useMutation('profile.update');
  return useKept({
    truth: me[key] ?? '',
    ...(check && { check }),
    async send(value) {
      const done = await update.run({ [key]: value || null });
      if (done.ok) return null;
      if (!done.error) return '';
      const { title, body, fields } = describeError(done.error, undefined, data.serverNow());
      return fields[key] ?? `${title}. ${body}`;
    },
  });
}

/** „Zapisane” stands at the field itself, in the line of its name, so nothing moves. */
function One({ kept, children }: { kept: Pick<Kept, 'state'>; children: ReactNode }) {
  const t = useT(copy);
  return (
    <div className="pr-one">
      {children}
      <span className="pr-kept" role="status">{kept.state === 'kept' ? <b className="k-pop"><Icon name="check" size={15} weight={3} />{t('saved')}</b> : kept.state === 'busy' ? <BusyPin size={16} /> : null}</span>
    </div>
  );
}

function Shown({ me, at }: { me: Me; at: 'handle' | undefined }) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const name = useMine(me, 'name', (clean) => (clean ? undefined : words.fields.required));
  const about = useMine(me, 'about');
  return (
    <Group title={t('shown')}>
      <div className="pr-fields">
        <One kept={name}><Field label={t('name')} value={name.value} onChange={name.onChange} onBlur={name.onBlur} error={name.error} maxLength={TEXT.personName} autoComplete="given-name" autoCapitalize="words" enterKeyHint="done" onKeyDown={done} /></One>
        <Nick me={me} first={at === 'handle'} />
        <One kept={about}><Area label={t('about')} value={about.value} onChange={about.onChange} onBlur={about.onBlur} error={about.error} hint={t('aboutHint')} max={TEXT.groupAbout} rows={2} /></One>
      </div>
      <Seen me={me} name={name.value} about={about.value} />
    </Group>
  );
}
const done = (event: { key: string; currentTarget: HTMLElement }) => { if (event.key === 'Enter') event.currentTarget.blur(); };

/** A nick is changed rarely and not for long, so this one field has its own button. */
function Nick({ me, first }: { me: Me; first: boolean }) {
  const t = useT(copy);
  const was = me.handle ?? '';
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? was;
  const handle = cleanHandle(value);
  const changed = handle !== was;
  const update = useMutation('profile.update');
  const problem = useProblem(update.error, data.serverNow());
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => { if (first) field.current?.focus({ preventScroll: false }); }, [first]);

  // Whether it is free, asked once the fingers have stopped.
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setAsked(handle), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [handle]);
  const ask = handle !== '' && changed && isHandle(handle);
  const answer = useQuery('profile.checkHandle', { handle: asked }, { enabled: ask && asked === handle }).data?.state;
  const known = ask && asked === handle ? answer : undefined;
  const free = known === 'free' || known === 'mine';

  const save = useAct(async () => {
    const answered = await update.run({ handle: handle || null });
    if (answered.ok) { setDraft(null); field.current?.blur(); }
    return answered;
  }, { done: t('saved') });
  const refused = isApiError(update.error, 'too_soon') ? t('handleSoon') : isApiError(update.error, 'conflict') ? t('handleTaken') : update.error ? (problem?.fields.handle ?? problem?.title) : undefined;
  const wrong = !changed ? undefined : handle && !isHandle(handle) ? t('handleFormat') : known === 'taken' ? t('handleTaken') : refused;
  return (
    <div className="pr-nick">
      <One kept={{ state: save.state === 'done' ? 'kept' : 'idle' }}>
        <Field ref={field} label={t('handle')} value={value} onChange={(next) => { if (update.error) update.reset?.(); setDraft(next); }} error={wrong} hint={free ? t('handleFree') : t('handleHint')} maxLength={HANDLE.max + 1}
          autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" />
      </One>
      {changed ? <Button size="small" act={save} disabled={Boolean(wrong) || (handle !== '' && !free)}>{handle ? t('handleSet') : t('handleDrop')}</Button> : null}
    </div>
  );
}

function Private({ me }: { me: Me }) {
  const t = useT(copy);
  const today = data.serverNow();
  const youngest = useMemo(() => { const day = new Date(today); day.setFullYear(day.getFullYear() - MIN_AGE); return day.toISOString().slice(0, 10); }, [today]);
  const surname = useMine(me, 'surname');
  const phoneNumber = useMine(me, 'phone', (clean) => (!clean || /^\+?[\d\s()-]{9,20}$/.test(clean) ? undefined : t('phoneBad')));
  const birthday = useMine(me, 'birthday', (day) => (!day ? undefined : day < OLDEST ? t('bornBad') : day > youngest ? t('bornYoung') : undefined));
  return (
    <Group title={t('private')}>
      <div className="pr-fields">
        <One kept={surname}><Field label={t('surname')} value={surname.value} onChange={surname.onChange} onBlur={surname.onBlur} error={surname.error} maxLength={TEXT.personName} autoComplete="family-name" autoCapitalize="words" enterKeyHint="done" onKeyDown={done} /></One>
        <One kept={birthday}><div className="pr-date" data-empty={birthday.value ? undefined : ''}><Field type="date" label={t('birthday')} value={birthday.value} onChange={birthday.onChange} onBlur={birthday.onBlur} error={birthday.error} hint={!me.birthday && me.birthYear ? t('bornYear', { year: me.birthYear }) : t('bornHint')} min={OLDEST} max={youngest} autoComplete="bday" /></div></One>
        <One kept={phoneNumber}><Field label={t('phone')} value={phoneNumber.value} onChange={phoneNumber.onChange} onBlur={phoneNumber.onBlur} error={phoneNumber.error} hint={t('phoneHint')} type="tel" inputMode="tel" autoComplete="tel" maxLength={20} /></One>
      </div>
      <Row icon="mail" hue={37} sub={me.email} onPress={() => sheets.open('new-email', {})}>{t('email')}</Row>
    </Group>
  );
}

function More({ me }: { me: Me }) {
  const t = useT(copy);
  const h = useT(heard);
  const f = useFormat();
  const { town } = useTown();
  const likes = me.interests.map((id) => f.pick(INTERESTS[id].name)).join(', ');
  return (
    <Group title={t('more')}>
      <Row icon="pin" hue={37} sub={f.pick(town.name)} onPress={() => void sheets.open('town', {})}>{t('town')}</Row>
      <Row icon="star" hue={78} sub={likes || t('likesPick')} onPress={(press) => router.push('guest.interests', {}, press)}>{t('likes')}</Row>
      <Row icon="chat" hue={293} sub={me.heardFrom ? h(me.heardFrom) : t('heardPick')} onPress={() => void sheets.open('heard', { ask: 'heard' })}>{t('heard')}</Row>
      <Row icon="people" hue={22} sub={me.goesWith ? h(me.goesWith) : t('heardPick')} onPress={() => void sheets.open('heard', { ask: 'with' })}>{t('with')}</Row>
      <Row icon="home" hue={203} sub={me.home ? f.pick(me.home.name) : t('heardPick')} onPress={() => void sheets.open('heard', { ask: 'home' })}>{t('home')}</Row>
    </Group>
  );
}

/* ─────────────────────────────────────────────── how others see me ── */

/** The same answer my friends get from the server, and what stands beside a review for everybody else. */
function Seen({ me, name, about }: { me: Me; name: string; about: string }) {
  const t = useT(copy);
  const f = useFormat();
  const [who, setWho] = useState<'friends' | 'others'>('friends');
  const page = useQuery('friends.page', { personId: me.id }).data;
  const level = page && LEVELS.find((one) => one.level === page.level)?.name;
  const friends = who === 'friends';
  const shown: Somebody = { id: me.id, avatar: me.avatar, name: friends ? name.trim() || me.name : firstWord(name.trim() || me.name) };
  const words = about.trim();
  const inside = (
    <>
      <Twarz who={shown} size={76} />
      <span>
        <b>{shown.name}</b>
        <small>{friends ? [me.handle ? `@${me.handle}` : null, level ? f.pick(level) : null, page?.places != null ? t('placesKnown', { count: page.places }) : null].filter(Boolean).join(', ') : t('othersText')}</small>
        {friends && words ? <em>{words}</em> : null}
      </span>
    </>
  );
  return (
    <div className="pr-seen">
      <h3>{t('seen')}</h3>
      <Pasek label={t('seen')} value={who} onChange={setWho} options={[{ id: 'friends', name: t('friends') }, { id: 'others', name: t('others') }]} />
      {friends ? (
        <button key="friends" type="button" className="pr-card k-quick" data-press="" aria-label={`${t('wholePage')}: ${shown.name}`} onClick={(event) => { feel('klocek'); router.push('guest.friend', { personId: me.id }, pressOf(event, event.currentTarget)); }}>{inside}<Icon name="next" size={20} weight={2.6} /></button>
      ) : <div key="others" className="pr-card k-quick">{inside}</div>}
    </div>
  );
}
