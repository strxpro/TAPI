/**
 * The first screen, thrown sideways: first what goes on today, then the places. One huge name, one sentence and a photograph in a
 * frame like a big pin. The town lies faint behind, and the tip of the frame points at where it is. One spring moves the names, the
 * frames, the light and the map.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import type { EventCard, VenueCard } from '../../api/contract';
import { PullFeel } from '../../feel/pull';
import { feel, Icon, Nazwa, Okno, PIN, pressOf, ZnakLokalu } from '../../kit';
import { tie, useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { kindText } from '../../i18n/kind';
import { clamp, onDraw, rubber, Spring, SPRINGS, useDrag, wake } from '../../motion';
import { pinPath } from '../../kit/okno/shape';
import { router } from '../../shell/app';
import { paint } from '../../theme';
import { copy } from './copy';
import type { City, Room } from './data';
import { Acts } from './going';
import { Halo } from './Halo';
import { openEvent } from './known';
import { eventWhen, isOn, openVenue } from './rows';
import type { Slide } from './slides';
import { openMap, Under } from './Under';
import { shelfOf, type Shelf } from './shelf';
import { words } from './words';

/** Between two frames, px. */
const APART = 20;
/** Of a neighbour this much looks in at the edge at least: enough to be a frame, not a stray line. */
const PEEP = 18;
/** Neighbours are a little smaller: they are further away. */
const FAR = 0.1;
/** A third of the way is enough: a thumb does not go further than that. */
const ENOUGH = 0.34;
/** Under the tip there is still some town before the next floor begins. */
const GROUND = 30;
/** A ring lies outside of the photograph: so much more air under the words. */
const RING = 6;

interface Geo {
  /** Letters of the name at the most, and the room for it. */
  max: number;
  name: number;
  text: number;
  pin: { w: number; h: number; y: number };
  map: { y: number; h: number; tip: number };
  height: number;
  gap: number;
}
/** Everything has its place before anything is drawn. The photograph gets whatever the words leave, up to half of the screen. */
function layOut({ width, height, top, low, zoom }: Room, shelf: Shelf | null): Geo {
  const free = low - top;
  const tall = height > 740;
  const more = 1 + (zoom - 1) * 0.8;
  const name = (tall ? 98 : 70) * Math.min(more, 1.15);
  const text = name + (tall ? 62 : 54) * more;
  const y = text + (tall ? 12 : 8) + (shelf ? RING : 0);
  const peek = shelf?.peek ?? (tall ? 28 : 22);
  const ground = shelf?.ground ?? GROUND;
  const h = clamp(Math.min(height * 0.5, free - y - ground - peek, width * 0.8 * 1.4), 150, 460);
  const w = Math.min(width * 0.8, h / PIN);
  const end = Math.max(y + h + ground, free - peek);
  const from = y + h * 0.1;
  return { max: tall ? 100 : 74, name, text, pin: { w, h, y }, map: { y: from, h: end - from + 40, tip: y + h - from + 3 }, height: end, gap: Math.min(w + APART, (width + w * (1 - FAR)) / 2 - PEEP) };
}

export interface TopProps {
  city: City;
  slides: readonly Slide[];
  room: Room;
  /** What stands in the middle, kept by the screen: coming back shows the same. */
  start: string | null;
  onSlide(slide: Slide): void;
}

export const Top = memo(function Top({ city, slides, room, start, onSlide }: TopProps) {
  const t = useT(words);
  const f = useFormat();
  const shelf = useMemo(() => shelfOf(city, room), [city.listed, city.session, room]);
  const geo = useMemo(() => layOut(room, shelf), [room, shelf]);
  const first = Math.max(0, slides.findIndex(({ id }) => id === start));
  const [pos] = useState(() => new Spring(first, SPRINGS.swipe));
  const [at, setAt] = useState(first);
  const names = useRef(new Map<number, HTMLElement>());
  const frames = useRef(new Map<number, HTMLElement>());
  const sky = useRef<(HTMLElement | null)[]>([null, null, null, null]);
  const stage = useRef<HTMLDivElement>(null);
  const now = clamp(at, 0, slides.length - 1);
  const slide = slides[now]!;

  // Another order of the list: the same one stays in the middle when it is still there. Until a finger has moved it, the first one does.
  const kept = useRef(slide.id);
  const touched = useRef(start !== null);
  const list = useRef(slides);
  useLayoutEffect(() => {
    if (list.current === slides) return;
    list.current = slides;
    const there = touched.current ? slides.findIndex(({ id }) => id === kept.current) : 0;
    const next = there < 0 ? 0 : there;
    pos.set(next);
    setAt(next);
  }, [slides, pos]);
  useEffect(() => {
    kept.current = slide.id;
    onSlide(slide);
  }, [slide, onSlide]);

  const draw = useCallback(() => {
    const p = pos.p;
    // Layers are kept only while something moves.
    stage.current?.parentElement?.toggleAttribute('data-moving', p !== Math.round(p));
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
    const low = clamp(Math.floor(p), 0, slides.length - 1);
    const [under, over, below, above] = sky.current;
    const dye = (el: HTMLElement | null | undefined, one: Slide | undefined) => {
      if (el && one && el.dataset.of !== one.id) {
        el.dataset.of = one.id;
        paint(el, one.hue);
      }
    };
    dye(under, slides[low]);
    dye(below, slides[low]);
    dye(over, slides[low + 1] ?? slides[low]);
    dye(above, slides[low + 1] ?? slides[low]);
    const part = clamp(p - low, 0, 1).toFixed(3);
    if (over) over.style.opacity = part;
    if (above) above.style.opacity = part;
    const near = clamp(Math.round(p), 0, slides.length - 1);
    setAt((was) => (was === near ? was : near));
  }, [geo, pos, room.width, slides]);
  useLayoutEffect(draw);
  useEffect(() => onDraw(draw), [draw]);

  const go = useCallback((next: number, velocity?: number) => {
    const goal = clamp(next, 0, list.current.length - 1);
    if (goal !== Math.round(pos.t)) feel('zatrzask');
    pos.tune(SPRINGS.swipe).to(goal, velocity);
  }, [pos]);
  const from = useRef(0);
  const [touch] = useState(() => new PullFeel());
  const drag = useDrag({
    axis: 'x', slop: 7,
    onStart: () => {
      touched.current = true;
      touch.begin();
      pos.stop();
      from.current = pos.p;
    },
    onMove: ({ dx }) => {
      const last = slides.length - 1;
      const p = from.current - dx / geo.gap;
      touch.move(p - Math.round(from.current), ENOUGH, p < -0.12 || p > last + 0.12);
      pos.set(p < 0 ? -rubber(-p * geo.gap, geo.gap) / geo.gap : p > last ? last + rubber((p - last) * geo.gap, geo.gap) / geo.gap : p);
    },
    onEnd: ({ vx }) => {
      const was = Math.round(from.current);
      const goal = Math.abs(vx) > 250 ? was - Math.sign(vx) : Math.abs(pos.p - was) > ENOUGH ? was + Math.sign(pos.p - was) : was;
      go(clamp(goal, was - 1, was + 1), -vx / geo.gap);
    },
  });

  const enter = (one: Slide, el: Element | null) => (event: React.MouseEvent) => {
    feel('rosnie');
    (one.venue ? openVenue(one.venue) : openEvent(one.event))(pressOf(event, el ?? event.currentTarget, one.id));
  };
  useEffect(() => wake(), []);

  const source = pictureOf(slide)?.source;
  const span = (reach: number) => slides.map((one, i) => ({ one, i })).filter(({ i }) => Math.abs(i - now) <= reach);
  const lift = shelf?.rise ?? 0;
  return (
    <section className="od-top" style={{ height: geo.height, '--lift': `${lift}px` } as React.CSSProperties} aria-roledescription="carousel" aria-label={t('windows')}>
      <div className="od-sky" aria-hidden="true"><i ref={(el) => void (sky.current[0] = el)} /><i ref={(el) => void (sky.current[1] = el)} /></div>
      <Under city={city} room={room} at={pos} y={geo.map.y} height={geo.map.h} tip={geo.map.tip} slides={slides} chosen={slide} lift={lift} />
      {/* The colour of the place comes over the upper edge of the map, so that nobody sees where it begins. */}
      <div className="od-cap" aria-hidden="true" style={{ top: geo.map.y - 2, height: geo.pin.h * 0.55 }}><i ref={(el) => void (sky.current[2] = el)} /><i ref={(el) => void (sky.current[3] = el)} /></div>
      <div ref={stage} className="od-stage" {...drag} style={{ ...drag.style, height: geo.pin.y + geo.pin.h + 24 }} onClick={(event) => event.target === event.currentTarget && openMap(slide)}>
        {span(1).map(({ one, i }) => (
          <div key={one.id} ref={(el) => void (el ? names.current.set(i, el) : names.current.delete(i))} className="od-name" style={{ height: geo.text }} aria-hidden={i !== now || undefined}>
            <Named slide={one} now={city.now} geo={geo} room={room} here={i === now} />
          </div>
        ))}
        <i className="od-spot" style={{ top: geo.pin.y + geo.pin.h - 2 }} aria-hidden="true" />
        <div className="od-frames" style={{ top: geo.pin.y, height: geo.pin.h }}>
          {span(2).map(({ one, i }) => (
            <div key={one.id} ref={(el) => void (el ? frames.current.set(i, el) : frames.current.delete(i))} className="od-frame" style={{ width: geo.pin.w, height: geo.pin.h, marginLeft: -geo.pin.w / 2 }}>
              <button type="button" data-morph={one.id} data-pin="" tabIndex={i === now ? 0 : -1} aria-hidden={i !== now || undefined} aria-label={i === now ? t('enterNamed', { name: nameOf(one) }) : nameOf(one)}
                onClick={(event) => (i === now ? enter(one, event.currentTarget.querySelector('.okno'))(event) : go(i))}>
                <span className="od-win" {...(one.venue && { 'data-share': 'photo' })}><Okno photo={pictureOf(one)} kind={(one.venue ?? one.event.venue)?.kind ?? 'other'} hue={one.hue} size={geo.pin.w} tall={geo.pin.h / geo.pin.w} /></span>
                <i className="od-hit" style={{ clipPath: `path('${pinPath(geo.pin.w, geo.pin.h)}')` }} />
              </button>
              {/* The photograph goes into the place, the shoulder of its ring into the story: out of the same photograph. */}
              {one.venue ? <Halo venue={one.venue} size={geo.pin.w} tall={geo.pin.h / geo.pin.w} ground={one.venue} spot="top" go={i === now ? () => frames.current.get(i)?.querySelector('.okno') ?? null : undefined} /> : null}
            </div>
          ))}
        </div>
      </div>
      {source ? <small className="od-source">{f.pick(source.label)}</small> : null}
      <div key={slide.event ? slide.id : 'map'} className="od-acts">
        {slide.event ? <Acts event={slide.event} />
          : <button type="button" className="od-act" data-press="" aria-label={t('mapOpen')} onClick={() => openMap(slide)}><Icon name="map" size={19} weight={2.4} /><small>{t('mapWord')}</small></button>}
      </div>
      <div className="od-hidden" role="status">{nameOf(slide)}</div>
      {/* The same way for a keyboard and a screen reader. */}
      <button type="button" className="od-hidden" onClick={() => go(now - 1)} disabled={now === 0}>{t('back')}</button>
      <button type="button" className="od-hidden" onClick={() => go(now + 1)} disabled={now === slides.length - 1}>{t('next')}</button>
    </section>
  );

  function nameOf(one: Slide): string {
    return one.venue ? one.venue.name : f.pick(one.event.title);
  }
});

const pictureOf = ({ venue, event }: Slide) => (venue ? venue.cover : (event.cover ?? event.venue?.cover ?? null));

/** The name gets what its own sentence leaves: with two lines under it the letters are lower, never cut by the edge. */
function Named({ slide: { venue, event }, now, geo, room, here }: { slide: Slide; now: number; geo: Geo; room: Room; here: boolean }) {
  const who = useRef<HTMLDivElement>(null);
  const [under, setUnder] = useState(0);
  const locale = useLocale();
  const f = useFormat();
  useLayoutEffect(() => setUnder(who.current?.offsetHeight ?? 0), [venue, event, room, locale]);
  const height = Math.min(geo.name, geo.text - under - 6);
  return (
    <>
      <div {...(venue && { 'data-share': 'name', 'data-share-of': `venue-${venue.id}` })}><Nazwa as="h2" max={geo.max} lines={venue ? 2 : 3} width={room.width - 40} height={height}>{venue ? venue.name : f.pick(event.title)}</Nazwa></div>
      {venue ? <Who at={who} venue={venue} size={room.height > 740 ? 48 : 42} /> : <When at={who} event={event} now={now} here={here} />}
    </>
  );
}

/** When it begins, how long that is from now, and where. Beside it the way to everything else that goes on. */
function When({ event, now, at, here }: { event: EventCard; now: number; at: Ref<HTMLDivElement>; here: boolean }) {
  const t = useT(words);
  const c = useT(copy);
  const f = useFormat();
  const { day, time } = eventWhen(f, event, now, { now: c('nowOn'), till: (till) => c('till', { time: till }) });
  const soon = !isOn(event, now) && f.daysAway(event.startsAt, { now }) === 0 ? f.relative(event.startsAt, { now }) : null;
  return (
    <div ref={at} className="od-who">
      <span><b>{day}, {time}</b><small><span>{[soon, event.venue?.name ?? event.place.name].filter(Boolean).join(', ')}</span></small></span>
      <button type="button" className="od-cal" data-press="" tabIndex={here ? undefined : -1} onClick={() => { feel('rosnie'); router.push('guest.events'); }}><Icon name="calendar" size={18} weight={2.4} />{t('calendar')}</button>
    </div>
  );
}

/** The sign, one warm sentence the place says about itself, and what it is. A shut door and a paid place are always said. */
function Who({ venue, size, at }: { venue: VenueCard; size: number; at: Ref<HTMLDivElement> }) {
  const t = useT(words);
  const f = useFormat();
  const locale = useLocale();
  const w = glossary[locale];
  const warm = tie(f.pick(venue.tagline).trim());
  const kind = kindText(venue, locale);
  return (
    <div ref={at} className="od-who">
      <span className="od-logo" data-share="logo" data-share-of={`venue-${venue.id}`}><ZnakLokalu venue={venue} size={size} /></span>
      <span>
        <b>{warm || kind}</b>
        <small>{[warm ? kind : null, venue.open.open || venue.open.why === 'no_hours' ? null : venue.open.why === 'holiday' ? f.open(venue.open) : t('shut')].filter(Boolean).join(', ')}{venue.sponsored ? <i className="od-mark">{w.legal.ad}</i> : null}{venue.sample ? <i className="od-mark" data-look="mine">{t('example')}</i> : null}</small>
      </span>
    </div>
  );
}
