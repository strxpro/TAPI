/**
 * The best second of the app. The table of times is in docs/DESIGN.md. The number is whole from its first frame,
 * a touch anywhere brings everything else at once.
 */
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '../../api';
import type { TapResult } from '../../api/contract';
import { LEVELS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Block, Button, feel, Line, Pair, Photo, Screen, Stack, Stamp, Text, toneFor, Word, type BlockHandle } from '../../kit';
import { PackContext } from '../../kit/context';
import { CityMap, GUEST_DARK, GUEST_LIGHT, type CityMapHandle } from '../../map';
import { calm, clamp, onDraw, Spring, SPRINGS } from '../../motion';
import { PackNode } from '../../motion/pack';
import { router, sheets } from '../../shell/app';
import { look, pairOf } from '../../theme';
import { copy } from './copy';

const FREEZE = 70;
/** Milliseconds after the impact: the stamp with a piece of the city in fog, the fog leaving, the offer, the way on. */
const STAMP = 560;
/** The stamp needs this long to fall; the block above feels it land. */
const FALL = 90;
const FOG = 1180;
const OFFER = 1480;
const NEXT = 1760;
const LEVEL = 1080;
const LEVEL_STAYS = 2400;
const AFTER_LEVEL = 180;
/** Taps closer together than this are one hurry. */
const CALM_AFTER = 380;

interface Props {
  result: TapResult;
  /** The colour has covered the screen: what lies under it may go. */
  onCovered(): void;
}

export function Party({ result, onCovered }: Props) {
  const t = useT(copy);
  const f = useFormat();
  const { venue, offer, test } = result;
  const tone = test ? 'yes' : toneFor(venue.id);
  const layer = useRef<HTMLDivElement>(null);
  const points = useRef<BlockHandle>(null);
  const slam = useRef<HTMLDivElement>(null);
  const last = test ? 1 : 3;
  const [stage, setStage] = useState(calm() ? last : 0);
  const [level, setLevel] = useState<'later' | 'now' | 'seen'>(result.levelUp ? (calm() ? 'now' : 'later') : 'seen');
  const [size, setSize] = useState({ w: 378, h: 740 });
  const covered = useRef(onCovered);
  covered.current = onCovered;

  // The impact: everything stands still for a moment, then the colour of the place comes out of the point of contact.
  useLayoutEffect(() => {
    const el = layer.current;
    if (!el) return;
    setSize({ w: el.clientWidth - 12, h: el.clientHeight - 90 });
    feel('bum');
    if (calm()) return covered.current();
    const flood = new Spring(0, SPRINGS.tap);
    const press = new Spring(1.6, { k: 420, c: 23 });
    const far = Math.hypot(el.clientWidth, el.clientHeight);
    el.style.clipPath = 'circle(0px at 50% 36%)';
    let done = false;
    const off = onDraw(() => {
      if (!done) {
        el.style.clipPath = `circle(${(far * clamp(flood.p, 0, 1)).toFixed(1)}px at 50% 36%)`;
        if (flood.p > 0.86) {
          done = true;
          el.style.clipPath = '';
          covered.current();
        }
      }
      if (slam.current) slam.current.style.transform = press.still ? '' : `scale(${press.p.toFixed(4)})`;
    });
    const start = setTimeout(() => {
      flood.to(1);
      press.to(1);
      feel('punkty');
      points.current?.hit(150, 110, 150, 110);
    }, FREEZE);
    return () => {
      clearTimeout(start);
      off();
      flood.stop();
      press.stop();
    };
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

  useEffect(() => {
    if (stage !== 1 || test || calm()) return;
    const id = setTimeout(() => points.current?.hit(0, 0, -170, 0), FALL);
    return () => clearTimeout(id);
  }, [stage, test]);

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

  const stampSize = Math.floor(Math.min((size.w - 6) / 2, size.h * 0.27));
  const offerHeight = Math.round(clamp(size.h * 0.17, 84, 128));
  /** On a short phone the number needs the room more than its sum does; the status line still says it. */
  const small = size.h < 520;
  const toVenue = () => router.replace('guest.venue', { venueId: venue.id });
  const toOffer = async () => {
    if (!offer) return;
    const taken = await sheets.ask('offer', { offerId: offer.id, venueId: venue.id }, { restore: true });
    if (taken) router.push('guest.claim', { claimId: taken.claimId });
  };
  const levelName = LEVELS.find((one) => one.level === result.level.level)?.name;

  return (
    <div ref={layer} className="tap-party" data-tone={tone} onClickCapture={(event) => {
      const rushing = event.detail > 0 && event.timeStamp - drummed.current < CALM_AFTER;
      if (!playing && !rushing) return;
      event.stopPropagation();
      drummed.current = event.timeStamp;
      if (playing) hurry();
    }}>
      <Screen nav={false}>
        <p className="k-sr" role="status">{test ? t('worksWhy') : t('sum', { points: f.points(result.earned), name: venue.name, balance: f.points(result.balance) })}</p>
        <Stack>
          <Block ref={points} tone={tone} pad="18px 20px 20px" {...(!test && { label: `+${result.earned}. ${f.points(result.balance)}`, onPress: (press) => router.push('guest.points', {}, press), morph: 'points' })}>
            <Pair><span>{venue.name}</span>{test ? null : <Tally to={result.balance} from={result.balance - result.earned} />}</Pair>
            <div ref={slam} className="tap-slam"><Word align="middle" valign="middle" tall={!test}>{test ? t('works') : `+${result.earned}`}</Word></div>
            {test ? <Text>{t('worksWhy')}</Text> : null}
            {result.parts.length > 1 && !(small && offer && stage >= 2) ? (
              <div className="tap-parts">
                {result.parts.map((part) => (
                  <span key={part.reason} className="k-text k-note"><b>{part.points}</b>{part.reason === 'streak' ? t('streak', { count: result.streak.weeks }) : t(part.reason)}</span>
                ))}
              </div>
            ) : null}
          </Block>
          {!test && stage >= 1 ? (
            <Line height={stampSize}>
              <StampSpot label={t('stamps')} onPress={() => router.push('guest.visits', {})}>
                <Stamp hit size={stampSize} date={f.date(result.at, 'short')}>{venue.name}</Stamp>
              </StampSpot>
              <MapPatch result={result} />
            </Line>
          ) : null}
          {!test && offer && stage >= 2 ? (
            <Block tone="card" height={offerHeight} pad="12px 12px 12px 20px" onPress={() => void toOffer()}>
              <div className="tap-offer">
                <div><Word valign="middle">{f.pick(offer.title)}</Word><Text kind="small">{offer.cost ? t('offerFor', { points: f.points(offer.cost) }) : t('offerFree')}</Text></div>
                {offer.photo ? <Photo photo={offer.photo} radius={28} style={{ flex: 'none', width: offerHeight - 24 }} /> : null}
              </div>
            </Block>
          ) : null}
          {stage >= last ? <Button tone={test ? 'active' : tone} onPress={toVenue}>{t('next')}</Button> : null}
        </Stack>
      </Screen>
      {level === 'now' && levelName ? <LevelUp number={result.level.level} name={f.pick(levelName)} word={t('level', { level: result.level.level })} tone={tone === 'lemon' ? 'amber' : 'lemon'} /> : null}
    </div>
  );
}

/** The balance goes up while the number falls. */
function Tally({ from, to }: { from: number; to: number }) {
  const f = useFormat();
  const el = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (calm()) return;
    const sum = new Spring(from, { k: 60, c: 15 });
    const off = onDraw(() => {
      if (el.current) el.current.textContent = f.points(Math.min(to, Math.round(sum.p)));
    });
    sum.to(to);
    return () => {
      off();
      sum.stop();
      if (el.current) el.current.textContent = f.points(to);
    };
  }, [from, to]);
  return <span ref={el}>{f.points(to)}</span>;
}

/**
 * The stamp hits its place; from then on the place moves together with the blocks around it. The button only
 * holds the room: a transform of its own would be put back by the stack when it measures.
 */
function StampSpot({ label, onPress, children }: { label: string; onPress(): void; children: ReactNode }) {
  const el = useRef<HTMLButtonElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const up = useContext(PackContext);
  const [node] = useState(() => new PackNode('y'));
  useLayoutEffect(() => {
    if (!el.current) return;
    let landed = calm();
    node.draw = (now, rest) => {
      if (!mark.current) return;
      // The blocks around it have come to it once: a tail of a spring too small to see must not hold it back.
      if (!now || Math.abs(now.h - rest.h) < 2) landed = true;
      if (!now || !landed) return void (mark.current.style.transform = '');
      const size = Math.min(now.w / (rest.w || 1), now.h / (rest.h || 1));
      mark.current.style.transform = `translate(${(now.x + now.w / 2 - rest.x - rest.w / 2).toFixed(1)}px,${(now.y + now.h / 2 - rest.y - rest.h / 2).toFixed(1)}px) scale(${size.toFixed(4)})`;
    };
    return node.attach(el.current, up);
  }, [node, up]);
  return <button ref={el} type="button" className="tap-stampbox" aria-label={label} onPointerDown={() => feel('ugiecie')} onClick={onPress}><span ref={mark}>{children}</span></button>;
}

/** A new level takes the whole screen, once. */
function LevelUp({ number, name, word, tone }: { number: number; name: string; word: string; tone: 'lemon' | 'amber' }) {
  const el = useRef<HTMLDivElement>(null);
  const big = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (calm()) return;
    const grow = new Spring(0, SPRINGS.flood);
    const fall = new Spring(1.7, { k: 240, c: 15 });
    const off = onDraw(() => {
      if (el.current) el.current.style.clipPath = grow.p > 0.985 ? '' : `circle(${(clamp(grow.p, 0, 1) * 122).toFixed(2)}% at 50% 74%)`;
      if (big.current) big.current.style.transform = fall.still ? '' : `scale(${fall.p.toFixed(4)})`;
    });
    grow.to(1);
    fall.to(1);
    return () => {
      off();
      grow.stop();
      fall.stop();
    };
  }, []);
  return (
    <div ref={el} className="tap-level" data-tone={tone} role="status" aria-label={`${word}. ${name}`} style={calm() ? undefined : { clipPath: 'circle(0px at 50% 74%)' }}>
      <Screen nav={false} tone={tone} left={word}>
        <Stack>
          <div ref={big} className="tap-slam" style={{ flex: '3 1 0', padding: '0 20px' }}><Word align="middle" valign="middle">{number}</Word></div>
          <Block tone={tone} grow={1} pad="10px 14px 26px"><Word align="middle" valign="middle">{name}</Word></Block>
        </Stack>
      </Screen>
    </div>
  );
}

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
  const theme = look();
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
  const [a, b] = pairOf(toneFor(venue.id), theme);
  // No names on a patch this small: the pin would stand on them.
  const colors = useMemo(() => ({ ...(theme === 'dark' ? GUEST_DARK : GUEST_LIGHT), labelDistrict: 'rgba(0,0,0,0)', labelStreet: 'rgba(0,0,0,0)', labelWater: 'rgba(0,0,0,0)', labelHalo: 'rgba(0,0,0,0)' }), [theme]);
  return (
    <Block tone="block" pad={0} label={t('onMap', { name: venue.name })} onPress={() => router.open({ name: 'guest.map', params: { venueId: venue.id } })}>
      <div className="tap-map" inert>
        <CityMap ref={map} className="tap-map" theme={theme} colors={colors} locale={locale} start={{ lat: venue.lat, lng: venue.lng, zoom: 13.7 }} motion={MAP_MOTION} fog={seen.data ?? null} padding={{ top: 54, bottom: 16 }}
        {...(closed && { hold: { lat: venue.lat, lng: venue.lng } })}
        pins={[{ id: venue.id, lat: venue.lat, lng: venue.lng, label: venue.name, state: 'visited', tone: theme === 'dark' ? { field: b, ink: a } : { field: a, ink: b } }]}
        onReady={() => setReady(true)} />
      </div>
      <span className="tap-map-word" data-tone="block"><Word align="middle" valign="middle">{due || !fog.isNew ? t('uncovered') : t('fog')}</Word></span>
    </Block>
  );
}
