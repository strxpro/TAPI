/** The stamps: a flick rolls the big pins of the places, the whole screen takes the colour of the one in the middle; below, all the places of the town, also those that still wait. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { data, requireSession, usePages, useProblem, useQuery, useSession, useTown } from '../../api';
import type { Iso, VenuePin, VenueRef } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Nazwa, Offline, Okno, Photo, PIN, pinPath, pressOf, Problem, Wait, ZnakLokalu } from '../../kit';
import { calm, clamp, onDraw, rubber, Spring, SPRINGS, useDrag, wake } from '../../motion';
import { router } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Calm } from './Calm';
import { copy } from './copy';
import { Part, POINTS_HUE, Room } from './parts';
import { PinDots } from './PinDots';

interface Coin {
  venue: VenueRef;
  visits: number;
  last: Iso;
}

export default function Visits({ entryKey }: ScreenProps<'guest.visits'>) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const me = useSession()?.me;
  const history = usePages('tap.history', { limit: 50 });
  const problem = useProblem(history.error);
  const close = () => void router.back();
  // The wall is of places, not of visits, so all of them have to be here.
  useEffect(() => {
    if (history.hasMore && !history.moreError) history.loadMore();
  }, [history.data?.items.length, history.hasMore]);
  const coins = useMemo(() => {
    const all = new Map<string, Coin>();
    for (const { venue, at, visitNo } of history.data?.items ?? []) {
      const known = all.get(venue.id);
      all.set(venue.id, { venue, visits: Math.max(known?.visits ?? 0, visitNo), last: known && known.last > at ? known.last : at });
    }
    return [...all.values()];
  }, [history.data]);

  const [middle, setMiddle] = useState<VenueRef | null>(null);
  const hue = middle ?? coins[0]?.venue ?? POINTS_HUE;
  useLight(entryKey, hue);

  const room = (top: ReactNode, below?: ReactNode) => <Room hue={hue} title={t('stamps')} onClose={close} top={top}>{below}</Room>;
  if (me === null) return room(<Calm icon="crown" title={words.empty.visits.title} next={{ name: t('signIn'), onPress: () => void requireSession(() => undefined, 'points') }}>{t('outStamps')}</Calm>);
  if (history.status === 'loading') return room(<Wait blocks={[2, 0.7, 1]} />);
  if (history.status === 'error') return room(history.error.code === 'offline' ? <Offline onAgain={history.refetch} /> : <Problem title={problem?.title ?? ''} onAgain={history.refetch}>{problem?.body}</Problem>);
  if (!coins.length) return room(<Calm icon="crown" title={words.empty.visits.title} next={{ name: words.buttons.tap, icon: 'scan', onPress: () => router.select('guest.tap') }}>{words.empty.visits.body}</Calm>, <Town coins={coins} />);
  return <Wall coins={coins} onMiddle={setMiddle}>{(wall, all) => room(wall, all)}</Wall>;
}

/** Drawn at the same time: the one in the middle and what peeks out beside it. */
const AROUND = 2;

/** How far the neighbour stands, in widths. */
const STEP = 0.92;

function Wall({ coins, onMiddle, children }: { coins: Coin[]; onMiddle(venue: VenueRef): void; children(wall: ReactNode, below: ReactNode): ReactNode }) {
  const t = useT(copy);
  const f = useFormat();
  const now = data.serverNow();
  const box = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<number, HTMLElement>());
  const [pos] = useState(() => new Spring(calm() ? 0 : -1.4, SPRINGS.tab));
  const [middle, setMiddle] = useState(0);
  const size = useRef({ w: 390, h: 340 });
  const [d, setD] = useState(220);
  const from = useRef(0);
  const last = coins.length - 1;
  const at = Math.min(middle, last);

  const draw = useRef(() => {});
  draw.current = () => {
    const { w } = size.current;
    // Neighbours lean away from the middle one, as if they rolled over the table.
    const stepX = d * STEP;
    for (const [i, el] of els.current) {
      const away = i - pos.p;
      const near = clamp(1 - Math.abs(away), 0, 1);
      const scale = 0.62 + 0.38 * near;
      const x = away * stepX;
      const y = (1 - near) * d * 0.1;
      el.style.transform = `translate(${(x - d / 2).toFixed(1)}px,${(y - (d * PIN) / 2).toFixed(1)}px) rotate(${(away * 13).toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      el.style.visibility = Math.abs(x) - d / 2 > w / 2 + 10 ? 'hidden' : '';
    }
  };
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      size.current = { w: el.clientWidth, h: el.clientHeight };
      setD(Math.round(Math.min(el.clientWidth * 0.6, (el.clientHeight * 0.84) / PIN)));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useLayoutEffect(() => {
    draw.current();
    wake();
  }, [d, middle, coins]);
  useEffect(() => {
    let before = Math.round(pos.p);
    const off = onDraw(() => {
      const now = clamp(Math.round(pos.p), 0, last);
      if (now !== before && pos.p > -0.5) {
        before = now;
        feel('przeskok');
        setMiddle(now);
      }
      draw.current();
    });
    if (pos.p < 0) pos.to(0);
    return () => {
      off();
      pos.stop();
    };
  }, [pos, last]);

  const roll = (to: number, speed = 0) => pos.tune(SPRINGS.tab).to(clamp(to, 0, last), speed);
  const drag = useDrag({
    axis: 'x',
    onStart({ dx }) {
      from.current = pos.p + dx / (d * STEP);
      pos.set(pos.p);
      return true;
    },
    onMove({ dx }) {
      const next = from.current - dx / (d * STEP);
      const over = next < 0 ? next : next > last ? next - last : 0;
      pos.set(over ? (next < 0 ? 0 : last) + rubber(over * d, 90) / d : next);
    },
    onEnd({ vx, cancelled }) {
      const speed = cancelled ? 0 : -vx / (d * STEP);
      if (Math.abs(vx) > 700) feel('rozped');
      roll(Math.round(pos.p + speed * 0.28), speed);
    },
  });

  const coin = coins[at] as Coin;
  const open = coins.slice(Math.max(0, at - AROUND), at + AROUND + 1).map((one, i) => ({ one, i: i + Math.max(0, at - AROUND) }));
  const facts = coin.visits > 1 ? `${t('times', { count: coin.visits })}, ${t('last', { day: f.day(coin.last, { now }) })}` : t('once', { day: f.day(coin.last, { now }) });
  useEffect(() => onMiddle(coin.venue), [coin.venue]);
  return children(
    <>
      <div ref={box} className="st-reel" data-own-drag="" onPointerDown={drag.onPointerDown} aria-hidden="true">
        {open.map(({ one, i }) => (
          <div key={one.venue.id} ref={(el) => void (el ? els.current.set(i, el) : els.current.delete(i))} className="st-coin" onClick={() => i !== at && roll(i)}>
            <PinDots size={d} part={1} hidden={i !== at}><Okno size={d} cut={null} photo={one.venue.cover} kind={one.venue.kind} hue={one.venue} /></PinDots>
          </div>
        ))}
      </div>
      <div className="st-now" data-morph={`venue-${coin.venue.id}`}>
        <Nazwa as="h1" max={54} lines={2}>{coin.venue.name}</Nazwa>
        <p>{facts}</p>
        <Button size="small" arrow label={`${t('open', { name: coin.venue.name })}. ${facts}`} onPress={() => router.push('guest.venue', { venueId: coin.venue.id })}>{t('look')}</Button>
      </div>
    </>,
    <Town coins={coins} at={coin.venue.id} onRoll={(i) => {
      box.current?.closest('.k-view')?.scrollTo({ top: 0, behavior: calm() ? 'instant' : 'smooth' });
      roll(i);
    }} />,
  );
}

const SMALL = 68;
const SHAPE = { clipPath: `path('${pinPath(SMALL)}')` };
/** A town with hundreds of places is looked through on the map. */
const MANY = 60;

/** All of them as small pins. The full ones roll the big one above, a dashed one is a place that still waits for its first stamp. */
function Town({ coins, at, onRoll }: { coins: Coin[]; at?: string; onRoll?(i: number): void }) {
  const t = useT(copy);
  const { town } = useTown();
  const pins = useQuery('venues.pins', { town: town.id }).data ?? [];
  const mine = new Set(coins.map((coin) => coin.venue.id));
  const here = pins.filter((pin) => mine.has(pin.id)).length;
  const rest = pins.filter((pin) => !mine.has(pin.id));
  if (!coins.length && !rest.length) return null;
  const waiting = (
    <>
      <ul className="st-all" aria-label={t('waiting', { count: rest.length })}>{rest.slice(0, MANY).map((pin) => <Waiting key={pin.id} pin={pin} />)}</ul>
      <Button look="soft" icon="map" onPress={() => router.select('guest.map')}>{t('onMap')}</Button>
    </>
  );
  return (
    <>
      <Part title={pins.length ? `${t('of', { seen: here, all: pins.length })} ${t('ofPlaces')}` : t('wall')}>
        {coins.length ? (
          <ul className="st-all" aria-label={t('wall')}>
            {coins.map((coin, i) => (
              <li key={coin.venue.id} {...barwa(coin.venue)}>
                <button type="button" aria-label={coin.venue.name} aria-current={coin.venue.id === at || undefined} onClick={() => (feel('dotyk'), onRoll?.(i))}>
                  <span className="st-spot"><span style={SHAPE}><Photo photo={coin.venue.cover ?? null} /></span><ZnakLokalu venue={coin.venue} size={30} rim /></span>
                  <small>{coin.venue.name}</small>
                </button>
              </li>
            ))}
          </ul>
        ) : waiting}
      </Part>
      {coins.length ? <Part title={rest.length ? t('waiting', { count: rest.length }) : t('all')}>{rest.length ? waiting : null}</Part> : null}
    </>
  );
}

function Waiting({ pin }: { pin: VenuePin }) {
  const t = useT(copy);
  return (
    <li>
      <button type="button" data-morph={`venue-${pin.id}`} aria-label={t('notYet', { name: pin.name })} onClick={(event) => (feel('dotyk'), router.push('guest.venue', { venueId: pin.id }, pressOf(event, event.currentTarget, `venue-${pin.id}`)))}>
        <span className="st-spot" data-empty="">
          <svg width={SMALL} height={SMALL * PIN} viewBox={`0 0 ${SMALL} ${SMALL * PIN}`} fill="none" stroke="currentColor" strokeWidth={2} strokeDasharray="5 5" strokeLinecap="round" aria-hidden="true"><path d={pinPath(SMALL - 2, (SMALL - 2) * PIN, 1, 1)} /></svg>
          <ZnakLokalu venue={pin} size={30} />
        </span>
        <small>{pin.name}</small>
      </button>
    </li>
  );
}
