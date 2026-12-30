/**
 * The best second of the app. The answer lands as a coin: light runs out of it, confetti flies from both corners, then
 * the coin becomes the stamp of the place, the fog leaves its corner of the map and the offer of the day comes. The
 * number is whole from its first frame, a touch anywhere brings everything else at once.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useQuery } from '../../api';
import type { TapResult } from '../../api/contract';
import { LEVELS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, feel, Icon, Photo, Screen, Stamp } from '../../kit';
import { CityMap, GUEST_DARK, type CityMapHandle } from '../../map';
import { calm, onDraw, Spring } from '../../motion';
import { router, sheets } from '../../shell/app';
import { ACCENTS } from '../../theme';
import { Ring } from '../mapa/Ring';
import { copy } from './copy';
import { Night } from './Night';

/** Everything stands still for a moment before the light: that is what makes it heavy. */
const FREEZE = 70;
/** Milliseconds after the impact: the stamp with a piece of the city in fog, the fog leaving, the offer, the way on. */
const STAMP = 760;
const FOG = 1280;
const OFFER = 1540;
const NEXT = 1820;
const LEVEL = 1240;
const LEVEL_STAYS = 2600;
const AFTER_LEVEL = 180;
/** Taps closer together than this are one hurry. */
const CALM_AFTER = 380;

export function Party({ result }: { result: TapResult }) {
  const t = useT(copy);
  const f = useFormat();
  const { venue, offer, test } = result;
  const last = test ? 1 : 3;
  const [stage, setStage] = useState(calm() ? last : 0);
  const [level, setLevel] = useState<'later' | 'now' | 'seen'>(result.levelUp ? (calm() ? 'now' : 'later') : 'seen');

  useLayoutEffect(() => {
    feel('bum');
    const id = setTimeout(() => feel('punkty'), FREEZE);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (stage >= last || level === 'now') return;
    const from = [0, STAMP, OFFER, NEXT];
    if (stage === 1 && level === 'later') {
      const id = setTimeout(() => {
        setLevel('now');
        feel('swiat');
      }, LEVEL - STAMP);
      return () => clearTimeout(id);
    }
    // The new level has taken the time of the offer already: what is left follows at once.
    const wait = stage === 1 && result.levelUp ? AFTER_LEVEL : (from[stage + 1] ?? NEXT) - (from[stage] ?? 0);
    const id = setTimeout(() => setStage(stage + 1), wait);
    return () => clearTimeout(id);
  }, [stage, last, level]);
  useEffect(() => {
    if (level !== 'now' || calm()) return;
    const id = setTimeout(() => setLevel('seen'), LEVEL_STAYS);
    return () => clearTimeout(id);
  }, [level]);
  useEffect(() => {
    if (stage === 2 && offer) feel('oferta');
  }, [stage, offer]);

  /** A touch does not wait for the show; a new level is never lost. */
  const hurry = () => {
    if (level === 'now') return setLevel('seen');
    if (level === 'later') {
      setStage(1);
      setLevel('now');
      return feel('swiat');
    }
    setStage(last);
  };
  const playing = stage < last || level !== 'seen';
  /** Somebody drumming to hurry the show is not choosing what has just come under the finger. */
  const drummed = useRef(-CALM_AFTER);

  const toOffer = async () => {
    if (!offer) return;
    const taken = await sheets.ask('offer', { offerId: offer.id, venueId: venue.id }, { restore: true });
    if (taken) router.push('guest.claim', { claimId: taken.claimId });
  };
  const levelName = LEVELS.find((one) => one.level === result.level.level)?.name;
  const parts = result.parts.map((part) => ({ ...part, word: part.reason === 'streak' ? t('streak', { count: result.streak.weeks }) : t(part.reason) }));

  return (
    <div className="tap-full" onClickCapture={(event) => {
      const rushing = event.detail > 0 && event.timeStamp - drummed.current < CALM_AFTER;
      if (!playing && !rushing) return;
      event.stopPropagation();
      drummed.current = event.timeStamp;
      if (playing) hurry();
    }}>
      <Night className="tap-party">
        <div className="tap-burst" aria-hidden="true"><i /><i /><i /></div>
        <Confetti />
        <Screen nav={false}>
          <p className="k-sr" role="status">{test ? t('worksWhy') : t('sum', { points: f.points(result.earned), name: venue.name, balance: f.points(result.balance) })}</p>
          <div className="tap-mid">
            {test ? <span className="tap-coin" data-drop=""><Icon name="check" size={44} weight={2.2} /></span> : (
              <button type="button" className="tap-seal" aria-label={t('stamps')} onPointerDown={() => feel('ugiecie')} onClick={() => router.push('guest.visits', {})}>
                <Ring value={levelShare(result)} size={168} stroke={5} dot />
                {stage < 1 ? <span className="tap-coin" data-drop=""><Icon name="star" size={42} weight={1.5} /></span> : <Stamp hit size={136} date={f.date(result.at, 'short')}>{venue.name}</Stamp>}
              </button>
            )}
            {test ? <><h1>{t('works')}</h1><p>{t('worksWhy')}</p></> : (
              <button type="button" className="tap-won" data-morph="points" aria-label={`+${result.earned}. ${f.points(result.balance)}`} onPointerDown={() => feel('ugiecie')} onClick={() => router.push('guest.points', {})}>
                <b className="tap-plus" data-pop="">{`+${result.earned}`}</b>
                <span className="tap-where"><b>{venue.name}</b><Tally to={result.balance} from={result.balance - result.earned} /></span>
                {parts.length > 1 ? <span className="tap-parts">{parts.map((part) => <span key={part.reason}><b>{part.points}</b> {part.word}</span>)}</span> : null}
              </button>
            )}
          </div>
          {test ? null : (
            <div className="tap-gifts">
              {stage >= 1 ? <MapPatch result={result} /> : null}
              {offer && stage >= 2 ? (
                <button type="button" className="tap-offer" data-press="" onPointerDown={() => feel('ugiecie')} onClick={() => void toOffer()}>
                  {offer.photo ? <Photo photo={offer.photo} size={44} radius={12} /> : <span className="k-square"><Icon name="ticket" size={18} /></span>}
                  <b>{f.pick(offer.title)}</b><small>{offer.cost ? t('offerFor', { points: f.points(offer.cost) }) : t('offerFree')}</small>
                </button>
              ) : offer ? <span className="tap-room" /> : null}
            </div>
          )}
          <div className="tap-on">{stage >= last ? <Button onPress={() => router.replace('guest.venue', { venueId: venue.id })}>{t('next')}</Button> : null}</div>
        </Screen>
      </Night>
      {level === 'now' && levelName ? <LevelUp number={result.level.level} name={f.pick(levelName)} word={t('level', { level: result.level.level })} /> : null}
    </div>
  );
}

/** How far into the level these points have brought, 0–1. */
function levelShare({ level: { level, earned, toNext } }: TapResult): number {
  if (toNext === null) return 1;
  const from = LEVELS.find((one) => one.level === level)?.from ?? 0;
  return (earned - from) / (earned - from + toNext || 1);
}

/** The confetti of the old app: thirteen from each bottom corner, three ways to fly. */
const PAPERS = [ACCENTS.las.hex, ACCENTS.las.text, ACCENTS.glina.hex, ACCENTS.glina.text, 'var(--ink)'];
function Confetti() {
  if (calm()) return null;
  return (
    <div className="tap-confetti" aria-hidden="true">
      {Array.from({ length: 26 }, (_, i) => {
        const side = i % 2 ? 'right' : 'left';
        return (
          <i key={i} style={{
            [side]: 6 + (i % 5) * 7, bottom: 96 + (i % 4) * 16, width: 5 + (i % 4) * 2, height: 8 + (i % 3) * 4, borderRadius: i % 4 ? 2 : 999, background: PAPERS[i % PAPERS.length],
            '--way': i % 2 ? -1 : 1, animationName: `tap-conf-${'abc'[i % 3]}`, animationDelay: `${FREEZE + (i % 7) * 55}ms`, animationDuration: `${1500 + (i % 5) * 260}ms`,
          } as CSSProperties} />
        );
      })}
    </div>
  );
}

/** The balance goes up while the number falls. */
function Tally({ from, to }: { from: number; to: number }) {
  const t = useT(copy);
  const f = useFormat();
  const el = useRef<HTMLSpanElement>(null);
  const said = (value: number) => t('total', { balance: f.points(value) });
  useLayoutEffect(() => {
    if (calm()) return;
    const sum = new Spring(from, { k: 60, c: 15 });
    const off = onDraw(() => {
      if (el.current) el.current.textContent = said(Math.min(to, Math.round(sum.p)));
    });
    sum.to(to);
    return () => {
      off();
      sum.stop();
      if (el.current) el.current.textContent = said(to);
    };
  }, [from, to]);
  return <span ref={el}>{said(to)}</span>;
}

/** A new level takes the whole screen, once. */
function LevelUp({ number, name, word }: { number: number; name: string; word: string }) {
  const t = useT(copy);
  return (
    <div className="tap-level" role="status" aria-label={`${word}. ${name}`}>
      <i className="tap-level-flood" />
      <p className="k-eyebrow">{t('levelUp')}</p>
      <b>{number}</b>
      <h2>{name}</h2>
    </div>
  );
}

/** No names on a patch this small: the pin would stand on them. */
const NONE = 'rgba(0,0,0,0)';
const QUIET = { ...GUEST_DARK, labelDistrict: NONE, labelStreet: NONE, labelWater: NONE, labelHalo: NONE };
/** So close that the open circle reaches the edges, and quick enough to belong to the shake in the hand. */
const MAP_MOTION = { revealMs: 1150 };

/** The place on the map, with its fog leaving while one looks. */
function MapPatch({ result: { venue, fog } }: { result: TapResult }) {
  const t = useT(copy);
  const seen = useQuery('tap.fog');
  const map = useRef<CityMapHandle | null>(null);
  const [due, setDue] = useState(false);
  const [ready, setReady] = useState(false);
  const [closed, setClosed] = useState(fog.isNew);
  const locale = useLocale();
  useEffect(() => {
    const id = setTimeout(() => setDue(true), calm() ? 0 : FOG - STAMP);
    return () => clearTimeout(id);
  }, []);
  const loaded = seen.data !== undefined;
  useEffect(() => {
    if (!due || !ready || !loaded || !closed) return;
    feel('mgla');
    // Once open it stays open, also when the map is built again after a visit to another screen.
    void map.current?.reveal({ lat: venue.lat, lng: venue.lng }).then(() => setClosed(false));
  }, [due, ready, loaded]);
  return (
    <button type="button" className="tap-patch" data-press="" aria-label={t('onMap', { name: venue.name })} onPointerDown={() => feel('ugiecie')} onClick={() => router.open({ name: 'guest.map', params: { venueId: venue.id } })}>
      <span className="tap-map" inert>
        <CityMap ref={map} className="tap-map" theme="dark" colors={QUIET} locale={locale} start={{ lat: venue.lat, lng: venue.lng, zoom: 13.7 }} motion={MAP_MOTION} fog={seen.data ?? null} fogOpacity={0.78}
          {...(closed && { hold: { lat: venue.lat, lng: venue.lng } })}
          pins={[{ id: venue.id, lat: venue.lat, lng: venue.lng, label: venue.name, state: 'visited', icon: 'check' }]}
          onReady={() => setReady(true)} />
      </span>
      <b>{due || !fog.isNew ? t('uncovered') : t('fog')}</b>
    </button>
  );
}
