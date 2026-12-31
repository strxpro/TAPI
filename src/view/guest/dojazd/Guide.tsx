/**
 * „Prowadź w TAPI”: the streets from behind the ball, an arrow made of rubber and one sentence. With the phone's place the ball
 * goes where the guest goes; without it this is a preview from the middle of the town, and says so.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { metresBetween, useQuery, useTown } from '../../api';
import type { LatLng } from '../../api/contract';
import { send } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, Nazwa, useAct } from '../../kit';
import { follow, minutesOf, nextTurn, spotAt, wholeM } from '../../map/streets';
import { clamp, useDrag } from '../../motion';
import { router, sheets } from '../../shell/app';
import { useFullScreen, useNoAvatar } from '../../shell/bar';
import type { ScreenProps } from '../../shell/routes';
import { barwa, hueFor } from '../../theme';
import { writeTo } from '../ekipa/go';
import { endGoing, setGoing } from '../mapa/going';
import { Arrow } from './Arrow';
import { copy } from './copy';
import { useStart } from './from';
import { Face, Goal } from './Land';
import { Scene, type SceneHandle } from './Scene';
import { Kulka, Pojazd, TRAVEL_HUE } from './things';
import { useWay } from './trail';
import './guide.css';

/** The phone is asked for its place so often on the way, ms. */
const EVERY = 2_000;
/** Farther from the ribbon than this, twice in a row: another way. */
const ASTRAY = 35;
/** So near one stands at the door, m. */
const THERE = 28;
/** Before a turn the hand feels it, m. */
const SOON = 30;
const NOW = 12;
/** The first steps are shown, so that one sees that the ground moves. */
const SHOW_M = 34;
const MINUTE = 60_000;
/** The words change at most every so many metres. */
const STEP = 5;

export default function Guide({ params, active, entryKey }: ScreenProps<'guest.guide'>) {
  const t = useT(copy);
  const f = useFormat();
  const { town } = useTown();
  useFullScreen(entryKey);
  useNoAvatar(entryKey);
  useEffect(() => {
    if (!active) return;
    send('screen.hold', { awake: true });
    return () => send('screen.hold', { awake: false });
  }, [active]);

  const [mode, setMode] = useState<'walk' | 'bike'>(params.mode === 'bike' ? 'bike' : 'walk');
  const { me, from, middle, busy, ask } = useStart(town, active, EVERY);
  const [origin, setOrigin] = useState<{ at: LatLng; live: boolean }>(() => ({ at: from, live: !middle }));
  const found = useWay(town.id, origin.at, params, mode);
  const { way } = found;
  const pin = useQuery('venues.pins', { town: town.id }).data?.find((one) => one.id === params.venueId || (one.lat === params.lat && one.lng === params.lng));
  const person = useMemo(() => (params.person ? { id: params.person, name: params.name } : null), [params.person, params.name]);
  const hue = hueFor(pin ?? (person ? { id: person.id } : 203));

  const scene = useRef<SceneHandle>(null);
  const [m, setM] = useState(0);
  const [close, setClose] = useState(false);
  const [loose, setLoose] = useState(false);
  const [touched, setTouched] = useState(false);
  const [arrived, setArrived] = useState(false);

  /* ── where the phone is on the way ── */

  const spot = useMemo(() => (me && found.known ? found.known.streets.plane(me) : null), [me, found.known]);
  const last = useRef<number | undefined>(undefined);
  const lost = useRef(0);
  const [again, setAgain] = useState(false);
  useEffect(() => {
    if (!again) return;
    const timer = setTimeout(() => setAgain(false), 3200);
    return () => clearTimeout(timer);
  }, [again]);
  const on = useMemo(() => (way && spot && origin.live ? follow(way, spot, last.current) : null), [way, spot, origin.live]);
  useEffect(() => {
    if (!me) return;
    if (!origin.live) {
      last.current = undefined;
      return setOrigin({ at: me, live: true });
    }
    if (!on || arrived) return;
    last.current = on.m;
    lost.current = on.aside > Math.max(ASTRAY, me.accuracyM) ? lost.current + 1 : 0;
    if (lost.current < 2) return;
    lost.current = 0;
    last.current = undefined;
    feel('przeskok');
    setAgain(true);
    setOrigin({ at: me, live: true });
  }, [me, on, origin.live, arrived]);
  const door = me ? metresBetween(me, params) : null;
  useEffect(() => {
    if (arrived || door === null || !me || !origin.live || door > THERE + Math.min(20, me.accuracyM * 0.5)) return;
    setArrived(true);
    setLoose(false);
    if (way) scene.current?.roll(way.metres);
    feel('stempel');
    setTimeout(() => feel('punkty'), 260);
  }, [arrived, door, me, origin.live, way]);

  // The first steps by itself; a finger may take it at any moment.
  useEffect(() => {
    setM(0);
    told.current = null;
    if (!way || origin.live) return;
    const timer = setTimeout(() => scene.current?.roll(Math.min(SHOW_M, way.metres / 2)), 700);
    return () => clearTimeout(timer);
  }, [way, origin.live]);

  /* ── what is said ── */

  const turn = way ? nextTurn(way, m) : null;
  const toTurn = turn ? turn.m - m : null;
  const told = useRef<{ m: number; soon: boolean } | null>(null);
  const onMove = useCallback((now: number, near: boolean) => { setM(now - (now % STEP)); setClose(near); }, []);
  useEffect(() => {
    if (!turn) return;
    const before = told.current;
    // The corner is behind: the next one is another.
    if (before && before.m !== turn.m && turn.m > before.m) feel('zatrzask');
    const soon = turn.m - m <= SOON;
    if (soon && !(before?.m === turn.m && before.soon)) feel('prog');
    told.current = { m: turn.m, soon };
  }, [turn, m]);

  const straight = !way ? null : me && !loose && door !== null ? door : Math.hypot(way.to.x - spotAt(way, m).x, way.to.y - spotAt(way, m).y);
  const left = way ? Math.max(0, wholeM(way) - m) : 0;
  const atEnd = Boolean(way && m >= way.metres - STEP);
  const minutes = minutesOf(left, mode);
  const end = () => {
    feel('cofnij');
    endGoing();
    void router.back();
  };
  const change = (next: 'walk' | 'bike') => {
    if (next === mode) return;
    feel('przeskok');
    setMode(next);
    setGoing({ ...params, mode: next });
  };
  const maps = () => (feel('dotyk'), sheets.open('way', { lat: params.lat, lng: params.lng, name: params.name, distanceM: door, ...(person && { person }) }));
  const side = !turn || (toTurn ?? 0) > 400 ? 'ahead' : turn.side;
  const write = useAct(() => (person ? writeTo(person.id) : false));
  const goal = <Goal size={84}><Face pin={pin} person={person} size={66} /></Goal>;
  const done = arrived || (atEnd && !(me && !loose));

  return (
    <div className="gd" data-morph="way-guide" data-close={close || undefined} data-done={done || undefined} {...barwa(hue)}>
      {found.state === 'way' ? (
        <Scene
          ref={scene} found={found} hue={hue} ribbon={TRAVEL_HUE[mode]} live={on?.m ?? null} loose={loose} aside={on && on.aside > 6 && on.aside < ASTRAY ? spot : null} still={arrived} goal={goal}
          onMove={onMove} onLoose={() => setLoose(true)} onTouched={() => setTouched(true)}
        />
      ) : <div className="gd-blank">{found.state === 'opening' ? <Kulka size={96} /> : goal}</div>}

      <header className="gd-hud" role="status">
        {found.state === 'opening' ? <p className="gd-one">{t('opening')}</p>
          : !way ? <div className="gd-words"><strong>{t('noWay')}</strong><span>{t('noWayText')}</span></div>
            : done ? <div className="gd-words gd-there"><strong>{t(arrived ? 'arrived' : 'itsHere')}</strong><span>{t(arrived ? 'arrivedText' : 'itsHereText', { name: params.name })}</span></div>
              : close ? <div className="gd-last"><strong>{f.distance(straight ?? left)}</strong><span>{t('closeText')}</span></div>
                : (
                  <>
                    <Arrow side={side} near={toTurn !== null && toTurn <= SOON} />
                    <div className="gd-words">
                      <small>{again ? t('again') : toTurn === null ? t('on', { distance: f.distance(left) }) : toTurn <= NOW ? t('now') : t(side === 'ahead' ? 'on' : 'in', { distance: f.distance(toTurn) })}</small>
                      <strong>{t(turn ? side : 'aheadGoal')}</strong>
                      {side !== 'ahead' && turn?.street ? <span><Nazwa max={18} lines={1}>{turn.street}</Nazwa></span> : null}
                    </div>
                  </>
                )}
      </header>
      {arrived ? <Burst /> : null}

      <footer className="gd-foot">
        {done && way ? (
          <div className="gd-next">
            {arrived && person ? <Button act={write}>{t('write')}</Button>
              : arrived && pin ? <Button onPress={() => (feel('dotyk'), endGoing(), router.select('guest.tap'))}>{t('tapStand')}</Button> : null}
            {pin ? <Button look={arrived ? 'quiet' : 'main'} onPress={() => (feel('dotyk'), endGoing(), router.push('guest.venue', { venueId: pin.id }))}>{t('toPlace')}</Button> : null}
          </div>
        ) : way ? (
          <>
            <Track share={way.metres ? m / way.metres : 0} hue={TRAVEL_HUE[mode]} label={t('way')} text={t('leftM', { distance: f.distance(left) })} onHold={(part) => { setTouched(true); if (on) setLoose(true); scene.current?.hold(part * way.metres); }} />
            <p className="gd-facts"><b>{f.duration(minutes)}</b><span>{t('leftM', { distance: f.distance(left) })}<br />{t('at', { time: f.time(new Date(Date.now() + minutes * MINUTE).toISOString()) })}</span></p>
          </>
        ) : null}
        {way && !arrived ? (
          middle ? (
            <div className="gd-say"><span>{touched ? t('preview') : t('previewHow')}</span><Button look="soft" size="small" busy={busy} onPress={() => (feel('dotyk'), void ask())}>{t('withMe')}</Button></div>
          ) : loose ? <Button look="soft" icon="near" onPress={() => (feel('zatrzask'), setLoose(false))}>{t('backToMe')}</Button>
            : me && me.accuracyM > 60 ? <p className="gd-weak">{t('weak')}</p> : null
        ) : null}
        <div className="gd-do">
          <button type="button" className="gd-round" data-press="" aria-label={t('end')} onClick={end}><Icon name="close" size={24} weight={2.6} /></button>
          {way && !done ? (
            <div className="gd-modes" role="radiogroup" aria-label={t('how')} data-at={mode}>
              {(['walk', 'bike'] as const).map((one) => <button key={one} type="button" role="radio" data-press="" aria-checked={one === mode} aria-label={t(one === 'walk' ? 'byFoot' : 'byBike')} onClick={() => change(one)}><Pojazd travel={one} size={54} /></button>)}
            </div>
          ) : done && !arrived ? <button type="button" className="gd-again" data-press="" onClick={() => (feel('cofnij'), scene.current?.roll(0))}>{t('fromStart')}</button> : <span />}
          <button type="button" className="gd-round" data-press="" aria-label={t('other')} onClick={maps}><Icon name="map" size={24} weight={2.3} /></button>
        </div>
      </footer>
    </div>
  );
}

/** The whole way as one road, with the ball on it: a finger takes it anywhere. */
function Track({ share, hue, label, text, onHold }: { share: number; hue: number; label: string; text: string; onHold(part: number): void }) {
  const box = useRef<HTMLDivElement>(null);
  const at = clamp(share, 0, 1);
  const hold = (x: number) => {
    const { left, width } = box.current!.getBoundingClientRect();
    onHold(clamp((x - left - 18) / (width - 36), 0, 1));
  };
  const drag = useDrag({ axis: 'x', slop: 3, onStart: () => feel('ugiecie'), onMove: ({ x }) => hold(x), onEnd: () => feel('zatrzask') });
  const keys = (key: string) => ({ ArrowRight: 0.05, ArrowUp: 0.05, ArrowLeft: -0.05, ArrowDown: -0.05 })[key] ?? 0;
  return (
    <div
      ref={box} className="gd-track" data-own-drag="" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at * 100)} aria-valuetext={text} {...drag} {...barwa(hue)}
      onClick={(event) => (feel('przeskok'), hold(event.clientX))} onKeyDown={(event) => { const by = keys(event.key); if (by) event.preventDefault(), onHold(clamp(at + by, 0, 1)); }} style={{ ...drag.style, '--at': at } as CSSProperties}
    >
      <i /><b /><span><Kulka size={34} /></span>
    </div>
  );
}

const PIECES = Array.from({ length: 22 }, (_, i) => ({ turn: (i * 360) / 22 + (i % 3) * 7, far: 120 + ((i * 53) % 110), hue: [355, 92, 232, 293, 37][i % 5]! }));
/** Coloured paper flies out of the door, once. */
const Burst = () => (
  <div className="gd-burst" aria-hidden="true">{PIECES.map(({ turn, far, hue }, i) => <i key={i} {...barwa(hue)} style={{ '--turn': `${turn}deg`, '--far': `${-far}px`, '--i': i } as CSSProperties} />)}</div>
);
