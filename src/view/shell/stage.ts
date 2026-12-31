/**
 * Everything that moves between screens. The router says what changes (`transition`), React draws the layers,
 * and this file moves them: springs without React, one frame loop that stops when nothing moves.
 *
 * One layer is always "the upper one": the screen or sheet that opens or closes. Its rectangle has four springs,
 * a finger may take hold of them at any moment and let go again, in both directions.
 */
import { flushSync } from 'react-dom';
import { boxOf, clearWindow, MorphPicture } from './morph';
import { PANEL, PANEL_TAB, screenOn, stackOf, type Entry, type Gesture, type Rect, type Router, type SheetEntry, type Snapshot, type Transition } from './router';
import { feel } from '../feel/feel';
import { boxPts, pathOf, pinPts, windowPath } from '../kit/okno/shape';
import type { Box } from '../motion/body';
import { calm, clamp, lerp, onDraw, smooth, Spring, SPRINGS, type Feel } from '../motion/spring';
import type { Barwa } from '../theme';
import { lightNow, wear } from './light';
import { boxIn, colourOf, elementOf, forgetTouch, lastTouched } from './source';
import { menu } from './menu';
import { TABS, type Tab } from './routes';

/** Screens with a blow of their own right after they arrive: two would be felt as one long buzz. */
const LANDS_BY_ITSELF: ReadonlySet<string> = new Set(['guest.stamp']);

const AXES = ['x', 'y', 'w', 'h'] as const;
type Kind = 'morph' | 'sheet';
/** Finger past this (px, with the flick counted in) closes. */
const CLOSES_PX = 150;
const SHEET_CLOSES_PX = 90;
const FLICK = 0.16;
/** How far down the bottom bar goes. */
const NAV_DOWN = 130;
const EDGE = 28;
/** A swipe over a tab: how far it has to come (px, with the flick counted in), how much an end without a neighbour gives. */
const SWIPES_PX = 58;
const END_GIVES = 0.22;
/** The icon of a tab as a small pin, px. */
const ICON = { w: 40, h: 42 };
const AIR = 30;
/** A tab is one colour until its window is wide enough to see a screen in it: before that it would be a torn piece of one. */
const TAB_DYE = [0.42, 0.82] as const;

/** One tab gives way to another: pulled across by a finger, or it grows out of its icon in the menu. */
interface Tabs {
  from: HTMLElement;
  /** Missing only while a finger pulls beyond the last tab, or towards one that was never opened. */
  to: HTMLElement | null;
  /** What stands in for a neighbour that was never opened. */
  stand: HTMLElement | null;
  side: 1 | -1;
  /** The whole width, under the finger. */
  wide: boolean;
  name: Tab | null;
  /** The icon it grows out of, and its colour over the page: the light of the screen itself, as soon as that is known. */
  home: Box;
  dye: HTMLElement | null;
  key: string;
  worn: Barwa | null;
}
interface Swipe {
  x: number;
  width: number;
}

/** The greatest distance between the first and the last corner of a sheet, in parts of its way. */
const LATE = 0.1;
const isSheet = (entry: Entry | SheetEntry): entry is SheetEntry => 'sheet' in entry;
export const upperOf = ({ direction, from, to }: Transition): Entry | SheetEntry => (direction === 'forward' ? to : from);

/** Rubber, for sheets: its first and its last corner (0–1), and how far a finger has pulled it down (px). */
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
  /** A sheet that came out of a face and not out of a pin. */
  round = false;
  /** The corner of a sheet at rest, px. */
  corner = 0;
  grown: ResizeObserver | null = null;
  /** A sheet begins and ends in the colour of the thing it came from. */
  dye: HTMLElement | null = null;
  /** How far under the edge of the paper what it says begins, px. */
  indent = 0;

  constructor(
    readonly key: string,
    readonly kind: Kind,
    readonly layer: HTMLElement,
    readonly body: HTMLElement,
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
  /** Stops where it is, under a finger. */
  hold(): void {
    for (const spring of [...Object.values(this.spring), ...Object.values(this.rubber)]) spring.set(spring.p);
  }
  aim(open: boolean, feeling: Feel): void {
    if (this.kind === 'sheet') {
      const { lead, lag, pull } = this.rubber;
      lead.tune(open ? SPRINGS.gum : SPRINGS.snap).to(open ? 1 : 0);
      lag.tune(open ? SPRINGS.lag : SPRINGS.snap).to(open ? 1 : 0);
      pull.tune(open ? SPRINGS.pop : SPRINGS.page).to(0);
      return;
    }
    const box = open ? this.opened : this.closed;
    for (const axis of AXES) this.spring[axis].tune(feeling).to(box[axis]);
  }
  /** 0 closed, 1 open. */
  get openness(): number {
    const { closed, opened, spring, rubber } = this;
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
  held: { gesture: Gesture; run: Run; way: 'down' | 'edge'; from: Box; /** Where a sheet had been pulled to already. */ pulled: number; x: number; y: number; far: boolean; caught: boolean } | null;
  given: boolean;
  /** Pulls the whole tab aside. */
  swipe: Swipe | null;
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
    frame.addEventListener('pointerdown', this.#down, { signal });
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
    if ((finger.held || finger.swipe) && event.cancelable) event.preventDefault();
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
    const thrown = Math.hypot(run.spring.x.v, run.spring.y.v) > 60;
    run.aim(opening, opening ? (transition.direction === 'back' ? SPRINGS.regrow : SPRINGS.grow) : thrown ? SPRINGS.fling : SPRINGS.shrink);
    this.#draw();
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
    if (motion.kind === 'sheet') {
      const lift = layer.parentElement?.getBoundingClientRect() ?? frame;
      const { source } = upper as SheetEntry;
      const home = source ? (elementOf(source.id, null)?.getBoundingClientRect() ?? source.rect) : this.iconRect((upper as SheetEntry).sheet === PANEL ? PANEL_TAB : this.router.tab);
      run = new Run(upper.key, 'sheet', layer, body, below, frame, boxIn(home, lift), boxOf(layer, lift));
      run.round = Math.abs(home.width - home.height) < 1 && source !== undefined;
      run.corner = Number.parseFloat(getComputedStyle(layer).borderTopLeftRadius) || 0;
      run.indent = body.offsetTop;
      if (layer.parentElement) {
        layer.parentElement.dataset.moves = '';
        run.dye = document.createElement('div');
        run.dye.className = 'dye sheet-dye';
        const block = source && elementOf(source.id, null);
        const colour = block && colourOf(block);
        if (colour) run.dye.style.backgroundColor = colour;
        else wear(run.dye, this.hueOf(this.router.tab));
        layer.parentElement.append(run.dye);
      }
      // What it says may arrive while it is still growing.
      run.grown = new ResizeObserver(() => (run.opened = boxOf(layer, lift)));
      run.grown.observe(layer);
    } else {
      // Nobody touched anything (a notification, an answer that came late): it comes out of the menu.
      const { rect, block } = motion.kind === 'morph' ? { rect: motion.rect, block: elementOf(motion.id, below) } : { rect: this.iconRect(this.router.tab), block: null };
      run = new Run(upper.key, 'morph', layer, body, below, frame, boxIn(rect, frame), full);
      const pin = motion.kind === 'push';
      run.picture = new MorphPicture(layer, body, below, calm() ? null : block, run.closed, frame, pin ? { pin } : {});
      run.closed = run.picture.home;
    }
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
    clearWindow(run.layer, run.body);
    run.layer.getAnimations().forEach((animation) => animation.effect instanceof KeyframeEffect && animation.effect.target === run.layer && animation.cancel());
    run.layer.style.transform = '';
    if (run.below) run.below.style.transform = run.below.style.opacity = '';
    if (run.kind !== 'sheet') return;
    const scrim = scrimOf(run.layer);
    if (scrim) scrim.style.opacity = '';
    run.dye?.remove();
    run.body.style.opacity = run.body.style.transform = run.body.style.transformOrigin = '';
    const lift = run.layer.parentElement;
    if (lift) {
      lift.style.clipPath = lift.style.translate = '';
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
      const q = run.openness;
      const forward = transition.direction === 'forward';
      this.#paint(run, q);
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
    this.#drawNav();
    if (this.#settling) {
      const k = this.#settle.p;
      this.#settling.style.transform = this.#settle.still ? '' : `scale(${lerp(0.982, 1, k)})`;
      if (this.#settle.still) this.#settling = null;
    }
  }

  #paint(run: Run, q: number): void {
    if (run.kind === 'morph') return run.picture?.draw(run.box, q);
    const { closed, opened, body, layer } = run;
    const [a, pull] = [run.rubber.lead.p, run.rubber.pull.p];
    // The far corners are late, never so late that the paper turns into a rag.
    const b = clamp(run.rubber.lag.p, a - LATE, a + LATE);
    const lift = layer.parentElement;
    const scrim = scrimOf(layer);
    if (scrim) scrim.style.opacity = String(q);
    if (!lift || calm()) return;
    // The nearest corner arrives first, the farthest one is late and swings over.
    const goal = boxPts(opened, run.corner);
    const start = run.round ? boxPts(closed, closed.w / 2) : closed.w > closed.h * 1.4 ? boxPts(closed, closed.h / 2) : pinPts(closed);
    const far = goal.map((v, i) => (i % 2 ? 0 : Math.hypot(start[i]! - v, start[i + 1]! - goal[i + 1]!)));
    const most = Math.max(1, ...far);
    const paper = goal.map((v, i) => lerp(start[i]!, v, lerp(a, b, clamp(far[i - (i % 2)]! / most, 0, 1) ** 2)));
    lift.style.clipPath = `path('${pathOf(paper)}')`;
    lift.style.translate = pull ? `0 ${pull.toFixed(1)}px` : '';
    // What it says grows and shrinks together with the paper, and the colour of the thing it came from lies over it at the small end.
    if (run.dye) run.dye.style.opacity = String(1 - smooth(a, 0.05, 0.34));
    // As wide as the paper at every moment: no line of it runs over the edge. The swing of the paper past its place is not for the words.
    const within = (shift: number, whole: number) => clamp(shift, Math.min(0, whole), Math.max(0, whole));
    const across = paper.filter((_, i) => i % 2 === 0);
    const [left, right, top] = [Math.min(...across), Math.max(...across), Math.min(...paper.filter((_, i) => i % 2))];
    const k = Math.min(1, (right - left) / opened.w);
    body.style.transformOrigin = '0 0';
    body.style.transform = `translate(${within((left + right - opened.w * k) / 2 - opened.x, closed.x - opened.x).toFixed(1)}px,${(within(top - opened.y, closed.y - opened.y) + run.indent * (k - 1)).toFixed(1)}px) scale(${k.toFixed(4)})`;
  }

  #drawNav(): void {
    const nav = this.#nav;
    if (!nav) return;
    const away = this.navAway.p;
    const y = away > 1 ? NAV_DOWN : NAV_DOWN * (away < 0 ? away * 0.3 : smooth(away, 0.02, 0.85));
    nav.style.transform = y ? `translateY(${y}px)` : '';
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
    this.#openTab(from, to, name, screenOn(nav).key);
  }

  /** Out of the button on the page that has asked for the tab; from the menu, and by itself, out of its icon. */
  #homeOf(name: Tab): Rect {
    const touched = lastTouched();
    if (!touched || elementOf(touched.id, null)?.closest('.nav')) return this.iconRect(name);
    forgetTouch();
    const { x, y, width, height } = touched.rect;
    return { x: x + width / 2 - ICON.w / 2, y: y + height / 2 - ICON.h / 2, width: ICON.w, height: ICON.h };
  }

  /** A tab opens like everything else: out of what was touched, first in its own colour. */
  #openTab(from: HTMLElement, to: HTMLElement, name: Tab, key: string): void {
    const frame = this.#frame;
    if (!frame) return;
    reveal(to);
    from.dataset.under = '';
    to.dataset.grows = '';
    const dye = document.createElement('div');
    dye.className = 'dye';
    const worn = lightNow(key) ?? this.hueOf(name);
    wear(dye, worn);
    to.append(dye);
    this.#tabs = { from, to, stand: null, side: 1, wide: false, name, home: boxIn(this.#homeOf(name), frame.getBoundingClientRect()), dye, key, worn };
    this.#tab.set(0).tune(SPRINGS.grow).to(1);
    this.#drawTabs();
  }

  #drawTabs(): void {
    const moving = this.#tabs;
    if (!moving) return;
    if (this.#tab.still && !this.#finger?.swipe) return this.#endTabs();
    const { from, to, stand, side, wide } = moving;
    const t = this.#tab.p;
    const k = clamp(t, 0, 1);
    const width = this.#frame?.clientWidth ?? 0;
    if (!wide) {
      const height = this.#frame?.clientHeight ?? 0;
      const { home } = moving;
      const box = { x: lerp(home.x, 0, t), y: lerp(home.y, 0, t), w: Math.max(4, lerp(home.w, width, t)), h: Math.max(4, lerp(home.h, height, t)) };
      if (to) to.style.clipPath = `path('${windowPath(box, smooth(t, 0, 0.7), lerp(20, AIR, k) * (1 - smooth(t, 0.9, 0.995)))}')`;
      if (!moving.dye) return;
      const light = lightNow(moving.key);
      if (light !== null && light !== moving.worn) wear(moving.dye, (moving.worn = light));
      moving.dye.style.opacity = String(1 - smooth(t, ...TAB_DYE));
      return;
    }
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
    moving.dye?.remove();
    for (const layer of [moving.from, moving.to]) {
      if (!layer) continue;
      layer.style.transform = layer.style.opacity = layer.style.clipPath = '';
      delete layer.dataset.swiped;
      delete layer.dataset.under;
      delete layer.dataset.grows;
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
    this.#tabs = { from, to, stand, side, wide: true, name, home: { x: 0, y: 0, w: 0, h: 0 }, dye: null, key: '', worn: null };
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
      const visible = seen.has(key) || layer === this.#tabs?.from || layer === this.#tabs?.to;
      if (visible) reveal(layer);
      else layer.dataset.away = '';
      layer.style.zIndex = key === upper?.key ? '7' : '';
      // The one that flies away can still be caught, what lies under a sheet cannot be reached.
      layer.inert = !visible || (nav.sheets.length > 0 && key !== upper?.key) || (key !== top && key !== upper?.key);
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
      this.#finger = null;
    }
    const finger: Finger = {
      id: event.pointerId, x: event.clientX, y: event.clientY, target: event.target,
      trail: [[event.clientX, event.clientY, event.timeStamp]], held: null, given: false, swipe: null,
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
    if (run && !arrived && !calm() && run.layer.contains(event.target)) {
      const gesture = this.router.grab();
      if (gesture) this.#take(finger, gesture, run, 'down', event.clientX, event.clientY, true);
    }
  };

  #take(finger: Finger, gesture: Gesture, run: Run, way: 'down' | 'edge', x: number, y: number, caught: boolean): void {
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
    if (!finger.held) this.#decide(finger, x, y);
    if (finger.swipe) return;
    if (finger.held) this.#pull(finger, x, y);
  }

  /** Is this a way back, or does the finger belong to the screen? Asked once. */
  #decide(finger: Finger, x: number, y: number): void {
    const dx = x - finger.x;
    const dy = y - finger.y;
    if (Math.hypot(dx, dy) < 6) return;
    finger.given = true;
    const { nav } = this.router;
    const what = nav.sheets.length ? 'sheet' : 'screen';
    const top = nav.sheets.at(-1)?.key ?? screenOn(nav).key;
    const layer = this.#layers.get(top);
    if (!layer?.contains(finger.target)) return;
    const left = this.#frame?.getBoundingClientRect().left ?? 0;
    const edge = what === 'screen' && finger.x - left < EDGE && dx > Math.abs(dy) && !finger.target.closest('[data-own-drag]');
    if (what === 'screen' && !this.router.snapshot().transition && Math.abs(dx) > Math.abs(dy) * 1.5 && stackOf(nav).length === 1 && this.#navGoal === 0 && !calm() && maySwipe(finger.target, layer)) {
      finger.given = false;
      return this.#startSwipe(finger, x, dx);
    }
    const down = dy > Math.abs(dx) * 1.2 && (what === 'sheet' || stackOf(nav).length > 1);
    if (!edge && (!down || !mayPull(finger.target, layer))) return;
    // React draws the screen underneath now, not after this event: the finger is already moving.
    const gesture = flushSync(() => this.router.beginBack(what));
    const run = this.#run;
    if (!gesture || !run) {
      if (gesture) gesture.release({ to: 0 });
      return;
    }
    finger.given = false;
    this.#take(finger, gesture, run, edge ? 'edge' : 'down', x, y, false);
  }

  #pull(finger: Finger, x: number, y: number): void {
    const held = finger.held;
    if (!held) return;
    const { run, from } = held;
    const dx = x - held.x;
    const dy = y - held.y;
    if (Math.hypot(dx, dy) > 6) this.#muteClick = true;
    if (run.kind === 'sheet') {
      const to = held.pulled + dy;
      run.rubber.pull.set(to < 0 ? to * 0.12 : to);
    } else {
      // The point under the finger stays under the finger; the screen gets smaller the further it goes.
      const d = Math.max(0, held.way === 'edge' ? dx : dy);
      const give = 1 - 1 / (1 + d / 420);
      const w = from.w * (1 - 0.42 * give);
      const h = from.h * (1 - 0.62 * give);
      const grip = { x: (held.x - run.frame.left - from.x) / from.w, y: (held.y - run.frame.top - from.y) / from.h };
      run.put({ x: x - run.frame.left - grip.x * w, y: held.way === 'edge' ? y - run.frame.top - grip.y * h : dy < 0 ? from.y + dy * 0.12 : from.y + d, w, h });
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
    return held.way === 'edge' ? dx : dy + (held.run.kind === 'sheet' ? held.pulled : 0);
  }
  #limit(run: Run): number {
    return run.kind === 'sheet' ? Math.min(SHEET_CLOSES_PX, run.opened.h * 0.4) : CLOSES_PX;
  }

  #up(event: PointerEvent, cancelled: boolean): void {
    const finger = this.#finger;
    if (!finger || finger.id !== event.pointerId) return;
    this.#finger = null;
    finger.target.removeEventListener('touchmove', this.#touch as EventListener);
    const { held, trail, swipe } = finger;
    if (!held && !swipe) return;
    const first = trail[0] ?? [finger.x, finger.y, 0];
    const last = trail.at(-1) ?? first;
    const seconds = Math.max(8, last[2] - first[2]) / 1000;
    const still = cancelled || event.timeStamp - last[2] > 80;
    const vx = still ? 0 : (last[0] - first[0]) / seconds;
    const vy = still ? 0 : (last[1] - first[1]) / seconds;
    if (swipe) return this.#dropTab(swipe, cancelled ? swipe.x : last[0], vx);
    if (!held) return;
    const dx = last[0] - held.x;
    const dy = last[1] - held.y;
    const { gesture, run } = held;
    const { transition } = this.router.snapshot();
    // Only touched, not pulled: it goes on to where it was going.
    const touched = held.caught && Math.hypot(dx, dy) < 6 && Math.hypot(vx, vy) < 60;
    if (held.caught) this.#muteClick = true;
    const v = held.way === 'edge' ? vx : vy;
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

function reveal(layer: HTMLElement): void {
  delete layer.dataset.away;
}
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
