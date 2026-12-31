/** Who somebody is, one question on a screen: the town, what they like, a face, a nick. Each may wait. */
import { useEffect, useRef, useState } from 'react';
import { data, describeError, TOWNS_CREDIT, useMutation, useProblem, useQuery, useTown, useTownSearch } from '../../../api';
import type { InterestId, Me, Town } from '../../../api/contract';
import { cleanHandle, HANDLE, INTERESTS, isHandle } from '../../../config/business';
import { getPhoto, open as phone } from '../../../feel/bridge';
import { useFormat, useLocale, useT } from '../../../i18n/core';
import { glossary } from '../../../i18n/glossary';
import { Button, feel, Icon, initials, Okno, TextButton, useAct, type IconName } from '../../../kit';
import { watchSize } from '../../../kit/okno/watch';
import { useMedia } from '../../../api';
import { words as townWords } from '../../miasto/words';
import { barwa } from '../../../theme';
import { Live } from '../Live';
import { burst } from './burst';
import { steps } from './copy';
import { Step } from './Step';

export interface AskProps {
  onBack?: (() => void) | undefined;
  /** From the button that was touched. */
  onNext(): void;
}

export function TownAsk({ onNext, onBack }: AskProps) {
  const t = useT(steps);
  const m = useT(townWords);
  const f = useFormat();
  const w = glossary[useLocale()];
  const { town, set, find } = useTown();
  const [typed, setTyped] = useState('');
  const [trouble, setTrouble] = useState<{ text: string; denied: boolean } | null>(null);
  const { towns, failed, retry } = useTownSearch(typed);
  const typing = typed.trim().length > 0;
  const pick = (one: Town) => {
    feel('zatrzask');
    void set(one);
    onNext();
  };
  const found = useAct(async () => {
    setTrouble(null);
    const how = await find();
    if (how === 'ok') return true;
    feel('odmowa');
    setTrouble({ text: m(how === 'denied' ? 'townDenied' : how === 'disabled' ? 'townOff' : how === 'abroad' ? 'townAbroad' : 'townSlow'), denied: how === 'denied' });
    return false;
  }, { busy: m('townFinding'), done: m('townFound') });
  const best = typing ? towns?.[0] : null;
  return (
    <Step ask={t('townAsk')} onBack={onBack} onSubmit={() => (best ? pick(best) : typing ? undefined : onNext())} skip={{ word: t('later'), run: onNext }}
      foot={typing ? <Button arrow disabled={!best} onPress={() => best && pick(best)}>{best ? f.pick(best.name) : m('townNone')}</Button> : <Button arrow onPress={onNext}>{t('townStay', { town: f.pick(town.name) })}</Button>}>
      <Live label={t('townLabel')} sample={f.pick(town.name)} value={typed} onChange={setTyped} room="112px" most={92} autoComplete="off" autoCorrect="off" autoCapitalize="words" spellCheck={false} enterKeyHint="go" />
      {typing ? (
        towns?.length ? (
          <ul className="ws-rows" aria-live="polite">{towns.slice(0, 4).map((one) => (
            <li key={one.id}><button type="button" data-press="" onClick={() => pick(one)}><Icon name="pin" size={22} weight={2.2} /><b>{f.pick(one.name)}</b><small>{f.pick(one.region)}</small></button></li>
          ))}</ul>
        ) : failed ? <p className="we-note">{m('townFailed')} <TextButton onPress={retry}>{w.buttons.retry}</TextButton></p> : null
      ) : (
        <>
          <Button icon="near" look="soft" act={found}>{m('townFind')}</Button>
          {trouble ? <p className="we-note" role="status">{trouble.text}{trouble.denied ? <> <TextButton onPress={() => void phone.settings()}>{w.buttons.openSettings}</TextButton></> : null}</p> : <p className="ws-sub">{t('townHint')}</p>}
        </>
      )}
      <p className="we-credit"><button type="button" onClick={() => void phone.url(TOWNS_CREDIT.url)}>{m('townCredit', { name: TOWNS_CREDIT.name, license: TOWNS_CREDIT.license })}</button></p>
    </Step>
  );
}

const LIKES: readonly (readonly [InterestId, IconName, number])[] = [
  ['coffee', 'cup', 60], ['breakfast', 'sun', 78], ['dinner', 'fork', 37], ['street_food', 'bike', 24], ['sweets', 'cake', 350], ['live_music', 'music', 293],
  ['clubs', 'glass', 318], ['art', 'image', 250], ['cinema', 'film', 230], ['markets', 'shop', 130], ['books', 'doc', 172], ['vinyl', 'coin', 195],
];
export function LikesAsk({ me, onNext, onBack }: AskProps & { me: Me }) {
  const t = useT(steps);
  const f = useFormat();
  const update = useMutation('profile.update');
  const problem = useProblem(update.error);
  const [mine, setMine] = useState<readonly InterestId[]>(me.interests);
  const box = useRef<HTMLDivElement>(null);
  const flip = (id: InterestId) => {
    const on = mine.includes(id);
    feel(on ? 'cofnij' : 'klocek');
    setMine(on ? mine.filter((one) => one !== id) : [...mine, id]);
  };
  const send = async () => {
    if (!mine.length) return onNext();
    const done = await update.run({ interests: [...mine] });
    if (!done.ok) return;
    // The order of places in „Odkrywaj” comes from the server and depends on this.
    data.refreshAll();
    onNext();
  };
  return (
    <Step ask={t('likesAsk')} sub={t('likesHint')} onBack={onBack} skip={{ word: t('later'), run: onNext }} onSubmit={() => void send()}
      foot={<>{problem ? <p className="we-note" role="alert">{`${problem.title}. ${problem.body}`}</p> : null}<Button arrow={!mine.length} busy={update.busy} onPress={() => void send()}>{mine.length ? t('likesCount', { count: mine.length }) : t('go')}</Button></>}>
      <div ref={box} className="ws-likes" role="group" aria-label={t('likesAsk')}>
        {LIKES.map(([id, icon, hue], i) => {
          const on = mine.includes(id);
          return <button key={id} type="button" role="checkbox" aria-checked={on} data-press="" data-odd={i % 2 || undefined} {...barwa(hue)} onClick={() => flip(id)}><Icon name={on ? 'check' : icon} size={22} weight={on ? 3.2 : 2.2} />{f.pick(INTERESTS[id].name)}</button>;
        })}
      </div>
    </Step>
  );
}

/** The photograph goes into the pin: the same window that all places have. */
export function FaceAsk({ me, onNext, onBack }: AskProps & { me: Me }) {
  const t = useT(steps);
  const w = glossary[useLocale()];
  const update = useMutation('profile.update');
  const { url } = useMedia(me.avatar);
  const [taking, setTaking] = useState(false);
  const [trouble, setTrouble] = useState<{ text: string; settings: boolean } | null>(null);
  const running = useRef(false);
  const room = useRef<HTMLDivElement>(null);
  const [high, setHigh] = useState(0);
  useEffect(() => (room.current ? watchSize(room.current, ({ h }) => setHigh(h)) : undefined), []);
  const take = async (from: 'camera' | 'library') => {
    if (running.current) return;
    running.current = true;
    setTaking(true);
    setTrouble(null);
    try {
      const photo = await getPhoto({ from, square: true, maxEdge: 800 });
      if (photo.status === 'denied') setTrouble({ text: w.permissions[from === 'camera' ? 'cameraPhoto' : 'photos'].off, settings: true });
      if (photo.status !== 'photo') return;
      const { ref } = await data.engine.media.upload(photo.file, 'avatar');
      const done = await update.run({ avatar: ref });
      if (!done.ok) throw done.error;
      feel('zgoda');
      burst(room.current, (room.current?.clientWidth ?? 0) / 2, high * 0.4, { hues: [92, 232, 355], count: 16 });
    } catch (error) {
      const why = describeError(error, undefined, data.serverNow());
      setTrouble({ text: `${why.title}. ${why.body}`, settings: false });
    } finally {
      running.current = false;
      setTaking(false);
    }
  };
  const size = Math.max(120, Math.min(236, high / 1.24));
  return (
    <Step ask={url ? t('faceDone') : t('faceAsk')} onBack={onBack} skip={url ? undefined : { word: t('later'), run: onNext }}
      foot={url ? <><Button arrow onPress={onNext}>{t('go')}</Button><TextButton disabled={taking} onPress={() => void take('library')}>{t('faceOther')}</TextButton></>
        : <><Button icon="camera" busy={taking} onPress={() => void take('camera')}>{taking ? t('photoWait') : t('camera')}</Button><Button look="soft" icon="image" disabled={taking} onPress={() => void take('library')}>{t('library')}</Button></>}>
      <div ref={room} className="ws-face">
        {high ? (url ? <Okno key={url} photo={url} size={size} tall={1.2} calmAt="none" /> : <span className="ws-face-none" style={{ width: size, height: size * 1.2, fontSize: size * 0.44 }}><svg viewBox="0 0 100 120" aria-hidden="true"><path d={FACE} /></svg><b>{initials(me.name)}</b></span>) : null}
      </div>
      {trouble ? <p className="we-note" role="alert">{trouble.text}{trouble.settings ? <> <TextButton onPress={() => void phone.settings()}>{w.buttons.openSettings}</TextButton></> : null}</p> : null}
    </Step>
  );
}
const FACE = 'M0 50C0 22.4 22.4 0 50 0S100 22.4 100 50V65.45C100 98.2 55 118.2 50 120C45 118.2 0 98.2 0 65.45Z';

export function NickAsk({ me, onNext, onBack }: AskProps & { me: Me }) {
  const t = useT(steps);
  const update = useMutation('profile.update');
  const [typed, setTyped] = useState(me.handle ?? '');
  const nick = cleanHandle(typed);
  const good = isHandle(nick);
  // Asked when the typing has stopped, not with every letter.
  const [asked, setAsked] = useState(nick);
  useEffect(() => {
    const timer = setTimeout(() => setAsked(nick), 320);
    return () => clearTimeout(timer);
  }, [nick]);
  const check = useQuery('profile.checkHandle', { handle: asked }, { enabled: good && isHandle(asked) });
  const state = good && asked === nick && check.status === 'ready' ? check.data.state : null;
  const problem = useProblem(update.error ?? (good && check.status === 'error' ? check.error : null));
  const free = state === 'free' || state === 'mine';
  const taken = state === 'taken';
  const heard = useRef<string | null>(null);
  useEffect(() => {
    if (!free || heard.current === nick) return;
    heard.current = nick;
    feel('zatrzask');
  }, [free, nick]);
  const send = async () => {
    if (!nick) return onNext();
    if (!free) return feel('odmowa');
    if (nick === me.handle || (await update.run({ handle: nick })).ok) onNext();
  };
  const rule = t('nickHint', { min: HANDLE.min, max: HANDLE.max });
  return (
    <Step ask={t('nickAsk')} onBack={onBack} skip={{ word: t('later'), run: onNext }} onSubmit={() => void send()}
      foot={<Button busy={update.busy} disabled={!free} onPress={() => void send()}>{t('nickKeep')}</Button>}>
      <Live label={t('nickLabel')} sample={t('nickSample')} value={typed} onChange={(value) => setTyped(value.replace(/\s/g, ''))} room="136px" most={92} focus="now" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" maxLength={HANDLE.max + 1}
        error={taken ? t('nickTaken') : problem ? `${problem.title}. ${problem.body}` : undefined}
        hint={free ? t('nickFree', { nick }) : good ? t('nickLooking') : rule} />
    </Step>
  );
}
