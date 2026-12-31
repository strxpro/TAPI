/**
 * „Teraz w mieście”: four unequal fields around a pin with the hour. A finger on a field gives it more room and takes it from the
 * others. The pin pulled sideways moves the hour, and all four say what will be then; a tap brings the present back.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type KeyboardEvent, type PointerEvent } from 'react';
import { useQuery } from '../../api';
import type { VenueCard } from '../../api/contract';
import { feel, Icon, Photo, Pietro, PIN, PinShape, say, Wycinek, type Press } from '../../kit';
import { cutOf } from '../../kit/okno/picture';
import { THINGS } from '../../kit/samples';
import { calm, clamp, onDraw, Spring, SPRINGS, wake } from '../../motion';
import { useFormat, useT } from '../../i18n/core';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import type { Room, City } from './data';
import { openEvent } from './known';
import { countOpen, edgesAt, isoOf, nextAt, rewardAt } from './moment';
import { isOn, openVenue } from './rows';
import { newestPhoto, useRings } from './told';
import { words } from './words';

/** The three lines between the fields at rest: the upper row, the lower one, and the line between them (parts of the whole). */
const REST = { t: 0.615, l: 0.4, y: 0.52 };
/** Where the lines go when a finger lies on a field. */
const GIVE = [[0.76, 0.52, 0.66], [0.3, 0.36, 0.64], [0.5, 0.62, 0.36], [0.56, 0.24, 0.34]] as const;
const GAP = 7;
const PIN_W = 108;
const HOLE_W = PIN_W + 2 * GAP;
const R = 24;
const HALF_HOUR = 1_800_000;
/** px of a finger for half an hour. */
const STEP = 19;
/** This many hours ahead somebody may look. */
const AHEAD = 12;
const TAP = 12;

const roundPath = (x: number, y: number, w: number, h: number) =>
  `path('M${(x + R).toFixed(1)} ${y.toFixed(1)}h${(w - 2 * R).toFixed(1)}a${R} ${R} 0 0 1 ${R} ${R}v${(h - 2 * R).toFixed(1)}a${R} ${R} 0 0 1 ${-R} ${R}h${(2 * R - w).toFixed(1)}a${R} ${R} 0 0 1 ${-R} ${-R}v${(2 * R - h).toFixed(1)}a${R} ${R} 0 0 1 ${R} ${-R}Z')`;

export const Now = memo(function Now({ city, room, hue }: { city: City; room: Room; hue: number }) {
  const t = useT(words);
  const f = useFormat();
  const { venues, events, now, town } = city;
  const [step, setStep] = useState(0);
  // Whole half hours of the clock: 17:22 is followed by 17:30.
  const at = step ? Math.floor(now / HALF_HOUR) * HALF_HOUR + step * HALF_HOUR : now;
  const offers = useQuery('coupons.list', { town: town.id, limit: 50 }, { keepPrevious: true });
  const rings = useRings(city);

  const open = useMemo(() => countOpen(venues, at, now), [venues, at, now]);
  const byId = useMemo(() => new Map(venues.map((venue) => [venue.id, venue])), [venues]);
  const rewards = useMemo(() => (offers.data?.items ?? []).filter((offer) => rewardAt(offer, byId, at, now, town.timezone)), [offers.data, byId, at, now, town.timezone]);
  const event = useMemo(() => nextAt(events, at), [events, at]);
  // A shop with wine is counted and stands on the map. It never stands here as a picture.
  const plain = useMemo(() => venues.filter(({ alcohol }) => !alcohol), [venues]);
  const edges = useMemo(() => edgesAt(plain, at, now), [plain, at, now]);
  const longest = !offers.data?.items.length ? edges.last : null;
  const first = !events.length ? edges.next : null;
  // Four fields, four places: the two below name theirs, the photographs above show others while there are any.
  const named = [longest, first].map((edge) => edge?.venue.id);
  const others = plain.filter(({ id }) => !named.includes(id)).flatMap(({ cover }) => cover ?? []);
  const covers = [...others, ...plain.flatMap(({ cover }) => cover ?? [])];
  const wall = others.find((cover) => !cutOf(cover)) ?? covers[0] ?? null;
  const story = rings.length ? newestPhoto(rings[0]!) : null;
  const eventWord = !event ? t('nothingNext')
    : isOn(event, at) ? (event.endsAt ? t('goesTill', { time: Date.parse(event.endsAt) - at > 86_400_000 ? f.date(event.endsAt, 'short') : f.time(event.endsAt) }) : t('goesOn'))
    : `${capital(f.day(event.startsAt, { now }))} ${f.time(event.startsAt)}`;
  const eventCut = cutOf(event?.cover ?? null);

  const width = room.width - 40;
  const height = clamp((room.low - room.top - 118) / 1, 320, 520);
  const box = useRef<HTMLDivElement>(null);
  const fields = useRef<(HTMLButtonElement | null)[]>([]);
  const knob = useRef<HTMLButtonElement>(null);
  const [lines] = useState(() => ({ t: new Spring(REST.t, SPRINGS.gum), l: new Spring(REST.l, SPRINGS.gum), y: new Spring(REST.y, SPRINGS.gum) }));
  const last = useRef('');

  const draw = useCallback(() => {
    const [a, b, c] = [lines.t.p, lines.l.p, lines.y.p];
    const key = `${a.toFixed(4)},${b.toFixed(4)},${c.toFixed(4)},${width},${height}`;
    if (key === last.current) return;
    last.current = key;
    const [xt, xl, y, g] = [a * width, b * width, c * height, GAP / 2];
    const boxes = [[0, 0, xt - g, y - g], [xt + g, 0, width - xt - g, y - g], [0, y + g, xl - g, height - y - g], [xl + g, y + g, width - xl - g, height - y - g]] as const;
    fields.current.forEach((el, i) => {
      if (!el) return;
      const [x, top, w, h] = boxes[i]!;
      el.style.clipPath = roundPath(x, top, Math.max(2 * R, w), Math.max(2 * R, h));
      const low = i > 1;
      const right = i % 2 === 1;
      for (const part of el.children as HTMLCollectionOf<HTMLElement>) {
        const { offsetWidth: pw, offsetHeight: ph } = part;
        const of = part.dataset.part;
        if (of === 'word') part.style.transform = `translate(${(x + (right ? w - 14 - pw : 14)).toFixed(1)}px,${(low ? top + h - 12 - ph : top + 12).toFixed(1)}px)`;
        else if (of === 'photo') part.style.transform = `translate(${(x + w / 2 - pw / 2).toFixed(1)}px,${(top + h / 2 - ph / 2).toFixed(1)}px) scale(${Math.max((w + 24) / pw, (h + 24) / ph).toFixed(3)})`;
        else if (pw) part.style.transform = `translate(${(x + w / 2 - pw / 2).toFixed(1)}px,${(top + h * 0.42 - ph / 2).toFixed(1)}px) rotate(${(-8 + (w / width - 0.4) * 40).toFixed(1)}deg) scale(${(0.8 + 0.5 * clamp((w / width - 0.2) / 0.5, 0, 1)).toFixed(3)})`;
      }
    });
    const mid = clamp((xt + xl) / 2, HOLE_W / 2 + 6, width - HOLE_W / 2 - 6);
    if (knob.current) knob.current.style.transform = `translate(${(mid - HOLE_W / 2).toFixed(2)}px,${(y - (HOLE_W * PIN) / 2).toFixed(2)}px)`;
  }, [lines, width, height]);
  useLayoutEffect(() => {
    last.current = '';
    draw();
  });
  useEffect(() => onDraw(draw), [draw]);
  const rest = useCallback(() => {
    for (const key of ['t', 'l', 'y'] as const) lines[key].tune(calm() ? SPRINGS.page : SPRINGS.gum).to(REST[key]);
    wake();
  }, [lines]);

  /* A finger on a field. */
  const held = useRef({ i: -1, x: 0, y: 0, timer: 0 });
  const letGo = () => {
    clearTimeout(held.current.timer);
    held.current.i = -1;
    rest();
  };
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('.od-hour')) return;
    const i = fields.current.findIndex((el) => el?.contains(event.target as Node));
    held.current = {
      i, x: event.clientX, y: event.clientY,
      timer: window.setTimeout(() => {
        if (held.current.i < 0 || calm()) return;
        feel('ugiecie');
        const [a, b, c] = GIVE[held.current.i as 0];
        lines.t.tune(SPRINGS.gum).to(a);
        lines.l.tune(SPRINGS.gum).to(b);
        lines.y.tune(SPRINGS.gum).to(c);
        wake();
      }, 90),
    };
  };
  const moved = (event: { clientX: number; clientY: number }) => Math.hypot(event.clientX - held.current.x, event.clientY - held.current.y) > TAP;

  /* The hour. */
  const turn = useCallback((next: number) => setStep((was) => {
    const now = clamp(Math.round(next), 0, AHEAD * 2);
    if (now !== was) feel(now ? 'przeskok' : 'zatrzask');
    return now;
  }), []);
  const pull = useRef<{ x: number; y: number; from: number; far: boolean } | null>(null);
  const soft = (value: number) => clamp(value, 0.26, 0.74) + (value - clamp(value, 0.26, 0.74)) * 0.25;
  const knobLost = () => {
    pull.current = null;
    rest();
  };
  const knobMove = (event: PointerEvent) => {
    const on = pull.current;
    if (!on) return;
    const [dx, dy] = [event.clientX - on.x, event.clientY - on.y];
    if (!on.far) {
      if (Math.hypot(dx, dy) < 8) return;
      // Up or down is a scroll of the page: the pin lets go and says nothing.
      if (Math.abs(dy) > Math.abs(dx)) return knobLost();
      on.far = true;
      feel('dotyk');
    }
    turn(on.from + (dx - Math.sign(dx) * 8) / STEP);
    if (calm()) return;
    lines.t.set(soft(REST.t + (dx / width) * 0.62));
    lines.l.set(soft(REST.l + (dx / width) * 0.62));
    lines.y.set(soft(REST.y + (dy / height) * 0.3));
    wake();
  };
  const knobUp = () => {
    if (!pull.current) return;
    const { far } = pull.current;
    pull.current = null;
    if (far) feel('zatrzask');
    else if (step) turn(0);
    else {
      say(t('dialHint'));
      feel('dotyk');
    }
    rest();
  };
  const keys = (event: KeyboardEvent) => {
    const by = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : event.key === 'Home' ? -99 : 0;
    if (!by) return;
    event.preventDefault();
    turn(step + by);
  };

  const press = (el: Element, id?: string): Press => {
    const all = box.current!.getBoundingClientRect();
    const i = fields.current.indexOf(el as HTMLButtonElement);
    const [xt, xl, y] = [REST.t * width, REST.l * width, REST.y * height];
    const [x, top, w, h] = ([[0, 0, xt, y], [xt, 0, width - xt, y], [0, y, xl, height - y], [xl, y, width - xl, height - y]] as const)[i as 0];
    const rect = new DOMRect(all.left + x, all.top + top, w, h);
    return { rect, point: { x: rect.x + w / 2, y: rect.y + h / 2 }, ...(id && { morph: { id, rect } }) };
  };
  const field = (i: number, label: string, go: (el: Element) => void) => ({
    ref: (el: HTMLButtonElement | null) => void (fields.current[i] = el),
    type: 'button' as const, className: 'od-field', 'data-i': i, 'aria-label': label,
    onClick: (event: { currentTarget: Element; clientX: number; clientY: number; detail: number }) => {
      if (event.detail && moved(event)) return;
      feel('wybor');
      go(event.currentTarget);
    },
  });
  const time = f.time(isoOf(at));
  const many = `${open.sure}${open.more ? '+' : ''}`;
  const openText = `${many} ${t('openLabel', { count: open.sure })}`;
  return (
    <Pietro hue={hue} title={step ? t('nowAt', { time }) : t('now')} full={false} id="now">
      <div ref={box} className="od-now" style={{ height }} onPointerDown={down} onPointerUp={letGo} onPointerCancel={letGo} onPointerLeave={() => held.current.i >= 0 && letGo()}>
        <button {...field(0, `${openText}, ${time}`, () => router.push('guest.places', { at: isoOf(at) }))}>
          <span data-part="photo" style={{ width: width * 0.8, height: height * 0.62 }}><Photo photo={wall} /></span>
          <span data-part="word" className="od-word"><b className="od-big">{many}</b><em>{t('openLabel', { count: open.sure })}</em></span>
        </button>
        <button {...field(1, rings.length ? `${t('stories')}: ${rings.length}` : t('mapOpen'), (el) => (rings.length ? router.push('guest.stories', { venueId: rings[0]!.venue.id }, press(el, `story-${rings[0]!.venue.id}`)) : router.select('guest.map')))}>
          <span data-part="photo" style={{ width: width * 0.5, height: height * 0.62 }}><Photo photo={story ?? covers.find((cover) => cover !== wall) ?? null} /></span>
          <span data-part="word" className="od-word" data-end=""><em>{rings.length ? t('stories') : t('mapWord')}</em></span>
        </button>
        {longest ? <Edge {...field(2, `${longest.venue.name}: ${t('openTill', { time: f.time(longest.at) })}`, (el) => openVenue(longest.venue)(press(el, `venue-${longest.venue.id}`)))} venue={longest.venue} size={120} room={{ width: width * 0.8, height: height * 0.6 }}>{t('openTill', { time: f.time(longest.at) })}</Edge>
        : <button {...field(2, rewards.length ? t('rewards', { count: rewards.length }) : t('noRewards'), () => router.push('guest.coupons'))}>
          <span data-part="thing"><Wycinek cut={cutOf(rewards.find((offer) => cutOf(offer.photo))?.photo ?? null) ?? THINGS.kawa} size={112} /></span>
          <span data-part="word" className="od-word"><em>{rewards.length ? t('rewards', { count: rewards.length }) : t('noRewards')}</em></span>
        </button>}
        {first ? <Edge {...field(3, `${first.venue.name}: ${t(first.opens ? 'opensFrom' : 'openTill', { time: f.time(first.at) })}`, (el) => openVenue(first.venue)(press(el, `venue-${first.venue.id}`)))} venue={first.venue} size={150} room={{ width: width * 0.8, height: height * 0.6 }} end>{t(first.opens ? 'opensFrom' : 'openTill', { time: f.time(first.at) })}</Edge>
        : <button {...field(3, event ? `${eventWord}, ${f.pick(event.title)}` : t('whole'), (el) => (event ? openEvent(event)(press(el, `event-${event.id}`)) : router.push('guest.events')))}>
          {event && !eventCut ? <span data-part="photo" style={{ width: width * 0.8, height: height * 0.6 }}><Photo photo={event.cover ?? event.venue?.cover ?? null} /></span> : <span data-part="thing"><Wycinek cut={eventCut ?? THINGS.latarnia} size={140} /></span>}
          <span data-part="word" className="od-word" data-end=""><em>{eventWord}</em>{event ? <small>{f.pick(event.title)}</small> : null}</span>
        </button>}
        <button ref={knob} type="button" className="od-hour" role="slider" aria-label={t('dial')} aria-valuemin={0} aria-valuemax={AHEAD * 2} aria-valuenow={step} aria-valuetext={time} data-moved={step ? '' : undefined} style={{ width: HOLE_W, height: HOLE_W * PIN }}
          onKeyDown={keys}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            pull.current = { x: event.clientX, y: event.clientY, from: step, far: false };
          }}
          onPointerMove={knobMove} onPointerUp={knobUp} onPointerCancel={knobLost}
        >
          <PinShape size={HOLE_W} className="od-hole" /><PinShape size={PIN_W} className="od-face" />
          <Icon name="back" size={13} weight={3} /><Icon name="next" size={13} weight={3} />
          <b>{time}</b><small>{step ? t('toNowShort') : t('nowShort')}</small>
        </button>
      </div>
    </Pietro>
  );
});
/** A field that says until when a place is open. It wears the colour of the place. */
function Edge({ venue, size, room, end, children, ref, ...rest }: ComponentProps<'button'> & { venue: VenueCard; size: number; room: { width: number; height: number }; end?: boolean; children: string }) {
  const cut = cutOf(venue.cover);
  return (
    <button ref={ref} {...rest} {...barwa(venue)}>
      {!cut && venue.cover ? <span data-part="photo" style={room}><Photo photo={venue.cover} /></span> : <span data-part="thing"><Wycinek cut={cut ?? THINGS.latarnia} size={size} /></span>}
      <span data-part="word" className="od-word" data-end={end ? '' : undefined}><em>{children}</em><small>{venue.name}</small></span>
    </button>
  );
}
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
