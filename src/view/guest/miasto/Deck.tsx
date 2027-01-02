/** The same places one at a time: a big window under the finger, and the colour of the next one flows out of it over the whole field. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { VenueCard } from '../../api/contract';
import { feel, Icon, Okno, PIN, pressOf } from '../../kit';
import { calm, clamp, onDraw, rubber, Spring, SPRINGS, useDrag } from '../../motion';
import { useFormat, useT } from '../../i18n/core';
import { barwa } from '../../theme';
import { usePlace, useWide } from './Band';
import { Halo } from './Halo';
import { openVenue, useSave } from './rows';
import { words } from './words';

/** How many places on both sides are ready. */
const NEAR = 1;
/** What stands over and under the window, px: on a low phone it gets smaller, so that the way back to the list stays on the screen. */
const AROUND = 640;
const LEAST = 160;
/** The drop of colour that grows over the field, px: drawn once at this size and only made bigger. */
const DROP = 400;
/** Where the deck stood, for the way back from a place. */
let last = { key: '', at: 0 };

export interface DeckProps { venues: readonly VenueCard[]; /** What the list is of: another one starts from the top. */ of: string; hasMore: boolean; onMore(): void }

export function Deck({ venues, of, hasMore, onMore }: DeckProps) {
  const t = useT(words);
  const f = useFormat();
  const W = useWide();
  const most = venues.length - 1;
  const [at, setAt] = useState(() => clamp(last.key === of ? last.at : 0, 0, Math.max(0, most)));
  const [pos] = useState(() => new Spring(at, SPRINGS.swipe));
  const box = useRef<HTMLDivElement>(null);
  const pin = Math.round(Math.min(W * 0.64, 270, Math.max(LEAST, (innerHeight - AROUND) / PIN)));
  const from = useRef(0);
  const now = useRef(at);
  const step = W * 0.82;

  // Another list, or a shorter one.
  useEffect(() => {
    const keep = last.key === of ? clamp(last.at, 0, Math.max(0, most)) : 0;
    last = { key: of, at: keep };
    if (keep !== now.current) { now.current = keep; pos.set(keep); setAt(keep); }
  }, [of, most, pos]);
  useEffect(() => { if (hasMore && at >= most - 3) onMore(); }, [at, most, hasMore, onMore]);

  useLayoutEffect(() => {
    const draw = () => {
      const near = clamp(Math.round(pos.p), 0, Math.max(0, most));
      box.current?.toggleAttribute('data-moving', pos.p !== Math.round(pos.p));
      if (near !== now.current) {
        now.current = near;
        last = { key: of, at: near };
        feel(near === 0 || near === most ? 'kres' : 'przeskok');
        setAt(near);
      }
      for (const slide of box.current?.querySelectorAll<HTMLElement>('.mt-slide') ?? []) {
        const d = Number(slide.dataset.k) - pos.p;
        const [field, thing, text] = slide.children as unknown as [HTMLElement, HTMLElement, HTMLElement];
        const a = Math.abs(d);
        slide.style.visibility = a > 1.02 ? 'hidden' : 'visible';
        // The colour of the next one comes out of its window as it moves in.
        const open = clamp(1 - d, 0, 1);
        field.toggleAttribute('data-whole', open >= 1);
        (field.firstElementChild as HTMLElement).style.transform = `translate(${(W / 2 + d * step - DROP / 2).toFixed(1)}px,${(pin * 0.62 - DROP / 2).toFixed(1)}px) scale(${((open ** 1.6 * 1560) / DROP).toFixed(4)})`;
        thing.style.transform = `translate3d(${(d * step).toFixed(1)}px,${(a * 26).toFixed(1)}px,0) rotate(${(d * 13).toFixed(2)}deg) scale(${(1 - 0.24 * Math.min(1, a)).toFixed(4)})`;
        text.style.transform = `translate3d(${(d * W * 0.9).toFixed(1)}px,0,0)`;
        text.style.opacity = clamp(1.25 - a * 2.1, 0, 1).toFixed(3);
      }
    };
    draw();
    return onDraw(draw);
  }, [pos, of, most, W, pin, step, at, venues]);
  useEffect(() => () => pos.stop(), [pos]);

  const go = useCallback((next: number, velocity?: number) => {
    const to = clamp(next, 0, Math.max(0, most));
    if (calm()) return void pos.set(to);
    pos.tune(SPRINGS.swipe).to(to, velocity);
  }, [most, pos]);
  const drag = useDrag({
    axis: 'x',
    onStart({ dx }) {
      from.current = pos.p + dx / step;
      return true;
    },
    onMove({ dx }) {
      const p = from.current - dx / step;
      const inside = clamp(p, 0, Math.max(0, most));
      pos.set(inside + rubber(p - inside, 0.24));
    },
    onEnd({ vx, cancelled }) {
      const speed = cancelled ? 0 : -vx / step;
      const start = Math.round(from.current);
      // Less than a third of the way is enough: a card on its way wants to go on.
      const way = pos.p + speed * 0.16 - start;
      go(start + (Math.abs(way) > 0.28 ? Math.sign(way) : 0), speed);
    },
  });
  const keys = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (by) { event.preventDefault(); go(Math.round(pos.t) + by); }
  };
  return (
    <div ref={box} className="mt" data-own-drag="" data-at-start={at ? undefined : ''} {...drag} onKeyDown={keys} style={{ ...drag.style, height: pin * PIN + 178 }}>
      {venues.map((venue, k) => (Math.abs(k - at) <= NEAR ? <Slide key={venue.id} venue={venue} k={k} here={k === at} pin={pin} W={W} /> : null))}
      <span className="mt-at" role="status">{t('deckAt', { at: f.number(at + 1, 0), all: `${venues.length}${hasMore ? '+' : ''}` })}</span>
      {([[-1, 'back', t('deckBack'), at === 0], [1, 'next', t('deckNext'), at >= most]] as const).map(([by, icon, name, end]) => (
        <button key={icon} type="button" className="mt-step" data-back={by < 0 || undefined} data-press="" aria-label={name} disabled={end} style={{ top: 22 + pin * PIN * 0.5 - 25 }} onClick={() => { feel('dotyk'); go(Math.round(pos.t) + by); }}><Icon name={icon} size={22} weight={2.6} /></button>
      ))}
    </div>
  );
}

function Slide({ venue, k, here, pin, W }: { venue: VenueCard; k: number; here: boolean; pin: number; W: number }) {
  const { label, saveLabel, open, rating, mark, online, sample, where } = usePlace(venue);
  const save = useSave('venue', venue);
  const card = useRef<HTMLDivElement>(null);
  return (
    <div ref={card} className="mt-slide" data-k={k} data-shut={!venue.open.open || undefined} aria-hidden={here ? undefined : true} {...barwa(venue)}>
      <i className="mt-field"><i style={{ width: DROP, height: DROP }} /></i>
      <div className="mt-thing" data-morph={`venue-${venue.id}`} style={{ width: pin, height: pin * PIN, left: (W - pin) / 2 }}>
        <button type="button" className="ms-in mt-in" data-press="" tabIndex={here ? undefined : -1} aria-label={label} onClick={(event) => { feel('rosnie'); openVenue(venue)(pressOf(event, card.current?.querySelector('.mt-thing') ?? event.currentTarget, `venue-${venue.id}`)); }}>
          <Okno photo={venue.cover} kind={venue.kind} size={pin} /><Halo venue={venue} size={pin} ground={venue} spot="deck" />
        </button>
        <button type="button" className="ms-save mt-save" data-press="" tabIndex={here ? undefined : -1} aria-pressed={venue.saved} aria-busy={save.busy || undefined} aria-label={saveLabel} onClick={save.toggle}><Icon name="bookmark" size={24} weight={2.2} filled={venue.saved} /></button>
      </div>
      <div className="mt-text" aria-hidden="true" style={{ top: pin * PIN + 8 }}>
        <b>{venue.name}</b>
        <span>{open}</span>
        <span className="ml-more">{rating ? <em><Icon name="star" size={15} filled />{rating}</em> : null}<span>{where}</span>{mark ? <i>{mark}</i> : null}{sample ? <i>{sample}</i> : null}{online ? <i>{online}</i> : null}</span>
      </div>
    </div>
  );
}
