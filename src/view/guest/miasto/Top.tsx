/**
 * The first screen: places thrown sideways. Every place stands in a frame like a big pin, with its sign and its name above,
 * and the tip of the frame points at where it is on the map underneath. One spring moves the names, the frames, the light and the map.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Town, VenueCard } from '../../api/contract';
import { KIND_ICON, Nazwa, Okno, PIN, pressOf, ZnakLokalu, feel, Icon } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { clamp, onDraw, rubber, Spring, SPRINGS, useDrag, wake } from '../../motion';
import { barwa, paint } from '../../theme';
import type { City, Room } from './data';
import { openVenue } from './rows';
import { Under } from './Under';
import { words } from './words';

/** Between two frames, px. */
const APART = 18;
/** The frame hangs so far over the edge of the map. */
const OVER = 74;
/** Neighbours are a little smaller: they are further away. */
const FAR = 0.1;

interface Geo {
  over: number;
  name: number;
  pin: { w: number; h: number; y: number };
  map: { y: number; h: number };
  height: number;
  gap: number;
}
/** The greeting stands above. */
const HELLO = 38;
/** The plate at the bottom of the map with the room around it. */
const PLATE = 80;
/** Everything has its place before anything is drawn: the frame at most 0.29 of the screen, under its tip streets, the plate, and a strip of the next floor above the bar. */
function layOut({ width, height, top, low, zoom }: Room): Geo {
  const free = low - top - HELLO;
  const tall = height > 740;
  const name = (tall ? 62 : 50) * (1 + (zoom - 1) * 0.8);
  const over = tall ? OVER : 58;
  const h = clamp(Math.min(height * 0.29, free * 0.4, width * 0.66 * PIN), 132, 300);
  const y = name + (tall ? 12 : 8);
  const mapY = y + h - over;
  const mapH = Math.max(over + (tall ? 96 : 76) + PLATE, free - mapY - (tall ? 50 : 10));
  return { name, over, pin: { w: h / PIN, h, y }, map: { y: mapY, h: mapH }, height: mapY + mapH, gap: h / PIN + APART };
}

export interface TopProps {
  city: City;
  room: Room;
  /** The place in the middle, kept by the screen: coming back shows the same one. */
  start: string | null;
  onVenue(venue: VenueCard): void;
}

export const Top = memo(function Top({ city, room, start, onVenue }: TopProps) {
  const { venues, town } = city;
  const t = useT(words);
  const f = useFormat();
  const w = glossary[useLocale()];
  const geo = useMemo(() => layOut(room), [room]);
  const first = Math.max(0, venues.findIndex(({ id }) => id === start));
  const [pos] = useState(() => new Spring(first, SPRINGS.swipe));
  const [at, setAt] = useState(first);
  const names = useRef(new Map<number, HTMLElement>());
  const frames = useRef(new Map<number, HTMLElement>());
  const sky = useRef<(HTMLElement | null)[]>([null, null]);
  const plate = useRef<HTMLButtonElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const now = clamp(at, 0, venues.length - 1);
  const venue = venues[now]!;

  // Another town or another order of the list: the same place stays in the middle when it is still there.
  const kept = useRef(venue.id);
  const list = useRef(venues);
  useLayoutEffect(() => {
    if (list.current === venues) return;
    list.current = venues;
    const there = venues.findIndex(({ id }) => id === kept.current);
    const next = there < 0 ? 0 : there;
    pos.set(next);
    setAt(next);
  }, [venues, pos]);
  useEffect(() => {
    kept.current = venue.id;
    onVenue(venue);
  }, [venue, onVenue]);

  const draw = useCallback(() => {
    const p = pos.p;
    names.current.forEach((el, i) => {
      const d = i - p;
      el.style.visibility = Math.abs(d) < 0.98 ? 'visible' : 'hidden';
      el.style.transform = `translateX(${(d * room.width).toFixed(1)}px)`;
    });
    frames.current.forEach((el, i) => {
      const d = i - p;
      const off = Math.abs(d) * geo.gap - geo.pin.w > room.width / 2 + APART;
      el.style.visibility = off ? 'hidden' : 'visible';
      el.style.transform = `translateX(${(d * geo.gap).toFixed(2)}px) scale(${(1 - FAR * Math.min(1, Math.abs(d))).toFixed(4)})`;
    });
    const low = clamp(Math.floor(p), 0, venues.length - 1);
    const [under, over] = sky.current;
    const dye = (el: HTMLElement | null | undefined, one: VenueCard | undefined) => {
      if (el && one && el.dataset.of !== one.id) {
        el.dataset.of = one.id;
        paint(el, one);
      }
    };
    dye(under, venues[low]);
    dye(over, venues[low + 1] ?? venues[low]);
    if (over) over.style.opacity = clamp(p - low, 0, 1).toFixed(3);
    const near = clamp(Math.round(p), 0, venues.length - 1);
    setAt((was) => (was === near ? was : near));
  }, [geo, pos, room.width, venues]);
  useLayoutEffect(draw);
  useEffect(() => onDraw(draw), [draw]);

  const go = useCallback((next: number, velocity?: number) => {
    const goal = clamp(next, 0, list.current.length - 1);
    if (goal !== Math.round(pos.t)) feel('zatrzask');
    pos.tune(SPRINGS.swipe).to(goal, velocity);
  }, [pos]);
  const from = useRef(0);
  const drag = useDrag({
    axis: 'x', slop: 7,
    onStart: () => {
      pos.stop();
      from.current = pos.p;
    },
    onMove: ({ dx }) => {
      const last = venues.length - 1;
      const p = from.current - dx / geo.gap;
      pos.set(p < 0 ? -rubber(-p * geo.gap, geo.gap) / geo.gap : p > last ? last + rubber((p - last) * geo.gap, geo.gap) / geo.gap : p);
    },
    onEnd: ({ vx }) => {
      const was = Math.round(from.current);
      // A third of the way is enough: a thumb does not go further than that.
      const goal = Math.abs(vx) > 250 ? was - Math.sign(vx) : Math.abs(pos.p - was) > 0.34 ? was + Math.sign(pos.p - was) : was;
      go(clamp(goal, was - 1, was + 1), -vx / geo.gap);
    },
  });

  const enter = (one: VenueCard, el: Element | null) => (event: React.MouseEvent) => {
    feel('rosnie');
    openVenue(one)(pressOf(event, el ?? event.currentTarget, `venue-${one.id}`));
  };
  const middle = () => frames.current.get(now)?.querySelector('.okno') ?? null;
  const onPin = useCallback((id: string) => {
    const there = list.current.findIndex((one) => one.id === id);
    if (there < 0) return;
    // A far one does not run past ten others: it comes from its side.
    if (Math.abs(there - pos.p) > 2) pos.set(there + (there > pos.p ? -1.4 : 1.4));
    go(there);
  }, [go, pos]);
  useEffect(() => wake(), []);

  const span = (reach: number) => venues.map((one, i) => ({ one, i })).filter(({ i }) => Math.abs(i - now) <= reach);
  const state = f.open(venue.open);
  return (
    <section className="od-top" style={{ height: geo.height }} aria-roledescription="carousel" aria-label={t('windows')}>
      <div className="od-sky" aria-hidden="true"><i ref={(el) => void (sky.current[0] = el)} /><i ref={(el) => void (sky.current[1] = el)} /></div>
      <Under city={city} room={room} at={pos} y={geo.map.y} height={geo.map.h} tip={geo.over} chosen={venue} above={stage} below={plate} onPin={onPin} />
      <div ref={stage} className="od-stage" {...drag} style={{ ...drag.style, height: geo.map.y + geo.over + 6 }}>
        {span(1).map(({ one, i }) => (
          <div key={one.id} ref={(el) => void (el ? names.current.set(i, el) : names.current.delete(i))} className="od-name" style={{ height: geo.name }} aria-hidden={i !== now || undefined}>
            <Title venue={one} size={room.height > 740 ? 58 : 48} width={room.width - 40 - (room.height > 740 ? 58 : 48) - 14} note={[w.venueKinds[one.kind], one.district, one.distanceM === null ? null : f.distance(one.distanceM)].filter(Boolean).join(' · ')}>
              {one.sponsored ? <i className="od-mark">{w.legal.ad}</i> : one.mine ? <i className="od-mark" data-look="mine">{t('yours')}</i> : one.isNew ? <i className="od-mark">{t('fresh')}</i> : null}
            </Title>
          </div>
        ))}
        <div className="od-frames" style={{ top: geo.pin.y, height: geo.pin.h }}>
          {span(2).map(({ one, i }) => (
            <div key={one.id} ref={(el) => void (el ? frames.current.set(i, el) : frames.current.delete(i))} className="od-frame" style={{ width: geo.pin.w, height: geo.pin.h, marginLeft: -geo.pin.w / 2 }}>
              <button type="button" data-morph={`venue-${one.id}`} data-pin="" tabIndex={i === now ? 0 : -1} aria-hidden={i !== now || undefined} aria-label={i === now ? t('enterNamed', { name: one.name }) : one.name}
                onClick={(event) => (i === now ? enter(one, event.currentTarget.querySelector('.okno'))(event) : go(i))}>
                <Okno photo={one.cover} kind={one.kind} hue={one} size={geo.pin.w} />
              </button>
            </div>
          ))}
        </div>
      </div>
      <button ref={plate} type="button" className="od-plate" data-press="" {...barwa(venue)} aria-label={`${t('enterNamed', { name: venue.name })}. ${state}`} onClick={(event) => enter(venue, middle())(event)}>
        <span key={venue.id}><b>{state}</b><small>{streetOf(venue, town)}</small></span>
        <em>{t('enter')}<Icon name="next" size={17} weight={2.6} /></em>
      </button>
      <div className="od-hidden" role="status">{venue.name}</div>
      {/* The same way for a keyboard and a screen reader. */}
      <button type="button" className="od-hidden" onClick={() => go(now - 1)} disabled={now === 0}>{t('back')}</button>
      <button type="button" className="od-hidden" onClick={() => go(now + 1)} disabled={now === venues.length - 1}>{t('next')}</button>
    </section>
  );
});

/** The town is at the top already. */
const streetOf = (venue: VenueCard, town: Town): string => {
  const names = Object.values(town.name).filter(Boolean);
  const parts = venue.address.replace(/^ul\. /, '').split(', ');
  return parts.filter((part, i) => !i || !names.some((name) => part.endsWith(name))).join(', ');
};

function Title({ venue, size, width, note, children }: { venue: VenueCard; size: number; width: number; note: string; children?: ReactNode }) {
  return (
    <>
      <ZnakLokalu venue={venue} size={size} />
      <div>
        <Nazwa as="h2" max={size * 0.72} lines={1} width={width}>{venue.name}</Nazwa>
        <p><span>{note || <Icon name={KIND_ICON[venue.kind]} size={16} />}</span>{children}</p>
      </div>
    </>
  );
}
