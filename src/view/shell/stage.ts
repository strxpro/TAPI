/**
 * Everything that moves between screens. The router says what changes (`transition`), React draws the layers,
 * and this file moves them: springs without React, one frame loop that stops when nothing moves.
 *
 * One layer is always "the upper one": the screen or sheet that opens or closes. Its rectangle has four springs,
 * a finger may take hold of them at any moment and let go again, in both directions.
 */
import { flushSync } from 'react-dom';
import { boxOf, clearWindow, MorphPicture, paintWindow } from './morph';
import { screenOn, type Entry, type Gesture, type Router, type SheetEntry, type Snapshot, type Transition } from './router';
import { feel } from '../feel/feel';
import type { Box } from '../motion/body';
import { calm, clamp, lerp, onDraw, smooth, Spring, SPRINGS, wake, type Feel } from '../motion/spring';

/** Screens with a blow of their own right after they arrive: two would be felt as one long buzz. */
const LANDS_BY_ITSELF: ReadonlySet<string> = new Set(['guest.stamp']);

const AXES = ['x', 'y', 'w', 'h'] as const;
type Kind = 'morph' | 'push' | 'sheet';
/** Finger past this (px, with the flick counted in) closes. */
const CLOSES_PX = 150;
const FLICK = 0.16;
/** How far down the bottom bar goes. */
const NAV_DOWN = 190;
const EDGE = 28;

const isSheet = (entry: Entry | SheetEntry): entry is SheetEntry => 'sheet' in entry;
export const upperOf = ({ direction, from, to }: Transition): Entry | SheetEntry => (direction === 'forward' ? to : from);

class Run {
  readonly spring = { x: new Spring(0), y: new Spring(0), w: new Spring(0), h: new Spring(0) };
  picture: MorphPicture | null = null;
  closed: Box;
  opened: Box;
  landed = false;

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
  aim(box: Box, feeling: Feel): void {
    for (const axis of AXES) this.spring[axis].tune(feeling).to(box[axis]);
  }
  /** 0 closed, 1 open. */
  get openness(): number {
    const { closed, opened, spring } = this;
    if (this.kind === 'morph') return clamp((spring.h.p - closed.h) / Math.max(1, opened.h - closed.h), 0, 1);
    const axis = this.kind === 'push' ? 'x' : 'y';
    return clamp((spring[axis].p - closed[axis]) / (opened[axis] - closed[axis] || 1), 0, 1);
  }
  near(box: Box): boolean {
    return AXES.every((axis) => Math.abs(this.spring[axis].p - box[axis]) < 0.6 && Math.abs(this.spring[axis].v) < 14);
  }
}

interface Finger {
  id: number;
  x: number;
  y: number;
  target: Element;
  trail: [x: number, y: number, at: number][];
  /** What it holds, once it is clear what the finger wants. */
  held: { gesture: Gesture; run: Run; way: 'down' | 'edge'; from: Box; x: number; y: number; far: boolean; caught: boolean } | null;
  given: boolean;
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
  /** The arriving tab takes its room from the leaving one, sideways. */
  readonly #tab = new Spring(1);
  #tabs: { from: HTMLElement; to: HTMLElement; side: 1 | -1 } | null = null;
  readonly #settle = new Spring(1);
  #settling: HTMLElement | null = null;
  #finger: Finger | null = null;
  #muteClick = false;

  constructor(private readonly router: Router, navMayStand: (nav: Snapshot['nav']) => boolean) {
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
    if (finger.held && event.cancelable) event.preventDefault();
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
      if (tabbed) this.#slideTabs(before.nav, nav);
      else if (this.#shown !== now) this.#endTabs();
      this.#shown = now;
      if (!this.#held && this.navAway.t !== goal) {
        this.navAway.tune(SPRINGS.tap).to(goal);
      }
    }
    this.#navGoal = goal;
    this.#stack();
  }

  /** After a flood: the new world grows from 96.5 % and the ball bounces in. */
  arrive(): void {
    this.#endTabs();
    this.#settling = this.#layers.get(screenOn(this.router.nav).key) ?? null;
    this.#shown = screenOn(this.router.nav).key;
    if (calm()) return;
    this.#settle.set(0).tune(SPRINGS.flood).to(1);
    this.navAway.set(1).tune(SPRINGS.tap).to(this.#navMayStand(this.router.nav) ? 0 : 1);
  }

  /** During the opening the bar waits below the edge. */
  holdNav(held: boolean): void {
    this.#held = held;
    if (held) this.navAway.set(1);
    else this.navAway.tune(SPRINGS.tap).to(this.#navGoal);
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
    const goal = opening ? run.opened : run.closed;
    if (calm()) {
      // Nothing flies: the upper layer only fades, and the browser plays that.
      const held = run.openness < 1;
      if (opening) run.put(run.opened);
      run.layer.animate([{ opacity: opening && !(held && transition.direction === 'back') ? 0 : 1 }, { opacity: opening ? 1 : 0 }], { duration: 180, fill: 'forwards' }).finished.then(
        () => this.router.snapshot().transition?.id === transition.id && this.#finish(),
        () => {},
      );
      this.#draw();
      return;
    }
    const thrown = Math.hypot(run.spring.x.v, run.spring.y.v) > 60;
    run.aim(goal, opening ? (transition.direction === 'back' ? SPRINGS.regrow : SPRINGS.grow) : thrown ? SPRINGS.fling : SPRINGS.shrink);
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
      const box = boxOf(layer, frame);
      run = new Run(upper.key, 'sheet', layer, body, below, frame, { ...box, y: frame.height + 8 }, box);
    } else if (motion.kind === 'morph') {
      const { rect } = motion;
      const block = below?.querySelector<HTMLElement>(`[data-morph="${CSS.escape(motion.id)}"]`) ?? null;
      const home = { x: rect.x - frame.left, y: rect.y - frame.top, w: rect.width, h: rect.height };
      run = new Run(upper.key, 'morph', layer, body, below, frame, home, full);
      run.picture = new MorphPicture(layer, body, below, calm() ? null : block, home, frame);
      run.closed = run.picture.home;
    } else {
      run = new Run(upper.key, 'push', layer, body, below, frame, { ...full, x: frame.width }, full);
    }
    run.put(fromClosed ? run.closed : run.opened);
    return run;
  }

  /** Puts everything back into the hands of the style sheet. */
  #drop(): void {
    const run = this.#run;
    if (!run) return;
    this.#run = null;
    for (const axis of AXES) run.spring[axis].set(run.spring[axis].p);
    run.picture?.remove();
    clearWindow(run.layer, run.body);
    run.layer.getAnimations().forEach((animation) => animation.effect instanceof KeyframeEffect && animation.effect.target === run.layer && animation.cancel());
    run.layer.style.transform = '';
    if (run.below) run.below.style.transform = '';
    const scrim = run.kind === 'sheet' ? scrimOf(run.layer) : null;
    if (scrim) scrim.style.opacity = '';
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
      if (run.kind !== 'sheet' && !this.#held) this.navAway.set(lerp(was, will, forward ? q : 1 - q));
      if (transition.phase === 'run' && !calm()) {
        const opening = forward === (transition.target === 1);
        if (!run.landed && (opening ? q > 0.985 : q < 0.06)) {
          run.landed = true;
          if (!opening || run.kind === 'sheet' || !LANDS_BY_ITSELF.has(screenOn(transition.after).name)) feel(opening ? 'zatrzask' : 'klocek');
        }
        if (run.near(opening ? run.opened : run.closed)) this.#finish();
      }
    }
    this.#drawTabs();
    this.#drawNav();
    if (this.#settling) {
      const k = this.#settle.p;
      this.#settling.style.transform = this.#settle.still ? '' : `scale(${lerp(0.965, 1, k)})`;
      if (this.#settle.still) this.#settling = null;
    }
  }

  #paint(run: Run, q: number): void {
    const { box, frame, layer, body, below } = run;
    if (run.kind === 'morph' && run.picture) return run.picture.draw(box, q);
    if (run.kind === 'push') {
      paintWindow(layer, body, box, frame, 46 * smooth(1 - q, 0, 0.12));
      // The screen underneath gives up its room from the side the new one comes from.
      if (below) {
        below.style.transformOrigin = '0 50%';
        below.style.transform = `scaleX(${lerp(1, 0.72, q)})`;
      }
      return;
    }
    layer.style.transform = `translateY(${box.y - run.opened.y}px)`;
    const scrim = scrimOf(layer);
    if (scrim) scrim.style.opacity = String(q);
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

  #slideTabs(before: Snapshot['nav'], nav: Snapshot['nav']): void {
    const from = this.#layers.get(screenOn(before).key);
    const to = this.#layers.get(screenOn(nav).key);
    if (!from || !to) return this.#endTabs();
    const order = Object.keys(nav.stacks);
    const side = order.indexOf(nav.tabs[nav.world]) > order.indexOf(before.tabs[nav.world]) ? 1 : -1;
    const moving = this.#tabs;
    // Back to the tab that is just leaving: turn around where we are.
    const start = moving?.from === to && moving.to === from ? 1 - this.#tab.p : 0;
    this.#endTabs();
    if (calm()) {
      to.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
      return;
    }
    this.#tabs = { from, to, side };
    this.#tab.set(start).tune(SPRINGS.tab).to(1);
    this.#drawTabs();
  }

  #drawTabs(): void {
    const moving = this.#tabs;
    if (!moving) return;
    if (this.#tab.still) return this.#endTabs();
    const t = clamp(this.#tab.p, 0.001, 0.999);
    moving.to.style.transformOrigin = moving.side > 0 ? '100% 0' : '0 0';
    moving.from.style.transformOrigin = moving.side > 0 ? '0 0' : '100% 0';
    moving.to.style.transform = `scaleX(${t})`;
    moving.from.style.transform = `scaleX(${1 - t})`;
  }

  #endTabs(): void {
    const moving = this.#tabs;
    if (!moving) return;
    this.#tabs = null;
    for (const layer of [moving.from, moving.to]) layer.style.transform = layer.style.transformOrigin = '';
    this.#stack();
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
      const visible = seen.has(key) || layer === this.#tabs?.from;
      if (visible) reveal(layer);
      else layer.dataset.away = '';
      layer.style.zIndex = key === upper?.key ? '6' : '';
      // The one that flies away can still be caught, what lies under a sheet cannot be reached.
      layer.inert = !visible || (nav.sheets.length > 0 && key !== upper?.key) || (key !== top && key !== upper?.key);
    }
    if (this.#nav) this.#nav.inert = nav.sheets.length > 0 || !this.#navMayStand(nav);
  }

  /* ─── the finger ─── */

  #down = (event: PointerEvent): void => {
    this.#muteClick = false;
    if (event.button || !(event.target instanceof Element)) return;
    if (this.#finger) {
      if (!event.isPrimary) return;
      // Its end never reached us (the element it touched was gone).
      this.#finger.held?.gesture.release({ to: 0 });
      this.#finger = null;
    }
    const finger: Finger = {
      id: event.pointerId, x: event.clientX, y: event.clientY, target: event.target,
      trail: [[event.clientX, event.clientY, event.timeStamp]], held: null, given: false,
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
      if (gesture) this.#take(finger, gesture, run, run.kind === 'push' ? 'edge' : 'down', event.clientX, event.clientY, true);
    }
  };

  #take(finger: Finger, gesture: Gesture, run: Run, way: 'down' | 'edge', x: number, y: number, caught: boolean): void {
    const from = run.box;
    run.put(from);
    finger.held = { gesture, run, way, from, x, y, far: false, caught };
    this.#frame?.setPointerCapture?.(finger.id);
  }

  #move(id: number, x: number, y: number, at: number): void {
    const finger = this.#finger;
    if (!finger || finger.id !== id || finger.given) return;
    finger.trail.push([x, y, at]);
    while (finger.trail.length > 2 && at - (finger.trail[0]?.[2] ?? at) > 90) finger.trail.shift();
    if (!finger.held) this.#decide(finger, x, y);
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
    const down = dy > Math.abs(dx) * 1.2 && (what === 'sheet' || screenOn(nav).motion.kind === 'morph');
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
    let box: Box;
    if (run.kind === 'push') {
      box = { ...from, x: from.x + dx < 0 ? (from.x + dx) * 0.12 : from.x + dx };
    } else if (run.kind === 'sheet') {
      const low = run.opened.y;
      const to = from.y + dy;
      box = { ...from, y: to < low ? low + (to - low) * 0.12 : to };
    } else {
      // The point under the finger stays under the finger; the block gets smaller the further it goes.
      const d = Math.max(0, held.way === 'edge' ? dx : dy);
      const give = 1 - 1 / (1 + d / 420);
      const w = from.w * (1 - 0.42 * give);
      const h = from.h * (1 - 0.62 * give);
      const grip = { x: (held.x - run.frame.left - from.x) / from.w, y: (held.y - run.frame.top - from.y) / from.h };
      box = { x: x - run.frame.left - grip.x * w, y: held.way === 'edge' ? y - run.frame.top - grip.y * h : dy < 0 ? from.y + dy * 0.12 : from.y + d, w, h };
    }
    run.put(box);
    const far = this.#distance(held, dx, dy) > this.#limit(run) * 0.87;
    if (far !== held.far) {
      held.far = far;
      feel('przeskok');
    }
    const q = run.openness;
    held.gesture.move(held.gesture.direction === 'forward' ? q : 1 - q);
  }

  #distance(held: NonNullable<Finger['held']>, dx: number, dy: number): number {
    return held.way === 'edge' ? dx : dy;
  }
  #limit(run: Run): number {
    return run.kind === 'sheet' ? Math.min(CLOSES_PX, run.opened.h * 0.4) : CLOSES_PX;
  }

  #up(event: PointerEvent, cancelled: boolean): void {
    const finger = this.#finger;
    if (!finger || finger.id !== event.pointerId) return;
    this.#finger = null;
    finger.target.removeEventListener('touchmove', this.#touch as EventListener);
    const { held, trail } = finger;
    if (!held) return;
    const first = trail[0] ?? [finger.x, finger.y, 0];
    const last = trail.at(-1) ?? first;
    const seconds = Math.max(8, last[2] - first[2]) / 1000;
    const still = cancelled || event.timeStamp - last[2] > 80;
    const vx = still ? 0 : (last[0] - first[0]) / seconds;
    const vy = still ? 0 : (last[1] - first[1]) / seconds;
    const dx = last[0] - held.x;
    const dy = last[1] - held.y;
    const { gesture, run } = held;
    const { transition } = this.router.snapshot();
    // Only touched, not pulled: it goes on to where it was going.
    const touched = held.caught && Math.hypot(dx, dy) < 6 && Math.hypot(vx, vy) < 60;
    if (held.caught) this.#muteClick = true;
    const v = held.way === 'edge' ? vx : vy;
    const closes = this.#distance(held, dx, dy) + v * FLICK > this.#limit(run) && v > -200;
    const { x, y } = run.spring;
    if (!touched && run.kind !== 'sheet') x.v = held.way === 'edge' || run.kind === 'morph' ? vx : 0;
    if (!touched && run.kind !== 'push') y.v = vy;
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
