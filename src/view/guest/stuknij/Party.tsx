/**
 * The best second of the app. The pin of the place falls on its colour, fireworks fly out of it and the dots of the
 * stamp are printed around; then the ice breaks over this corner of the map and the reward of the day comes. The number is
 * whole from its first frame, a touch anywhere brings everything else at once.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useQuery } from '../../api';
import type { TapResult, VenueKind } from '../../api/contract';
import { LEVELS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, feel, Icon, Nazwa, Okno, PodpisLokalu, Rzecz, Stamp } from '../../kit';
import { CityMap, GUEST_DARK, GUEST_LIGHT, type CityMapHandle } from '../../map';
import { calm, onDraw, Spring, SPRINGS } from '../../motion';
import { openPanel, router, sheets } from '../../shell/app';
import { levelShare } from '../../shell/Corner';
import { barwa, KIND_HUE, look, type Barwa } from '../../theme';
import { PinDots } from '../nagrody/PinDots';
import { Teaser } from '../pocztowka/Teaser';
import { copy } from './copy';
import { Black, sizes, Stage } from './Stage';

/** Everything stands still for a moment before the light: that is what makes it heavy. */
const FREEZE = 70;
/** Milliseconds after the impact: the date with the white part, the ice breaking, the reward, the way on. */
const STAMP = 760;
const FOG = 1280;
const OFFER = 1540;
const NEXT = 1820;
const LEVEL = 1240;
const LEVEL_STAYS = 2600;
const AFTER_LEVEL = 180;
/** Taps closer together than this are one hurry. */
const CALM_AFTER = 380;
/** The new level has the light of the points. */
const POINTS_HUE = 172;

export function Party({ result, was }: { result: TapResult; was?: Barwa }) {
  const t = useT(copy);
  const f = useFormat();
  const { venue, offer, test } = result;
  const last = test ? 1 : 3;
  const [{ pin, big }] = useState(sizes);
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
  const nameOf = (number: number) => {
    const name = LEVELS.find((one) => one.level === number)?.name;
    return name ? f.pick(name) : '';
  };
  const { level: progress } = result;
  const share = levelShare(progress);
  // The surprise of the day raises the balance and not the level.
  const climbed = result.parts.reduce((sum, { reason, points }) => (reason === 'daily' ? sum : sum + points), 0);
  const before = result.levelUp ? 0 : levelShare({ level: progress.level, earned: progress.earned - climbed, toNext: progress.toNext === null ? null : progress.toNext + climbed });
  const parts = result.parts.map((part) => ({ ...part, word: part.reason === 'streak' ? t('streak', { count: result.streak.weeks }) : t(part.reason) }));
  const lacks = offer ? offer.cost - result.balance : 0;

  return (
    <div className="sk-all" onClickCapture={(event) => {
      const rushing = event.detail > 0 && event.timeStamp - drummed.current < CALM_AFTER;
      if (!playing && !rushing) return;
      event.stopPropagation();
      drummed.current = event.timeStamp;
      if (playing) hurry();
    }}>
      <Stage hue={venue} {...(was !== undefined && { was })} className="sk-party" head={<PodpisLokalu venue={venue} size={44} />} up={stage >= 1} sheet={(
        <>
          {test ? null : (
            <div className="sk-gifts">
              {stage >= 1 ? <MapPatch result={result} /> : <span className="sk-gift" />}
              {stage >= 2 ? (offer ? (
                <button type="button" className="sk-gift k-rise" {...barwa(offer.venue)} onPointerDown={() => feel('ugiecie')} onClick={() => void toOffer()}>
                  <span className="sk-gift-top"><small>{offer.cost === 0 ? t('offerFree') : lacks > 0 ? t('missing', { points: f.points(lacks) }) : t('enough')}</small><Rzecz picture={offer.photo ?? venue.cover} kind={offer.venue.kind} hue={offer.venue} size={window.innerHeight < 700 ? 40 : 50} turn={8} /></span>
                  <b>{f.pick(offer.title)}</b>
                </button>
              ) : <Affords />) : <span className="sk-gift" />}
            </div>
          )}
          <div className="sk-on">{stage >= 2 && !test ? <Teaser /> : null}{stage >= last ? <Button onPress={() => router.replace('guest.venue', { venueId: venue.id })}>{t('next')}</Button> : null}</div>
        </>
      )}>
        <p className="k-sr" role="status">{test ? t('worksWhy') : t('sum', { points: f.points(result.earned), name: venue.name, balance: f.points(result.balance) })}</p>
        <Fireworks from={pin} />
        {test ? (
          <>
            <Land><Black size={pin}><Icon name="check" size={pin * 0.42} weight={2.6} /></Black></Land>
            <div className="sk-says"><Nazwa as="h1" max={big * 0.8} lines={1}>{t('works')}</Nazwa><p className="sk-lead">{t('worksWhy')}</p></div>
          </>
        ) : (
          <>
            <button type="button" className="sk-seal" aria-label={t('stamps')} onPointerDown={() => feel('ugiecie')} onClick={() => router.push('guest.visits', {})}>
              <PinDots size={pin} part={share} from={before}><Land><Okno size={pin} cut={null} photo={venue.cover} kind={venue.kind} hue={venue} /></Land></PinDots>
              {stage >= 1 ? <span className="sk-date"><Stamp hit size={Math.max(58, pin * 0.46)} date={f.time(result.at)} turn={-11}>{f.date(result.at, 'short')}</Stamp></span> : null}
            </button>
            <button type="button" className="sk-won" data-morph="points" data-many={parts.length > 2 || undefined} aria-label={`+${result.earned}. ${f.points(result.balance)}`} onPointerDown={() => feel('ugiecie')} onClick={() => router.push('guest.points', {})}>
              <b className="sk-plus" data-pop="" style={{ fontSize: big }}>{`+${result.earned}`}</b>
              {parts.length > 1 ? <span className="sk-parts">{parts.map((part) => <span key={part.reason}><b>{part.points}</b> {part.word}</span>)}</span> : null}
              <span className="sk-sum"><b><Tally to={result.balance} from={result.balance - result.earned} /></b><span>{progress.toNext === null ? t('topLevel') : `${f.points(progress.toNext)} ${t('toLevel', { name: nameOf(progress.level + 1) })}`}</span></span>
            </button>
          </>
        )}
      </Stage>
      {level === 'now' ? <LevelUp number={progress.level} name={nameOf(progress.level)} word={t('level', { level: progress.level })} /> : null}
    </div>
  );
}

/** Falls out of the air and lands: bigger first, then exactly there. */
function Land({ children }: { children: ReactNode }) {
  const el = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (calm()) return;
    const fall = new Spring(0, SPRINGS.pop);
    const draw = () => {
      if (!el.current) return;
      el.current.style.transform = `scale(${(1 + (1 - fall.p) * 0.62).toFixed(4)}) rotate(${((1 - fall.p) * 9).toFixed(2)}deg)`;
      el.current.style.opacity = String(Math.min(1, fall.p * 4));
    };
    const off = onDraw(draw);
    draw();
    fall.to(1);
    return () => {
      off();
      fall.stop();
    };
  }, []);
  return <span ref={el} className="sk-land">{children}</span>;
}

/** What the points are enough for, when the place itself has nothing for them. */
function Affords() {
  const t = useT(copy);
  const page = useQuery('coupons.list', { claimable: true, limit: 12 }).data;
  const count = page?.items.length ?? 0;
  return (
    <button type="button" className="sk-gift k-rise" {...barwa(POINTS_HUE)} onPointerDown={() => feel('ugiecie')} onClick={() => openPanel('rewards')}>
      <span className="sk-gift-top"><small>{t('allPoints')}</small><Icon name="ticket" size={34} weight={1.6} /></span>
      <b>{count ? `${t('affords', { count })}${page?.cursor ? '+' : ''}` : t('allPoints')}</b>
    </button>
  );
}

/** Papers in the colours of all kinds of places, out of the pin and down. */
const PAPERS = (Object.keys(KIND_HUE) as VenueKind[]).slice(0, 8);
const COUNT = 38;
function Fireworks({ from }: { from: number }) {
  if (calm()) return null;
  return (
    <div className="sk-fire" aria-hidden="true" style={{ '--half': `${from / 2}px` } as CSSProperties}>
      {Array.from({ length: COUNT }, (_, i) => {
        // Even steps round the pin, two rings, no dice: the same picture every time and no gap in it.
        const turn = ((i + (i % 2) * 0.5) / COUNT) * Math.PI * 2;
        const far = (i % 2 ? 1 : 0.68) * (158 + (i % 5) * 18);
        const size = 9 + (i % 4) * 4;
        return (
          <i key={i} {...barwa(PAPERS[i % PAPERS.length] ?? 'cafe')} data-shape={i % 3} style={{
            width: size, height: size, '--x': `${(Math.cos(turn) * far).toFixed(0)}px`, '--y': `${(Math.sin(turn) * far - 46).toFixed(0)}px`, '--spin': `${(i % 2 ? -1 : 1) * (180 + (i % 5) * 70)}deg`,
            animationDelay: `${FREEZE + (i % 6) * 14}ms`, animationDuration: `${1250 + (i % 5) * 170}ms`,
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
    <div className="sk-level" role="status" aria-label={`${word}. ${name}`} {...barwa(POINTS_HUE)}>
      <i className="sk-level-flood" />
      <p>{t('levelUp')}</p>
      <PinDots size={176} part={1} from={0}><Black size={176}><b>{number}</b></Black></PinDots>
      <Nazwa as="h2" max={76} lines={2}>{name}</Nazwa>
    </div>
  );
}

/** No names on a patch this small: the pin would stand on them. */
const NONE = 'rgba(0,0,0,0)';
const QUIET = { labelDistrict: NONE, labelStreet: NONE, labelWater: NONE, labelHalo: NONE };
/** The pin stands on its point: more of the patch is above it. */
const ROOM = { top: 34 };
/** So close that the open circle reaches the edges, and quick enough to belong to the shake in the hand. */
const MAP_MOTION = { revealMs: 1150 };

/** The place on the map, under ice that breaks while one looks. */
function MapPatch({ result: { venue, fog } }: { result: TapResult }) {
  const t = useT(copy);
  const seen = useQuery('tap.fog');
  const map = useRef<CityMapHandle | null>(null);
  const [due, setDue] = useState(false);
  const [ready, setReady] = useState(false);
  const [closed, setClosed] = useState(fog.isNew);
  const locale = useLocale();
  const [shade] = useState(look);
  useEffect(() => {
    const id = setTimeout(() => setDue(true), calm() ? 0 : FOG - STAMP);
    return () => clearTimeout(id);
  }, []);
  const loaded = seen.data !== undefined;
  useEffect(() => {
    if (!due || !ready || !loaded || !closed) return;
    // The map breaks its ice with its own sound and kick. Once open it stays open, also when the map is built again after a visit to another screen.
    void map.current?.reveal({ lat: venue.lat, lng: venue.lng }).then(() => setClosed(false));
  }, [due, ready, loaded]);
  return (
    <button type="button" className="sk-gift sk-patch k-rise" aria-label={t('onMap', { name: venue.name })} onPointerDown={() => feel('ugiecie')} onClick={() => router.open({ name: 'guest.map', params: { venueId: venue.id } })}>
      <span className="sk-map" inert>
        <CityMap ref={map} className="sk-map" theme={shade} colors={{ ...(shade === 'dark' ? GUEST_DARK : GUEST_LIGHT), ...QUIET }} locale={locale} start={{ lat: venue.lat, lng: venue.lng, zoom: 13.7 }} padding={ROOM} motion={MAP_MOTION} fog={seen.data ?? null}
          {...(closed && { hold: { lat: venue.lat, lng: venue.lng } })}
          pins={[{ id: venue.id, lat: venue.lat, lng: venue.lng, label: venue.name, state: 'visited', icon: 'check' }]}
          onReady={() => setReady(true)} />
      </span>
      <b>{due || !fog.isNew ? t('uncovered') : t('fog')}</b>
    </button>
  );
}
