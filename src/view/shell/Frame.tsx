/** The living frame: layers of screens, the bottom bar, sheets, the flood between worlds. */
import { lazy, startTransition, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import type { Session } from '../api/contract';
import { leftByChoice, useQuery } from '../api';
import { app, boot, keyboard, notify, on } from '../feel/bridge';
import { defineCopy, tOf, useLocale } from '../i18n/core';
import { glossary } from '../i18n/glossary';
import { Messages, say } from '../kit/say';
import { onTheme, setLook, setWorld, groundNow } from '../theme';
import { gate, router, useNav, useSessionInShell, useStarting, useVenueId } from './app';
import { useOpening } from './Boot';
import { afterCalm } from './calm';
import { DemoBadge } from './DemoBadge';
import { Corner, Find } from './Corner';
import { wearAccent } from './accent';
import { Flood, type FloodOrder } from './Flood';
import { Nav } from './Nav';
import { Near } from './Near';
import { hasAvatar, isFull, navStands, navVersion, subscribeNav } from './bar';
import { isTab, preload, preloadRest, TABS, type Tab } from './routes';
import { PANEL, PANEL_TAB, screenOn, stackOf, tabShown } from './router';
import { SheetRoom } from './SheetRoom';
import type { SheetName } from './sheets';
import { watchTouches } from './source';
import { glance, Layer, layersOf, stage } from './Transitions';
import { onWelcomeAsked, Welcome, type After } from './Welcome';
import './frame.css';

/** Nobody holds a venue before there is one to hold: it is not part of the start. */
const HeldVenue = lazy(() => import('./Held'));

/** The only sheet without search over it: search itself. */
const ASKS: ReadonlySet<string> = new Set<SheetName>(['search']);

/** What opens out of what: a finger lies on a thing, and its screen is on the way before the finger is lifted. */
const NEXT = { venue: 'guest.venue', event: 'guest.event', person: 'guest.friend', moment: 'guest.moment', story: 'guest.stories', talk: 'guest.talk', capsule: 'guest.capsule', 'biz-plan': 'biz.plan', 'story-new': 'biz.story-new' } as const;
const warm = (event: PointerEvent): void => {
  const id = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-morph]')?.dataset.morph : undefined;
  const kind = id && (id in NEXT ? id : id.split('-')[0]);
  if (kind && kind in NEXT) void preload(NEXT[kind as keyof typeof NEXT]).catch(() => {});
};

export interface FrameProps {
  session: Session | undefined;
  online: boolean;
  /** Sample data: show the mark. */
  demo: boolean;
  /** Things that wait for the admin. */
  queue?: number;
  /** The very first start on this phone: the door comes before the city. */
  welcome?: boolean;
}

/** Light letters of the clock over a dark top, dark ones over a light top. Read when nothing moves. Says if the top is dark. */
function tintClock(): boolean {
  const { innerWidth } = window;
  let background = '';
  for (const element of document.elementsFromPoint(innerWidth / 2 - 60, 3)) {
    const colour = getComputedStyle(element).backgroundColor;
    if (!colour || colour === 'transparent' || /[,/]\s*0\)$/.test(colour)) continue;
    background = colour;
    break;
  }
  const [r = 255, g = 255, b = 255] = (background.match(/[\d.]+/g) ?? []).map(Number);
  const dark = (r * 299 + g * 587 + b * 114) / 1000 < 128;
  app.chrome({ statusBar: dark ? 'light' : 'dark', background: groundNow() });
  return dark;
}

export function Frame({ session, online, demo, queue = 0, welcome = false }: FrameProps) {
  useSessionInShell(session);
  const snapshot = useNav();
  const { nav, transition } = snapshot;
  const starting = useStarting();
  const claimed = useSyncExternalStore(subscribeNav, navVersion);
  const words = glossary[useLocale()];
  const opening = useOpening();
  const [door, setDoor] = useState<boolean | After>(welcome);
  const closeDoor = useCallback(() => setDoor(false), []);
  useEffect(() => onWelcomeAsked((after) => setDoor(after ?? true)), []);
  const frame = useRef<HTMLDivElement>(null);
  const person = session ? (session.me?.id ?? null) : undefined;
  const before = useRef<string | null>(null);
  useEffect(() => {
    if (person === undefined) return;
    const chosen = leftByChoice();
    const ended = before.current !== null && person === null && !chosen && !demo;
    before.current = person;
    // Their screens have just gone; without a word it would look like a fault of the phone.
    if (ended) say(tOf(links)('ended'), { action: tOf(links)('again'), undo: () => void gate.ask('account') });
  }, [person, demo]);

  /* ─── the world on screen: the old one until the flood has covered it ─── */
  const [covered, setCovered] = useState(0);
  const flooding = transition?.motion.kind === 'flood' ? transition : null;
  const world = flooding && covered < flooding.id ? flooding.before.world : nav.world;
  const id = flooding?.id;
  const target = flooding?.after.world;
  const origin = flooding?.motion.kind === 'flood' ? flooding.motion.origin : null;
  const order = useMemo<FloodOrder | null>(() => (id && target ? { id, world: target, origin } : null), [id, target, origin]);
  // The code of the first screen over there is fetched while the colour spreads, not after it.
  const landing = flooding ? screenOn(flooding.after).name : null;
  useEffect(() => void (landing && preload(landing).catch(() => {})), [landing]);
  const onCovered = useCallback((done: number) => setCovered(done), []);

  /* ─── tabs that were seen stay alive ─── */
  const [visited, setVisited] = useState<ReadonlySet<Tab>>(() => new Set<Tab>());
  const tab = nav.tabs[nav.world];
  useEffect(() => setVisited((seen) => new Set([...seen].filter((name) => (TABS[world] as readonly Tab[]).includes(name)).concat(tab))), [world, tab]);
  const buildTab = useCallback((name: Tab) => startTransition(() => setVisited((seen) => (seen.has(name) || name === PANEL_TAB ? seen : new Set(seen).add(name)))), []);
  const shown = useMemo(() => (world === nav.world ? snapshot : { nav: flooding?.before ?? nav, transition: null }), [world, nav, snapshot, flooding]);
  const layers = layersOf(shown, world, visited);
  const top = screenOn(shown.nav).key;

  /* ─── the stage follows ─── */
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const stops = [stage.attach(element), watchTouches(element)];
    return () => stops.forEach((stop) => stop());
  }, []);
  useLayoutEffect(() => setWorld(world), [world]);
  useLayoutEffect(() => {
    if (!flooding) return;
    if (covered < flooding.id) return;
    stage.arrive();
    router.settle(flooding.id);
  }, [covered, flooding]);
  // Not only when the router speaks: `visited` and `world` change the layers in the document too.
  useLayoutEffect(() => stage.sync(snapshot), [snapshot, visited, claimed, starting, world]);

  useEffect(() => router.onReselect((again) => {
    const layer = frame.current?.querySelector(again === PANEL_TAB ? `[data-sheet=${PANEL}]` : '.layer:not([data-away])');
    for (const box of layer?.querySelectorAll<HTMLElement>('*') ?? []) {
      if (box.scrollTop > 0) box.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }), []);

  /* ─── the phone around it ─── */
  useEffect(() => on('keyboard', () => document.documentElement.toggleAttribute('data-typing', keyboard() > 0)), []);
  const [night, setNight] = useState(false);
  useEffect(() => on('scheme', ({ scheme }) => setLook(scheme)), []);
  useEffect(() => {
    if (transition) return;
    const read = () => setNight(tintClock());
    let last = requestAnimationFrame(read);
    // The code of a screen may land a moment after the move: its ground is read once more.
    const late = setTimeout(read, 400);
    const stop = onTheme(() => {
      cancelAnimationFrame(last);
      last = requestAnimationFrame(read);
    });
    return () => {
      stop();
      clearTimeout(late);
      cancelAnimationFrame(last);
    };
  }, [transition, top, world, opening, door]);
  const unread = session?.unread ?? 0;
  const friends = useQuery('friends.badge', {}, { enabled: world === 'guest' && Boolean(session?.me?.termsAccepted) }).data;
  const waiting = friends ? friends.talks + friends.asks + (friends.groupAsks ?? 0) + (friends.capsules ?? 0) : 0;
  // The same read as the first screen over there keeps fresh: bookings nobody has answered yet, for today and for any later day.
  const venueId = useVenueId();
  const today = useQuery('biz.today.get', { venueId: venueId ?? '' }, { enabled: world === 'biz' && venueId !== null && Boolean(session?.me?.termsAccepted) }).data;
  const asked = today?.hint?.key === 'answer_bookings' ? today.hint.count : (today?.bookings.pending ?? 0);
  useEffect(() => notify.badge(unread), [unread]);

  /* ─── the opening ─── */
  const opened = useRef(opening);
  useEffect(() => {
    if (opening) return;
    // The opening has already told the phone that there is something to see.
    if (!opened.current) app.ready();
    opened.current = opening;
  }, [opening]);
  useEffect(() => afterCalm(() => void preloadRest(world), 1200), [world]);

  // A screen that a finger pushes aside uncovers the panel it was opened from.
  const aside = transition?.motion.kind === 'slide';
  const sheets = aside ? unique([...nav.sheets, ...transition.after.sheets]) : transition?.motion.kind === 'sheet' || transition?.direction === 'forward' ? unique([...transition.before.sheets, ...nav.sheets, ...transition.after.sheets]) : nav.sheets;
  const stands = navStands(nav, starting);
  const badges = useMemo(() => ({ 'guest.crew': waiting, 'guest.me': unread, 'biz.bookings': asked, 'admin.queue': queue }) satisfies Partial<Record<Tab, number>>, [waiting, unread, asked, queue]);
  const panel = world === 'guest' && nav.sheets.some(({ sheet }) => sheet === PANEL);
  // Search goes to the edge with the screen that has no face, and waits while a finger has not decided.
  const towards = transition && transition.motion.kind !== 'flood' ? (transition.phase === 'run' && transition.target === 1 ? transition.after : transition.before) : nav;
  const alone = stackOf(towards).length > 1 || towards.sheets.some(({ sheet }) => sheet === PANEL);
  return (
    <div ref={frame} className="frame" data-frame={world} data-demo={demo || undefined} data-offline={(!online && !demo) || undefined} data-opening={opening || undefined}>
      <main className="layers" inert={door !== false} onPointerDownCapture={warm}>
        {layers.map((entry) => (
          <Layer key={entry.key} entry={entry} deep={!isTab(entry.name)} face={hasAvatar(entry.key)} full={starting || isFull(entry.key)} active={entry.key === top && !nav.sheets.length} />
        ))}
      </main>
      <Nav world={world} tab={tabShown(shown.nav)} screen={panel ? null : top} badges={badges} frameRef={stage.nav} onHeld={glance} onPress={buildTab} />
      <Corner world={world} session={session} frameRef={stage.corner} away={!stands || !hasAvatar(top)} />
      {world === 'guest' && <Find alone={alone} gone={door !== false || !stands || !hasAvatar(top) || nav.sheets.some(({ sheet }) => ASKS.has(sheet))} />}
      <Near shown={world === 'guest' && stands && !nav.sheets.length && !transition} />
      {door && <Welcome session={session} after={door === true ? undefined : door} onEnd={closeDoor} />}
      {demo && !door && <DemoBadge shown={stands && !transition} screen={top} world={world} night={night} />}
      {/* The demo needs no network. */}
      {!online && !demo && (
        <p className="strip" role="status">
          {words.state.offlineOld}
        </p>
      )}
      {sheets.map((entry) => (
        <SheetRoom key={entry.key} entry={entry} asks={ASKS.has(entry.sheet)} active={entry.key === nav.sheets.at(-1)?.key} leaving={!aside && !nav.sheets.includes(entry)} below={aside} />
      ))}
      {world === 'guest' && !door && !starting && <Suspense fallback={null}><HeldVenue frame={frame} /></Suspense>}
      <Messages screen={top} sheets={nav.sheets.length} above={stands && !nav.sheets.length ? 'nav' : 'edge'} />
      <Flood order={order} onCovered={onCovered} />
    </div>
  );
}

const unique = <T extends { key: string }>(all: readonly T[]): T[] => all.filter((item, i) => all.findIndex(({ key }) => key === item.key) === i);

const links = defineCopy({
  pl: { foreign: 'Ten link nie prowadzi do TAPI', refused: 'Tego miejsca nie możesz otworzyć na tym koncie', ended: 'Sesja się skończyła', again: 'Zaloguj' },
  en: { foreign: 'This link does not lead to TAPI', refused: 'This account cannot open that place', ended: 'You have been signed out', again: 'Sign in' },
  it: { foreign: 'Questo link non porta a TAPI', refused: 'Con questo account non puoi aprire quel posto', ended: 'La sessione è scaduta', again: 'Accedi' },
});
/** For `startShell({ onLinkFailed })`. Somebody who closed the sign-in sheet knows why nothing opened. */
export function linkFailed(why: 'foreign' | 'refused' | 'dismissed'): void {
  if (why !== 'dismissed') say(tOf(links)(why));
}

/** What a page needs before the first render: the look chosen on the phone. */
export function dress(): void {
  setLook(boot.scheme);
  setWorld(router.world);
  wearAccent();
}
