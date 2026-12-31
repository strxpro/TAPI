/** The bottom bar: a floating pill of glass with five tabs and a lens that flies between them, or follows the finger. */
import { memo, useEffect, useLayoutEffect, useRef, type PointerEvent } from 'react';
import { feel } from '../feel/feel';
import { useLocale } from '../i18n/core';
import { glossary } from '../i18n/glossary';
import { Icon, type IconName } from '../kit/icons';
import { router } from './app';
import { lens } from './lens';
import { preload, TABS, type Tab, type World } from './routes';
import './nav.css';

export function tabWord(locale: keyof typeof glossary, tab: Tab): string {
  const [world, name] = tab.split('.') as [World, string];
  return (glossary[locale].tabs[world] as Record<string, string>)[name] ?? name;
}

export const TAB_ICONS: Readonly<Record<Tab, IconName>> = {
  'guest.city': 'search', 'guest.map': 'map', 'guest.tap': 'scan', 'guest.crew': 'people', 'guest.me': 'user',
  'biz.today': 'city', 'biz.bookings': 'calendar', 'biz.redeem': 'qr', 'biz.offers': 'tag', 'biz.venue': 'shop',
  'admin.queue': 'box', 'admin.venues': 'shop', 'admin.send': 'near', 'admin.people': 'people', 'admin.business': 'chart',
};

interface Props {
  world: World;
  tab: Tab;
  /** How many things wait behind a tab. 0 and missing draw nothing. */
  badges: Partial<Record<Tab, number>>;
  frameRef: (element: HTMLElement | null) => void;
}

/** From here on a finger pulls the lens, px. */
const PULLS = 6;

export const Nav = memo(function Nav({ world, tab, badges, frameRef }: Props) {
  const locale = useLocale();
  const bar = useRef<HTMLDivElement>(null);
  const tabs: readonly Tab[] = TABS[world];
  const at = tabs.indexOf(tab);
  const finger = useRef<{ id: number; x: number; left: number; under: number | null } | null>(null);
  /** The click that ends a pull is not a tap. */
  const pulled = useRef(false);

  const now = useRef(at);
  now.current = at;
  useLayoutEffect(() => (bar.current ? lens.attach(bar.current, now.current) : undefined), [world]);
  useLayoutEffect(() => lens.to(at), [at, world]);
  // The middle screen is the one people wait for: have its code ready.
  const middle = tabs[2] as Tab;
  useEffect(() => {
    const timer = setTimeout(() => void preload(middle).catch(() => {}), 1200);
    return () => clearTimeout(timer);
  }, [middle]);

  const down = (event: PointerEvent<HTMLElement>) => {
    pulled.current = false;
    if (event.button || !event.isPrimary) return;
    const box = event.currentTarget.getBoundingClientRect();
    finger.current = { id: event.pointerId, x: event.clientX, left: box.left + 6, under: null };
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const held = finger.current;
    if (!held || held.id !== event.pointerId) return;
    if (held.under === null) {
      if (Math.abs(event.clientX - held.x) < PULLS) return;
      pulled.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const before = held.under;
    held.under = lens.hold(event.clientX - held.left);
    const name = tabs[held.under];
    if (name && held.under !== before) void preload(name).catch(() => {});
  };
  const up = (event: PointerEvent<HTMLElement>) => {
    const held = finger.current;
    if (!held || held.id !== event.pointerId) return;
    finger.current = null;
    if (held.under === null) return;
    const next = event.type === 'pointercancel' ? tab : (tabs[held.under] ?? tab);
    lens.to(tabs.indexOf(next));
    if (next === tab) return;
    feel('zatrzask');
    router.select(next);
  };

  return (
    <nav className="nav" ref={frameRef}>
      <div ref={bar} className="nav-bar" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onClickCapture={(event) => {
          if (!pulled.current) return;
          pulled.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        <div className="nav-room" aria-hidden="true">
          <div className="nav-lens">
            <i className="nav-lens-shade" />
            <i className="nav-lens-l" />
            <i className="nav-lens-m" />
            <i className="nav-lens-r" />
          </div>
        </div>
        {tabs.map((name) => {
          const count = badges[name] ?? 0;
          return (
            <button key={name} type="button" className="nav-tab" data-tab={name} aria-current={name === tab ? 'page' : undefined}
              onPointerDown={() => void preload(name).catch(() => {})}
              onClick={() => {
                feel(name === tab ? 'dotyk' : 'zatrzask');
                router.select(name);
              }}
            >
              <span className="nav-icon">
                <Icon name={TAB_ICONS[name]} size={21} />
                {count > 0 && <i className="nav-count">{count > 99 ? '99+' : count}</i>}
              </span>
              <span className="nav-word">{tabWord(locale, name)}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
});
