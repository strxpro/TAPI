/**
 * The one router, gate and world of the running app, connected to the phone. Screens import from here:
 *
 *   import { router, sheets, gate, useNav, useScroll } from '../../shell/app';
 *
 * main.tsx calls `startShell` once, before the first render. Everything with rules in it lies in the
 * files beside this one and is tested without a browser.
 */
import { useEffect, useLayoutEffect, useSyncExternalStore, type RefObject } from 'react';
import type { Api, Id, Locale, Session } from '../api/contract';
import { boot, keyboard, native, on, onBack, send, app as phone, storage } from '../feel/bridge';
import { startI18n } from '../i18n/core';
import { openTarget, publicPath, readAddress, type OpenedBy, type OpenResult } from './deeplinks';
import { Gate, type SessionNeed } from './gate';
import { preload, registerFeatures, type Feature, type World } from './routes';
import { HistorySync, PANEL_TAB, Router, tabShown, type HistoryPort, type Point, type Snapshot } from './router';
import { chooseCard, type Card } from './cards';
import { Sheets } from './sheets';
import { lastTouched } from './source';
import { DemoPeople, lastWorld, Worlds, type Access, type Memory } from './world';

const NAV_KEY = 'shell.nav';

/** In a browser each tab has its own place, so it is kept in the tab. */
function browserMemory(): Memory {
  return {
    get: (key) => {
      try {
        return window.sessionStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set: (key, value) => {
      try {
        if (value === null) window.sessionStorage.removeItem(key);
        else window.sessionStorage.setItem(key, value);
      } catch {
        // Without storage a reload starts from the beginning.
      }
    },
  };
}
const place: Memory = native ? storage : browserMemory();
// In the app a cold start begins anew; only a view killed in the background comes back where it was.
const comesBack = !native || boot.start === 'recovered';

export const router = new Router({ world: lastWorld(storage), saved: comesBack ? place.get(NAV_KEY) : null, touched: lastTouched });
export const sheets = new Sheets(router);
export const gate = new Gate(sheets);
export const worlds = new Worlds(router, gate, storage);

/** „Profil” touched again, in the panel or on a screen opened out of it: the board, from its beginning. */
router.onReselect((tab) => tab === PANEL_TAB && chooseCard('points'));

/** The panel „Ty”, at one of its cards, or at the one that was open last time. In another world it opens over that world. */
export function openPanel(card?: Card): void {
  if (router.world === 'guest' && (router.nav.sheets.length || tabShown(router.nav) === PANEL_TAB)) router.select(PANEL_TAB);
  else sheets.open('me');
  // Last: „Profil” touched again begins with the board.
  if (card) chooseCard(card);
}

/* ─────────────────────────────────────────────────────────────────── start ── */

export interface ShellOptions {
  api: Api;
  /** `import features from 'tapi:screens'` */
  features: readonly Feature[];
  /** The data client's "session needed". Left out while the client has none. */
  onSessionNeeded?: (listener: (need: SessionNeed) => void) => () => void;
  /** A link that did not open. Say why; never pretend it worked. */
  onLinkFailed?: (why: Exclude<OpenResult, 'opened'>, opened: OpenedBy) => void;
}

let demo: DemoPeople | null = null;
/** Changes the sample person. `null` in the live app. */
export const demoPeople = (): DemoPeople | null => demo;

/** In the demo the sample owner walks in, who may open all three worlds. In the real app a person signs in as usual. */
export async function openDoor(to: World, locale?: Locale): Promise<void> {
  if (!demo) return;
  await worlds.known();
  if (worlds.access(to) !== 'open') await demo.switchTo(demo.owner(), locale);
  if (!(await worlds.whenOpen(to))) throw new Error(`the sample owner cannot open ${to}`);
}

/** Addresses of whole worlds, for the web site: …/#/firma */
const DOORS: Readonly<Record<string, World>> = { miasto: 'guest', firma: 'biz', admin: 'admin' };

/** The result of `session.get`, with every read of it. */
export function useSessionInShell(session: Session | undefined): void {
  useLayoutEffect(() => {
    demo?.notice(session);
    worlds.setSession(session);
  }, [session]);
}

export function startShell({ api, features, onSessionNeeded, onLinkFailed }: ShellOptions): void {
  registerFeatures(features);
  // Ready before React draws, so the first picture is the screen and not its placeholder.
  void preload(router.screen.name);
  demo = DemoPeople.of(api, storage);
  startI18n({ locale: boot.locale, uses24h: boot.uses24h, save: phone.setLocale });
  if (onSessionNeeded) gate.listen(onSessionNeeded);

  const open = (opened: OpenedBy, options: { animate?: false } = {}) =>
    void openTarget(worlds, opened, options).then((result) => {
      if (result !== 'opened') onLinkFailed?.(result, opened);
    });

  connectBack();
  connectKeyboard();
  if (!native) connectHistory(open);
  let first = true;
  on('opened', (opened) => {
    open(opened, first ? { animate: false } : {});
    first = false;
  });
  // What was waiting is delivered in a microtask, before the first picture. Later links may move.
  setTimeout(() => (first = false));
  keepPlace();
}

/** System back: the keyboard, then whatever `onBack` put on top, the sheet, the screen, the first tab, and out. */
function connectBack(): void {
  onBack(() => {
    const field = document.activeElement;
    if (keyboard() > 0 && field instanceof HTMLElement) field.blur();
    else if (router.back() === null) send('app.leave', {});
  });
}

const HOLDS_KEYBOARD = 'input, textarea, select, label, button, a, [role=button], [contenteditable]';

/** A tap beside the field puts the keyboard away. The iPhone's web view does not, and its digits have no "done". */
function connectKeyboard(): void {
  let from: Point | null = null;
  document.addEventListener('pointerdown', (event) => (from = event.isPrimary ? { x: event.clientX, y: event.clientY } : null), { capture: true, passive: true });
  document.addEventListener(
    'pointerup',
    (event) => {
      const field = document.activeElement;
      const still = from && Math.hypot(event.clientX - from.x, event.clientY - from.y) < 10;
      if (!still || keyboard() <= 0 || !(field instanceof HTMLElement) || !(event.target instanceof Element)) return;
      if (!event.target.closest(HOLDS_KEYBOARD)) field.blur();
    },
    { capture: true, passive: true },
  );
}

function connectHistory(open: (opened: OpenedBy) => void): void {
  // Opened as …/v/<id>: the address has done its job. Kept, it would open the same thing with every reload.
  const { pathname } = window.location;
  const carried = readAddress(`https://tapi.app${pathname}`) !== null;
  const base = carried ? pathname.replace(/[^/]+\/[^/]+\/?$/, '') : pathname;
  const typed = () => window.location.hash.replace(/^#/, '');
  let address = typed();
  const port: HistoryPort = {
    state: () => window.history.state,
    push: (state, url) => window.history.pushState(state, '', url),
    replace: (state, url) => window.history.replaceState(state, '', url),
    go: (delta) => window.history.go(delta),
    listen(listener) {
      const heard = (event: PopStateEvent) => {
        address = typed();
        listener(event.state, 'hasUAVisualTransition' in event && event.hasUAVisualTransition);
      };
      window.addEventListener('popstate', heard);
      return () => window.removeEventListener('popstate', heard);
    },
  };
  const openTyped = (path: string) => {
    const door = DOORS[path.replace(/^\/|\/$/g, '')];
    if (door) return void openDoor(door).then(() => worlds.enter(door)).catch((error: unknown) => console.error(error));
    if (path.length > 1) open({ from: 'link', url: `https://tapi.app${path}` });
  };
  // The bridge has read an address at the root already. The site may also stand in a folder.
  const wanted = boot.opened || window.history.state !== null ? '' : carried ? pathname : address;
  const urlOf = (nav: Snapshot['nav']) => `${base}${window.location.search}#${publicPath(nav) || '/'}`;
  try {
    const sync = new HistorySync(router, port, urlOf, () => openTyped(address));
    worlds.onPersonLeft(() => sync.forget());
  } catch {
    // A document without an address of its own (a preview in a frame) has no history to keep.
  }
  openTyped(wanted);
}

/** Writes the place down so a killed view comes back to it, not to the beginning. */
function keepPlace(): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    place.set(NAV_KEY, router.save());
  };
  const later = () => void (timer ??= setTimeout(save, 400));
  router.subscribe(later);
  document.addEventListener('scroll', later, { capture: true, passive: true });
  on('active', ({ active }) => {
    if (!active) save();
  });
  window.addEventListener('pagehide', save);
}

/* ─────────────────────────────────────────────────────────── for components ── */

export const useNav = (): Snapshot => useSyncExternalStore(router.subscribe, router.snapshot);
export const useAccess = (world: World): Access => useSyncExternalStore(worlds.subscribe, () => worlds.access(world));
/** The venue the business world is about. */
export const useVenueId = (): Id | null => useSyncExternalStore(worlds.subscribe, worlds.venueId);
/** Business world without a venue yet: draw no bottom bar. */
export const useStarting = (): boolean => useSyncExternalStore(worlds.subscribe, worlds.starting);

/** Where a touch happened, for `worlds.enter(world, { origin: pointOf(event) })`. */
export const pointOf = ({ clientX: x, clientY: y }: { clientX: number; clientY: number }): Point => ({ x, y });

/** Unsaved changes on this screen: `ask` runs instead of going back, see `router.block`. */
export function useBlock(entryKey: string, dirty: boolean, ask: () => boolean): void {
  useEffect(() => (dirty ? router.block(entryKey, ask) : undefined), [entryKey, dirty, ask]);
}

/** How long a list may keep growing after it opens and still be taken back to where it was. */
const SETTLES_MS = 4000;

/** Remembers how far this box was scrolled and brings it back, also when its content arrives later. */
export function useScroll(entryKey: string, box: RefObject<HTMLElement | null>, part = 'main'): void {
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const goal = router.scrollOf(entryKey, part);
    let returning = goal > 0;
    const stop = () => {
      returning = false;
      grown.disconnect();
      clearTimeout(timer);
    };
    const reach = () => {
      if (!returning) return;
      element.scrollTop = goal;
      if (Math.abs(element.scrollTop - goal) < 2) stop();
    };
    const grown = new ResizeObserver(reach);
    const timer = setTimeout(stop, SETTLES_MS);
    const keep = () => {
      if (!returning) router.keepScroll(entryKey, element.scrollTop, part);
    };
    if (returning) {
      for (const child of element.children) grown.observe(child);
      reach();
    }
    element.addEventListener('scroll', keep, { passive: true });
    // The person has started to scroll by themselves: do not pull them back.
    element.addEventListener('pointerdown', stop, { passive: true });
    element.addEventListener('wheel', stop, { passive: true });
    return () => {
      stop();
      element.removeEventListener('scroll', keep);
      element.removeEventListener('pointerdown', stop);
      element.removeEventListener('wheel', stop);
    };
  }, [entryKey, box, part]);
}
