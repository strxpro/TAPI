/**
 * Every place in the app and what it needs to open. Names and parameters are agreed here, so a team
 * can link to a screen that another team has not finished yet. The screens themselves register
 * from their own folder, nobody edits a shared list:
 *
 *   // src/view/guest/venue/index.tsx
 *   export default defineFeature({
 *     routes: { 'guest.venue': () => import('./Venue') },   // Venue.tsx: export default
 *     sheets: { book: () => import('./Book') },
 *   });
 *
 *   // Venue.tsx
 *   export default function Venue({ params }: ScreenProps<'guest.venue'>) { … }
 *
 * tools/build-view.mjs collects these files. A place that is missing below can be added from the
 * feature's own index.tsx:
 *
 *   declare module '../../shell/routes' {
 *     interface RouteParams { 'guest.quiz': { round: number } }
 *   }
 */
import { lazy, type ComponentType } from 'react';
import type { DateKey, Id } from '../api/contract';
import type { Card, CardProps } from './cards';
import type { SheetName, SheetProps } from './sheets';

export type World = 'guest' | 'biz' | 'admin';

/** Bottom bar, left to right. The first one is where Android's back ends before the app closes. */
export const TABS = {
  guest: ['guest.city', 'guest.map', 'guest.tap', 'guest.crew', 'guest.me'],
  biz: ['biz.today', 'biz.bookings', 'biz.redeem', 'biz.offers', 'biz.venue'],
  admin: ['admin.queue', 'admin.venues', 'admin.send', 'admin.people', 'admin.business'],
} as const satisfies Record<World, readonly string[]>;

export type Tab = (typeof TABS)[World][number];
export type TabOf<W extends World> = (typeof TABS)[W][number];

type None = Record<never, never>;

/** Parameters are saved and restored as JSON: ids and small values only, never functions or whole objects. */
export interface RouteParams {
  /* ─── guest ─── */
  'guest.city': None;
  /** `venueId`: opens with this pin chosen. */
  /** `kind`: only these, the way the list of places was. */
  'guest.map': { venueId?: Id; kind?: string };
  'guest.tap': None;
  'guest.crew': None;
  'guest.me': None;

  /** `letters`: the conversation with the venue opens over its page. */
  'guest.venue': { venueId: Id; letters?: boolean } | { slug: string };
  /** `find`: the search of the menu stands open. */
  'guest.menu': { venueId: Id; find?: boolean };
  'guest.reviews': { venueId: Id };
  'guest.event': { eventId: Id };
  'guest.stories': { venueId: Id };
  /** After a stand was read: what is behind the code, then the tap itself. */
  'guest.stamp': { code: string; via: 'camera' | 'nfc' | 'typed' | 'link' };
  'guest.points': None;
  'guest.visits': None;
  'guest.coupons': None;
  'guest.claim': { claimId: Id };
  'guest.bookings': None;
  'guest.booking': { bookingId: Id };
  'guest.planner': None;
  'guest.plans': None;
  'guest.plan': { planId: Id } | { shareCode: string };
  'guest.room': { roomId: Id };
  /** An opened invitation: who invites and to what, before joining. */
  'guest.invite': { kind: 'friend' | 'room' | 'team'; code: string };
  'guest.ranking': None;
  'guest.saved': None;
  'guest.inbox': None;
  'guest.interests': None;
  'guest.settings': None;
  'guest.privacy': None;
  'guest.help': None;

  /* ─── business: always about `useVenueId()` ─── */
  'biz.today': None;
  /** `bookingId` is lit up. */
  'biz.bookings': { date?: DateKey; bookingId?: Id };
  /** `code`: a coupon that was already read. */
  'biz.redeem': { code?: string };
  'biz.offers': None;
  'biz.venue': None;

  /** Find or add a venue. The only business screen of a person who runs none. */
  'biz.start': None;
  'biz.booking-settings': None;
  /** Without an id: a new one. */
  'biz.offer-edit': { offerId?: Id };
  'biz.event-edit': { eventId?: Id };
  'biz.story-new': None;
  'biz.card': None;
  'biz.photos': None;
  'biz.menu': None;
  'biz.hours': None;
  'biz.reviews': None;
  'biz.letters': None;
  'biz.team': None;
  'biz.stands': None;
  'biz.results': None;
  'biz.plan': None;
  'biz.settings': None;

  /* ─── admin ─── */
  'admin.queue': None;
  'admin.venues': None;
  'admin.send': None;
  'admin.people': None;
  'admin.business': None;

  'admin.venue': { venueId: Id };
  'admin.person': { personId: Id };
  'admin.broadcasts': None;
  'admin.events': None;
  'admin.event-edit': { eventId?: Id };
  'admin.spots': None;
  'admin.spot-edit': { spotId?: Id };
  'admin.stands': None;
  'admin.flags': None;
  'admin.audit': { targetId?: Id };
}

export type RouteName = keyof RouteParams;
export type ParamsOf<N extends RouteName> = RouteParams[N];
/** Parameters may be left out when none of them is required. */
export type ParamArgs<P> = None extends P ? [params?: P] : [params: P];
/** A place together with its parameters, as links and `router.open` carry it. */
export type Place = { [N in RouteName]: { name: N; params: RouteParams[N] } }[RouteName];

export const worldOf = (name: string): World => (name.startsWith('biz.') ? 'biz' : name.startsWith('admin.') ? 'admin' : 'guest');

const allTabs: readonly string[] = Object.values(TABS).flat();
export const isTab = (name: string): name is Tab => allTabs.includes(name);
export const firstTab = (world: World): Tab => TABS[world][0];

/* ─────────────────────────────────────────────────────────── the registry ── */

export interface ScreenProps<N extends RouteName> {
  params: ParamsOf<N>;
  /** This one opening of the screen; the same screen opened twice has two keys. */
  entryKey: string;
  /** On top right now. Stop videos, polling and loops when it is not. */
  active: boolean;
}

type Load<P> = () => Promise<{ default: ComponentType<P> }>;
export interface Feature {
  routes?: { [N in RouteName]?: Load<ScreenProps<N>> };
  sheets?: { [N in SheetName]?: Load<SheetProps<N>> };
  /** Cards of the panel „Ty”, see cards.ts. */
  cards?: { [C in Card]?: Load<CardProps> };
}
/** Only checks the types; keeps the default export of a feature short. */
export const defineFeature = (feature: Feature): Feature => feature;

type AnyLoad = Load<never>;
type AnyScreen = ComponentType<never>;
const loaders = new Map<string, AnyLoad>();
/** Whose sheet it is: the world of the screens registered beside it. `null` = a feature of sheets only, for everybody. */
const sheetWorld = new Map<string, World | null>();
const ready = new Map<string, { default: AnyScreen }>();
const shown = new Map<string, AnyScreen>();

const routeKey = (name: string) => `route:${name}`;
const sheetKey = (name: string) => `sheet:${name}`;
const cardKey = (name: string) => `card:${name}`;

/** Called once in main.tsx with everything `tapi:screens` found. */
export function registerFeatures(features: readonly Feature[]): void {
  // The shell comes last, so a card of its own gives way to the one of a feature.
  const add = (key: string, load: AnyLoad) => {
    if (loaders.has(key)) throw new Error(`${key}: registered by two features`);
    loaders.set(key, load);
  };
  for (const { routes = {}, sheets = {}, cards = {} } of features) {
    const [beside] = Object.keys(routes);
    for (const [name, load] of Object.entries(routes)) if (load) add(routeKey(name), load as AnyLoad);
    for (const [name, load] of Object.entries(cards)) if (load && !loaders.has(cardKey(name))) add(cardKey(name), load as AnyLoad);
    for (const [name, load] of Object.entries(sheets)) {
      if (!load) continue;
      add(sheetKey(name), load as AnyLoad);
      sheetWorld.set(sheetKey(name), beside === undefined ? null : worldOf(beside));
    }
  }
}

export const hasScreen = (name: RouteName): boolean => loaders.has(routeKey(name));
export const hasSheet = (name: SheetName): boolean => loaders.has(sheetKey(name));

async function prepare(key: string): Promise<void> {
  const load = loaders.get(key);
  if (load && !ready.has(key)) ready.set(key, await load());
}

/** Runs the code of a screen ahead of time (on touch down, or when idle): then it opens without a gap. */
export const preload = (name: RouteName): Promise<void> => prepare(routeKey(name));
export const preloadSheet = (name: SheetName): Promise<void> => prepare(sheetKey(name));
export const preloadCard = (name: Card): Promise<void> => prepare(cardKey(name));

/** A moment when nobody waits for anything. The iPhone cannot tell, so there it is a short break. */
const spare = () =>
  new Promise<void>((resolve) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(() => resolve(), { timeout: 1_000 });
    else setTimeout(resolve, 60);
  });

/**
 * The code of everything that can open from where the person is, one piece at a time while nothing else happens:
 * a block then grows into a screen and not into its placeholder. Tabs are left out, the map alone is a third of the
 * app; so is everything that only another world opens. A second call (another world) takes over from the first.
 */
export async function preloadRest(world: World): Promise<void> {
  const turn = ++rest;
  const keys = [...loaders.keys()];
  const near = keys.filter((key) => key.startsWith('route:') && !isTab(key.slice(6)) && worldOf(key.slice(6)) === world);
  // The card of a venue opens from almost everywhere, so it is never the one that is late.
  const venue = near.filter((key) => key === 'route:guest.venue');
  const sheets = keys.filter((key) => key.startsWith('sheet:'));
  const own = sheets.filter((key) => sheetWorld.get(key) === world || sheetWorld.get(key) === null);
  // Worlds, language, an offer: the guest's sheets open over the other two worlds as well.
  const common = sheets.filter((key) => sheetWorld.get(key) === 'guest');
  // The panel stands in the corner of every tab: its cards are never a placeholder.
  const cards = keys.filter((key) => key.startsWith('card:'));
  for (const key of new Set([...venue, ...cards, ...own, ...near, ...common])) {
    if (ready.has(key)) continue;
    await spare();
    if (turn !== rest) return;
    // A broken one says so when it is opened.
    await prepare(key).catch(() => {});
  }
}
let rest = 0;

function componentOf(key: string): AnyScreen | null {
  const known = shown.get(key);
  if (known) return known;
  const load = loaders.get(key);
  if (!load) return null;
  // What is already here is used directly, so a preloaded screen never shows the Suspense fallback.
  // The first answer stays for good: another component type would throw the screen's state away.
  const screen = ready.get(key)?.default ?? (lazy(load as unknown as Load<object>) as unknown as AnyScreen);
  shown.set(key, screen);
  return screen;
}

/** The component of a route, to be drawn inside `<Suspense>`. `null` = nobody has registered it. */
export const screenOf = <N extends RouteName>(name: N): ComponentType<ScreenProps<N>> | null =>
  componentOf(routeKey(name)) as unknown as ComponentType<ScreenProps<N>> | null;
export const sheetOf = <N extends SheetName>(name: N): ComponentType<SheetProps<N>> | null =>
  componentOf(sheetKey(name)) as unknown as ComponentType<SheetProps<N>> | null;
export const cardOf = (name: Card): ComponentType<CardProps> | null => componentOf(cardKey(name)) as unknown as ComponentType<CardProps> | null;
