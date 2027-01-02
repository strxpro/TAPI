/** One place of the list as a strip of its own colour, from one edge of the screen to the other. Pulled aside, it is kept. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { minutesOnFoot } from '../../api';
import type { VenueCard } from '../../api/contract';
import { feel, Icon, Okno, PIN, PinShape, pressOf, widthOf, ZnakLokalu } from '../../kit';
import { clamp, onDraw, rubber, Spring, SPRINGS, useDrag } from '../../motion';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { kindText } from '../../i18n/kind';
import { barwa } from '../../theme';
import { copy } from './copy';
import { Halo } from './Halo';
import { openVenue, useSave } from './rows';
import { words } from './words';
import './lista.css';

/** Farther than this nobody walks: only the distance is said, the same as on the map. */
const WALK_MIN = 40;
const PRICES = { 1: 'cheap', 2: 'fair', 3: 'dear' } as const;

/** What is said of a place, the same in the list and in the deck. */
export function usePlace(venue: VenueCard) {
  const t = useT(copy);
  const o = useT(words);
  const f = useFormat();
  const locale = useLocale();
  const open = f.open(venue.open);
  const metres = venue.distanceM;
  const walk = metres === null ? null : minutesOnFoot(metres);
  const away = metres === null || walk === null ? null : walk <= WALK_MIN ? `${f.duration(walk)}, ${f.distance(metres)}` : f.distance(metres);
  const rating = venue.rating?.average.toLocaleString(f.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) ?? null;
  const mark = venue.sponsored ? glossary[locale].legal.ad : venue.mine ? o('yours') : venue.isNew ? o('fresh') : null;
  const online = venue.takesBookings ? o('bookOnline') : null;
  const sample = venue.sample ? o('example') : null;
  const price = venue.priceLevel ? o(PRICES[venue.priceLevel]) : null;
  const where = away ?? venue.district ?? kindText(venue, locale);
  return {
    open, rating, mark, online, sample, where, price,
    label: [venue.name, mark, sample, kindText(venue, locale), open, rating ? o('whyRated', { rating }) : null, away ?? venue.district, price, online].filter(Boolean).join(', '),
    saveLabel: t(venue.saved ? 'unsaveNamed' : 'saveNamed', { name: venue.name }),
  };
}

/** The rhythm: big, small, middle… and the side the picture stands on. */
const BEAT = [
  { size: 'l', left: false, edge: 'up' }, { size: 's', left: true, edge: 'tilt' }, { size: 'm', left: false, edge: 'wave' },
  { size: 'm', left: true, edge: 'down' }, { size: 'l', left: true, edge: 'tilt' }, { size: 's', left: false, edge: 'up' }, { size: 'm', left: true, edge: 'wave' },
] as const;
const WIDTH = { l: 0.47, m: 0.35, s: 0.27 };
const NAME = { l: 30, m: 24, s: 22 };
/** A name as big as it may be without breaking a word in the middle, px. */
export const nameSize = (name: string, base: number, room: number): number => {
  const letters = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
  return Math.max(15, Math.min(base * letters, (room * 0.97) / Math.max(...name.split(/\s+/).map(widthOf), 1)));
};
/** Pulled so far, the bookmark turns over: let go now and it is done. px. */
const FAR = 92;

export function Band({ venue, turn, width }: { venue: VenueCard; turn: number; width: number }) {
  const beat = BEAT[turn % BEAT.length]!;
  const save = useSave('venue', venue);
  const { label, saveLabel, open, rating, mark, online, sample, where, price } = usePlace(venue);
  const card = useRef<HTMLDivElement>(null);
  const under = useRef<HTMLSpanElement>(null);
  const [x] = useState(() => new Spring(0, SPRINGS.recoil));
  const [far, setFar] = useState(false);
  const from = useRef(0);
  const pin = Math.round(Math.min(width, 520) * WIDTH[beat.size]);
  const name = nameSize(venue.name, NAME[beat.size], width - pin - (beat.size === 'm' ? 97 : 56));

  useLayoutEffect(() => onDraw(() => {
    if (card.current) card.current.style.transform = x.p ? `translate3d(${x.p.toFixed(1)}px,0,0)` : '';
    if (under.current) {
      under.current.style.visibility = x.p < -0.5 ? 'visible' : 'hidden';
      (under.current.firstElementChild as HTMLElement).style.transform = `scale(${clamp(-x.p / FAR, 0.3, 1.16).toFixed(3)})`;
    }
  }), [x]);
  useEffect(() => () => x.stop(), [x]);
  const drag = useDrag({
    axis: 'x',
    onStart({ dx }) {
      // To the right is the way back, and it belongs to the whole screen.
      if (dx > 0 && x.p === 0) return false;
      from.current = x.p - dx;
      return true;
    },
    onMove({ dx }) {
      const at = from.current + dx;
      x.set(at > 0 ? rubber(at, 30) : at < -FAR ? -FAR + rubber(at + FAR, 150) : at);
      const now = x.p < -FAR + 1;
      if (now !== far) {
        setFar(now);
        feel(now ? 'prog' : 'przeskok');
      }
    },
    onEnd({ vx, cancelled }) {
      if (far && !cancelled) save.toggle();
      setFar(false);
      x.tune(SPRINGS.recoil).to(0, clamp(vx, -900, 900));
    },
  });
  return (
    <li className="ml-row k-rise" style={{ '--turn': Math.min(turn, 8), zIndex: turn + 1 } as CSSProperties}>
      <span ref={under} className="ml-under" aria-hidden="true"><i data-far={far || undefined} {...barwa(91)}><Icon name="bookmark" size={28} weight={2.2} filled={far ? !venue.saved : venue.saved} /></i></span>
      <div ref={card} className="ml-band" data-size={beat.size} data-left={beat.left || undefined} data-edge={beat.edge} data-morph={`venue-${venue.id}`} data-shut={!venue.open.open || undefined} {...barwa(venue)} {...drag} style={{ ...drag.style, '--pin': `${pin}px`, '--pin-h': `${Math.round(pin * PIN)}px`, '--name': `${name.toFixed(1)}px` } as CSSProperties}>
        <button type="button" className="ms-in ml-in" data-press="" aria-label={label} onClick={(event) => { feel('rosnie'); openVenue(venue)(pressOf(event, card.current ?? event.currentTarget, `venue-${venue.id}`)); }}>
          <span className="ml-pic">{venue.saved ? <PinShape size={pin + 12} className="ml-rim" /> : null}<Okno photo={venue.cover} kind={venue.kind} size={pin} /><Halo venue={venue} size={pin} ground={venue} spot="list" /></span>
          <span className="ml-text">
            {mark ? <i className="ml-mark">{mark}</i> : null}
            <b>{beat.size === 's' ? null : <ZnakLokalu venue={venue} size={34} rim />}<span>{venue.name}</span></b>
            <span className="ml-open">{open}</span>
            <span className="ml-more">
              {rating ? <em><Icon name="star" size={14} filled />{rating}</em> : null}
              <span>{where}</span>
              {price ? <span>{price}</span> : null}
            </span>
            {sample || online ? <span className="ml-tags">{sample ? <i>{sample}</i> : null}{online ? <i><Icon name="calendar" size={14} weight={2.3} />{online}</i> : null}</span> : null}
          </span>
        </button>
        <button type="button" className="ms-save ml-save" data-press="" aria-pressed={venue.saved} aria-busy={save.busy || undefined} aria-label={saveLabel} onClick={save.toggle}><Icon name="bookmark" size={21} weight={2.3} filled={venue.saved} /></button>
      </div>
    </li>
  );
}

/** The width of the screen the list is on. */
export const useWide = (): number => {
  const [width, setWidth] = useState(() => document.documentElement.clientWidth);
  useEffect(() => {
    const on = () => setWidth(document.documentElement.clientWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return useMemo(() => Math.min(width, 520), [width]);
};
