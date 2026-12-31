/**
 * „Na co masz ochotę?”: the things lie loose on the floor of the town. A finger pushes them, takes one and throws it, they knock
 * into each other; a tap opens the list of that kind. Our pin lies among them: tapped, it whirls the table and becomes a place.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as Finger } from 'react';
import type { Photo as Picture, VenueCard } from '../../api/contract';
import { feel, Icon, Okno, Pietro, PIN, PinShape, pressOf, widthOf, Wycinek, ZnakLokalu, type Cut } from '../../kit';
import { TOWN } from '../../config/business';
import { cutOf } from '../../kit/okno/picture';
import { swallowClick } from '../../kit/swallow';
import { calm, clamp, onDraw, onTick, Spring, SPRINGS, Speed, wake } from '../../motion';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { kindText } from '../../i18n/kind';
import { router } from '../../shell/app';
import { MARK } from '../../shell/word';
import { barwa } from '../../theme';
import { NO_FILTERS, want } from '../szukaj/store';
import type { City, Room } from './data';
import { copy } from './copy';
import { useDraw } from './draw';
import { groupsIn } from './groups';
import { openVenue } from './rows';
import { lay, play, type Puck } from './stol';
import { words } from './words';
import './stol.css';

/** Things lie a little askew, each its own way. */
const LEAN = [-9, 7, -4, 10, -7, 5, -11, 6, -5];
/** The finger as a thing that pushes the others, px. */
const FINGER = 24;
/** A finger that rests so long has taken the thing, wherever it goes next. */
const TAKES_MS = 150;
const SLOP = 7;
/** A meeting harder than this is heard, px/s. */
const KNOCK = 150;
const WIN = 168;
const SUN = 91;

interface Thing {
  id: string;
  word: string;
  note: string;
  label: string;
  dim: boolean;
  hue: number;
  cut: Cut | null;
  photo: Picture | null;
  kind: VenueCard['kind'];
  /** The box of the picture and of the word under or beside it, px. */
  w: number;
  h: number;
  px: number;
  beside: boolean;
  /** Where a word that stands beside begins. */
  at: number | null;
  lean: number;
  rx: number;
  ry: number;
  go(): void;
}

export const Table = memo(function Table({ city, room, hue }: { city: City; room: Room; hue: number }) {
  const t = useT(words);
  const c = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const { width, zoom } = room;
  const { drawn, roll, away } = useDraw(city.venues, city.at ?? undefined, city.active);

  const things = useMemo<Thing[]>(() => {
    // The table invites, and nobody is invited for wine: such a shop alone puts nothing on it. It is on the list of all places and on the map.
    const plain = city.venues.filter(({ alcohol }) => !alcohol);
    const groups = groupsIn(plain).map((group) => ({ group, here: city.venues.filter(({ kind }) => group.kinds.includes(kind)) }));
    const most = Math.max(1, ...groups.map(({ here }) => here.length));
    const fit = clamp(width / 390, 0.82, 1.12) * (groups.length > 6 ? 0.88 : 1);
    return groups.map(({ group, here }, i): Thing => {
      const open = here.filter((venue) => venue.open.open).length;
      // The church in Kraków stands in Kraków. Elsewhere culture is what the place there shows.
      const theirs = group.id === 'art' && city.town.id !== TOWN.first ? here.flatMap(({ cover }) => cover ?? []) : [];
      const cut = theirs.map(cutOf).find(Boolean) ?? (theirs.length ? null : group.thing);
      const photo = cut ? null : (theirs[0] ?? null);
      const unsure = here.some((venue) => !venue.open.open && (venue.open.why === 'no_hours' || venue.open.why === 'holiday'));
      const note = open ? t('open', { count: open }) : unsure ? t('places', { count: here.length }) : t('shut');
      // The more places, the bigger the thing.
      const size = (106 + 58 * Math.sqrt(here.length / most)) * fit;
      const ratio = cut ? cut.width / cut.height : 1 / PIN;
      const [w, h] = ratio >= 1 ? [size, size / ratio] : [size * ratio, size];
      const word = t(group.id);
      const px = (23 + 9 * Math.sqrt(here.length / most)) * fit * (1 + (zoom - 1) * 0.7);
      const say = Math.max(widthOf(word) * px, widthOf(note) * 13.5 * zoom * 0.9) + 4;
      const tall = px + 18 * zoom;
      const beside = ratio < 0.62 && w + say + 6 < width * 0.52;
      const lean = LEAN[i % LEAN.length]!;
      const turned = (Math.abs(lean) * Math.PI) / 180;
      const [tw, th] = [w * Math.cos(turned) + h * Math.sin(turned) * 0.7, h * Math.cos(turned) + w * Math.sin(turned) * 0.5];
      return {
        id: group.id, word, note, dim: !open && !unsure, hue: group.hue, cut, photo, kind: group.kinds[0]!, w, h, px, beside, lean,
        label: [word, note, open ? t('places', { count: here.length }) : null].filter(Boolean).join(', '),
        rx: (beside ? tw + say + 8 : Math.max(tw, say)) / 2, at: beside ? tw + 4 : null, ry: (beside ? Math.max(th, tall) : th + tall) / 2 + 6,
        go: () => {
          want({ ...NO_FILTERS, q: '', kinds: group.kinds });
          router.push('guest.places');
        },
      };
    });
  }, [city.venues, city.town.id, t, width, zoom]);

  /** Our own pin is the last thing on the table. */
  const pin = 62 * clamp(width / 390, 0.9, 1.1);
  const ask = t('drawWord');
  const pinPx = 21 * (1 + (zoom - 1) * 0.7);
  const shape = things.map(({ rx, ry }) => `${rx.toFixed(0)}x${ry.toFixed(0)}`).join() + `|${width}|${pinPx.toFixed(1)}`;
  const table = useMemo(() => {
    const own = { rx: Math.max(pin, widthOf(ask) * pinPx) / 2 + 4, ry: (pin * PIN + pinPx * 1.25) / 2 + 4 };
    // It lies among the first of them, not at the end.
    const third = Math.min(3, things.length);
    const { all, h } = lay([...things.slice(0, third), own, ...things.slice(third)], width);
    all.push(...all.splice(third, 1));
    return { all, h: Math.max(h, WIN * 2.1) };
    // The shape says everything that matters: a new minute must not lay the table again.
  }, [shape]);

  const box = useRef<HTMLDivElement>(null);
  const nodes = useRef<(HTMLButtonElement | null)[]>([]);
  const win = useRef<HTMLDivElement>(null);
  const [springs] = useState(() => ({ lift: Array.from({ length: 12 }, () => new Spring(0, SPRINGS.pop)), low: new Spring(0, SPRINGS.gum), win: new Spring(0, SPRINGS.gum) }));
  const live = useRef({ seen: false, been: false, home: true, spin: false, knock: 0, off: (): void => undefined, touched: false });
  const finger = useRef<Puck | null>(null);
  const table_ = useRef(table);
  table_.current = table;
  const step = useRef(drawn.step);
  step.current = drawn.step;

  const paint = useCallback(() => {
    const { all, h } = table_.current;
    const small = 1 - 0.3 * springs.low.p;
    all.forEach((one, i) => {
      const node = nodes.current[i];
      if (!node) return;
      const lift = springs.lift[i]!.p;
      const own = i === all.length - 1;
      const gone = own ? clamp(1 - springs.win.p * 2.4, 0, 1) : 1;
      const scale = (1 + (lift > 0 ? 0.13 : 0.08) * lift) * (own ? gone : small);
      node.style.transform = `translate3d(${(one.x - one.rx).toFixed(2)}px,${(one.y - one.ry).toFixed(2)}px,0) scale(${scale.toFixed(4)})`;
      node.style.visibility = gone < 0.02 ? 'hidden' : 'visible';
      const thing = node.children[1] as HTMLElement;
      thing.style.transform = `translate3d(0,${(-10 * Math.max(0, lift)).toFixed(2)}px,0) rotate(${(one.a + Number(thing.dataset.lean)).toFixed(2)}deg)`;
      const shade = node.children[0] as HTMLElement;
      shade.style.transform = `translate3d(0,${(9 * Math.max(0, lift)).toFixed(2)}px,0) scale(${(1 - 0.16 * Math.max(0, lift)).toFixed(3)})`;
    });
    if (win.current) {
      const open = springs.win.p;
      win.current.style.transform = `translate3d(${(width / 2 - WIN / 2).toFixed(1)}px,${(h / 2 - WIN * 0.74).toFixed(1)}px,0) scale(${Math.max(0.02, 0.34 + 0.66 * open).toFixed(4)})`;
      win.current.style.opacity = clamp(open * 5, 0, 1).toFixed(3);
    }
  }, [springs, width]);

  /** The table is counted only while it is on the screen and something on it moves. */
  const run = useCallback(() => {
    if (!live.current.seen || live.current.off !== none || calm()) return;
    live.current.off = onTick((dt) => {
      const now = live.current;
      const { all, h } = table_.current;
      const own = all.at(-1)!;
      if (now.spin) {
        const angle = performance.now() / 1000;
        own.x += (width / 2 - own.x) * Math.min(1, dt * 9);
        own.y += (h / 2 - own.y) * Math.min(1, dt * 9);
        own.a = Math.sin(angle * 11) * 22;
        for (const one of all) if (one !== own) {
          one.vx += (-(one.y - h / 2) * 21 - (one.x - width / 2) * 5) * dt;
          one.vy += ((one.x - width / 2) * 21 - (one.y - h / 2) * 5) * dt;
        }
      }
      const extra: Puck[] = finger.current ? [finger.current] : [];
      if (springs.win.p > 0.05) extra.push(middle(width / 2, h / 2, WIN * 0.53 * springs.win.p, WIN * 0.78 * springs.win.p));
      const small = 1 - 0.3 * springs.low.p;
      // Smaller things while a place stands in the middle: the same table has room for all.
      const sizes = all.map(({ rx, ry }) => [rx, ry] as const);
      if (small < 0.999) for (const one of all) if (one !== own) [one.rx, one.ry] = [one.rx * small, one.ry * small];
      if (springs.win.p > 0.05) own.held = true;
      const others = springs.win.p > 0.05 ? all.filter((one) => one !== own) : all;
      const { hit, still } = play(others, { w: width, h }, dt, now.home && !now.spin && springs.win.t < 0.5, extra);
      all.forEach((one, i) => ([one.rx, one.ry] = sizes[i]!));
      if (hit > KNOCK && now.touched && !now.spin && performance.now() - now.knock > 70) {
        now.knock = performance.now();
        feel(hit > 520 ? 'klocek' : 'przeskok');
      }
      if (!still || now.spin || finger.current || !springs.win.still || !springs.low.still) return true;
      if (!now.home) for (const one of all) [one.hx, one.hy] = [one.x, one.y];
      now.home = true;
      now.touched = false;
      now.off = none;
      return false;
    });
  }, [springs, width]);
  const stop = useCallback(() => {
    live.current.off();
    live.current.off = none;
  }, []);

  useLayoutEffect(() => {
    paint();
    const off = onDraw(paint);
    return off;
  }, [paint, table]);
  // The first look: the things slide in from both sides and make room for one another.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new IntersectionObserver(([entry]) => {
      const now = live.current;
      now.seen = Boolean(entry?.isIntersecting);
      if (!now.seen) return stop();
      if (!now.been && !calm()) table_.current.all.forEach((one, i) => Object.assign(one, { x: one.hx + (one.hx > width / 2 ? 1 : -1) * (70 + 26 * i), y: one.hy + (i % 2 ? -34 : 34), a: one.hx > width / 2 ? 34 : -34 }));
      now.been = true;
      run();
    }, { threshold: 0.12 });
    watch.observe(el);
    // The page that scrolls shakes the table a little: things lag behind it and come back.
    const view = el.closest('.k-view');
    let was = view?.scrollTop ?? 0;
    const shaken = () => {
      const by = (view?.scrollTop ?? 0) - was;
      was += by;
      if (!live.current.seen || calm() || step.current !== 'idle' || Math.abs(by) < 2 || table_.current.all.some(({ held }) => held)) return;
      for (const [i, one] of table_.current.all.entries()) {
        one.vy += clamp(by * (1.5 + (i % 3) * 0.7), -240, 240) * (Math.abs(one.vy) > 420 ? 0 : 1);
        one.w += clamp(by, -12, 12) * (i % 2 ? 1.4 : -1.4);
      }
      run();
    };
    view?.addEventListener('scroll', shaken, { passive: true });
    return () => {
      watch.disconnect();
      view?.removeEventListener('scroll', shaken);
      stop();
    };
  }, [run, stop, width]);
  useEffect(() => { if (live.current.been) run(); }, [table, run]);

  /* The draw. */
  useEffect(() => {
    const now = live.current;
    const own = table_.current.all.at(-1)!;
    now.spin = drawn.step === 'spin';
    if (drawn.step === 'spin') now.home = true;
    springs.low.tune(SPRINGS.gum).to(drawn.step === 'landed' ? 1 : 0);
    springs.win.tune(drawn.step === 'landed' ? SPRINGS.gum : SPRINGS.press).to(drawn.step === 'landed' ? 1 : 0);
    springs.lift[table_.current.all.length - 1]!.to(now.spin ? 2.2 : 0);
    if (drawn.step !== 'landed') own.held = false;
    if (calm()) {
      // Nothing travels: the things simply lie where there is room for them.
      const { all, h } = table_.current;
      for (const one of all) Object.assign(one, { x: one.hx, y: one.hy, vx: 0, vy: 0, a: 0, w: 0 });
      if (drawn.step === 'landed') for (let i = 0; i < 160; i++) play(all.filter((one) => one !== own), { w: width, h }, 0.016, false, [middle(width / 2, h / 2, WIN * 0.53, WIN * 0.78)]);
    }
    run();
    wake();
  }, [drawn.step, springs, run, width]);

  /* Fingers. */
  const hand = useRef<{ id: number; i: number; x: number; y: number; dx: number; dy: number; taken: boolean; far: boolean; push: boolean; timer: number; speed: Speed } | null>(null);
  const at = (event: { clientX: number; clientY: number }) => {
    const { left, top } = box.current!.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  };
  const take = () => {
    const own = hand.current;
    if (!own || own.i < 0 || own.taken || calm()) return;
    own.taken = true;
    box.current?.setPointerCapture(own.id);
    const now = live.current;
    now.home = false;
    now.touched = true;
    table_.current.all[own.i]!.held = true;
    springs.lift[own.i]!.tune(SPRINGS.pop).to(1);
    feel('zatrzask');
    run();
  };
  const down = (event: Finger<HTMLDivElement>) => {
    if (event.button || hand.current || step.current === 'spin' || (event.target as Element).closest('.stt-win')) return;
    const node = (event.target as Element).closest('.stt-puck');
    const i = node ? nodes.current.indexOf(node as HTMLButtonElement) : -1;
    const { x, y } = at(event);
    const one = table_.current.all[i];
    const speed = new Speed();
    speed.add(x, y, event.timeStamp);
    hand.current = { id: event.pointerId, i, x, y, dx: one ? one.x - x : 0, dy: one ? one.y - y : 0, taken: false, far: false, push: false, timer: window.setTimeout(take, TAKES_MS), speed };
    if (one) springs.lift[i]!.tune(SPRINGS.press).to(-1);
  };
  const move = (event: Finger) => {
    const own = hand.current;
    if (!own || event.pointerId !== own.id) return;
    const { x, y } = at(event);
    own.speed.add(x, y, event.timeStamp);
    const [mx, my] = [Math.abs(x - own.x), Math.abs(y - own.y)];
    if (!own.far && Math.hypot(mx, my) > SLOP) {
      own.far = true;
      // Up and down is the page, unless the thing is in the hand already.
      if (!own.taken && my > mx) return drop();
      clearTimeout(own.timer);
      if (own.i >= 0) take();
      else if (!calm()) {
        own.push = true;
        live.current.home = false;
        live.current.touched = true;
        box.current?.setPointerCapture(own.id);
        finger.current = { ...middle(x, y, FINGER, FINGER) };
        run();
      }
    }
    const { vx, vy } = own.speed.read(event.timeStamp);
    if (own.push && finger.current) Object.assign(finger.current, { x, y, vx, vy });
    if (!own.taken) return;
    const one = table_.current.all[own.i]!;
    const { h } = table_.current;
    Object.assign(one, { x: clamp(x + own.dx, one.rx * 0.5, width - one.rx * 0.5), y: clamp(y + own.dy, one.ry * 0.5, h - one.ry * 0.5), vx, vy, a: clamp(vx * 0.02, -26, 26) });
    wake();
  };
  const drop = () => {
    const own = hand.current;
    hand.current = null;
    finger.current = null;
    if (!own) return;
    clearTimeout(own.timer);
    if (own.i < 0) return;
    table_.current.all[own.i]!.held = false;
    springs.lift[own.i]!.tune(SPRINGS.pop).to(0);
  };
  const up = (event: Finger) => {
    const own = hand.current;
    if (!own || event.pointerId !== own.id) return;
    drop();
    if (!own.taken) return void (own.push && swallowClick());
    swallowClick();
    if (event.type === 'pointercancel') return;
    // Held and let go where it was: that is a slow tap.
    if (!own.far) return press(own.i);
    const one = table_.current.all[own.i]!;
    const { vx, vy } = own.speed.read(event.timeStamp);
    Object.assign(one, { vx: clamp(vx, -2600, 2600), vy: clamp(vy, -2600, 2600) });
    feel(Math.hypot(vx, vy) > 700 ? 'rozped' : 'klocek');
    run();
  };
  const press = (i: number) => {
    if (step.current === 'spin') return;
    const thing = things[i];
    if (!thing) return void roll();
    feel('wybor');
    springs.lift[i]!.tune(SPRINGS.pop).kick(9);
    thing.go();
  };
  // A thing in the hand keeps the page still. The browser asks before the finger has gone anywhere.
  useEffect(() => {
    const el = box.current;
    const still = (event: TouchEvent) => void ((hand.current?.taken || hand.current?.push) && event.cancelable && event.preventDefault());
    el?.addEventListener('touchmove', still, { passive: false });
    return () => el?.removeEventListener('touchmove', still);
  }, []);

  const name = city.session?.me?.name?.split(' ')[0];
  const all = t('places', { count: city.venues.length }).replace(/\d+/, (n) => (city.hasMore ? `${n}+` : n));
  const venue = drawn.step === 'landed' ? drawn.venue : null;
  return (
    <Pietro hue={hue} title={name ? t('wantNamed', { name }) : t('want')} full={false} id="kinds">
      <div ref={box} className="stt" data-step={drawn.step} style={{ height: table.h }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {things.map((one, i) => (
          <button key={one.id} ref={(el) => void (nodes.current[i] = el)} type="button" className="stt-puck" data-press="" data-dim={one.dim || undefined} data-beside={one.beside || undefined} aria-label={one.label}
            style={{ width: one.rx * 2, height: one.ry * 2 }} onClick={() => press(i)}>
            <i className="stt-shade" style={{ width: one.w * 0.82, left: one.at === null ? one.rx - one.w * 0.41 : (one.at - 4 - one.w * 0.82) / 2, top: one.beside ? one.ry + one.h / 2 - 9 : one.h - 9 }} />
            <span className="stt-thing" data-source="" data-lean={one.lean} style={{ width: one.w, height: one.h, left: one.at === null ? one.rx - one.w / 2 : (one.at - 4 - one.w) / 2, top: one.beside ? one.ry - one.h / 2 : 0 }}>
              {one.cut ? <Wycinek cut={one.cut} size={Math.max(one.w, one.h)} /> : <Okno photo={one.photo} kind={one.kind} size={one.w} hue={one.hue} />}
            </span>
            <span className="stt-word" style={{ '--px': `${one.px.toFixed(1)}px`, ...(one.at !== null && { left: one.at }) } as CSSProperties}><b>{one.word}</b><small>{one.note}</small></span>
          </button>
        ))}
        <button ref={(el) => void (nodes.current[things.length] = el)} type="button" className="stt-puck" data-own="" data-press="" aria-label={c('dunno')} aria-hidden={venue ? true : undefined} tabIndex={venue ? -1 : undefined}
          style={{ width: table.all.at(-1)!.rx * 2, height: table.all.at(-1)!.ry * 2 }} onClick={() => press(things.length)}>
          <i className="stt-shade" style={{ width: pin * 0.6, left: table.all.at(-1)!.rx - pin * 0.3, top: pin * PIN - 6 }} />
          <span className="stt-thing" data-lean={-6} {...barwa(SUN)} style={{ width: pin, height: pin * PIN, left: table.all.at(-1)!.rx - pin / 2, top: 0 }}>
            <PinShape size={pin} className="stt-pin" /><svg className="stt-t" viewBox="-56 -78.2 113.4 157" aria-hidden="true"><path d={MARK.parts.t} /></svg>
          </span>
          <span className="stt-word" style={{ '--px': `${pinPx.toFixed(1)}px` } as CSSProperties}><b>{drawn.step === 'spin' ? c('drawing') : ask}</b></span>
        </button>
        {venue ? (
          <div ref={win} className="stt-win" data-roll="landed" style={{ width: WIN, opacity: 0 }} {...barwa(venue)}>
            <button type="button" className="stt-found" data-press="" data-morph={`venue-${venue.id}`} aria-label={[venue.name, kindText(venue, locale), f.open(venue.open)].join(', ')}
              onClick={(event) => { feel('rosnie'); openVenue(venue)(pressOf(event, event.currentTarget, `venue-${venue.id}`)); }}>
              <Okno photo={venue.cover} kind={venue.kind} size={WIN} />
              <span className="stt-plate"><ZnakLokalu venue={venue} size={34} /><span><b>{venue.name}</b><small>{f.open(venue.open)}</small></span></span>
            </button>
            <p><button type="button" className="stt-again" data-press="" onClick={() => void roll()}><Icon name="refresh" size={18} weight={2.4} />{c('another')}</button><button type="button" className="stt-away" data-press="" aria-label={t('drawAway')} onClick={away}><Icon name="close" size={18} weight={2.6} /></button></p>
          </div>
        ) : null}
        <span className="od-hidden" role="status">{drawn.step === 'spin' ? c('drawing') : ''}</span>
      </div>
      <button type="button" className="od-all" data-press="" onClick={() => { feel('wybor'); want({ ...NO_FILTERS, q: '' }); router.push('guest.places'); }}><b>{t('allPlaces')}</b><span>{all}</span><i><Icon name="next" size={20} weight={2.8} /></i></button>
    </Pietro>
  );
});

const none = (): void => undefined;
/** Something that stands where it is and pushes. */
const middle = (x: number, y: number, rx: number, ry: number): Puck => ({ x, y, vx: 0, vy: 0, a: 0, w: 0, rx, ry, hx: x, hy: y, held: true });
