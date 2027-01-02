/**
 * Where the person is and how they got there. No React, no DOM: `app.ts` connects it to the phone.
 *
 *   router.push('guest.venue', { venueId }, { morph: { id: `venue-${venueId}`, rect } })
 *   router.back()
 *
 * Three worlds with five tabs each; every tab keeps its own stack, every screen its scroll. The state
 * changes at once, animation follows: `transition` tells the visual layer what to draw between
 * `from` and `to`, and it says `settle(id)` when it is done. Nothing ever waits for an animation.
 *
 * `transition.progress` goes 0 → 1, from the old picture to the new one, in both directions.
 * A finger can hold it: `beginBack()` starts a pop that nobody has decided yet, `grab()` catches one
 * that is already moving.
 */
import { firstTab, isTab, TABS, worldOf, type ParamArgs, type ParamsOf, type Place, type RouteName, type Tab, type World } from './routes';

/** In CSS pixels of the window, as `getBoundingClientRect` gives it. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Point {
  x: number;
  y: number;
}

export type Motion =
  | { kind: 'none' }
  | { kind: 'push' }
  /** The element `id` grows into the new screen from `rect`. On the way back measure it again: the list may have moved. */
  | { kind: 'morph'; id: string; rect: Rect }
  | { kind: 'sheet' }
  /** Only ever on the way back: a finger pushes the screen aside. */
  | { kind: 'slide' }
  /** Another world floods the screen. `origin: null` = nobody touched anything, start where it looks best. */
  | { kind: 'flood'; origin: Point | null };

export interface Entry {
  key: string;
  name: RouteName;
  params: object;
  /** How it came in. It leaves the same way. */
  motion: Motion;
  /** The panel it was opened from: back leads there. */
  over?: SheetEntry[];
}
/** The thing a sheet was pulled out of: `id` as in `source.ts`. */
export interface SheetSource {
  id: string;
  rect: Rect;
}
export interface SheetEntry {
  key: string;
  sheet: string;
  params: object;
  /** Comes back after the system killed the view. False when somebody waits for its answer. */
  restore: boolean;
  source?: SheetSource;
}

export interface Nav {
  world: World;
  /** The tab on screen in each world. */
  tabs: Record<World, Tab>;
  /** The first entry of every stack is the tab itself. */
  stacks: Record<Tab, Entry[]>;
  /** Lowest first. They lie over everything, tabs included. */
  sheets: SheetEntry[];
}

export interface Transition {
  id: number;
  motion: Exclude<Motion, { kind: 'none' }>;
  direction: 'forward' | 'back';
  /** What was on top (screen or sheet) and what will be. */
  from: Entry | SheetEntry;
  to: Entry | SheetEntry;
  before: Nav;
  after: Nav;
  /** hold: a finger moves it. run: it goes to `target` by itself, starting at `progress()` with `velocity`. */
  phase: 'hold' | 'run';
  target: 0 | 1;
  /** Progress per second at the moment of letting go. */
  velocity: number;
}

export interface Snapshot {
  nav: Nav;
  transition: Transition | null;
}

export interface Gesture {
  id: number;
  /** Where to start from: above 0 when a moving screen was caught. */
  progress: number;
  direction: Transition['direction'];
  motion: Transition['motion'];
  /** False once something else has happened in the meantime; then the gesture does nothing. */
  move(progress: number): boolean;
  /** Without `to` the nearer end wins, a flick counts. Returns where it goes. */
  release(options?: { velocity?: number; to?: 0 | 1 }): 0 | 1;
}

export interface PushOptions {
  /** The touched element. `id` = its `data-morph`, the new screen has the same. */
  morph?: { id: string; rect: Rect };
  animate?: false;
}

export type BackStep = 'sheet' | 'screen' | 'tab' | 'blocked';

export const isSheet = (entry: Entry | SheetEntry): entry is SheetEntry => 'sheet' in entry;
export const stackOf = (nav: Nav): Entry[] => nav.stacks[nav.tabs[nav.world]];
export const screenOn = (nav: Nav): Entry => stackOf(nav).at(-1) as Entry;
export const topOf = (nav: Nav): Entry | SheetEntry => nav.sheets.at(-1) ?? screenOn(nav);

/** What back does: the sheet, the screen, the first tab, and then nothing (`null`: leave the app). */
export function backFrom(nav: Nav): { step: Exclude<BackStep, 'blocked'>; nav: Nav; motion: Motion } | null {
  if (nav.sheets.length) return { step: 'sheet', nav: { ...nav, sheets: nav.sheets.slice(0, -1) }, motion: { kind: 'sheet' } };
  const tab = nav.tabs[nav.world];
  const stack = nav.stacks[tab];
  if (stack.length > 1) {
    return { step: 'screen', nav: { ...nav, sheets: screenOn(nav).over ?? [], stacks: { ...nav.stacks, [tab]: stack.slice(0, -1) } }, motion: screenOn(nav).motion };
  }
  const first = firstTab(nav.world);
  if (tab !== first) return { step: 'tab', nav: { ...nav, tabs: { ...nav.tabs, [nav.world]: first } }, motion: { kind: 'none' } };
  return null;
}

/** The way out, step by step: `[nav, one back, two backs, …]`. */
export function wayBack(nav: Nav): Nav[] {
  const all = [nav];
  for (let step = backFrom(nav); step; step = backFrom(step.nav)) all.push(step.nav);
  return all;
}

const samePlace = (a: { name: string; params: object }, b: { name: string; params: object }) =>
  a.name === b.name && JSON.stringify(a.params) === JSON.stringify(b.params);

/** „Profil” is a word in the menu, not a page: it opens the panel of the person (cards.ts), over the tab that is on screen. */
export const PANEL_TAB: Tab = 'guest.me';
export const PANEL = 'me';
const isPanel = (sheet: SheetEntry): boolean => sheet.sheet === PANEL;
/** From here on the stack belongs to „Profil”: this screen was opened out of its panel. 0: none was. */
const outOfPanel = (stack: readonly Entry[]): number => Math.max(0, stack.findIndex(({ over }) => over?.some(isPanel)));

/** The tab the menu shows: „Profil” over its panel and over everything opened out of it, until another one is chosen. */
export const tabShown = (nav: Nav): Tab =>
  nav.world === 'guest' && (nav.sheets.some(isPanel) || outOfPanel(stackOf(nav))) ? PANEL_TAB : nav.tabs[nav.world];

/** A visual layer that never reports back must not leave a half-open door. */
const LONGEST_MS = 2000;
/** A flick is judged by where it would be after this long. */
const FLICK_S = 0.18;
const SAVED_VERSION = 1;
const clamp = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

export class Router {
  #seq = 0;
  #transitions = 0;
  #nav: Nav;
  #transition: Transition | null = null;
  #snapshot: Snapshot;
  #progress = 1;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #listeners = new Set<() => void>();
  #onProgress = new Set<(progress: number) => void>();
  #onReselect = new Set<(tab: Tab) => void>();
  #scroll = new Map<string, Record<string, number>>();
  #blocks = new Map<string, () => boolean>();
  readonly #touched: () => SheetSource | null;

  /** @param options.touched what the finger was on: a screen that does not name its source grows out of that */
  constructor(options: { world?: World; saved?: string | null; touched?: () => SheetSource | null } = {}) {
    this.#touched = options.touched ?? (() => null);
    this.#nav = this.#restore(options.saved ?? null) ?? this.#fresh(options.world ?? 'guest');
    this.#snapshot = { nav: this.#nav, transition: null };
  }

  /* ─── reading ─── */

  readonly snapshot = (): Snapshot => this.#snapshot;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  get nav(): Nav {
    return this.#nav;
  }
  get world(): World {
    return this.#nav.world;
  }
  get tab(): Tab {
    return this.#nav.tabs[this.#nav.world];
  }
  get screen(): Entry {
    return screenOn(this.#nav);
  }

  /* ─── going forward ─── */

  /** Opens a screen in the current tab. The same screen twice in a row (a double tap) opens once. */
  push<N extends RouteName>(name: N, ...[params, options]: [...ParamArgs<ParamsOf<N>>, options?: PushOptions]): void {
    const next = { name, params: (params ?? {}) as object };
    const panel = this.#nav.sheets.filter(isPanel);
    // The panel opens in every world, and what is in it belongs to the person: its bookings and letters live in the city.
    if (panel.length && this.world !== 'guest' && worldOf(name) === 'guest') return this.#toCity(next as Place, panel);
    this.#mustBeHere(name);
    if (isTab(name)) return this.open(next as Place);
    if (samePlace(this.screen, next) && !this.#nav.sheets.length) return;
    const { morph, animate } = (options ?? {}) as PushOptions;
    const motion: Motion = animate === false ? { kind: 'none' } : morph ? { kind: 'morph', ...morph } : this.#fromTouch();
    if (samePlace(this.screen, next)) return this.#go({ ...this.#nav, sheets: [] }, { kind: 'sheet' }, 'back');
    // What opens over the panel leads back to the panel.
    const entry = this.#entry(name, next.params, motion);
    this.#go(this.#withStack([...stackOf(this.#nav), panel.length ? { ...entry, over: panel } : entry]), motion, 'forward');
  }
  #toCity(place: Place, panel: SheetEntry[]): void {
    const rect = this.#touched()?.rect;
    const origin = rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
    if (isTab(place.name)) return this.open(place, { origin });
    const tab = this.#nav.tabs.guest;
    const below = this.#nav.stacks[tab].filter((entry) => !samePlace(entry, place));
    const entry = { ...this.#entry(place.name, place.params, { kind: 'push' }), over: panel };
    this.#go({ ...this.#nav, world: 'guest', sheets: [], stacks: { ...this.#nav.stacks, [tab]: [...below, entry] } }, { kind: 'flood', origin }, 'forward');
  }

  /** Puts another screen in place of this one: back does not return to it. */
  replace<N extends RouteName>(name: N, ...[params]: ParamArgs<ParamsOf<N>>): void {
    this.#mustBeHere(name);
    const stack = stackOf(this.#nav);
    if (stack.length === 1 || isTab(name)) return this.open({ name, params: params ?? {} } as Place);
    // What stood under the screen stays under the one that takes its place.
    const { motion, over } = this.screen;
    this.#go(this.#withStack([...stack.slice(0, -1), { ...this.#entry(name, (params ?? {}) as object, motion), ...(over && { over }) }]), { kind: 'none' }, 'forward');
  }

  /** The bottom bar. The tab that is already open goes to its beginning; there it says `reselect`. */
  select(tab: Tab): void {
    const panel = this.#nav.sheets.filter(isPanel);
    if (panel.length && this.world !== 'guest' && worldOf(tab) === 'guest') return this.#toCity({ name: tab, params: {} } as Place, panel);
    this.#mustBeHere(tab);
    const own = outOfPanel(stackOf(this.#nav));
    /** The same place without what „Profil” has put on it. */
    const below = own ? this.#withStack(stackOf(this.#nav).slice(0, own)) : this.#nav;
    if (tab === PANEL_TAB) {
      if (!this.#nav.sheets.some(isPanel)) {
        if (!own) return void this.openSheet(PANEL, {}, { restore: true, alone: true });
        if (this.#blocks.get(topOf(this.#nav).key)?.()) return;
        this.#go({ ...below, sheets: stackOf(this.#nav)[own]?.over ?? [] }, this.screen.motion, 'back');
      }
      return this.#onReselect.forEach((listener) => listener(tab));
    }
    if (tab !== this.tab) {
      // What was opened out of „Profil” does not wait in another tab, unless it holds words that nobody has saved.
      const left = this.#blocks.has(topOf(this.#nav).key) ? this.#nav : below;
      return this.#go({ ...left, sheets: [], tabs: { ...this.#nav.tabs, [this.world]: tab } }, { kind: 'none' }, 'forward');
    }
    if (own) {
      if (this.#blocks.get(topOf(this.#nav).key)?.()) return;
      return this.#go(below, { kind: 'none' }, 'forward');
    }
    const { motion } = this.screen;
    if (stackOf(this.#nav).length > 1) {
      // The same question as on the way back: a form does not lose its words under a tap on its own tab.
      if (this.#blocks.get(topOf(this.#nav).key)?.()) return;
      return this.#go(this.#withStack(stackOf(this.#nav).slice(0, 1)), motion, 'back');
    }
    if (this.#nav.sheets.length) return this.#go({ ...this.#nav, sheets: [] }, { kind: 'sheet' }, 'back');
    this.#onReselect.forEach((listener) => listener(tab));
  }
  onReselect(listener: (tab: Tab) => void): () => void {
    this.#onReselect.add(listener);
    return () => void this.#onReselect.delete(listener);
  }

  /**
   * Goes to a place in any world and tab, for links and notifications: what was open in that tab stays
   * underneath. The caller has checked that the person may enter the world (`Worlds.open`).
   */
  open(place: Place, options: { tab?: Tab; origin?: Point | null; animate?: false } = {}): void {
    const world = worldOf(place.name);
    const crossing = world !== this.world;
    if (place.name === PANEL_TAB) {
      if (!crossing) return this.select(PANEL_TAB);
      const sheet: SheetEntry = { key: this.#key(), sheet: PANEL, params: {}, restore: true };
      return this.#go({ ...this.#nav, world, sheets: [sheet] }, options.animate === false ? { kind: 'none' } : { kind: 'flood', origin: options.origin ?? null }, 'forward');
    }
    let tab: Tab;
    let stack: Entry[];
    if (isTab(place.name)) {
      tab = place.name;
      const root = this.#nav.stacks[tab][0] as Entry;
      // The tab keeps its key, so its scroll and whatever it has loaded.
      stack = [{ ...root, params: place.params }];
    } else {
      tab = options.tab && options.tab !== PANEL_TAB ? options.tab : this.#nav.tabs[world];
      const open = this.#nav.stacks[tab];
      const known = open.findIndex((entry) => samePlace(entry, place));
      stack = known >= 0 ? open.slice(0, known + 1) : [...open, this.#entry(place.name, place.params, options.animate === false ? { kind: 'push' } : this.#fromTouch())];
    }
    const before = this.#nav;
    const after: Nav = { world, tabs: { ...before.tabs, [world]: tab }, stacks: { ...before.stacks, [tab]: stack }, sheets: [] };
    if (options.animate === false) return this.#go(after, { kind: 'none' }, 'forward');
    if (crossing) return this.#go(after, { kind: 'flood', origin: options.origin ?? null }, 'forward');
    const deeper = stack.length > before.stacks[tab].length;
    this.#go(after, deeper ? (stack.at(-1) as Entry).motion : { kind: 'none' }, 'forward');
  }

  /** Changes the world. Everything stays as it was left there. */
  enter(world: World, origin: Point | null = null): void {
    if (world !== this.world) this.#go({ ...this.#nav, world, sheets: [] }, { kind: 'flood', origin }, 'forward');
  }

  /** New parameters for a screen that stays where it is, e.g. the chosen day. Nothing moves. */
  setParams<N extends RouteName>(entryKey: string, params: ParamsOf<N>): void {
    const change = (nav: Nav): Nav => {
      const tab = (Object.keys(nav.stacks) as Tab[]).find((name) => nav.stacks[name].some((entry) => entry.key === entryKey));
      if (!tab) return nav;
      const stack = nav.stacks[tab].map((entry) => (entry.key === entryKey ? { ...entry, params } : entry));
      return { ...nav, stacks: { ...nav.stacks, [tab]: stack } };
    };
    this.#nav = change(this.#nav);
    const moving = this.#transition;
    if (moving) this.#transition = { ...moving, before: change(moving.before), after: change(moving.after) };
    this.#emit();
  }

  /** Signing out: every stack back to its beginning, scroll forgotten. */
  reset(world: World = 'guest', tab: Tab = this.#nav.tabs[world]): void {
    const fresh = this.#fresh(world);
    this.#scroll.clear();
    this.#blocks.clear();
    this.#go({ ...fresh, tabs: { ...fresh.tabs, [world]: tab === PANEL_TAB ? firstTab(world) : tab } }, { kind: 'none' }, 'forward');
  }

  /** Forgets what was open in one world. */
  clearWorld(world: World): void {
    const fresh = this.#fresh(world);
    const stacks = { ...this.#nav.stacks };
    for (const tab of TABS[world]) stacks[tab] = fresh.stacks[tab];
    this.#go({ ...this.#nav, stacks, tabs: { ...this.#nav.tabs, [world]: firstTab(world) } }, { kind: 'none' }, 'forward');
  }

  /* ─── sheets (typed in sheets.ts) ─── */

  /** `replace`: in place of the sheet on top. `alone`: in place of all of them. */
  openSheet(sheet: string, params: object, options: { restore: boolean; replace?: boolean; alone?: boolean }): string {
    const top = this.#nav.sheets.at(-1);
    if (top && samePlace({ name: top.sheet, params: top.params }, { name: sheet, params })) return top.key;
    const source = this.#touched();
    const entry: SheetEntry = { key: this.#key(), sheet, params, restore: options.restore, ...(source && { source }) };
    const below = options.alone ? [] : options.replace ? this.#nav.sheets.slice(0, -1) : this.#nav.sheets;
    this.#go({ ...this.#nav, sheets: [...below, entry] }, { kind: 'sheet' }, 'forward');
    return entry.key;
  }

  /** Closes this sheet and everything over it. */
  closeSheet(key: string): void {
    const at = this.#nav.sheets.findIndex((sheet) => sheet.key === key);
    if (at >= 0) this.#go({ ...this.#nav, sheets: this.#nav.sheets.slice(0, at) }, { kind: 'sheet' }, 'back');
  }

  /* ─── going back ─── */

  /** One step back. `null`: there is nowhere to go, the app may close. */
  back(options: { animate?: false } = {}): BackStep | null {
    const step = backFrom(this.#nav);
    if (this.#blocks.get(topOf(this.#nav).key)?.()) return 'blocked';
    if (!step) return null;
    this.#go(step.nav, options.animate === false ? { kind: 'none' } : step.motion, 'back');
    return step.step;
  }

  /** Back over several screens of this tab at once, e.g. after a finished form. */
  pop(count = 1): void {
    const stack = stackOf(this.#nav);
    const left = Math.max(1, stack.length - count);
    const last = stack[left];
    if (last) this.#go({ ...this.#withStack(stack.slice(0, left)), sheets: last.over ?? [] }, last.motion, 'back');
  }

  /**
   * Unsaved changes: `ask` runs instead of going back while this screen or sheet is on top, by any way back
   * (button, system, finger). It returns true when it has taken over, e.g. asked "Porzucić zmiany?".
   */
  block(key: string, ask: () => boolean): () => void {
    this.#blocks.set(key, ask);
    return () => {
      if (this.#blocks.get(key) === ask) this.#blocks.delete(key);
    };
  }

  /**
   * A finger starts to close the top sheet, or to push the top screen away. `null`: there is nothing to close
   * this way, let the gesture go. The state changes only when `release` decides so. `slide`: the screen goes aside
   * under the finger, also one with unsaved changes; that one asks when the finger lets go of it far enough.
   */
  beginBack(what: 'screen' | 'sheet', slide = false): Gesture | null {
    const step = backFrom(this.#nav);
    if (step?.step !== what || (!slide && this.#blocks.has(topOf(this.#nav).key))) return null;
    const motion = slide ? ({ kind: 'slide' } as const) : step.motion.kind === 'none' ? ({ kind: 'push' } as const) : step.motion;
    this.#transition = this.#moving(this.#nav, step.nav, motion, 'back', 'hold');
    this.#setProgress(0);
    this.#emit();
    return this.#gesture(this.#transition);
  }

  /** Catches a transition that is moving by itself. Allowed at any moment, `null` when nothing moves. */
  grab(): Gesture | null {
    const moving = this.#transition;
    if (!moving || moving.motion.kind === 'flood') return null;
    this.#transition = { ...moving, phase: 'hold' };
    clearTimeout(this.#timer);
    this.#emit();
    return this.#gesture(this.#transition);
  }

  /* ─── the visual layer reports ─── */

  readonly progress = (): number => this.#progress;
  /** Called with every frame, by the finger or by the animation. React does not render because of it. */
  setProgress(id: number, progress: number): void {
    if (this.#transition?.id === id) this.#setProgress(clamp(progress));
  }
  onProgress(listener: (progress: number) => void): () => void {
    this.#onProgress.add(listener);
    return () => void this.#onProgress.delete(listener);
  }
  /** The animation of this transition has ended. An old number is ignored. */
  settle(id: number): void {
    if (this.#transition?.id !== id || this.#transition.phase === 'hold') return;
    clearTimeout(this.#timer);
    this.#setProgress(this.#transition.target);
    this.#transition = null;
    this.#emit();
  }

  /* ─── scroll ─── */

  scrollOf(entryKey: string, part = 'main'): number {
    return this.#scroll.get(entryKey)?.[part] ?? 0;
  }
  /** The screens of a world are about something else now: each starts from its top. */
  forgetScroll(world: World): void {
    for (const tab of TABS[world]) for (const { key } of this.#nav.stacks[tab]) this.#scroll.delete(key);
  }
  keepScroll(entryKey: string, top: number, part = 'main'): void {
    this.#scroll.set(entryKey, { ...this.#scroll.get(entryKey), [part]: Math.round(top) });
  }

  /* ─── memory ─── */

  /** Everything needed to come back to the same picture after the system killed the view. */
  save(): string {
    const nav = this.#nav;
    const living = new Set([...Object.values(nav.stacks).flat(), ...nav.sheets].map(({ key }) => key));
    const scroll = Object.fromEntries([...this.#scroll].filter(([key]) => living.has(key)));
    const waiting = nav.sheets.findIndex((sheet) => !sheet.restore);
    const sheets = waiting < 0 ? nav.sheets : nav.sheets.slice(0, waiting);
    return JSON.stringify({ v: SAVED_VERSION, seq: this.#seq, nav: { ...nav, sheets }, scroll });
  }

  /** Browser "forward": a state this router was in before. */
  revisit(nav: Nav, animate: boolean): void {
    this.#go({ ...nav, sheets: [] }, animate ? screenOn(nav).motion : { kind: 'none' }, 'forward');
  }

  /* ─── inside ─── */

  #key(): string {
    return `e${++this.#seq}`;
  }

  #entry(name: RouteName, params: object, motion: Motion): Entry {
    return { key: this.#key(), name, params, motion };
  }

  #fromTouch(): Motion {
    const source = this.#touched();
    return source ? { kind: 'morph', ...source } : { kind: 'push' };
  }

  #fresh(world: World): Nav {
    const stacks = {} as Record<Tab, Entry[]>;
    for (const tab of Object.values(TABS).flat()) stacks[tab] = [this.#entry(tab, {}, { kind: 'none' })];
    return { world, tabs: { guest: firstTab('guest'), biz: firstTab('biz'), admin: firstTab('admin') }, stacks, sheets: [] };
  }

  #restore(saved: string | null): Nav | null {
    if (!saved) return null;
    try {
      const { v, seq, nav, scroll } = JSON.parse(saved) as { v: number; seq: number; nav: Nav; scroll: Record<string, Record<string, number>> };
      const worlds = Object.keys(TABS) as World[];
      const whole =
        v === SAVED_VERSION &&
        Number.isSafeInteger(seq) &&
        worlds.includes(nav.world) &&
        Array.isArray(nav.sheets) &&
        worlds.every((world) => {
          const tabs: readonly Tab[] = TABS[world];
          return tabs.includes(nav.tabs[world]) && tabs.every((tab) => nav.stacks[tab][0]?.name === tab && nav.stacks[tab].every((e) => worldOf(e.name) === world));
        });
      if (!whole) return null;
      this.#seq = seq;
      this.#scroll = new Map(Object.entries(scroll));
      return nav.tabs.guest === PANEL_TAB ? { ...nav, tabs: { ...nav.tabs, guest: firstTab('guest') } } : nav;
    } catch {
      return null;
    }
  }

  #withStack(stack: Entry[]): Nav {
    return { ...this.#nav, sheets: [], stacks: { ...this.#nav.stacks, [this.tab]: stack } };
  }

  #mustBeHere(name: string): void {
    if (worldOf(name) !== this.world) throw new Error(`${name} is in another world: use worlds.enter or worlds.open`);
  }

  #moving(before: Nav, after: Nav, motion: Transition['motion'], direction: Transition['direction'], phase: Transition['phase']): Transition {
    clearTimeout(this.#timer);
    return { id: ++this.#transitions, motion, direction, from: topOf(before), to: topOf(after), before, after, phase, target: 1, velocity: 0 };
  }

  #go(after: Nav, motion: Motion, direction: Transition['direction']): void {
    clearTimeout(this.#timer);
    const before = this.#nav;
    this.#nav = after;
    this.#transition = motion.kind === 'none' ? null : this.#moving(before, after, motion, direction, 'run');
    this.#setProgress(this.#transition ? 0 : 1);
    this.#watch();
    this.#emit();
  }

  #gesture(held: Transition): Gesture {
    const { id } = held;
    const alive = () => this.#transition?.id === id && this.#transition.phase === 'hold';
    return {
      id,
      progress: this.#progress,
      direction: held.direction,
      motion: held.motion,
      move: (progress) => {
        if (!alive()) return false;
        this.#setProgress(clamp(progress));
        return true;
      },
      release: ({ velocity = 0, to } = {}) => {
        const moving = this.#transition;
        let target = to ?? (this.#progress + velocity * FLICK_S > 0.5 ? 1 : 0);
        if (!moving || !alive()) return target;
        // The same question as under the arrow; the screen springs back and asks it.
        if (target === 1 && moving.motion.kind === 'slide' && this.#blocks.get(topOf(moving.before).key)?.()) target = 0;
        if (!alive()) return target;
        this.#nav = target ? moving.after : moving.before;
        this.#transition = { ...moving, phase: 'run', target, velocity };
        this.#watch();
        this.#emit();
        return target;
      },
    };
  }

  #watch(): void {
    const id = this.#transition?.id;
    if (id === undefined) return;
    const timer = setTimeout(() => this.settle(id), LONGEST_MS);
    // In Node a waiting timer would keep the tests alive.
    if (typeof timer === 'object') timer.unref();
    this.#timer = timer;
  }

  #setProgress(progress: number): void {
    this.#progress = progress;
    this.#onProgress.forEach((listener) => listener(progress));
  }

  #emit(): void {
    this.#snapshot = { nav: this.#nav, transition: this.#transition };
    [...this.#listeners].forEach((listener) => listener());
  }
}

/* ──────────────────────────────────────────────────────── browser history ── */

/** `window.history`, or its copy in the tests. */
export interface HistoryPort {
  state(): unknown;
  push(state: unknown, url: string): void;
  replace(state: unknown, url: string): void;
  /** Answers later, with a `popstate`. */
  go(delta: number): void;
  /** `animated`: the browser has already shown its own slide. `state` is null for an address typed by hand. */
  listen(listener: (state: unknown, animated: boolean) => void): () => void;
}

/**
 * Keeps the browser's back button in step with `router.back()`, only outside the app. One history entry
 * stands for one step of `wayBack`. The router is always right; the browser is moved to match.
 */
export class HistorySync {
  readonly #run: string;
  /** Index of the entry that means "nothing to go back to". */
  #base = 0;
  #at = 0;
  #url: string;
  #navs: Nav[] = [];
  /** We asked the browser to move and it has not answered. */
  #moving = false;
  #reading = false;
  readonly #stop: (() => void)[];

  constructor(
    private readonly router: Router,
    private readonly port: HistoryPort,
    private readonly urlOf: (nav: Nav) => string,
    /** Somebody typed an address of ours in the same tab. */
    private readonly onTyped: () => void = () => {},
  ) {
    const known = this.#read(port.state());
    this.#run = known?.tapi ?? Math.random().toString(36).slice(2);
    this.#at = known?.i ?? 0;
    // After a reload the entries of the previous document are still there, and still ours.
    this.#base = known ? Math.max(0, known.i - (wayBack(router.nav).length - 1)) : 0;
    this.#url = known ? urlOf(router.nav) : '';
    this.port.replace({ tapi: this.#run, i: this.#at }, urlOf(router.nav));
    this.#url = urlOf(router.nav);
    this.#stop = [router.subscribe(() => this.#match()), port.listen((state, animated) => this.#popped(state, animated))];
    this.#match();
  }

  /** After signing out "forward" must not lead to what the previous person saw. */
  forget(): void {
    this.#navs = [];
  }

  stop(): void {
    this.#stop.forEach((stop) => stop());
  }

  #read(state: unknown): { tapi: string; i: number } | null {
    if (typeof state !== 'object' || state === null) return null;
    const { tapi, i } = state as Record<string, unknown>;
    return typeof tapi === 'string' && typeof i === 'number' ? { tapi, i } : null;
  }

  #match(): void {
    // A finger may still change its mind.
    if (this.#moving || this.#reading || this.router.snapshot().transition?.phase === 'hold') return;
    const way = wayBack(this.router.nav);
    const goal = this.#base + way.length - 1;
    const url = this.urlOf(this.router.nav);
    if (goal < this.#at) {
      this.#moving = true;
      this.port.go(goal - this.#at);
      return;
    }
    if (goal > this.#at) this.#navs.length = Math.min(this.#navs.length, this.#at + 1);
    while (this.#at < goal) {
      this.#at += 1;
      this.port.push({ tapi: this.#run, i: this.#at }, this.urlOf(way[goal - this.#at] as Nav));
      this.#url = url;
    }
    if (url !== this.#url) this.port.replace({ tapi: this.#run, i: this.#at }, url);
    this.#url = url;
    way.forEach((nav, back) => (this.#navs[goal - back] = nav));
  }

  #popped(state: unknown, animated: boolean): void {
    const known = this.#read(state);
    if (!known) {
      this.#moving = false;
      this.#at += 1;
      this.#base += 1;
      this.port.replace({ tapi: this.#run, i: this.#at }, this.urlOf(this.router.nav));
      this.onTyped();
      return;
    }
    const steps = known.i - this.#at;
    this.#at = known.i;
    if (this.#moving) {
      this.#moving = false;
      this.#url = '';
      return this.#match();
    }
    this.#reading = true;
    const quiet = animated ? { animate: false as const } : {};
    if (steps < 0) {
      for (let left = -steps; left > 0; left -= 1) {
        const step = this.router.back(quiet);
        if (step === null || step === 'blocked') break;
      }
      if (known.i < this.#base) this.#base = known.i;
    } else if (steps > 0) {
      const nav = this.#navs[known.i];
      if (nav) this.router.revisit(nav, !animated);
      else this.#base += steps;
    }
    this.#reading = false;
    this.#url = '';
    this.#match();
  }
}
