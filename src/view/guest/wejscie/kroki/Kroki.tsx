/**
 * The first steps on the real screens. The pin from the greeting stands by the thing the next step is about and says it in one line;
 * a touch goes there. A step counts when the person has been there, whichever way they came, in any order.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTown } from '../../../api/towns/useTown';
import { useT } from '../../../i18n/core';
import { feel, Icon, PIN, pinPath, hush, say } from '../../../kit';
import { swallowClick } from '../../../kit/swallow';
import { router, sheets, useNav } from '../../../shell/app';
import { screenOn } from '../../../shell/router';
import { barwa, type Barwa } from '../../../theme';
import { burst } from '../start/burst';
import { T } from '../start/Pin';
import { copy } from './copy';
import './kroki.css';

type Id = 'town' | 'map' | 'tap' | 'plan' | 'crew';
interface One { id: Id; hue: Barwa; /** Being there is the step. */ screen?: string; /** What the pin points at; the first that is on the screen. */ at: readonly string[]; go(): void }
const LAYER = '.layer:not([data-away])';
const tab = (name: string) => `.nav-tab[data-tab="${name}"]`;
const STEPS: readonly One[] = [
  { id: 'town', hue: 92, at: [`${LAYER} .od-town`, tab('guest.city')], go: () => void sheets.open('town', {}) },
  { id: 'map', hue: 37, screen: 'guest.map', at: [tab('guest.map')], go: () => router.select('guest.map') },
  { id: 'tap', hue: 355, screen: 'guest.tap', at: [tab('guest.tap')], go: () => router.select('guest.tap') },
  { id: 'plan', hue: 232, screen: 'guest.planner', at: [tab('guest.city')], go: () => router.open({ name: 'guest.planner', params: {} }, { tab: 'guest.city' }) },
  { id: 'crew', hue: 293, screen: 'guest.crew', at: [tab('guest.crew')], go: () => router.select('guest.crew') },
];
const SIZE = 46;
/** The line folds back into the pin by itself, so that it never stands in the way. */
const READ = 7000;
/** What a screen is there for. Neither the line nor the pin comes nearer to it than `AIR`. */
const MAIN = `${LAYER} :is(.k-button, .sk-pin, .sk-mark, .od-do, .od-unfold, [data-part=word], .zn-door button, .k-field, input)`;
/** Words that are read: the small pin does not stand on them. */
const TEXT = 'p, h1, h2, h3, small, label';
const WORDS = `${LAYER} :is(${TEXT})`;
const AIR = 12;
const LINE = 48;
/** From the menu up to the line. Two rows of words stand higher: the open tab rises over the menu and would cover the lower one. */
const OVER = 4;
const TWO_ROWS = 14;

/** Where a thing really lies: words line by line, because their box is as wide as the page. */
function boxesOf(one: Element): DOMRect[] {
  if (!one.matches(TEXT)) return [one.getBoundingClientRect()];
  const words = document.createRange();
  words.selectNodeContents(one);
  return [...words.getClientRects()];
}

/** The nearest free height for something `h` tall, from `y` (its lower edge) upwards. `null`: there is none near the thumb. */
function clearOf(y: number, h: number, x: [number, number], frame: DOMRect, of = MAIN): number | null {
  const taken = [...document.querySelectorAll(of)].flatMap(boxesOf).filter(({ width, height }) => width > 0 && height > 0);
  for (let low = y; low > frame.height * 0.55; low -= 8) {
    if (!taken.some((one) => one.left - frame.left < x[1] + AIR && one.right - frame.left > x[0] - AIR && one.top - frame.top < low + AIR && one.bottom - frame.top > low - h - AIR)) return low;
  }
  return null;
}

export interface KrokiProps {
  /** Nothing else is on the glass: no sheet, no welcome, no move between screens. */
  shown: boolean;
  /** Ids of the steps behind, with commas. */
  saved: string;
  onSave(done: string): void;
  onEnd(): void;
}

export default function Kroki({ shown, saved, onSave, onEnd }: KrokiProps) {
  const t = useT(copy);
  const { nav, transition } = useNav();
  const { source } = useTown();
  const box = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState<readonly string[]>(() => saved.split(',').filter(Boolean));
  const [open, setOpen] = useState(false);
  const cameOut = useRef(0);
  const [place, setPlace] = useState<{ x: number; y: number; up: boolean; /** The lower edge of the line, how far from the right edge it ends, and how wide the screen is. */ line: number; right: number; wide: number } | null>(null);
  /** The person reads the page: nothing of ours on it until they go somewhere else. */
  const [quiet, setQuiet] = useState(false);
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

  /* ─── where the pin stands ─── */
  const target = now ?? STEPS[0]!;
  useLayoutEffect(() => {
    if (!shown) return;
    const look = () => {
      const el = box.current;
      if (!el) return;
      const thing = target.at.map((name) => document.querySelector(name)).find((found) => found && found.getBoundingClientRect().width > 0);
      const [frame, at] = [el.getBoundingClientRect(), thing?.getBoundingClientRect()];
      if (!at) return;
      const up = at.top - frame.top < frame.height / 2;
      const x = at.left - frame.left + (up ? Math.min(at.width / 2, 48) : at.width / 2);
      const y = (up ? at.bottom : at.top) - frame.top;
      if (up) return setPlace({ x, y, up, line: y, right: AIR, wide: frame.width });
      const high = SIZE * PIN + 4;
      // By its tab, else at an edge of the screen, else a little higher.
      const spot = [x, frame.width - SIZE / 2 - AIR, SIZE / 2 + AIR].find((one) => clearOf(y, high, [one - SIZE / 2, one + SIZE / 2], frame, `${MAIN}, ${WORDS}`) === y);
      const pinY = spot === undefined ? clearOf(y, high, [x - SIZE / 2, x + SIZE / 2], frame) ?? y : y;
      // A round button at the right leaves it the rest of the width; otherwise it goes up until nothing important lies under it.
      const beside = [...document.querySelectorAll(MAIN)].map((one) => one.getBoundingClientRect()).filter((one) => one.width > 0 && one.top - frame.top < y - OVER + AIR && one.bottom - frame.top > y - OVER - LINE - AIR).map(({ left }) => left - frame.left);
      const end = Math.min(frame.width, ...beside);
      const low = end > frame.width * 0.7 ? y - OVER : clearOf(y - OVER, LINE, [AIR, frame.width - AIR], frame) ?? y - OVER;
      setPlace({ x: spot ?? x, y: pinY, up, line: low, right: low === y - OVER && end > frame.width * 0.7 && end < frame.width ? frame.width - end + AIR : AIR, wide: frame.width });
    };
    look();
    // The screen may still be coming in.
    const later = setTimeout(look, 500);
    addEventListener('resize', look);
    return () => { clearTimeout(later); removeEventListener('resize', look); };
  }, [shown, target, top, quiet]);
  const [tall, setTall] = useState(false);
  useLayoutEffect(() => {
    const high = box.current?.querySelector<HTMLElement>('.wk-line')?.offsetHeight;
    if (high) setTall(high > LINE + 1);
  });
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

  /* ─── the line ─── */
  useEffect(() => {
    if (!shown) return setOpen(false);
    // On every screen but the first the person has come to see that screen: the pin only waits at the edge.
    if (now && top !== 'guest.city') return;
    const wait = 900;
    const first = setTimeout(() => { cameOut.current = performance.now(); setOpen(true); feel('szept'); }, wait);
    const last = setTimeout(() => (now ? setOpen(false) : onEnd()), wait + (now ? READ : 3600));
    return () => { clearTimeout(first); clearTimeout(last); };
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
    burst(box.current, place.x, place.y - 40, { count: 20, power: 900, fan: 70, hues: [355, 232, 37, 92, 293], size: 22, ms: 1500 });
  }, [now, shown, place !== null]);

  const go = () => {
    if (!now) return;
    feel('dotyk');
    hush();
    setOpen(false);
    now.go();
  };
  // A finger already on its way to a folded pin wants to read, not to leave.
  const onPin = () => { if (!open) { feel('dotyk'); setOpen(true); } else if (performance.now() - cameOut.current > 450) go(); };
  const skip = () => { feel('cofnij'); say(t('later')); onEnd(); };
  /** A finger that goes up or down over the line belongs to the page under it. */
  const pull = useRef<{ y: number; page: Element | null; moved: boolean } | null>(null);
  const onDown = (event: React.PointerEvent) => { pull.current = { y: event.clientY, page: document.querySelector(`${LAYER} [data-scroller], ${LAYER} .k-view`), moved: false }; };
  const onMove = (event: React.PointerEvent) => {
    const held = pull.current;
    if (!held || (!held.moved && Math.abs(event.clientY - held.y) < 8)) return;
    if (!held.moved) event.currentTarget.setPointerCapture(event.pointerId);
    held.moved = true;
    held.page?.scrollBy(0, held.y - event.clientY);
    held.y = event.clientY;
  };
  const onUp = () => {
    if (!pull.current?.moved) return void (pull.current = null);
    pull.current = null;
    swallowClick();
    setOpen(false);
  };
  const n = now ? STEPS.indexOf(now) + 1 : STEPS.length;
  const words = now ? t(now.id) : t('end');
  const count = t('count', { n, all: STEPS.length });
  return (
    <div ref={box} className="wk" hidden={!shown || !place} data-quiet={(quiet && !open) || undefined} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} {...barwa(target.hue)}>
      {place ? (
        <>
          <div className="wk-line" data-open={open || undefined} data-up={place.up || undefined} style={{ [place.up ? 'top' : 'bottom']: place.up ? place.y + 8 : `calc(100% - ${place.line - (tall ? TWO_ROWS : 0)}px)`, maxWidth: place.wide - place.right - AIR, ...(place.x > place.wide / 2 ? { left: 'auto', right: place.right } : { right: 'auto' }), transformOrigin: `${place.x > place.wide / 2 ? `calc(100% - ${place.wide - place.x - place.right}px)` : `${place.x - AIR}px`} ${place.up ? '24px' : 'calc(100% - 24px)'}` }}>
            <button type="button" className="wk-go" aria-disabled={!now || undefined} onClick={go}>
              <b role="status">{words}</b>
              {now ? <small>{n}/{STEPS.length}</small> : null}
            </button>
            {now ? <button type="button" className="wk-x" aria-label={t('skip')} onClick={skip}><Icon name="close" size={18} weight={2.6} /></button> : null}
          </div>
          <button type="button" className="wk-pin" aria-label={`${count}: ${words}`} aria-expanded={open} onClick={onPin}
            style={{ transform: `translate(${place.x - SIZE / 2}px,${place.up ? place.y + 6 : place.y - SIZE * PIN - 2}px)` }} {...barwa(92)}>
            <svg key={now?.id ?? 'end'} viewBox={`0 0 100 ${100 * PIN}`} width={SIZE} aria-hidden="true"><path d={pinPath(100)} transform={place.up ? `rotate(180 50 ${50 * PIN})` : undefined} /><path className="wk-t" d={T} /></svg>
          </button>
        </>
      ) : null}
    </div>
  );
}
