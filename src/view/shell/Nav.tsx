/**
 * The menu: a light shelf from side to side, five words and signs on it, and a door in the full colour of the screen
 * where you are. How it moves is in menu.ts.
 */
import { memo, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { feel } from '../feel/feel';
import { useLocale } from '../i18n/core';
import { glossary } from '../i18n/glossary';
import { Icon, type IconName } from '../kit/icons';
import { barwa, fontReady, type Barwa } from '../theme';
import { router } from './app';
import { afterCalm } from './calm';
import { hueOfTab, useLightOf } from './light';
import { menu } from './menu';
import { preload, TABS, type Tab, type World } from './routes';
import { MARK } from './word';
import './nav.css';

export function tabWord(locale: keyof typeof glossary, tab: Tab): string {
  const [world, name] = tab.split('.') as [World, string];
  return (glossary[locale].tabs[world] as Record<string, string>)[name] ?? name;
}

export const TAB_ICONS: Readonly<Record<Tab, IconName>> = {
  'guest.city': 'pin', 'guest.map': 'map', 'guest.tap': 'scan', 'guest.crew': 'people', 'guest.me': 'user',
  'biz.today': 'city', 'biz.bookings': 'calendar', 'biz.redeem': 'qr', 'biz.offers': 'tag', 'biz.venue': 'shop',
  'admin.queue': 'box', 'admin.venues': 'shop', 'admin.send': 'near', 'admin.people': 'people', 'admin.business': 'chart',
};

interface Props {
  world: World;
  tab: Tab;
  /** The screen on top: its light is the colour of the door. `null`: the tab has its own. */
  screen: string | null;
  /** How many things wait behind a tab. 0 and missing draw nothing. */
  badges: Partial<Record<Tab, number>>;
  frameRef: (element: HTMLElement | null) => void;
  /** The tab under a finger that slides along the bar, `null` when it is the open one or the finger is gone. */
  onHeld?: (tab: Tab | null, chosen?: boolean) => void;
  /** A finger has come down on a tab: its screen is built before the finger is up. */
  onPress?: (tab: Tab) => void;
}

/** The orange of everything that is new. */
const NEW = 37;
/** A door that has just opened stands in its own colour at once; only later it follows the light of its screen, ms. */
const STEADY = 700;
/** From here on a finger pulls the ball, px. */
const PULLS = 6;

/** The letters are as big as the person has set them, as long as all five words fit side by side: then they shrink together. */
let brush: CanvasRenderingContext2D | null | undefined;
function lengthOf(words: readonly string[]): number {
  brush ??= document.createElement('canvas').getContext('2d');
  if (!brush) return 24;
  brush.font = "700 100px 'TAPI Sans'";
  return words.reduce((sum, word) => sum + (brush?.measureText(word).width ?? 0), 0) / 100;
}

const amount = (count: number): string => (count > 99 ? '99+' : String(count));

export const Nav = memo(function Nav({ world, tab, screen, badges, frameRef, onHeld, onPress }: Props) {
  const locale = useLocale();
  const light = useLightOf(screen);
  const bar = useRef<HTMLDivElement>(null);
  const tabs: readonly Tab[] = TABS[world];
  const at = tabs.indexOf(tab);
  const finger = useRef<{ id: number; x: number; left: number; under: number | null } | null>(null);
  /** The click that ends a pull is not a tap. */
  const pulled = useRef(false);
  /** The world itself is on the document already, with the colour the person has chosen. */
  const dress = (hue: Barwa) => (hue === world ? {} : barwa(hue));

  // A door keeps the colour of its screen while it goes down, and has it again before it comes up.
  const [worn] = useState(() => new Map<Tab, Barwa>());
  if (light !== null) worn.set(tab, light);
  else if (screen === null) worn.delete(tab);
  const wornBy = (name: Tab): Barwa => worn.get(name) ?? hueOfTab(name);
  const [steady, setSteady] = useState(tab);
  useEffect(() => {
    const timer = setTimeout(() => setSteady(tab), STEADY);
    return () => clearTimeout(timer);
  }, [tab]);

  const now = useRef(at);
  now.current = at;
  useLayoutEffect(() => (bar.current ? menu.attach(bar.current, now.current) : undefined), [world]);
  useLayoutEffect(() => menu.to(at), [at, world]);
  useLayoutEffect(() => menu.tint(), [light, at, world]);
  useLayoutEffect(() => {
    let over = false;
    const fit = () => over || bar.current?.style.setProperty('--words', String(lengthOf(TABS[world].map((name) => tabWord(locale, name)))));
    fit();
    void fontReady.then(fit);
    return () => void (over = true);
  }, [world, locale]);
  // The middle screen is the one people wait for: have its code ready.
  const middle = tabs[2] as Tab;
  useEffect(() => afterCalm(() => void preload(middle).catch(() => {}), 1200), [middle]);

  const down = (event: PointerEvent<HTMLElement>) => {
    pulled.current = false;
    if (event.button || !event.isPrimary) return;
    const { left } = event.currentTarget.getBoundingClientRect();
    finger.current = { id: event.pointerId, x: event.clientX, left, under: null };
    menu.press(tabs.findIndex((name) => event.target instanceof Element && event.target.closest('[data-tab]')?.getAttribute('data-tab') === name));
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const held = finger.current;
    if (!held || held.id !== event.pointerId) return;
    if (held.under === null) {
      if (Math.abs(event.clientX - held.x) < PULLS) return;
      pulled.current = true;
      menu.press(-1);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const before = held.under;
    held.under = menu.hold(event.clientX - held.left);
    const name = tabs[held.under];
    if (!name || held.under === before) return;
    void preload(name).catch(() => {});
    onHeld?.(name === tab ? null : name);
  };
  const up = (event: PointerEvent<HTMLElement>) => {
    const held = finger.current;
    if (!held || held.id !== event.pointerId) return;
    finger.current = null;
    menu.press(-1);
    if (held.under === null) return;
    const next = event.type === 'pointercancel' ? tab : (tabs[held.under] ?? tab);
    onHeld?.(null, next !== tab);
    menu.to(tabs.indexOf(next));
    if (next === tab) return;
    feel('zatrzask');
    router.select(next);
  };

  return (
    <nav className="nav" ref={frameRef} data-steady={steady === tab || undefined} {...dress(wornBy(tab))}>
      <div ref={bar} className="nav-bar" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onClickCapture={(event) => {
          if (!pulled.current) return;
          pulled.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        <svg className="nav-edge" aria-hidden="true"><path /></svg>
        {tabs.map((name) => {
          const count = badges[name] ?? 0;
          return (
            <button key={name} type="button" className="nav-tab" data-tab={name} aria-current={name === tab ? 'page' : undefined}
              onPointerDown={() => void preload(name).then(() => onPress?.(name), () => {})}
              onClick={() => {
                feel(name === tab ? 'dotyk' : 'zatrzask');
                router.select(name);
              }}
            >
              <span className="nav-body">
                <span className="nav-icon"><Icon name={TAB_ICONS[name]} size={25} weight={2} /></span>
                <span className="nav-word">{tabWord(locale, name)}</span>
                {count > 0 && <i className="nav-count" {...barwa(NEW)}>{amount(count)}</i>}
              </span>
            </button>
          );
        })}
        {/* The doors, and the same words once more in their ink: a word changes its colour exactly where the door has come. */}
        {tabs.map((name) => {
          const count = badges[name] ?? 0;
          return (
            <div key={name} className="nav-door" aria-hidden="true" {...(wornBy(name) === wornBy(tab) ? {} : barwa(wornBy(name)))}>
              <div className="nav-ink">
                <span className="nav-body">
                  <span className="nav-ink-icon"><Icon name={TAB_ICONS[name]} size={25} weight={2} /></span>
                  <b className="nav-ink-word" data-said={tabWord(locale, name)} />
                  {count > 0 && <i className="nav-ink-count" data-said={amount(count)} />}
                </span>
              </div>
            </div>
          );
        })}
        <svg className="nav-ball" aria-hidden="true">
          <path className="nav-ball-rim" />
          <path className="nav-ball-skin" />
          <g className="nav-ball-t"><path d={MARK.parts.t} transform="translate(-1 -2)" /></g>
        </svg>
      </div>
    </nav>
  );
});
