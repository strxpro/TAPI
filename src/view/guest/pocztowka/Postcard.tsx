/** One screen, one card: it puts itself together, turns over under the finger and goes out in four ways. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { data, isApiError } from '../../api';
import { shareImage, storage } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { Button, Empty, feel, fitName, Icon, IconButton, Offline, PinShape, Problem, say, Screen, useAct, widthOf, type IconName } from '../../kit';
import { whenLetters } from '../../kit/okno/measure';
import type { Mini } from '../../map/mini';
import { miniOf } from '../../map/minis';
import { router, sheets } from '../../shell/app';
import { useFullScreen } from '../../shell/bar';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import type { Shot } from '../relacje/photo';
import { artOf, type Art } from './art';
import { Card, type CardHandle, type Show } from './Card';
import { copy } from './copy';
import { handCard, keepCard } from './hand';
import { faceOf } from './look';
import { printCard, printStory, STORY, type Words } from './picture';
import { planOf, TALL, type Plan } from './plan';
import { useCard, type CardOfDay } from './useCard';
import './pocztowka.css';

/** The colour of the room while nobody knows yet whose card it is. */
const QUIET_HUE = 293;
/** The sentence of a day stays while the app is open, also when the card has been closed. */
const written = new Map<string, string>();
/** The ice breaks once for every day and every new place of it; then the card just comes. */
const SEEN = 'tapi.postcard.seen';

export default function Postcard({ params, entryKey, active }: ScreenProps<'guest.postcard'>) {
  const t = useT(copy);
  const found = useCard(params.day);
  const { card } = found;
  const hue = card ? faceOf(card.day) : QUIET_HUE;
  useFullScreen(entryKey);
  useLight(entryKey, hue);
  // Whoever is back here has not put the card anywhere.
  useEffect(() => { if (active) keepCard(); }, [active]);
  const close = () => { feel('cofnij'); void router.back(); };
  const [back, setBack] = useState(false);
  const turn = useRef<CardHandle>(null);
  return (
    <div className="pz-page" {...barwa(hue)}>
      <Screen ground="glow" nav={false}>
        <header className="pz-top">
          {card ? <button type="button" className="pz-flip" data-press="" onClick={() => turn.current?.turn()}><Icon name="refresh" size={19} weight={2.6} />{t(back ? 'front' : 'turn')}</button> : <span />}
          <IconButton icon="close" look="ink" label={t('close')} onPress={close} />
        </header>
        {card ? <Table key={`${card.day.day} ${card.day.stops.length}`} card={card} active={active} handle={turn} onSide={setBack} />
          : found.status === 'loading' ? <div className="pz-room"><Pin /></div>
          : found.status === 'error' ? <div className="pz-word">{isApiError(found.error, 'offline') ? <Offline onAgain={found.again} /> : <Problem title={t('failed')} onAgain={found.again} />}</div>
          : <div className="pz-word"><Empty title={t('none')} next={{ name: t('tap'), onPress: () => router.select('guest.tap') }}>{t('noneText')}</Empty></div>}
      </Screen>
    </div>
  );
}

/** The pin that the card comes out of. */
const Pin = () => <span className="pz-wait" role="status"><PinShape size={74} /></span>;

interface Ready {
  arts: Art[];
  mini: Mini | null;
}

function Table({ card, active, handle, onSide }: { card: CardOfDay; active: boolean; handle: RefObject<CardHandle | null>; onSide(back: boolean): void }) {
  const t = useT(copy);
  const f = useFormat();
  const { day, town, at, trail } = card;
  const room = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const [over, setOver] = useState(false);
  const [text, setText] = useState(() => written.get(day.day) ?? '');
  const mark = `${data.session()?.me?.id};${day.day};${day.stops.length}`;
  const [show] = useState<Show>(() => (storage.get(SEEN) === mark ? 'short' : 'whole'));

  useLayoutEffect(() => {
    const el = room.current;
    if (!el) return;
    const measure = () => {
      // The keyboard takes room away for a moment; the card stays as it is under it.
      if (document.activeElement instanceof HTMLTextAreaElement) return;
      const w = Math.floor(Math.min(el.clientWidth, el.clientHeight / TALL, 440));
      if (w > 0) setBox((now) => (now?.w === w ? now : { w, h: Math.round(w * TALL) }));
    };
    measure();
    const eye = new ResizeObserver(measure);
    eye.observe(el);
    return () => eye.disconnect();
  }, []);
  useEffect(() => {
    let here = true;
    void Promise.all([Promise.all(day.stops.map(({ venue }) => artOf(venue))), miniOf(town.id), whenLetters]).then(([arts, known]) => { if (here) setReady({ arts, mini: known?.mini ?? null }); });
    return () => { here = false; };
  }, [day, town.id]);

  const words = useMemo((): Words => {
    const sample = day.stops.some(({ venue }) => venue.sample);
    const date = f.date(day.day, 'weekday');
    const [points, unit] = f.points(day.earned, { sign: true }).split(/\s(?=\D+$)/) as [string, string?];
    return { date: sample ? `${t('sample')} · ${date}` : date, count: f.number(day.stops.length), places: t('places', { count: day.stops.length }), fresh: day.fresh && day.fresh < day.stops.length ? t('fresh', { count: day.fresh }) : null, points, unit: unit ?? '' };
  }, [day, f, t]);
  const plan = useCallback((w: number, h: number): Plan => planOf({
    w, h, town: at, stops: day.stops.map(({ venue: { name }, lat, lng }) => ({ name, lat, lng })), measure: widthOf, title: (width, space) => fitName(f.pick(town.name), width, space),
  }), [at, day, town, f]);
  const mine = useMemo(() => (box && ready ? plan(box.w, box.h) : null), [box, ready, plan]);
  const say_ = (next: string) => { written.set(day.day, next); setText(next); };

  /* ── out of the app ── */
  const sentence = text.trim();
  const print = useCallback(async (as: 'card' | 'story'): Promise<Shot> => {
    if (!ready) throw new Error('not drawn yet');
    const made = { day, plan: plan(360, 360 * TALL), arts: ready.arts, mini: ready.mini, trail, words };
    return as === 'card' ? { file: await printCard(made, 3), width: 1080, height: 1080 * TALL } : { file: await printStory(made, sentence !== ''), width: STORY.w, height: STORY.h };
  }, [plan, ready, day, trail, words, sentence]);
  const broken = () => { say(t('noPicture'), { urgent: true }); return false; };
  const send = useAct(async () => {
    try {
      const { file } = await print('card');
      const photo = await data.engine.media.upload(file, 'talk');
      const done = await sheets.ask('talk-to', { what: 'photo', photo, ...(sentence && { text: sentence }) });
      return Boolean(done);
    } catch { return broken(); }
  }, { busy: t('making'), done: t('sent') });
  const [busy, setBusy] = useState<Way | null>(null);
  const out = async (way: Way) => {
    if (busy) return;
    feel('dotyk');
    setBusy(way);
    try {
      if (way === 'save') {
        const { file } = await print('card');
        await shareImage(file, `tapi-${town.id}-${day.day}`, t('title'));
      } else if (way === 'story') {
        handCard({ to: 'story', shot: await print('story'), text: sentence });
        router.push('guest.moment-new', {});
      } else {
        const chosen = await sheets.ask('postcard-capsule', {});
        if (!chosen) return;
        handCard({ to: 'capsule', shot: await print('card'), text: sentence });
        if (chosen.capsuleId) router.push('guest.capsule', { capsuleId: chosen.capsuleId });
        else router.push('guest.capsule-new', {});
      }
    } catch { broken(); } finally { setBusy(null); }
  };
  const label = t('card', { town: f.pick(town.name), date: f.date(day.day, 'weekday'), places: `${words.count} ${words.places}: ${day.stops.map(({ venue }) => venue.name).join(', ')}`, points: f.points(day.earned) });
  return (
    <>
      <div ref={room} className="pz-room" data-still={active ? undefined : ''}>
        {mine && ready ? <Card key={mine.w} ref={handle} card={card} plan={mine} arts={ready.arts} mini={ready.mini} words={words} show={over ? 'short' : show} label={label} text={text} onText={say_} onSide={onSide}
          onOver={() => { setOver(true); void storage.set(SEEN, mark); }} /> : <Pin />}
      </div>
      <footer className="pz-out" data-in={over || show === 'short' ? '' : undefined}>
        <Button act={send} arrow>{t('send')}</Button>
        <div>{WAYS.map(([way, icon, name]) => <button key={way} type="button" data-press="" aria-busy={busy === way || undefined} disabled={busy !== null || !ready} onClick={() => void out(way)}><Icon name={icon} size={24} weight={2.2} /><b>{t(name)}</b></button>)}</div>
      </footer>
    </>
  );
}
type Way = 'story' | 'capsule' | 'save';
const WAYS = [['story', 'camera', 'story'], ['capsule', 'clock', 'capsule'], ['save', 'download', 'save']] as const satisfies readonly (readonly [Way, IconName, string])[];
