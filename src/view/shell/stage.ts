/**
 * Everything that moves between screens. The router says what changes (`transition`), React draws the layers,
 * and this file moves them: springs without React, one frame loop that stops when nothing moves.
 *
 * One layer is always "the upper one": the screen or sheet that opens or closes. Its rectangle has four springs,
 * a finger may take hold of them at any moment and let go again, in both directions.
 */
import { flushSync } from 'react-dom';
import { coverOf, MorphPicture, Spot } from './morph';
import { PANEL, PANEL_TAB, screenOn, stackOf, type Entry, type Gesture, type Rect, type Router, type SheetEntry, type Snapshot, type Transition } from './router';
import { Film } from './film';
import { feel } from '../feel/feel';
import type { Barwa } from '../theme';
import type { Box } from '../motion/body';
import { move } from '../motion/lift';
import { calm, clamp, lerp, onDraw, smooth, Spring, SPRINGS, type Feel } from '../motion/spring';
import { pageAt, wayOf } from './pages';
import { boxIn, colourOf, elementOf, forgetTouch, lastTouched } from './source';
import { menu } from './menu';
import { TABS, type Tab } from './routes';

/** Screens with a blow of their own right after they arrive: two would be felt as one long buzz. */
const LANDS_BY_ITSELF: ReadonlySet<string> = new Set(['guest.stamp']);

const AXES = ['x', 'y', 'w', 'h'] as const;
type Kind = 'morph' | 'sheet' | 'slide';
/** Finger past this (px, with the flick counted in) closes. */
const CLOSES_PX = 150;
const SHEET_CLOSES_PX = 90;
const FLICK = 0.16;
/** How far down the bottom bar goes. */
const NAV_DOWN = 130;
/** Here the way back wins over what goes sideways by itself. */
const EDGE = 28;
/** By here a drag inside the screen has made up its mind (the 9 px of `useDrag`, and one event more). */
const DRAGS = 11;
/** A screen pushed aside: this part of the width is enough, and how far the one under it stands back. */
const GOES = 1 / 3;
const BEHIND = 0.24;
const BEHIND_FADES = 0.3;
/** How long an inner page that was pushed away may take to leave the document by itself. */
const LEAVES_MS = 450;
/** A swipe over a tab: how far it has to come (px, with the flick counted in), how much an end without a neighbour gives. */
const SWIPES_PX = 58;
const END_GIVES = 0.22;
/** The icon of a tab as a small pin, px. */
const ICON = { w: 40, h: 42 };
/**
 * A tab from the menu comes from the side where its door lies, and the one before steps a little back. Two ready pictures,
 * moved by the browser beside the page, so nothing that is being built at the moment can stop them.
 */
const COMES = { ms: 340, ease: 'cubic-bezier(0.22, 1, 0.36, 1)', pushes: 0.22, pales: 0.3 } as const;
/** Frames: first the menu alone answers the finger, then the new screen is drawn where nobody sees it, then both go. */
const DRAWN_AT = 2;
const GOES_AT = 3;

/** One tab gives way to another: pulled across by a finger, or called from the menu. */
interface Tabs {
  from: HTMLElement;
  /** Missing only while a finger pulls beyond the last tab, or towards one that was never opened. */
  to: HTMLElement | null;
  /** What stands in for a neighbour that was never opened. */
  stand: HTMLElement | null;
  side: 1 | -1;
  /** A finger has it, or has let it go. */
  wide: boolean;
  name: Tab | null;
  /** The new one is not drawn yet. */
  waits: boolean;
}
interface Swipe {
  x: number;
  width: number;
}

/** The greatest distance between the two springs of a sheet, in parts of its way, and how much of it is seen: wider and lower, then back. */
const LATE = 0.1;
const GIVES = 0.24;
/** How much of the swing past its place a sheet shows. */
const SWINGS = 0.3;
/** A sheet on its way, in parts of it: its colour is as big as it, the paper comes up in that, the colour goes. */
const SHEET = { covers: 0.62, rises: [0.34, 0.66], pales: [0.72, 0.95] } as const;
const isSheet = (entry: Entry | SheetEntry): entry is SheetEntry => 'sheet' in entry;
export const upperOf = ({ direction, from, to }: Transition): Entry | SheetEntry => (direction === 'forward' ? to : from);

/** Rubber, for sheets: what hurries and what is late (0–1), and how far a finger has pulled it down (px). */
interface Rubber {
  lead: Spring;
  lag: Spring;
  pull: Spring;
}

class Run {
  readonly spring = { x: new Spring(0), y: new Spring(0), w: new Spring(0), h: new Spring(0) };
  readonly rubber: Rubber = { lead: new Spring(0, SPRINGS.gum), lag: new Spring(0, SPRINGS.lag), pull: new Spring(0, SPRINGS.page) };
  picture: MorphPicture | null = null;
  closed: Box;
  opened: Box;
  landed = false;
  grown: ResizeObserver | null = null;
  /** A sheet begins and ends as the thing it came from: one flat piece in its colour. */
  spot: Spot | null = null;
  /** Going by itself it is played by the phone; under a finger it is drawn. */
  film: Film | null = null;
  /** What a sheet says has made it higher. */
  grew = false;

  constructor(
    readonly key: string,
    readonly kind: Kind,
    readonly layer: HTMLElement,
    readonly below: HTMLElement | null,
    readonly frame: DOMRect,
    closed: Box,
    opened: Box,
  ) {
    this.closed = closed;
    this.opened = opened;
  }

  get box(): Box {
    const { x, y, w, h } = this.spring;
    return { x: x.p, y: y.p, w: Math.max(4, w.p), h: Math.max(4, h.p) };
  }
  put(box: Box): void {
    for (const axis of AXES) this.spring[axis].set(box[axis]);
  }
  /** At once: open or closed. */
  jump(open: boolean): void {
    this.put(open ? this.opened : this.closed);
    this.rubber.lead.set(open ? 1 : 0);
    this.rubber.lag.set(open ? 1 : 0);
    this.rubber.pull.set(0);
  }
  /** Out of the hands of the phone, just as it looks now. */
  cut(): void {
    this.film?.stop();
    this.film = null;
  }
  /** Stops where it is, under a finger. */
  hold(): void {
    this.cut();
    for (const spring of [...Object.values(this.spring), ...Object.values(this.rubber)]) spring.set(spring.p);
  }
  get springs(): Spring[] {
    return this.kind === 'sheet' ? Object.values(this.rubber) : this.kind === 'slide' ? [this.spring.x] : Object.values(this.spring);
  }
  /** Everything that is drawn on the way. */
  get pieces(): HTMLElement[] {
    if (this.picture) return this.picture.pieces;
    const sheet = this.kind === 'sheet' ? [this.layer.parentElement, scrimOf(this.layer), this.spot?.el] : [];
    return [this.layer, this.below, ...sheet].filter((piece): piece is HTMLElement => Boolean(piece));
  }
  aim(open: boolean, feeling: Feel): void {
    if (this.kind === 'sheet') {
      const { lead, lag, pull } = this.rubber;
      lead.tune(open ? SPRINGS.gum : SPRINGS.snap).to(open ? 1 : 0);
      lag.tune(open ? SPRINGS.lag : SPRINGS.snap).to(open ? 1 : 0);
      pull.tune(open ? SPRINGS.pop : SPRINGS.page).to(0);
      return;
    }
    if (this.kind === 'slide') return void this.spring.x.tune(open ? SPRINGS.regrow : SPRINGS.fling).to(open ? 0 : this.closed.x * 1.2);
    const box = open ? this.opened : this.closed;
    for (const axis of AXES) this.spring[axis].tune(feeling).to(box[axis]);
  }
  /** 0 closed, 1 open. */
  get openness(): number {
    const { closed, opened, spring, rubber } = this;
    if (this.kind === 'slide') return clamp(1 - spring.x.p / Math.max(1, closed.x), 0, 1);
    if (this.kind === 'morph') return clamp((spring.h.p - closed.h) / Math.max(1, opened.h - closed.h), 0, 1);
    return clamp(rubber.lead.p, 0, 1) * (1 - 0.6 * clamp(rubber.pull.p / opened.h, 0, 1));
  }
  arrived(open: boolean): boolean {
    if (this.kind === 'sheet') {
      const { lead, lag, pull } = this.rubber;
      // On the way out the last bit happens inside the thing it came from: nobody waits for that.
      if (!open) return lead.p < 0.03 && lag.p < 0.05;
      return [lead, lag].every(({ p, v }) => Math.abs(p - 1) < 0.004 && Math.abs(v) < 0.08) && Math.abs(pull.p) < 0.6 && Math.abs(pull.v) < 14;
    }
    if (this.kind === 'slide') return open ? Math.abs(this.spring.x.p) < 0.6 && Math.abs(this.spring.x.v) < 24 : this.spring.x.p >= this.closed.x;
    const box = open ? this.opened : this.closed;
    const near = open ? 0.6 : 3;
    return AXES.every((axis) => Math.abs(this.spring[axis].p - box[axis]) < near && Math.abs(this.spring[axis].v) < near * 24);
  }
}

interface Finger {
  id: number;
  x: number;
  y: number;
  target: Element;
  trail: [x: number, y: number, at: number][];
  /** What it holds, once it is clear what the finger wants. */
  held: { gesture: Gesture; run: Run; way: 'down' | 'side'; from: Box; /** Where a sheet had been pulled to already. */ pulled: number; x: number; y: number; far: boolean; caught: boolean } | null;
  given: boolean;
  /** Nobody on the way up has kept the touch to himself: then the only thing left to it is the way back. */
  heard: boolean;
  /** Somebody inside the screen has caught it (`useDrag` of the kit does when it starts). */
  taken: boolean;
  /** It has gone far enough for whoever could want it, and only the next move decides. */
  asked: boolean;
  /** Pulls the whole tab aside. */
  swipe: Swipe | null;
  /** Pushes a page inside a screen away: where the finger took it. */
  page: number | null;
}
/** A page inside a screen on its way (pages.ts). */
interface Inner {
  el: HTMLElement;
  way: NonNullable<ReturnType<typeof wayOf>>;
  width: number;
  /** Where it was when the finger took it. */
  from: number;
  goes: boolean;
  far: boolean;
}

export class Stage {
  #frame: HTMLElement | null = null;
  #nav: HTMLElement | null = null;
  #layers = new Map<string, HTMLElement>();
  #run: Run | null = null;
  #shown: string | null = null;
  #seen: Snapshot | null = null;
  /** 0 = in place, 1 = below the edge of the screen. */
  readonly navAway = new Spring(0);
  #navGoal = 0;
  #held = false;
  readonly #navMayStand: (nav: Snapshot['nav']) => boolean;
  #corner: HTMLElement | null = null;
  readonly #tab = new Spring(1);
  #tabs: Tabs | null = null;
  /** Says how a tab is coloured. */
  hueOf: (tab: Tab) => Barwa = () => 'guest';
  readonly #settle = new Spring(1);
  #settling: HTMLElement | null = null;
  #finger: Finger | null = null;
  #muteClick = false;
  readonly #aside = new Spring(0);
  #inner: Inner | null = null;
  /** Our own word to what had the finger before us. */
  #taking = false;

  /** @param standIn draws the neighbour that a finger pulls in before its screen was ever opened */
  constructor(private readonly router: Router, navMayStand: (nav: Snapshot['nav']) => boolean, private readonly standIn: (tab: Tab) => HTMLElement = () => document.createElement('div')) {
    this.#navMayStand = navMayStand;
    onDraw(() => this.#draw());
  }

  /* ─── what React gives ─── */

  readonly layer = (key: string) => (element: HTMLElement | null) => {
    if (element) this.#layers.set(key, element);
    else this.#layers.delete(key);
  };
  readonly nav = (element: HTMLElement | null): void => {
    this.#nav = element;
    if (element) this.#drawNav();
  };
  /** Search and the face: they stand on tabs only. */
  readonly corner = (element: HTMLElement | null): void => {
    this.#corner = element;
    if (element) this.#stack();
  };
  /** The icon of a tab in the menu as a small pin: tabs come out of it, and everything that nobody touched. */
  iconRect(tab: Tab): Rect {
    const icon = this.#nav?.querySelector(`[data-tab="${tab}"] .nav-icon`)?.getBoundingClientRect();
    const [x, y] = icon?.width ? [icon.x + icon.width / 2, icon.y + icon.height / 2] : [window.innerWidth / 2, window.innerHeight - 60];
    return { x: x - ICON.w / 2, y: y - ICON.h / 2, width: ICON.w, height: ICON.h };
  }

  attach(frame: HTMLElement): () => void {
    this.#frame = frame;
    const stop = new AbortController();
    const { signal } = stop;
    // Before anybody else: a picture of another screen swallows its touches, and a finger on it may still go back.
    window.addEventListener('pointerdown', (event) => event.target instanceof Element && frame.contains(event.target) && this.#down(event), { signal, capture: true });
    frame.addEventListener('pointerdown', (event) => void (this.#finger?.id === event.pointerId && (this.#finger.heard = true)), { signal });
    // A touch is caught by what it touched from the beginning; anything else means a drag has begun there.
    frame.addEventListener('gotpointercapture', (event) => void (this.#finger?.id === event.pointerId && event.target !== this.#finger.target && event.target !== frame && (this.#finger.taken = true)), { signal });
    frame.addEventListener('pointermove', (event) => this.#move(event.pointerId, event.clientX, event.clientY, event.timeStamp), { signal });
    frame.addEventListener('pointerup', (event) => this.#up(event, false), { signal });
    frame.addEventListener('pointercancel', (event) => this.#up(event, true), { signal });
    // The browser would start scrolling and take the finger away: the first move decides whose it is.
    frame.addEventListener('touchmove', this.#touch, { signal, passive: false });
    frame.addEventListener(
      'click',
      (event) => {
        if (!this.#muteClick) return;
        this.#muteClick = false;
        event.preventDefault();
        event.stopPropagation();
      },
      { signal, capture: true },
    );
    window.addEventListener('resize', this.#resized, { signal });
    return () => stop.abort();
  }

  #touch = (event: TouchEvent): void => {
    const touch = event.touches[0];
    const finger = this.#finger;
    if (!touch || !finger || event.touches.length > 1) return;
    this.#move(finger.id, touch.clientX, touch.clientY, event.timeStamp);
    if ((finger.held || finger.swipe || finger.page !== null) && event.cancelable) event.preventDefault();
  };

  #resized = (): void => {
    const { transition } = this.router.snapshot();
    if (transition && this.#run) {
      this.#drop();
      this.router.settle(transition.id);
    }
  };

  /* ─── the router has changed: called in a layout effect, when the new layers are in the document ─── */

  sync(snapshot: Snapshot): void {
    const before = this.#seen;
    this.#seen = snapshot;
    const { nav, transition } = snapshot;
    const goal = this.#navMayStand(nav) ? 0 : 1;
    if (transition && transition.motion.kind !== 'flood') {
      this.#follow(transition);
    } else {
      this.#drop();
      const now = screenOn(nav).key;
      const tabbed = !transition && before !== null && !before.transition && before.nav.world === nav.world && before.nav.tabs[nav.world] !== nav.tabs[nav.world];
      if (tabbed) this.#changeTab(before.nav, nav);
      else if (this.#shown !== now) this.#endTabs();
      this.#shown = now;
      if (!this.#held && this.navAway.t !== goal) {
        this.navAway.tune(SPRINGS.tap).to(goal);
      }
    }
    this.#navGoal = goal;
    this.#stack();
  }

  /** After a change of world: the new one comes the last bit nearer and its bar rises. */
  arrive(): void {
    this.#endTabs();
    this.#settling = this.#layers.get(screenOn(this.router.nav).key) ?? null;
    this.#shown = screenOn(this.router.nav).key;
    if (calm()) return;
    this.#settle.set(0).tune(SPRINGS.flood).to(1);
    this.navAway.set(1).tune(SPRINGS.tap).to(this.#navMayStand(this.router.nav) ? 0 : 1);
    if (this.#navMayStand(this.router.nav)) menu.enter();
  }

  /** During the opening the menu waits below the edge of the glass; then it comes up and the ball of the welcome falls on it. */
  holdNav(held: boolean): void {
    this.#held = held;
    if (held) this.navAway.set(1);
    else {
      this.navAway.tune(SPRINGS.tap).to(this.#navGoal);
      if (!this.#navGoal) menu.enter();
    }
  }

  #follow(transition: Transition): void {
    const upper = upperOf(transition);
    const opening = (transition.direction === 'forward') === (transition.target === 1);
    let run = this.#run;
    if (run?.key !== upper.key) {
      this.#drop();
      this.#endTabs();
      run = this.#start(transition, upper, transition.direction === 'forward');
      if (!run) return this.router.settle(transition.id);
      this.#run = run;
    }
    if (transition.phase === 'hold') return;
    run.landed = false;
    if (calm()) {
      // Nothing flies: the upper layer only fades, and the browser plays that.
      const held = run.openness < 1;
      if (opening) run.jump(true);
      run.layer.animate([{ opacity: opening && !(held && transition.direction === 'back') ? 0 : 1 }, { opacity: opening ? 1 : 0 }], { duration: 180, fill: 'forwards' }).finished.then(
        () => this.router.snapshot().transition?.id === transition.id && this.#finish(),
        () => {},
      );
      this.#draw();
      return;
    }
    run.cut();
    const thrown = Math.hypot(run.spring.x.v, run.spring.y.v) > 60;
    run.aim(opening, opening ? (transition.direction === 'back' ? SPRINGS.regrow : SPRINGS.grow) : thrown ? SPRINGS.fling : SPRINGS.shrink);
    this.#shoot(run, opening);
    this.#draw();
  }

  /** Draws the whole way in advance and lets the phone play it. */
  #shoot(run: Run, opening: boolean): void {
    run.cut();
    run.grew = false;
    run.picture?.take(run.openness);
    run.film = new Film(run.springs, run.pieces, () => this.#paint(run, run.openness), () => run.arrived(opening));
  }

  #start(transition: Transition, upper: Entry | SheetEntry, fromClosed: boolean): Run | null {
    const layer = this.#layers.get(upper.key);
    const body = layer?.querySelector<HTMLElement>(':scope > .layer-body');
    if (!layer || !body || !this.#frame) return null;
    const frame = this.#frame.getBoundingClientRect();
    const lowerKey = isSheet(upper) ? null : screenOn(transition.direction === 'forward' ? transition.before : transition.after).key;
    const below = lowerKey ? (this.#layers.get(lowerKey) ?? null) : null;
    if (below) reveal(below);
    reveal(layer);
    const full: Box = { x: 0, y: 0, w: frame.width, h: frame.height };
    const { motion } = transition;
    let run: Run;
    if (motion.kind === 'slide') {
      run = new Run(upper.key, 'slide', layer, below, frame, { ...full, x: frame.width }, full);
      layer.dataset.aside = '';
    } else if (motion.kind === 'sheet') {
      const lift = layer.parentElement?.getBoundingClientRect() ?? frame;
      const { source, sheet } = upper as SheetEntry;
      const home = source ? (elementOf(source.id, null)?.getBoundingClientRect() ?? source.rect) : this.iconRect(sheet === PANEL ? PANEL_TAB : this.router.tab);
      run = new Run(upper.key, 'sheet', layer, below, frame, boxIn(home, lift), placeOf(layer));
      if (layer.parentElement && !calm()) {
        layer.parentElement.dataset.moves = '';
        const { closed, opened } = run;
        // Out of a face a circle, out of something long its own round ends, out of anything else the pin of the logo.
        const round = source !== undefined && Math.abs(closed.w - closed.h) < 1;
        const pin = !round && closed.w <= closed.h * 1.4;
        const corner = Math.min(closed.w, closed.h) / 2;
        const block = source && elementOf(source.id, null);
        const paint = sheet !== PANEL && block && colourOf(block);
        run.spot = new Spot(closed, sheet === PANEL ? coverOf(pin, closed, corner, opened) : opened, pin, corner, sheet === PANEL ? null : paint ? { paint } : { hue: this.hueOf(this.router.tab) });
        layer.before(run.spot.el);
      }
      // What it says may arrive while it is still growing.
      run.grown = new ResizeObserver(() => {
        const now = placeOf(layer);
        run.grew ||= now.h !== run.opened.h || now.y !== run.opened.y;
        run.opened = now;
      });
      run.grown.observe(layer);
    } else {
      // Nobody touched anything (a notification, an answer that came late): it comes out of the menu.
      const { rect, block } = motion.kind === 'morph' ? { rect: motion.rect, block: elementOf(motion.id, below) } : { rect: this.iconRect(this.router.tab), block: null };
      run = new Run(upper.key, 'morph', layer, below, frame, boxIn(rect, frame), full);
      const pin = motion.kind === 'push';
      run.picture = new MorphPicture(layer, body, below, calm() ? null : block, run.closed, frame, pin ? { pin } : {});
      run.closed = run.picture.home;
    }
    if (!calm()) for (const moved of [layer, below]) if (moved) moved.dataset.flies = '';
    run.jump(!fromClosed);
    return run;
  }

  /** Puts everything back into the hands of the style sheet. */
  #drop(): void {
    const run = this.#run;
    if (!run) return;
    this.#run = null;
    run.hold();
    run.grown?.disconnect();
    run.picture?.remove();
    for (const moved of [run.layer, run.below]) delete moved?.dataset.flies;
    delete run.layer.dataset.aside;
    stopOwn(run.layer);
    run.layer.style.transform = run.layer.style.transformOrigin = run.layer.style.opacity = '';
    if (run.below) run.below.style.transform = run.below.style.opacity = '';
    if (run.kind !== 'sheet') return;
    const scrim = scrimOf(run.layer);
    if (scrim) scrim.style.opacity = '';
    run.spot?.el.remove();
    const lift = run.layer.parentElement;
    if (lift) {
      lift.style.translate = '';
      delete lift.dataset.moves;
    }
  }

  #finish(): void {
    const { transition } = this.router.snapshot();
    if (!transition) return this.#drop();
    // `settle` tells React, and `sync` then drops the run together with the layer.
    if (transition.phase === 'run') this.router.settle(transition.id);
  }

  /* ─── drawing ─── */

  #draw(): void {
    const run = this.#run;
    const { transition } = this.router.snapshot();
    if (run && transition && transition.motion.kind !== 'flood') {
      const forward = transition.direction === 'forward';
      run.film?.sync();
      const news = run.picture?.hasNews(run.openness) || run.grew;
      if (run.film && news) this.#shoot(run, forward === (transition.target === 1));
      else if (news) {
        run.picture?.take(run.openness);
        run.grew = false;
      }
      const q = run.openness;
      if (!run.film) this.#paint(run, q);
      this.router.setProgress(transition.id, forward ? q : 1 - q);
      const was = this.#navMayStand(transition.before) ? 0 : 1;
      const will = this.#navMayStand(transition.after) ? 0 : 1;
      if (was !== will && run.kind !== 'sheet' && !this.#held) this.navAway.set(lerp(was, will, forward ? q : 1 - q));
      if (transition.phase === 'run' && !calm()) {
        const opening = forward === (transition.target === 1);
        if (!run.landed && (opening ? q > 0.985 : q < 0.06)) {
          run.landed = true;
          if (!opening || run.kind === 'sheet' || !LANDS_BY_ITSELF.has(screenOn(transition.after).name)) feel(opening ? 'zatrzask' : 'klocek');
        }
        if (run.arrived(opening)) this.#finish();
      }
    }
    this.#drawTabs();
    this.#drawInner();
    this.#drawNav();
    if (this.#settling) {
      const k = this.#settle.p;
      this.#settling.style.transform = this.#settle.still ? '' : `scale(${lerp(0.982, 1, k)})`;
      if (this.#settle.still) this.#settling = null;
    }
  }

  #paint(run: Run, q: number): void {
    if (run.kind === 'morph') return run.picture?.draw(run.box, q);
    if (run.kind === 'slide') {
      const width = run.closed.x;
      run.layer.style.transform = `translateX(${clamp(run.spring.x.p, 0, width).toFixed(1)}px)`;
      if (!run.below) return;
      run.below.style.transform = `translateX(${(-BEHIND * width * q).toFixed(1)}px)`;
      run.below.style.opacity = String(1 - BEHIND_FADES * q);
      return;
    }
    const { closed, opened, layer } = run;
    const [lead, pull] = [run.rubber.lead.p, run.rubber.pull.p];
    const late = clamp(run.rubber.lag.p - lead, -LATE, LATE);
    const lift = layer.parentElement;
    const scrim = scrimOf(layer);
    if (scrim) scrim.style.opacity = String(q);
    if (!lift || calm()) return;
    const a = lead > 1 ? 1 + (lead - 1) * SWINGS : Math.max(0, lead);
    lift.style.translate = pull ? `0 ${pull.toFixed(1)}px` : '';
    run.spot?.draw(smooth(a, 0, SHEET.covers), smooth(a, 0, 0.1) * (1 - smooth(a, ...SHEET.pales)));
    // The paper goes from the middle of the thing to its own place, a little wider while its lower edge is late.
    const size = 1 - (1 - lerp(closed.w, opened.w, a) / opened.w) * 0.5;
    const [sx, sy] = [size * (1 - late * GIVES), size * (1 + late * GIVES)];
    const x = lerp(closed.x + closed.w / 2, opened.x + opened.w / 2, a) - (opened.w * sx) / 2 - opened.x;
    const y = lerp(closed.y + closed.h / 2, opened.y + opened.h / 2, a) - (opened.h * sy) / 2 - opened.y;
    layer.style.transformOrigin = '0 0';
    layer.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    layer.style.opacity = smooth(a, ...SHEET.rises).toFixed(3);
  }

  #drawNav(): void {
    const nav = this.#nav;
    if (!nav) return;
    const away = this.navAway.p;
    const y = away > 1 ? NAV_DOWN : NAV_DOWN * (away < 0 ? away * 0.3 : smooth(away, 0.02, 0.85));
    if (y) move(nav, `translateY(${y.toFixed(1)}px)`);
    else nav.style.transform = '';
    nav.style.visibility = away > 0.9 ? 'hidden' : '';
  }

  /* ─── tabs ─── */

  #changeTab(before: Snapshot['nav'], nav: Snapshot['nav']): void {
    const from = this.#layers.get(screenOn(before).key);
    const to = this.#layers.get(screenOn(nav).key);
    if (!from || !to) return this.#endTabs();
    const name = nav.tabs[nav.world];
    const moving = this.#tabs;
    // The finger has already pulled it half in: go on from there, with the real screen under the stand-in.
    if (moving?.name === name && moving.from === from && !calm()) {
      if (moving.stand) {
        const { stand } = moving;
        stand.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease', fill: 'forwards' }).finished.then(() => stand.remove(), () => stand.remove());
      }
      if (moving.wide) to.dataset.swiped = '';
      this.#tabs = { ...moving, to, stand: null };
      this.#tab.to(1);
      this.#drawTabs();
      return;
    }
    this.#endTabs();
    if (calm()) {
      to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
      return;
    }
    const tabs: readonly Tab[] = TABS[nav.world];
    this.#openTab(from, to, tabs.indexOf(name) > tabs.indexOf(before.tabs[nav.world]) ? 1 : -1, name);
  }

  #openTab(from: HTMLElement, to: HTMLElement, side: 1 | -1, name: Tab): void {
    // A button on a page has been used up: nothing that opens later by itself comes out of it.
    const touched = lastTouched();
    if (touched && !elementOf(touched.id, null)?.closest('.nav')) forgetTouch();
    const moving: Tabs = { from, to, stand: null, side, wide: false, name, waits: true };
    this.#tabs = moving;
    let frame = 0;
    const next = () => {
      if (this.#tabs !== moving) return;
      frame += 1;
      if (frame === DRAWN_AT) {
        // At its own place, over the old one and too pale to be seen: now it is drawn, and nothing of it has to be later.
        moving.waits = false;
        to.dataset.comes = from.dataset.goes = '';
        to.style.opacity = '0.01';
        reveal(to);
      }
      if (frame < GOES_AT) return void requestAnimationFrame(next);
      to.style.opacity = '';
      const how = { duration: COMES.ms, easing: COMES.ease, fill: 'both' } as const;
      from.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-side * COMES.pushes * 100}%)`, opacity: 1 - COMES.pales }], how);
      to.animate([{ transform: `translateX(${side * 100}%)` }, { transform: 'none' }], how).finished.then(
        () => this.#tabs === moving && this.#endTabs(),
        () => {},
      );
    };
    requestAnimationFrame(next);
  }

  /** Pulled across by a finger. */
  #drawTabs(): void {
    const moving = this.#tabs;
    if (!moving?.wide) return;
    if (this.#tab.still && !this.#finger?.swipe) return this.#endTabs();
    const { from, to, stand, side } = moving;
    const t = this.#tab.p;
    const k = clamp(t, 0, 1);
    const width = this.#frame?.clientWidth ?? 0;
    const small = 1 - 0.035 * smooth(k, 0, 0.4);
    from.style.transform = `translateX(${-side * t * width}px) scale(${small})`;
    from.style.opacity = String(1 - 0.3 * k);
    const comes = `translateX(${side * (1 - t) * width}px) scale(${lerp(0.94, 1, k)})`;
    if (to) to.style.transform = comes;
    if (stand) stand.style.transform = comes;
  }

  #endTabs(): void {
    const moving = this.#tabs;
    if (!moving) return;
    this.#tabs = null;
    moving.stand?.remove();
    for (const layer of [moving.from, moving.to]) {
      if (!layer) continue;
      stopOwn(layer);
      layer.style.transform = layer.style.opacity = '';
      delete layer.dataset.swiped;
      delete layer.dataset.comes;
      delete layer.dataset.goes;
    }
    this.#stack();
  }

  /** The finger goes sideways over a tab: the neighbour comes along. */
  #startSwipe(finger: Finger, x: number, dx: number): void {
    const { nav } = this.router;
    const from = this.#layers.get(screenOn(nav).key);
    const frame = this.#frame;
    if (!from || !frame) return;
    this.#endTabs();
    const tabs: readonly Tab[] = TABS[nav.world];
    const at = tabs.indexOf(nav.tabs[nav.world]);
    const side = dx < 0 ? 1 : -1;
    // „Profil” is not a page but the panel of the face: it is pulled out of its icon, never from the side.
    const next = tabs[at + side];
    const name = next && next !== PANEL_TAB ? next : null;
    const known = name ? nav.stacks[name].at(-1) : undefined;
    const to = known ? (this.#layers.get(known.key) ?? null) : null;
    let stand: HTMLElement | null = null;
    if (name && !to) {
      stand = this.standIn(name);
      from.parentElement?.append(stand);
    }
    if (to) {
      reveal(to);
      to.dataset.swiped = '';
    }
    this.#tabs = { from, to, stand, side, wide: true, name, waits: false };
    this.#tab.set(0);
    finger.swipe = { x, width: frame.clientWidth };
    this.#frame?.setPointerCapture?.(finger.id);
    this.#muteClick = true;
  }

  #pullTab(swipe: Swipe, x: number): void {
    const moving = this.#tabs;
    if (!moving) return;
    // Towards the neighbour it was started for; the other way there is only a little give.
    const way = -moving.side * (x - swipe.x);
    const open = moving.name !== null && way > 0;
    const t = (open ? way : way * END_GIVES) / swipe.width;
    this.#tab.set(t);
    menu.lean(open ? moving.side * t : 0);
  }

  #dropTab(swipe: Swipe, x: number, v: number): void {
    const moving = this.#tabs;
    if (!moving) return;
    const way = -moving.side * (x - swipe.x);
    const speed = -moving.side * v;
    const goes = moving.name !== null && way > 0 && way + speed * FLICK > SWIPES_PX && speed > -200;
    this.#tab.tune(SPRINGS.tab).to(goes ? 1 : 0, speed / swipe.width);
    if (!goes || !moving.name) return menu.back();
    feel('zatrzask');
    this.router.select(moving.name);
  }

  /* ─── a page inside a screen ─── */

  #startInner(finger: Finger, page: HTMLElement, x: number): boolean {
    const way = wayOf(page);
    if (!way || !mayGoBack(finger.target, page, false)) return false;
    this.#endInner();
    this.#inner = { el: page, way, width: page.clientWidth, from: 0, goes: false, far: false };
    page.dataset.aside = '';
    if (way.held) flushSync(() => way.held?.(true));
    this.#aside.set(0);
    finger.given = false;
    this.#tellOwner(finger);
    this.#holdInner(finger, x);
    return true;
  }
  #holdInner(finger: Finger, x: number): void {
    const inner = this.#inner;
    if (!inner) return;
    inner.goes = false;
    inner.from = this.#aside.p;
    this.#aside.set(inner.from);
    finger.page = x;
    this.#muteClick = true;
    this.#frame?.setPointerCapture?.(finger.id);
  }
  #pullInner(began: number, x: number): void {
    const inner = this.#inner;
    if (!inner) return;
    this.#aside.set(clamp(inner.from + x - began, 0, inner.width));
    const far = this.#aside.p > inner.width * GOES;
    if (far === inner.far) return;
    inner.far = far;
    feel(far ? 'prog' : 'przeskok');
  }
  #dropInner(dx: number, v: number): void {
    const inner = this.#inner;
    if (!inner) return;
    const goes = inner.from + dx + v * FLICK > inner.width * GOES && v > -200;
    if (goes) feel('rozped');
    if (goes && inner.way.asks) {
      this.#muteClick = false;
      inner.way.back();
    }
    inner.goes = goes && !inner.way.asks;
    this.#aside.tune(inner.goes ? SPRINGS.fling : SPRINGS.regrow).to(inner.goes ? inner.width * 1.2 : 0, v);
  }
  #drawInner(): void {
    const inner = this.#inner;
    if (!inner) return;
    const x = clamp(this.#aside.p, 0, inner.width);
    inner.el.style.transform = `translateX(${x.toFixed(1)}px)`;
    if (this.#finger && this.#finger.page !== null) return;
    if (inner.goes ? x < inner.width && !this.#aside.still : !this.#aside.still) return;
    if (!inner.goes) return this.#endInner();
    const { el, way } = inner;
    this.#inner = null;
    this.#aside.set(0);
    this.#muteClick = false;
    feel('klocek');
    if (way.arrow) el.style.visibility = 'hidden';
    flushSync(() => way.back());
    const clear = () => {
      el.style.transform = el.style.visibility = '';
      delete el.dataset.aside;
      way.held?.(false);
    };
    if (way.arrow && el.isConnected) setTimeout(clear, LEAVES_MS);
    else clear();
  }
  #endInner(): void {
    const inner = this.#inner;
    if (!inner) return;
    this.#inner = null;
    this.#aside.set(0);
    inner.el.style.transform = '';
    delete inner.el.dataset.aside;
    inner.way.held?.(false);
  }

  /** What listened to the finger so far hears that it has gone: a strip at its start, a button that gave way. */
  #tellOwner(finger: Finger): void {
    this.#taking = true;
    finger.target.dispatchEvent(new PointerEvent('pointercancel', { pointerId: finger.id, bubbles: true }));
    this.#taking = false;
  }

  /** Who can be seen, and who can be touched. */
  #stack(): void {
    const { nav, transition } = this.router.snapshot();
    const top = screenOn(nav).key;
    const upper = transition && transition.motion.kind !== 'flood' ? upperOf(transition) : null;
    const seen = new Set([top]);
    // During a flood too: the old screen stands until the colour has covered it and React has taken it away.
    if (transition) seen.add(screenOn(transition.before).key).add(screenOn(transition.after).key);
    for (const [key, layer] of this.#layers) {
      if (layer.dataset.sheet !== undefined) {
        layer.inert = key !== nav.sheets.at(-1)?.key && key !== upper?.key;
        continue;
      }
      const visible = (seen.has(key) || layer === this.#tabs?.from || layer === this.#tabs?.to) && !(this.#tabs?.waits && layer === this.#tabs.to);
      if (visible) reveal(layer);
      else layer.dataset.away = '';
      // One that goes aside stays under search, which both screens have, and over the panel it may lead back to.
      layer.style.zIndex = key === upper?.key ? (transition?.motion.kind === 'slide' ? '5' : '7') : '';
      // The one that flies away can still be caught, what lies under a sheet cannot be reached.
      layer.inert = !(visible || layer === this.#tabs?.to) || (nav.sheets.length > 0 && key !== upper?.key) || (key !== top && key !== upper?.key);
    }
    if (this.#nav) this.#nav.inert = !this.#navMayStand(nav);
    if (this.#corner) this.#corner.inert = nav.sheets.length > 0 || stackOf(nav).length > 1;
  }

  /* ─── the finger ─── */

  #down = (event: PointerEvent): void => {
    this.#muteClick = false;
    if (event.button || !(event.target instanceof Element)) return;
    if (this.#finger) {
      if (!event.isPrimary) return;
      // Its end never reached us (the element it touched was gone).
      this.#finger.held?.gesture.release({ to: 0 });
      if (this.#finger.swipe) this.#dropTab(this.#finger.swipe, this.#finger.swipe.x, 0);
      if (this.#finger.page !== null) this.#dropInner(0, 0);
      this.#finger = null;
    }
    const finger: Finger = {
      id: event.pointerId, x: event.clientX, y: event.clientY, target: event.target,
      trail: [[event.clientX, event.clientY, event.timeStamp]], held: null, given: false, heard: false, taken: false, asked: false, swipe: null, page: null,
    };
    this.#finger = finger;
    // Touches keep going to the element they began on, also when React has taken it out of the document
    // (a placeholder that got its screen): then they never reach the frame.
    if (event.pointerType === 'touch') event.target.addEventListener('touchmove', this.#touch as EventListener, { passive: false });
    // A moving screen stops under the finger at once.
    const run = this.#run;
    // One that has as good as arrived looks ready, so a tap on it is a tap on a button. A pull still takes it, see #decide.
    const { transition } = this.router.snapshot();
    const arrived = transition !== null && transition.phase === 'run' && (transition.direction === 'forward') === (transition.target === 1) && (run?.openness ?? 0) > 0.96;
    // A screen in flight is smaller than the glass: a finger beside it catches it too.
    if (run && !arrived && !calm() && (run.layer.contains(event.target) || (run.kind === 'morph' && event.target.matches('.layers, .frame')))) {
      const gesture = this.router.grab();
      if (gesture) this.#take(finger, gesture, run, run.kind === 'slide' ? 'side' : 'down', event.clientX, event.clientY, true);
    }
    if (this.#inner && !this.#aside.still && this.#inner.el.contains(event.target)) this.#holdInner(finger, event.clientX);
  };

  #take(finger: Finger, gesture: Gesture, run: Run, way: 'down' | 'side', x: number, y: number, caught: boolean): void {
    run.hold();
    finger.held = { gesture, run, way, from: run.box, pulled: run.rubber.pull.p, x, y, far: false, caught };
    this.#frame?.setPointerCapture?.(finger.id);
  }

  #move(id: number, x: number, y: number, at: number): void {
    const finger = this.#finger;
    if (!finger || finger.id !== id || finger.given) return;
    finger.trail.push([x, y, at]);
    while (finger.trail.length > 2 && at - (finger.trail[0]?.[2] ?? at) > 90) finger.trail.shift();
    if (finger.swipe) return this.#pullTab(finger.swipe, x);
    if (finger.page !== null) return this.#pullInner(finger.page, x);
    if (!finger.held) this.#decide(finger, x, y);
    if (finger.swipe || finger.page !== null) return;
    if (finger.held) this.#pull(finger, x, y);
  }

  /** Is this a way back, or does the finger belong to the screen? Asked once. */
  #decide(finger: Finger, x: number, y: number): void {
    const dx = x - finger.x;
    const dy = y - finger.y;
    const aside = dx > Math.abs(dy) * 1.2;
    // To the right a little sooner: the browser must not have begun with something of its own.
    if (Math.hypot(dx, dy) < (aside ? 4 : 6)) return;
    const { nav } = this.router;
    const page = aside ? pageAt(finger.target) : null;
    const top = nav.sheets.at(-1)?.key ?? screenOn(nav).key;
    const layer = this.#layers.get(top);
    const left = this.#frame?.getBoundingClientRect().left ?? 0;
    const back = aside && !nav.sheets.length && layer?.contains(finger.target) && stackOf(nav).length > 1 ? mayGoBack(finger.target, layer, finger.x - left < EDGE) : false;
    if (back === 'after') {
      // A row that opens to the left, a card that can be carried: it is asked first, at the distance where it makes up its mind.
      if (finger.taken) return void (finger.given = true);
      if (dx < DRAGS) return;
      if (!finger.asked) return void (finger.asked = true);
    }
    finger.given = true;
    if (page && !this.#run && this.#startInner(finger, page, x)) return;
    const what = nav.sheets.length ? 'sheet' : 'screen';
    if (!layer?.contains(finger.target)) return;
    const side = back !== false;
    if (!side && !finger.heard) return;
    if (what === 'screen' && !this.router.snapshot().transition && Math.abs(dx) > Math.abs(dy) * 1.5 && stackOf(nav).length === 1 && this.#navGoal === 0 && !calm() && maySwipe(finger.target, layer)) {
      finger.given = false;
      return this.#startSwipe(finger, x, dx);
    }
    const down = dy > Math.abs(dx) * 1.2 && (what === 'sheet' || stackOf(nav).length > 1);
    if (!side && (!down || !mayPull(finger.target, layer))) return;
    // React draws the screen underneath now, not after this event: the finger is already moving.
    const gesture = flushSync(() => this.router.beginBack(what, side));
    const run = this.#run;
    if (!gesture || !run) {
      if (gesture) gesture.release({ to: 0 });
      return;
    }
    finger.given = false;
    if (side) this.#tellOwner(finger);
    this.#take(finger, gesture, run, side ? 'side' : 'down', x, y, false);
  }

  #pull(finger: Finger, x: number, y: number): void {
    const held = finger.held;
    if (!held) return;
    const { run, from } = held;
    const dx = x - held.x;
    const dy = y - held.y;
    if (Math.hypot(dx, dy) > 6) this.#muteClick = true;
    if (run.kind === 'slide') {
      run.spring.x.set(clamp(from.x + dx, 0, run.closed.x));
    } else if (run.kind === 'sheet') {
      const to = held.pulled + dy;
      run.rubber.pull.set(to < 0 ? to * 0.12 : to);
    } else {
      // The point under the finger stays under the finger; the screen gets smaller the further it goes.
      const d = Math.max(0, dy);
      const give = 1 - 1 / (1 + d / 420);
      const w = from.w * (1 - 0.42 * give);
      const h = from.h * (1 - 0.62 * give);
      const grip = { x: (held.x - run.frame.left - from.x) / from.w, y: (held.y - run.frame.top - from.y) / from.h };
      run.put({ x: x - run.frame.left - grip.x * w, y: dy < 0 ? from.y + dy * 0.12 : from.y + d, w, h });
    }
    const far = this.#distance(held, dx, dy) > this.#limit(run) * 0.87;
    if (far !== held.far) {
      held.far = far;
      feel(far ? 'prog' : 'przeskok');
    }
    const q = run.openness;
    held.gesture.move(held.gesture.direction === 'forward' ? q : 1 - q);
  }

  #distance(held: NonNullable<Finger['held']>, dx: number, dy: number): number {
    return held.way === 'side' ? held.from.x + dx : dy + (held.run.kind === 'sheet' ? held.pulled : 0);
  }
  #limit(run: Run): number {
    if (run.kind === 'slide') return run.closed.x * GOES;
    return run.kind === 'sheet' ? Math.min(SHEET_CLOSES_PX, run.opened.h * 0.4) : CLOSES_PX;
  }

  #up(event: PointerEvent, cancelled: boolean): void {
    const finger = this.#finger;
    if (this.#taking || !finger || finger.id !== event.pointerId) return;
    this.#finger = null;
    finger.target.removeEventListener('touchmove', this.#touch as EventListener);
    const { held, trail, swipe, page } = finger;
    if (!held && !swipe && page === null) return;
    const first = trail[0] ?? [finger.x, finger.y, 0];
    const last = trail.at(-1) ?? first;
    const seconds = Math.max(8, last[2] - first[2]) / 1000;
    const still = cancelled || event.timeStamp - last[2] > 80;
    const vx = still ? 0 : (last[0] - first[0]) / seconds;
    const vy = still ? 0 : (last[1] - first[1]) / seconds;
    if (swipe) return this.#dropTab(swipe, cancelled ? swipe.x : last[0], vx);
    if (page !== null) return this.#dropInner(cancelled ? 0 : last[0] - page, vx);
    if (!held) return;
    const dx = last[0] - held.x;
    const dy = last[1] - held.y;
    const { gesture, run } = held;
    const { transition } = this.router.snapshot();
    // Only touched, not pulled: it goes on to where it was going.
    const touched = held.caught && Math.hypot(dx, dy) < 6 && Math.hypot(vx, vy) < 60;
    if (held.caught) this.#muteClick = true;
    const v = held.way === 'side' ? vx : vy;
    const closes = this.#distance(held, dx, dy) + v * FLICK > this.#limit(run) && v > -200;
    if (!touched && run.kind === 'sheet') run.rubber.pull.v = vy;
    else if (!touched) {
      run.spring.x.v = vx;
      run.spring.y.v = vy;
    }
    const forward = gesture.direction === 'forward';
    const to = touched ? (transition?.target ?? 1) : closes === forward ? 0 : 1;
    if (closes && !touched) feel('rozped');
    gesture.release({ to, velocity: 0 });
  }
}

/** What the browser plays on a layer itself, not on the things in it. */
function stopOwn(layer: HTMLElement): void {
  for (const animation of layer.getAnimations()) if (animation.effect instanceof KeyframeEffect && animation.effect.target === layer) animation.cancel();
}
function reveal(layer: HTMLElement): void {
  delete layer.dataset.away;
}
/** Where a sheet lies in its room when nothing moves it. */
const placeOf = ({ offsetLeft, offsetTop, offsetWidth, offsetHeight }: HTMLElement): Box => ({ x: offsetLeft, y: offsetTop, w: offsetWidth, h: offsetHeight });
const scrimOf = (sheet: HTMLElement): HTMLElement | null => sheet.closest('.sheet-room')?.querySelector<HTMLElement>('.scrim') ?? null;

/** Sideways belongs to the frame unless something under the finger moves sideways by itself: a row of chips, a slider, the map. */
function maySwipe(target: Element, layer: HTMLElement): boolean {
  for (let node: Element | null = target; node && node !== layer; node = node.parentElement) {
    if (node.matches('input, textarea, select, canvas, [data-own-drag], [data-noswipe], [contenteditable]')) return false;
    const looks = getComputedStyle(node);
    // `useDrag` of the kit says with this style that sideways is its own.
    if (/^(none|pan-y)$/.test(looks.touchAction)) return false;
    if (node.scrollWidth > node.clientWidth + 1 && /auto|scroll/.test(looks.overflowX)) return false;
  }
  return true;
}

/**
 * To the right is the way back, unless something under the finger goes sideways by itself and is not at its start: a list
 * says so by its scroll, everything else with `data-at-start`. From the very edge of the glass it is the way back over almost
 * everything, as the phone does it, so a screen that is all balls or a map has one too.
 */
function mayGoBack(target: Element, within: HTMLElement, edge: boolean): boolean | 'after' {
  let answer: true | 'after' = true;
  for (let node: Element | null = target; node && node !== within; node = node.parentElement) {
    if (node.hasAttribute('data-at-start')) continue;
    if (node.matches('input[type=range], [data-noswipe], [role=dialog], [contenteditable]')) return false;
    if (node === document.activeElement && node.matches('input, textarea')) return false;
    if (edge) continue;
    if (node.matches('canvas, [data-own-drag]')) return false;
    const { overflowX, overflowY, touchAction } = getComputedStyle(node);
    if (node.scrollWidth > node.clientWidth + 1 && /auto|scroll/.test(overflowX)) {
      if (node.scrollLeft > 1) return false;
      continue;
    }
    // A strip whose first word is the chosen one.
    if (node.matches('[role=radiogroup], [role=tablist]') && node.querySelector('[role=radio], [role=tab]')?.matches('[aria-checked=true], [aria-selected=true]')) continue;
    // `useDrag` writes it on the element itself, and may say that to the right is not its way.
    if (node !== target && node instanceof HTMLElement && node.style.touchAction === 'pan-y') {
      answer = 'after';
      continue;
    }
    // A page that only says that it scrolls up and down, and a button that gives way under a finger, do not go sideways.
    if (touchAction === 'none' || (touchAction === 'pan-y' && !/auto|scroll/.test(overflowY) && !node.matches('button, a'))) return false;
  }
  return answer;
}

/** Down belongs to the frame when every list under the finger is at its beginning and nobody wants it more. */
function mayPull(target: Element, layer: HTMLElement): boolean {
  for (let node: Element | null = target; node && node !== layer; node = node.parentElement) {
    if (node.matches('input[type=range], textarea, [data-own-drag], canvas')) return false;
    // `useDrag` of the kit says with this style that up and down are its own.
    if (/^(none|pan-x)$/.test(getComputedStyle(node).touchAction)) return false;
    if (node.scrollTop > 0 && node.scrollHeight > node.clientHeight + 1) return false;
  }
  return true;
}
