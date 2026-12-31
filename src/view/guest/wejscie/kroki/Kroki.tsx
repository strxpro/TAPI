/**
 * The first steps on the real screens. Nothing flies over them: the tab the next step is about swells by itself, a hill of its colour
 * with one line on it. A touch goes there, a pull floods the screen with that colour and opens the new screen in it. A step counts when
 * the person has been there, whichever way they came, in any order.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useTown } from '../../../api/towns/useTown';
import { useT } from '../../../i18n/core';
import { feel, Icon, hush, say, windowPath } from '../../../kit';
import { swallowClick } from '../../../kit/swallow';
import { calm, clamp, lerp, onDraw, smooth, Speed, Spring, SPRINGS } from '../../../motion';
import { router, sheets, useNav } from '../../../shell/app';
import { screenOn } from '../../../shell/router';
import { barwa } from '../../../theme';
import { burst } from '../start/burst';
import { Layers } from '../start/Layers';
import { pulled } from '../start/pour';
import { copy } from './copy';
import './kroki.css';

type Id = 'town' | 'map' | 'tap' | 'plan' | 'crew';
interface One { id: Id; hue: number; /** Being there is the step. */ screen?: string; /** The tab that swells: the one that leads there. */ tab: string; /** It opens over the screen, so there is nothing to flood. */ over?: true; go(): void }
const LAYER = '.layer:not([data-away])';
const STEPS: readonly One[] = [
  { id: 'town', hue: 355, tab: 'guest.city', over: true, go: () => void sheets.open('town', {}) },
  { id: 'map', hue: 232, screen: 'guest.map', tab: 'guest.map', go: () => router.select('guest.map') },
  { id: 'tap', hue: 92, screen: 'guest.tap', tab: 'guest.tap', go: () => router.select('guest.tap') },
  { id: 'plan', hue: 293, screen: 'guest.planner', tab: 'guest.city', go: () => router.open({ name: 'guest.planner', params: {} }, { tab: 'guest.city' }) },
  { id: 'crew', hue: 125, screen: 'guest.crew', tab: 'guest.crew', go: () => router.select('guest.crew') },
];
const HUES = STEPS.map(({ hue }) => hue);
/** The line folds back into its tab by itself, so that it never stands in the way. */
const READ = 7000;
const SLOP = 7;
/** From here on letting go means going there. */
const ENOUGH = 0.3;
/** How high the tab swells when it only waits, px. */
const WAITS = 13;
/** On the way: the colour has to be everywhere before the screen changes under it, ms. */
const UNDER = 220;

export interface KrokiProps {
  /** Nothing else is on the glass: no sheet, no welcome, no move between screens. */
  shown: boolean;
  /** Ids of the steps behind, with commas. */
  saved: string;
  onSave(done: string): void;
  onEnd(): void;
}
interface Place { /** The middle of the tab, and the edge of the menu. */ x: number; y: number; w: number; h: number }
/** The tab that is lit stands this much above the menu: the words stay over it, px. */
const LIT = 15;

export default function Kroki({ shown, saved, onSave, onEnd }: KrokiProps) {
  const t = useT(copy);
  const { nav, transition } = useNav();
  const { source } = useTown();
  const box = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState<readonly string[]>(() => saved.split(',').filter(Boolean));
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  /** The person reads the page: nothing of ours on it until they go somewhere else. */
  const [quiet, setQuiet] = useState(false);
  /** The colour that is on its way over the screen. It stays the same while the step under it has already changed. */
  const [flood, setFlood] = useState<number | null>(null);
  const now = STEPS.find(({ id }) => !done.includes(id));

  const tick = useCallback((id: Id) => setDone((all) => (all.includes(id) ? all : [...all, id])), []);
  const known = useRef(done.length);
  useEffect(() => {
    if (done.length === known.current) return;
    known.current = done.length;
    onSave(done.join(','));
    feel('zatrzask');
  }, [done, onSave]);

  /* ─── what counts ─── */
  const asked = useRef(false);
  const asking = nav.sheets.some(({ sheet }) => sheet === 'town');
  useEffect(() => {
    if (asking) asked.current = true;
    else if (asked.current) tick('town');
  }, [asking, tick]);
  // Chosen before the first step: not asked again.
  useEffect(() => { if (source !== 'default' && !asked.current && !asking) tick('town'); }, []);
  const top = screenOn(nav).name;
  useEffect(() => {
    if (transition) return;
    const here = STEPS.find(({ screen }) => screen === top);
    if (here) tick(here.id);
  }, [top, transition, tick]);

  /* ─── where it swells ─── */
  const target = now ?? STEPS[0]!;
  useLayoutEffect(() => {
    if (!shown) return;
    const look = () => {
      const [frame, tab, menu] = [box.current?.parentElement?.getBoundingClientRect(), document.querySelector(`.nav-tab[data-tab="${target.tab}"]`)?.getBoundingClientRect(), document.querySelector('.nav')?.getBoundingClientRect()];
      if (!frame || !tab?.width || !menu) return setPlace(null);
      const next = { x: tab.left + tab.width / 2 - frame.left, y: menu.top - frame.top, w: frame.width, h: frame.height };
      setPlace((old) => (old && old.x === next.x && old.y === next.y && old.w === next.w && old.h === next.h ? old : next));
    };
    look();
    // The screen may still be coming in.
    const later = setTimeout(look, 500);
    addEventListener('resize', look);
    return () => { clearTimeout(later); removeEventListener('resize', look); };
  }, [shown, target, top]);
  useEffect(() => {
    setQuiet(false);
    const scrolled = (event: Event) => {
      const page = event.target;
      if (!(page instanceof Element) || page.scrollTop < 24 || !page.closest(LAYER) || page.scrollHeight - page.clientHeight < 24) return;
      setOpen(false);
      setQuiet(true);
    };
    const from = setTimeout(() => document.addEventListener('scroll', scrolled, { capture: true, passive: true }), 700);
    return () => { clearTimeout(from); document.removeEventListener('scroll', scrolled, true); };
  }, [top, target]);

  /* ─── the hill ─── */
  const live = useRef({ up: new Spring(0, SPRINGS.gum), pull: new Spring(0, SPRINGS.flood), hole: new Spring(0, { k: 62, c: 15 }), press: new Spring(0, SPRINGS.gum), x: 0, high: 56, place: null as Place | null }).current;
  live.place = place;
  /** Half of the hill, and its middle: never so near the edge that the words would leave the glass. */
  const half = place ? Math.min(168, place.w * 0.43) : 0;
  const middle = place ? clamp(place.x, half * 0.86 + 8, place.w - half * 0.86 - 8) : 0;
  const paths = useRef<{ hill: SVGPathElement | null; flood: SVGPathElement | null }>({ hill: null, flood: null }).current;
  useLayoutEffect(() => {
    const draw = () => {
      const { place: at, up, pull, hole } = live;
      if (!at || !paths.hill || !paths.flood) return;
      const u = Math.max(0, up.p);
      const grown = clamp(u - 1, 0, 1.15);
      const high = Math.max(0, u < 1 ? u * WAITS : lerp(WAITS, live.high, grown) - live.press.p * 6);
      const wide = lerp(34, half, Math.min(1, grown));
      const from = lerp(at.x, middle, Math.min(1, grown));
      let d = `M-9 ${at.y + 40}`;
      for (let i = 0; i <= 64; i++) {
        const x = lerp(-9, at.w + 9, i / 64);
        // Flat at the top, where the words are; over its own tab it is a little higher.
        const y = high * Math.exp(-(Math.abs((x - from) / wide) ** lerp(2, 5, Math.min(1, grown)))) + grown * 9 * Math.exp(-(((x - at.x) / 40) ** 2));
        d += `L${x.toFixed(1)} ${(at.y + 1.5 - y).toFixed(1)}`;
      }
      paths.hill.setAttribute('d', `${d}L${at.w + 9} ${at.y + 40}Z`);
      const p = clamp(pull.p, 0, 1);
      paths.flood.style.visibility = p > 0.001 ? 'visible' : 'hidden';
      paths.hill.style.visibility = hole.p > 0 ? 'hidden' : 'visible';
      if (hole.p > 0) {
        const q = clamp(hole.p, 0, 1);
        const pin = { x: live.x - 28, y: at.y - 70, w: 56, h: 60 };
        paths.flood.setAttribute('d', `M0 0H${at.w}V${at.h}H0Z${windowPath({ x: lerp(pin.x, 0, q), y: lerp(pin.y, 0, q), w: lerp(pin.w, at.w, q), h: lerp(pin.h, at.h, q) }, smooth(q, 0.45, 0.98), 0)}`);
      } else if (p > 0.001) paths.flood.setAttribute('d', pulled(p, at, at.y - live.high, live.x));
      if (line.current) {
        line.current.style.transform = `translateY(${((1 - Math.min(1, grown)) * 26 - p * 90 + live.press.p * 5).toFixed(1)}px) scale(${(0.86 + 0.14 * Math.min(1.08, grown)).toFixed(3)})`;
        line.current.style.opacity = clamp(smooth(grown, 0.45, 0.9) * (1 - p * 3.2), 0, 1).toFixed(2);
      }
    };
    draw();
    return onDraw(draw);
  }, [half, middle, place]);
  const seen = shown && place !== null;
  useLayoutEffect(() => {
    // How high it has to be for these words at this size of letters.
    const tall = line.current?.offsetHeight;
    if (tall) live.high = tall + LIT + 11;
    live.up.to(!seen || quiet ? 0 : open ? 2 : 1);
  }, [seen, quiet, open, target, half]);

  /* ─── the line ─── */
  const cameOut = useRef(0);
  useEffect(() => {
    if (!shown) return setOpen(false);
    // On every screen but the first the person has come to see that screen: the tab only waits.
    if (now && top !== 'guest.city') return;
    let timer = 0;
    const rise = () => {
      // Something is being said there just now: one thing at a time.
      if (document.querySelector('.k-say-one')) return void (timer = window.setTimeout(rise, 350));
      cameOut.current = performance.now();
      setOpen(true);
      feel('szept');
      timer = window.setTimeout(() => (now ? setOpen(false) : onEnd()), now ? READ : 3600);
    };
    timer = window.setTimeout(rise, 900);
    return () => clearTimeout(timer);
  }, [shown, now, top, onEnd]);
  useEffect(() => {
    if (!open || !now) return;
    const away = (event: PointerEvent) => { if (event.target instanceof Element && !event.target.closest('.wk')) setOpen(false); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open, now]);
  useEffect(() => {
    if (now || !shown || !place || !box.current) return;
    feel('konfetti');
    burst(box.current, place.x, place.y - 40, { count: 20, power: 900, fan: 70, hues: HUES, size: 22, ms: 1500 });
  }, [now, shown, place !== null]);

  const go = () => {
    if (!now) return;
    feel('dotyk');
    hush();
    setOpen(false);
    now.go();
  };
  const skip = () => { feel('cofnij'); say(t('later')); onEnd(); };

  /* ─── the thumb on the hill ─── */
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  /** All of it is that colour now: the screen changes under it, and then the colour opens. */
  const arrive = (step: One) => {
    feel('swiat');
    hush();
    live.pull.to(1);
    timers.current.push(window.setTimeout(() => {
      live.pull.set(1);
      setOpen(false);
      step.go();
      timers.current.push(window.setTimeout(() => {
        live.hole.set(0.001).to(1);
        const off = onDraw(() => {
          if (live.hole.p < 0.985) return;
          off();
          live.hole.set(0);
          live.pull.set(0);
          setFlood(null);
        });
      }, UNDER));
    }, UNDER));
  };
  const down = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button || !event.isPrimary || !place || !now || flood !== null) return;
    const [x0, y0, id, step, frame] = [event.clientX, event.clientY, event.pointerId, now, box.current!.getBoundingClientRect()];
    const reach = place.y - live.high + 30;
    const speed = new Speed();
    let [moved, far] = [false, false];
    live.press.to(1);
    const move = (at: PointerEvent) => {
      if (at.pointerId !== id) return;
      const up = y0 - at.clientY;
      if (!moved) {
        if (Math.abs(up) < SLOP) return;
        moved = true;
        // Down: put away. Up over a screen it floods; a sheet has nothing to flood.
        if (up < 0) { setOpen(false); feel('cofnij'); return; }
        if (step.over || calm()) return;
        setFlood(step.hue);
        feel('ugiecie');
      }
      if (up < 0 || step.over || calm()) return;
      speed.add(at.clientX, at.clientY, at.timeStamp);
      live.x = at.clientX - frame.left;
      const p = clamp((up - SLOP) / reach, 0, 0.99);
      live.pull.set(p);
      if (p > ENOUGH !== far) feel((far = p > ENOUGH) ? 'prog' : 'przeskok');
    };
    const end = (at: PointerEvent) => {
      if (at.pointerId !== id) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      live.press.to(0);
      if (!moved) return;
      swallowClick();
      if (y0 - at.clientY < SLOP && live.pull.p < 0.01) return setFlood(null);
      if (step.over || calm()) return at.type === 'pointerup' ? go() : undefined;
      const v = -speed.read(at.timeStamp).vy / reach;
      if (at.type === 'pointerup' && live.pull.p + v * 0.2 > ENOUGH) return arrive(step);
      feel('cofnij');
      live.pull.to(0, Math.min(0, v));
      timers.current.push(window.setTimeout(() => setFlood((hue) => (live.pull.t === 0 ? null : hue)), 420));
    };
    live.x = x0 - frame.left;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };
  const n = now ? STEPS.indexOf(now) + 1 : STEPS.length;
  const words = now ? t(now.id) : t('end');
  const count = t('count', { n, all: STEPS.length });
  return (
    <div ref={box} className="wk" hidden={!seen && flood === null} data-flood={flood === null ? undefined : ''} {...barwa(flood ?? target.hue)}>
      <svg className="wk-hill" aria-hidden="true"><path ref={(el) => { paths.hill = el; }} /><path ref={(el) => { paths.flood = el; }} fillRule="evenodd" /></svg>
      {place ? (
        <>
          <div ref={line} className="wk-line" data-open={(open && !quiet) || undefined} style={{ left: middle - half * 0.82, width: half * 1.64, bottom: place.h - place.y + LIT }} onPointerDown={down}>
            <button type="button" className="wk-go" aria-disabled={!now || undefined} onClick={() => { if (performance.now() - cameOut.current > 350) go(); }}>
              <Layers hues={HUES} level={() => done.length} size={24} />
              <b role="status">{words}</b>
              {now ? <span className="k-sr">{count}</span> : null}
            </button>
            {now ? <button type="button" className="wk-x" aria-label={t('skip')} onClick={skip}><Icon name="close" size={18} weight={2.6} /></button> : null}
          </div>
          {now && !open && !quiet ? <button type="button" className="wk-tab" aria-label={`${count}: ${words}`} aria-expanded={false} style={{ left: place.x - 34, top: place.y - 24 }} onClick={() => { feel('dotyk'); cameOut.current = performance.now(); setOpen(true); }} /> : null}
        </>
      ) : null}
    </div>
  );
}
