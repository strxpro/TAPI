/** What stands in the middle of each step. Every one can shrink into the black ball and grow out of it again (`stage.ts`). */
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { describeError, TOWNS_CREDIT, useMedia, useQuery, useTown, useTownSearch } from '../../api';
import type { HeardFrom, Me, Town } from '../../api/contract';
import { cleanHandle, HANDLE, HEARD_FROM, isHandle } from '../../config/business';
import { getPhoto, open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, IconButton, Nazwa, SwitchRow, TextButton, useAct, zoom, type SampleId } from '../../kit';
import { watchSize } from '../../kit/okno/watch';
import { CONSENTS, DOC_NAMES, type DocId } from '../../legal';
import { smooth } from '../../motion';
import { barwa } from '../../theme';
import { words as townWords } from '../miasto/words';
import { Live, type LiveProps } from '../wejscie/Live';
import { steps } from '../wejscie/start/copy';
import { copy } from './copy';
import { nickFrom } from './braki';
import { Thing } from './rzeczy';
import { middle, pop, span, type Part } from './stage';

/* ───────────────────────────────────────────── a name, letter by letter ── */

export function Words({ first, part, ...live }: LiveProps & { first?: string; part: Ref<Part> }) {
  const box = useRef<HTMLDivElement>(null);
  const middleOf = useRef({ x: 0, y: 0 });
  useImperativeHandle(part, () => ({
    /** The last letter rolls up into the ball; with nothing written yet, the place where the first one will stand. */
    spot() {
      const room = box.current?.querySelector('.we-live-room');
      const signs = [...(box.current?.querySelectorAll<HTMLElement>('.we-live-signs > span:not(:has(.we-live-gone))') ?? [])];
      const written = Boolean(live.value);
      const last = middle((written ? signs.at(-1) : signs[0])?.firstElementChild ?? room);
      const corner = middle(room);
      middleOf.current = { x: last.x - corner.x + corner.w / 2, y: last.y - corner.y + corner.h / 2 };
      return { x: last.x, y: last.y, s: 38, form: 0, stay: false };
    },
    draw(shown) {
      const gone = 1 - shown;
      const signs = box.current?.querySelectorAll<HTMLElement>('.we-live-signs > span');
      const count = signs?.length ?? 0;
      const { x, y } = middleOf.current;
      signs?.forEach((sign, i) => {
        // The first letter leaves first and runs over all the others.
        const late = count > 1 ? i / (count - 1) : 1;
        const g = 1 - smooth(gone, late * 0.4, 0.6 + late * 0.4);
        if (g >= 1) {
          sign.style.translate = sign.style.scale = sign.style.opacity = '';
          return;
        }
        sign.style.scale = Math.max(0.001, g).toFixed(3);
        sign.style.translate = `${(x * (1 - g)).toFixed(1)}px ${(y * (1 - g) - Math.sin(g * Math.PI) * 34).toFixed(1)}px`;
        sign.style.opacity = g < 0.12 ? '0' : '';
      });
      const note = box.current?.querySelector<HTMLElement>('.we-note');
      if (note) note.style.opacity = shown >= 1 ? '' : smooth(shown, 0.5, 1).toFixed(3);
      const above = box.current?.querySelector<HTMLElement>('.rj-first');
      if (above) {
        const n = pop(span(shown, 0.15, 0.85));
        above.style.transform = n === 1 ? '' : `translateY(${((1 - n) * 70).toFixed(1)}px) scale(${Math.max(0.001, n).toFixed(3)})`;
        above.style.opacity = smooth(shown, 0.15, 0.45).toFixed(3);
      }
    },
  }), [live.value]);
  return (
    <div ref={box} className="rj-words">
      {first ? <div className="rj-first" aria-hidden="true"><Nazwa as="span" lines={1} max={46 / zoom()}>{first}</Nazwa></div> : null}
      <Live {...live} />
    </div>
  );
}

/* ───────────────────────────────────────────────────────────── the town ── */

export function Miasto({ part, typed, onType, onPick, onHop, onMoved }: { part: Ref<Part>; typed: string; onType(value: string): void; onPick(town: Town): void; onHop(): void; onMoved(): void }) {
  const t = useT(copy);
  const s = useT(steps);
  const m = useT(townWords);
  const f = useFormat();
  const w = glossary[useLocale()];
  const { town, find } = useTown();
  const { towns, guessed, failed, retry } = useTownSearch(typed);
  const [trouble, setTrouble] = useState<{ text: string; denied: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const typing = typed.trim().length > 0;
  const found = useAct(async () => {
    setTrouble(null);
    const how = await find();
    if (how === 'ok') {
      onHop();
      return true;
    }
    feel('odmowa');
    setTrouble({ text: m(how === 'denied' ? 'townDenied' : how === 'disabled' ? 'townOff' : how === 'abroad' ? 'townAbroad' : 'townSlow'), denied: how === 'denied' });
    return false;
  }, { busy: m('townFinding'), done: m('townFound') });
  const room = useRef<HTMLDivElement>(null);
  const moved = useRef(onMoved);
  moved.current = onMoved;
  // A huge pin while there is room for it; as soon as something is being looked for it jumps beside the question.
  useImperativeHandle(part, () => ({ spot: () => ({ ...(roomSpot(room.current) ?? pinSpot(box.current)), form: 1, stay: true }), draw: (shown) => rise(box.current, shown) }), []);
  useLayoutEffect(() => {
    moved.current();
    return room.current ? watchSize(room.current, () => moved.current()) : undefined;
  }, [typing]);
  return (
    <div ref={box} className="rj-col">
      <Live label={s('townLabel')} sample={f.pick(town.name)} value={typed} onChange={(value) => { onType(value); onHop(); }} room="clamp(62px, calc((100vh - var(--kb, 0px)) * 0.16), 128px)" most={96} autoComplete="off" autoCorrect="off" autoCapitalize="words" spellCheck={false} enterKeyHint="go" />
      {typing ? (
        towns?.length ? (
          <>{guessed ? <p className="we-note" role="status">{m('townGuess')}</p> : null}<ul className="rj-rows" aria-live="polite" aria-label={t('townAsk')}>{towns.slice(0, 4).map((one) => (
            <li key={one.id}><button type="button" data-press="" onClick={() => onPick(one)}><Icon name="pin" size={22} weight={2.2} /><b>{f.pick(one.name)}</b><small>{f.pick(one.region)}</small></button></li>
          ))}</ul></>
        ) : failed ? <p className="we-note">{m('townFailed')} <TextButton onPress={retry}>{w.buttons.retry}</TextButton></p> : towns ? <p className="we-note">{m('townNone')}</p> : null
      ) : (
        <>
          <Button icon="near" look="soft" act={found}>{m('townFind')}</Button>
          {trouble ? <p className="we-note" role="status">{trouble.text}{trouble.denied ? <> <TextButton onPress={() => void phone.settings()}>{w.buttons.openSettings}</TextButton></> : null}</p> : null}
        </>
      )}
      {typing ? null : <div ref={room} className="rj-room" />}
      <p className="rj-credit"><button type="button" onClick={() => void phone.url(TOWNS_CREDIT.url)}>{m('townCredit', { name: TOWNS_CREDIT.name, license: TOWNS_CREDIT.license })}</button></p>
    </div>
  );
}
/** In the middle of free room, as big as it allows. */
function roomSpot(room: Element | null, least = 104): { x: number; y: number; s: number } | null {
  const { x, y, w, h } = middle(room);
  return h < least ? null : { x, y, s: Math.min(232, w * 0.64, h / 1.14) };
}
/** The pin stands in the corner beside the question. */
function pinSpot(el: Element | null): { x: number; y: number; s: number } {
  const place = middle(el?.closest('.rj-step')?.querySelector('.rj-pin-place'));
  return { ...place, s: place.w };
}
/** The things of a step come up one after another. */
function rise(box: HTMLElement | null, shown: number): void {
  [...(box?.children ?? [])].forEach((el, i) => {
    if (!(el instanceof HTMLElement)) return;
    const n = pop(span(shown, Math.min(0.4, i * 0.12), Math.min(1, 0.62 + i * 0.12)));
    el.style.transform = n === 1 ? '' : `translateY(${((1 - n) * 46).toFixed(1)}px) scale(${(0.86 + 0.14 * n).toFixed(3)})`;
    el.style.opacity = shown >= 1 ? '' : smooth(shown, Math.min(0.4, i * 0.12), Math.min(1, 0.5 + i * 0.12)).toFixed(3);
  });
}

/* ───────────────────────────────────────────── where from: six big tiles ── */

const WAYS: Record<HeardFrom, { hue: number; cut?: readonly [SampleId, number, number]; drawn?: 'heart' | 'play' | 'sign'; size: number }> = {
  friend: { hue: 293, cut: ['rzecz-kapelusz', 220, 174], size: 92 },
  instagram: { hue: 325, drawn: 'heart', size: 84 },
  tiktok: { hue: 203, drawn: 'play', size: 84 },
  sticker: { hue: 92, drawn: 'sign', size: 84 },
  venue: { hue: 22, cut: ['wycinek-burger', 768, 860], size: 124 },
  other: { hue: 125, cut: ['rzecz-rower', 420, 259], size: 116 },
};
export function Skad({ value, onPick, part }: { value: HeardFrom | null; onPick(from: HeardFrom): void; part: Ref<Part> }) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  const spots = useRef<{ x: number; y: number }[]>([]);
  const chosen = useRef(value);
  chosen.current = value;
  useImperativeHandle(part, () => ({
    /** All of them fall out of one pin; on the way on only the chosen one rolls up. */
    spot() {
      const tiles = [...(box.current?.children ?? [])].map(middle);
      const own = chosen.current ? tiles[HEARD_FROM.indexOf(chosen.current)] : undefined;
      const all = middle(box.current);
      const to = own ?? all;
      spots.current = tiles.map(({ x, y }) => ({ x: to.x - x, y: to.y - y }));
      return { x: to.x, y: to.y, s: 44, form: 0, stay: false };
    },
    draw(shown, leaving) {
      [...(box.current?.children ?? [])].forEach((el, i) => {
        if (!(el instanceof HTMLElement)) return;
        const by = spots.current[i] ?? { x: 0, y: 0 };
        const mine = leaving && chosen.current !== null;
        const own = mine && HEARD_FROM[i] === chosen.current;
        const n = mine ? (own ? smooth(shown, 0, 0.8) : smooth(shown, 0.45, 1)) : pop(span(shown, i * 0.07, 0.62 + i * 0.07));
        const out = mine ? 0 : 1 - n;
        el.style.transform = shown >= 1 ? '' : `translate(${(by.x * out).toFixed(1)}px,${(by.y * out - Math.sin(Math.min(1, n) * Math.PI) * (mine ? 0 : 26)).toFixed(1)}px) rotate(${((1 - n) * (i % 2 ? 24 : -24)).toFixed(1)}deg) scale(${Math.max(0.001, n).toFixed(3)})`;
      });
    },
  }), []);
  return (
    <div ref={box} className="rj-ways" role="radiogroup" aria-label={t('heardAsk')}>
      {HEARD_FROM.map((from, i) => {
        const { hue, cut, drawn, size } = WAYS[from];
        return (
          <button key={from} type="button" role="radio" aria-checked={value === from} data-press="" data-odd={i % 2 || undefined} {...barwa(hue)} onClick={() => onPick(from)}>
            <b>{t(from)}</b><small>{t(`${from}Say`)}</small>
            <span className="rj-way-thing" data-from={from}>{cut ? <Thing thing={{ cut }} size={size} /> : drawn ? <svg className="rysunek" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">{DRAWN[drawn]}</svg> : null}</span>
          </button>
        );
      })}
    </div>
  );
}
const DRAWN: Record<'heart' | 'play' | 'sign', ReactNode> = {
  heart: <><path className="w" d="M24 6h52a16 16 0 0 1 16 16v38a16 16 0 0 1-16 16H52L32 95V76h-8A16 16 0 0 1 8 60V22A16 16 0 0 1 24 6z" /><path className="a" d="M50 66C32 54 27 46 27 38a11.500 11.500 0 0 1 23-4 11.500 11.500 0 0 1 23 4c0 8-5 16-23 28z" /><path className="b" d="M61.500 26A11.500 11.500 0 0 1 73 38c0 8-5 16-23 28 9-10 17-22 11.500-40z" opacity=".22" /></>,
  play: <><rect className="b" x="22" y="2" width="56" height="96" rx="13" /><rect className="w" x="28" y="9" width="44" height="82" rx="7" /><path className="a" d="M40 34v30a4 4 0 0 0 6 3.400l24-14.500a4 4 0 0 0 0-7L46 30.600a4 4 0 0 0-6 3.400z" /><path className="b" d="M46 67.400 70 53a4 4 0 0 0 0-7l-6-3.500c1 8-6 18-22 24.500a4 4 0 0 0 4 .400z" opacity=".25" /></>,
  sign: <><path className="b" d="M14 88h72a6 6 0 0 1 6 6v2H8v-2a6 6 0 0 1 6-6z" /><path className="w" d="M50 4c22 0 38 15 38 37 0 27-20 42-38 49-18-7-38-22-38-49C12 19 28 4 50 4z" /><path className="b" d="M38 24h12v12h14v11H50v11c0 5 3 7 8 7h6v11h-8c-12 0-18-6-18-17V47h-8V36h8z" /><circle className="a" cx="64" cy="25" r="7" /></>,
};

/* ─────────────────────────────────────────────────── the face and the nick ── */

export interface TwarzProps {
  me: Me;
  name: string;
  nick: string;
  onNick(nick: string): void;
  onPhoto(photo: { file: Blob; url: string }): void;
  /** The nick may be taken as it is written now. */
  onFree(free: boolean): void;
  error?: string | undefined;
  onMoved(): void;
  part: Ref<Part>;
}
export function Twarz({ me, name, nick: typed, onNick, onPhoto, onFree, error, onMoved, part }: TwarzProps) {
  const t = useT(steps);
  const w = glossary[useLocale()];
  const box = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const [taking, setTaking] = useState<'camera' | 'library' | null>(null);
  const [trouble, setTrouble] = useState<{ text: string; settings: boolean } | null>(null);
  const nick = cleanHandle(typed);
  const good = isHandle(nick);
  const [asked, setAsked] = useState(nick);
  useEffect(() => {
    const timer = setTimeout(() => setAsked(nick), 320);
    return () => clearTimeout(timer);
  }, [nick]);
  const check = useQuery('profile.checkHandle', { handle: asked }, { enabled: good && isHandle(asked) });
  const state = good && asked === nick && check.status === 'ready' ? check.data.state : null;
  const free = state === 'free' || state === 'mine';
  const latest = useRef({ onFree, onMoved });
  latest.current = { onFree, onMoved };
  useEffect(() => {
    latest.current.onFree(free);
    if (free) feel('zatrzask');
  }, [free, nick]);
  // One idea ready to take, the first that is free.
  // „Bo” alone is too short for a nick, with a number it is not.
  const [turn, setTurn] = useState(() => (nickFrom(name, 0, me.id) ? 0 : 1));
  const idea = me.handle ? '' : nickFrom(name, turn, me.id);
  const ideaCheck = useQuery('profile.checkHandle', { handle: idea }, { enabled: Boolean(idea) && !typed });
  const ideaFree = ideaCheck.status === 'ready' && ideaCheck.data.state === 'free';
  useEffect(() => {
    if (ideaCheck.status === 'ready' && ideaCheck.data.state !== 'free' && turn < 4) setTurn(turn + 1);
  }, [ideaCheck.status, ideaCheck.data, turn]);

  useImperativeHandle(part, () => ({
    spot() {
      const { x, y, w: wide, h } = middle(room.current);
      return { x, y, s: h ? Math.max(72, Math.min(232, h / 1.08, wide * 0.62)) : 0, form: 1, stay: true };
    },
    draw: (shown) => rise(box.current, shown),
  }), []);
  useLayoutEffect(() => (room.current ? watchSize(room.current, () => latest.current.onMoved()) : undefined), []);
  const take = async (from: 'camera' | 'library') => {
    if (taking) return;
    setTaking(from);
    setTrouble(null);
    try {
      const photo = await getPhoto({ from, square: true, maxEdge: 800 });
      if (photo.status === 'denied') setTrouble({ text: w.permissions[from === 'camera' ? 'cameraPhoto' : 'photos'].off, settings: true });
      if (photo.status !== 'photo') return;
      onPhoto({ file: photo.file, url: URL.createObjectURL(photo.file) });
      feel('zgoda');
    } catch (failed) {
      const why = describeError(failed, undefined, Date.now());
      setTrouble({ text: `${why.title}. ${why.body}`, settings: false });
    } finally {
      setTaking(null);
    }
  };
  const unchecked = good && check.status === 'error' ? describeError(check.error, undefined, Date.now()).title : undefined;
  return (
    <div ref={box} className="rj-col rj-face">
      <div ref={room} className="rj-face-room">
        <IconButton icon="camera" size={60} look="ink" label={t('camera')} busy={taking === 'camera'} onPress={() => void take('camera')} />
        <IconButton icon="image" size={60} look="ink" label={t('library')} busy={taking === 'library'} onPress={() => void take('library')} />
      </div>
      {trouble ? <p className="we-note" role="alert">{trouble.text}{trouble.settings ? <> <TextButton onPress={() => void phone.settings()}>{w.buttons.openSettings}</TextButton></> : null}</p> : null}
      <Live label={t('nickAsk')} sample={idea || t('nickSample')} value={typed} onChange={(value) => onNick(value.replace(/\s/g, ''))} room="clamp(54px, 10vh, 84px)" most={64} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" maxLength={HANDLE.max + 1}
        error={error ?? (state === 'taken' ? t('nickTaken') : unchecked)} hint={!typed ? undefined : free ? t('nickFree', { nick }) : good ? t('nickLooking') : t('nickHint', { min: HANDLE.min, max: HANDLE.max })} />
      {!typed && ideaFree ? <Button look="soft" size="small" onPress={() => onNick(idea)}>{`@${idea}`}</Button> : null}
    </div>
  );
}
/** The face inside the pin: my photo, or the first letter. */
export function Buzia({ me, name, url }: { me: Me; name: string; url: string | null }) {
  const saved = useMedia(url ? null : me.avatar);
  const shown = url ?? saved.url;
  return shown ? <img key={shown} src={shown} alt="" draggable={false} /> : <b>{[...(name.trim() || me.name || 'T')][0]?.toLocaleUpperCase()}</b>;
}

/* ─────────────────────────────────────────────────────────── the consents ── */

export function Zgody({ terms, onTerms, offers, onOffers, onDoc, part }: { terms: boolean; onTerms(value: boolean): void; offers: boolean; onOffers(value: boolean): void; onDoc(id: DocId): void; part: Ref<Part> }) {
  const t = useT(copy);
  const f = useFormat();
  const box = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  useImperativeHandle(part, () => ({
    spot: () => ({ ...(roomSpot(room.current, 62) ?? { ...middle(room.current), s: 0 }), form: 1, stay: true }),
    draw: (shown) => rise(box.current, shown),
  }), []);
  const doc = f.pick(DOC_NAMES.terms);
  return (
    <div ref={box} className="rj-col rj-ticks">
      <div ref={room} className="rj-room" />
      <button type="button" role="checkbox" aria-checked={terms} className="rj-tick" data-press="" onClick={() => { feel(terms ? 'cofnij' : 'stempel'); onTerms(!terms); }}>
        <i>{terms ? <Icon name="check" size={46} weight={3.8} /> : null}</i><span>{f.pick(CONSENTS.terms.label).replace('{doc}', doc)}</span>
      </button>
      <div className="rj-docs"><TextButton onPress={() => onDoc('terms')}>{doc[0]!.toLocaleUpperCase() + doc.slice(1)}</TextButton><TextButton onPress={() => onDoc('privacy')}>{t('docs')}</TextButton></div>
      <SwitchRow value={offers} onChange={onOffers} sub={CONSENTS.offers.detail ? f.pick(CONSENTS.offers.detail) : undefined}>{f.pick(CONSENTS.offers.label)}</SwitchRow>
    </div>
  );
}
