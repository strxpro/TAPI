/**
 * „Mam ochotę na…”: one huge word on a drum that turns under the finger, its neighbours pale above and below it, and one big thing
 * that changes with the word and the colour. „Wylosuj” spins it, and it stops at one open place.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Photo, VenueCard } from '../../api/contract';
import { TOWN } from '../../config/business';
import { Button, feel, Line, Pietro, pressOf, Rzecz, widthOf, Wycinek, ZnakLokalu } from '../../kit';
import { cutOf } from '../../kit/okno/picture';
import { calm, clamp, onDraw, Spring, SPRINGS, useDrag } from '../../motion';
import { useT } from '../../i18n/core';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { NO_FILTERS, want } from '../szukaj/store';
import type { City, Room } from './data';
import { useDraw } from './draw';
import { WISHES, type Group } from './groups';
import { openVenue } from './rows';
import { words } from './words';
import './drum.css';

/** From one word to the next, px and degrees of the drum. */
const ROW = 58;
const TURN = 40;
const RAD = Math.PI / 180;
/** Letters of the word in the middle at the most, px, and how small its neighbours are. */
const BIG = 66;
const SMALL = 0.56;
const PALE = 0.34;
/** A throw rolls on so far, s. */
const ROLLS = 0.16;
/** Once around and a half at least: a shorter one would not look like a draw. */
const WHIRL = 1.5;

interface Wish { group: Group; word: string; here: readonly VenueCard[]; open: number; picture: Photo | null }

/** After so long the floor has been drawn and the phone has a moment, ms. */
const QUIET = 700;
/** The floor of a word. The neighbours are orange (the rewards) and sky (the cards of the day), so neither of them is here. */
const FLOOR: Partial<Record<Group['id'], number>> = { coffee: 14, food: 91, art: 203, shops: 330 };

/** The middle word is the one people think of at this hour. */
function firstAt(wishes: readonly Wish[], hour: number): number {
  const id: Group['id'] = hour < 11 ? 'coffee' : hour < 15 ? 'food' : hour < 18 ? 'sweet' : hour < 23 ? 'night' : 'food';
  const at = wishes.findIndex(({ group, open }) => group.id === id && open);
  return at < 0 ? Math.max(0, wishes.findIndex(({ open }) => open)) : at;
}
const mod = (n: number, by: number) => ((n % by) + by) % by;

export const Drum = memo(function Drum({ city, room, edge }: { city: City; room: Room; edge?: 'arc' }) {
  const t = useT(words);
  const wishes = useMemo<Wish[]>(() => {
    // The drum invites, and nobody is invited for wine: such a shop alone puts no word on it.
    const plain = city.venues.filter(({ alcohol }) => !alcohol);
    return WISHES.flatMap((group) => {
      const here = plain.filter(({ kind }) => group.kinds.includes(kind));
      if (!here.length) return [];
      // The church in Kraków stands in Kraków. Elsewhere culture is what the place there shows.
      const theirs = group.id === 'art' && city.town.id !== TOWN.first ? here.flatMap(({ cover }) => cover ?? []) : [];
      return [{ group, word: t(`want_${group.id}` as 'want_sweet'), here, open: here.filter((venue) => venue.open.open).length, picture: theirs.find(cutOf) ?? theirs[0] ?? null }];
    });
  }, [city.venues, city.town.id, t]);
  const n = wishes.length;
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: city.town.timezone, hour: '2-digit', hourCycle: 'h23' }).format(city.now));
  const [pos] = useState(() => new Spring(firstAt(wishes, hour), SPRINGS.swipe));
  const [at, setAt] = useState(pos.t);
  const { drawn, roll, away } = useDraw(city.venues, city.at ?? undefined, city.active);
  const rows = useRef<(HTMLElement | null)[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const tooth = useRef(Math.round(pos.p));
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWarm(true), QUIET);
    return () => clearTimeout(timer);
  }, []);
  const landed = drawn.step === 'landed' ? drawn.venue : null;
  const spinning = drawn.step === 'spin';
  const now = wishes[mod(at, n)] ?? wishes[0];

  const draw = useCallback(() => {
    const near = Math.round(pos.p);
    box.current?.toggleAttribute('data-moving', !pos.still);
    if (near !== tooth.current) {
      tooth.current = near;
      if (!spun.current) feel('przeskok');
    }
    rows.current.forEach((el, i) => {
      if (!el) return;
      // The shorter way around: the last word stands above the first one.
      const d = mod(i - pos.p + n / 2, n) - n / 2;
      const a = Math.abs(d);
      el.style.visibility = a < 1.9 ? 'visible' : 'hidden';
      el.style.opacity = (a < 1 ? 1 - (1 - PALE) * a : Math.max(0, PALE * (1.9 - a) / 0.9)).toFixed(3);
      el.style.transform = `translateY(${(Math.sin(clamp(d * TURN, -90, 90) * RAD) * (ROW / Math.sin(TURN * RAD))).toFixed(2)}px) scale(${(1 - (1 - SMALL) * Math.min(1, a)).toFixed(4)})`;
    });
  }, [pos, n]);
  const spun = useRef(false);
  spun.current = spinning;
  useLayoutEffect(draw);
  useEffect(() => onDraw(() => {
    draw();
    // The thing changes when the word is there, not with every one that flies by.
    if (!spun.current) setAt(Math.round(pos.p));
  }), [draw, pos]);
  useEffect(() => () => pos.stop(), [pos]);

  /* The draw: it runs while the server thinks and stops at the word of the place. */
  const last = useRef(drawn.step);
  useEffect(() => {
    const was = last.current;
    last.current = drawn.step;
    if (drawn.step === 'spin') pos.tune(SPRINGS.camera).to(Math.round(pos.p) + n * 3);
    else if (was === 'spin') {
      const goal = landed ? wishes.findIndex(({ group }) => group.kinds.includes(landed.kind)) : -1;
      const from = Math.ceil(pos.p + n * WHIRL * 0.2);
      const next = goal < 0 ? Math.round(pos.p) : from + mod(goal - from, n);
      pos.tune(SPRINGS.page).to(next);
      setAt(next);
    }
  }, [drawn, landed, n, pos, wishes]);

  const go = (next: number, velocity?: number) => {
    if (landed) away();
    pos.tune(SPRINGS.swipe).to(next, velocity);
  };
  const from = useRef(0);
  const drag = useDrag({
    axis: 'y', slop: 5, disabled: spinning || n < 2,
    onStart: () => {
      if (landed) away();
      pos.stop();
      from.current = pos.p;
    },
    onMove: ({ dy }) => void pos.set(from.current - dy / ROW),
    onEnd: ({ vy }) => go(Math.round(pos.p - (vy / ROW) * ROLLS), -vy / ROW),
  });
  if (!now) return null;

  const wide = room.width - 40;
  const px = (word: string) => Math.min(BIG * (1 + (room.zoom - 1) * 0.3), (wide - 4) / widthOf(word));
  const thing = clamp(room.height * 0.25, 112, 216);
  const show = () => {
    feel('rosnie');
    want({ ...NO_FILTERS, q: '', kinds: now.group.kinds, open: now.open > 0 });
    router.push('guest.places');
  };
  const key = landed ? landed.id : now.group.id;
  return (
    <Pietro hue={landed ?? FLOOR[now.group.id] ?? now.group.hue} title={t('want')} full={false} id="kinds" {...(edge && { edge })}>
      <div ref={box} className="bb" role="listbox" aria-label={t('want')} style={{ height: ROW * 2 + BIG + 20 }}>
        {wishes.map(({ group, word }, i) => {
          const d = mod(i - at + n / 2, n) - n / 2;
          const here = i === mod(at, n);
          return (
            <button key={group.id} ref={(el) => void (rows.current[i] = el)} type="button" role="option" aria-selected={here} tabIndex={here ? 0 : -1} className="bb-word" {...(here && { ...drag })}
              style={{ ...(here && drag.style), fontSize: px(word) }} onClick={() => (here ? show() : go(Math.round(pos.t) + Math.round(d)))}
              onKeyDown={(event) => { const by = { ArrowDown: 1, ArrowUp: -1 }[event.key]; if (by) { event.preventDefault(); go(Math.round(pos.t) + by); } }}>{word}</button>
          );
        })}
      </div>
      <button type="button" className="bb-thing" data-press="" data-spin={spinning || undefined} {...(landed && { 'data-morph': `venue-${landed.id}`, ...barwa(landed) })} aria-label={landed ? t('enterNamed', { name: landed.name }) : t('showWish', { word: now.word })} style={{ height: thing }}
        onClick={(event) => (landed ? openVenue(landed)(pressOf(event, event.currentTarget, `venue-${landed.id}`)) : show())}>
        <span key={key} className="bb-in">
          {landed ? <><Rzecz picture={landed.cover} kind={landed.kind} hue={landed} size={thing} /><i className="bb-sign"><ZnakLokalu venue={landed} size={50} rim /></i></>
            : <Thing wish={now} size={thing} />}
        </span>
        {/* The pictures of the other words are made ready while nobody turns anything: a word never stands over an empty place. */}
        {warm ? <span hidden>{wishes.map((wish) => <Thing key={wish.group.id} wish={wish} size={thing} />)}</span> : null}
      </button>
      <Line gap={8} className="bb-do">
        {landed ? <Button grow={1.7} onPress={(press) => openVenue(landed)(press)}>{t('enterNamed', { name: landed.name })}</Button>
          : <Button grow={1.7} onPress={show}>{now.open ? t('showOpen', { count: now.open }) : t('showPlaces', { count: now.here.length })}</Button>}
        <Button look="soft" grow={1} busy={spinning} onPress={() => void roll()}>{t(landed ? 'again' : 'drawWord')}</Button>
      </Line>
    </Pietro>
  );
});

const Thing = ({ wish, size }: { wish: Wish; size: number }) =>
  wish.picture ? <Rzecz picture={wish.picture} kind={wish.group.kinds[0]!} size={size} /> : <Wycinek cut={wish.group.thing} size={size} />;
