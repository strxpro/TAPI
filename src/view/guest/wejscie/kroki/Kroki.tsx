/**
 * The first steps on the real screens. The pin from the greeting stands by the thing the next step is about and says it in one line;
 * a touch goes there. A step counts when the person has been there, whichever way they came, in any order.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTown } from '../../../api/towns/useTown';
import { useT } from '../../../i18n/core';
import { feel, Icon, PIN, pinPath, hush, say } from '../../../kit';
import { router, sheets, useNav } from '../../../shell/app';
import { screenOn } from '../../../shell/router';
import { isTab } from '../../../shell/routes';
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
  { id: 'plan', hue: 232, screen: 'guest.planner', at: [tab('guest.city')], go: () => void router.push('guest.planner') },
  { id: 'crew', hue: 293, screen: 'guest.crew', at: [tab('guest.crew')], go: () => router.select('guest.crew') },
];
const SIZE = 46;
/** The line folds back into the pin by itself, so that it never stands in the way. */
const READ = 7000;
/** Somebody who has just come to a new screen looks at it first. */
const LOOK = 3200;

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
  const [place, setPlace] = useState<{ x: number; y: number; up: boolean } | null>(null);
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
      setPlace({ x: at.left - frame.left + (up ? Math.min(at.width / 2, 48) : at.width / 2), y: (up ? at.bottom : at.top) - frame.top, up });
    };
    look();
    // The screen may still be coming in.
    const later = setTimeout(look, 500);
    addEventListener('resize', look);
    return () => { clearTimeout(later); removeEventListener('resize', look); };
  }, [shown, target, top]);

  /* ─── the line ─── */
  useEffect(() => {
    if (!shown) return setOpen(false);
    // Over a screen with work of its own (the plan) the pin only waits.
    if (now && !isTab(top)) return;
    const wait = now && STEPS.some(({ screen }) => screen === top) ? LOOK : 900;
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
  const skip = () => { feel('cofnij'); say(t('later'), { at: 'top' }); onEnd(); };
  const n = now ? STEPS.indexOf(now) + 1 : STEPS.length;
  const words = now ? t(now.id) : t('end');
  const count = t('count', { n, all: STEPS.length });
  return (
    <div ref={box} className="wk" hidden={!shown || !place} {...barwa(target.hue)}>
      {place ? (
        <>
          <div className="wk-line" data-open={open || undefined} data-up={place.up || undefined} style={{ [place.up ? 'top' : 'bottom']: place.up ? place.y + SIZE + 12 : `calc(100% - ${place.y - SIZE - 6}px)`, transformOrigin: `${place.x - 12}px ${place.up ? '-24px' : 'calc(100% + 24px)'}` }}>
            <button type="button" className="wk-go" aria-disabled={!now || undefined} onClick={go}>
              <span role="status"><b>{words}</b>{now ? <small>{count}</small> : null}</span>
              {now ? <Icon name="arrow" size={22} weight={2.6} /> : null}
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
