/** The stamps of all the places: a flick rolls the big ones, the small ones below lead to each. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { data, requireSession, usePages, useProblem, useSession } from '../../api';
import type { Iso, VenueRef } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted, glossary } from '../../i18n/glossary';
import { feel, Icon, Offline, PageHead, pressOf, Problem, Screen, Stamp, Wait } from '../../kit';
import { calm, clamp, onDraw, rubber, Spring, SPRINGS, useDrag, wake } from '../../motion';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Calm } from './Calm';
import { copy } from './copy';
import './nagrody.css';

interface Coin {
  venue: VenueRef;
  visits: number;
  last: Iso;
}

export default function Visits(_: ScreenProps<'guest.visits'>) {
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

  const room = (inside: ReactNode) => <Screen onClose={close} scroll><PageHead bar={false} title={t('stamps')} />{inside}</Screen>;
  if (me === null) return room(<Calm icon="crown" title={words.empty.visits.title} next={{ name: t('signIn'), onPress: () => void requireSession(() => undefined, 'points') }}>{t('outStamps')}</Calm>);
  if (history.status === 'loading') return room(<Wait blocks={[2, 0.7, 1]} />);
  if (history.status === 'error') return room(history.error.code === 'offline' ? <Offline onAgain={history.refetch} /> : <Problem title={problem?.title ?? ''} onAgain={history.refetch}>{problem?.body}</Problem>);
  if (!coins.length) return room(<Calm icon="crown" title={words.empty.visits.title} next={{ name: words.buttons.tap, icon: 'scan', onPress: () => router.select('guest.tap') }}>{words.empty.visits.body}</Calm>);
  return <Wall coins={coins} onClose={close} />;
}

/** The letters of a big stamp, as a part of its width: the longest word stays inside the ring. */
const faceOf = (name: string): number => Math.min(0.19, 1.15 / Math.max(...name.split(/\s+/).map((word) => word.length)), name.length > 22 ? 0.11 : 1);

/** Drawn at the same time: the one in the middle and what peeks out beside it. */
const AROUND = 2;

function Wall({ coins, onClose }: { coins: Coin[]; onClose(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const now = data.serverNow();
  const box = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<number, HTMLElement>());
  const [pos] = useState(() => new Spring(calm() ? 0 : -1.4, SPRINGS.tab));
  const [middle, setMiddle] = useState(0);
  const size = useRef({ w: 390, h: 340 });
  const [d, setD] = useState(300);
  const from = useRef(0);
  const last = coins.length - 1;
  const at = Math.min(middle, last);

  const draw = useRef(() => {});
  draw.current = () => {
    const { w } = size.current;
    // Neighbours touch the middle one like coins on a table: they roll, so they turn by the way they go.
    const stepX = d * 0.86;
    for (const [i, el] of els.current) {
      const away = i - pos.p;
      const near = clamp(1 - Math.abs(away), 0, 1);
      const scale = 0.62 + 0.38 * near;
      const x = away * stepX;
      const y = (1 - near) * (i % 2 ? 1 : -1) * d * 0.16;
      el.style.transform = `translate(${(x - d / 2).toFixed(1)}px,${(y - d / 2).toFixed(1)}px) rotate(${(-8 + away * 62).toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      el.style.visibility = Math.abs(x) - d / 2 > w / 2 + 10 ? 'hidden' : '';
    }
  };
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      size.current = { w: el.clientWidth, h: el.clientHeight };
      setD(Math.round(Math.min(el.clientWidth * 0.66, el.clientHeight * 0.9)));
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
      from.current = pos.p + dx / (d * 0.86);
      pos.set(pos.p);
      return true;
    },
    onMove({ dx }) {
      const next = from.current - dx / (d * 0.86);
      const over = next < 0 ? next : next > last ? next - last : 0;
      pos.set(over ? (next < 0 ? 0 : last) + rubber(over * d, 90) / d : next);
    },
    onEnd({ vx, cancelled }) {
      const speed = cancelled ? 0 : -vx / (d * 0.86);
      if (Math.abs(vx) > 700) feel('rozped');
      roll(Math.round(pos.p + speed * 0.28), speed);
    },
  });

  const coin = coins[at] as Coin;
  const open = coins.slice(Math.max(0, at - AROUND), at + AROUND + 1).map((one, i) => ({ one, i: i + Math.max(0, at - AROUND) }));
  const facts = coin.visits > 1 ? `${t('times', { count: coin.visits })}, ${t('last', { day: f.day(coin.last, { now }) })}` : t('once', { day: f.day(coin.last, { now }) });
  return (
    <Screen onClose={onClose} scroll>
      <PageHead bar={false} eyebrow={t('stamps')} title={counted(f.locale, coins.length, 'place')} />
      <div ref={box} className="wall-reel" data-own-drag="" onPointerDown={drag.onPointerDown} aria-hidden="true">
        {open.map(({ one, i }) => (
          <div key={one.venue.id} ref={(el) => void (el ? els.current.set(i, el) : els.current.delete(i))} className="wall-coin" style={{ width: d, height: d }} onClick={() => i !== at && roll(i)}>
            <b style={{ fontSize: d * faceOf(one.venue.name) }}>{one.venue.name}</b><small>{f.date(one.last, 'short', { now })}</small>
          </div>
        ))}
      </div>
      <button type="button" className="pts-card pts-album wall-now" data-press="" data-morph={`venue-${coin.venue.id}`} aria-label={`${t('open', { name: coin.venue.name })}. ${facts}`} onClick={(event) => (feel('dotyk'), router.push('guest.venue', { venueId: coin.venue.id }, pressOf(event, event.currentTarget)))}>
        <span key={coin.venue.id}><b>{coin.venue.name}</b><small>{facts}</small></span>
        <Icon name="next" size={15} weight={2} />
      </button>
      {coins.length > 1 ? (
        <ul className="wall-all" aria-label={t('wall')}>
          {coins.map((one, i) => (
            <li key={one.venue.id}>
              <button type="button" aria-label={one.venue.name} aria-current={i === at || undefined} onClick={() => (feel('dotyk'), roll(i))}><Stamp size={68} turn={((i * 7) % 5) * 6 - 12}>{one.venue.name}</Stamp></button>
            </li>
          ))}
        </ul>
      ) : null}
    </Screen>
  );
}
