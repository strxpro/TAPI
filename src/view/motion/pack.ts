/**
 * Constant volume: when one block grows, its neighbours give way. CSS decides where blocks rest; a pack only
 * knows how far each one is from its resting size (`m`, 1 = at rest) and draws the difference with
 * `transform` and `clip-path`, so nothing is laid out again while things move.
 *
 * The same mechanism carries every change of layout: when React has moved the blocks, each starts from the
 * size it was drawn at and springs to the new one.
 */
import type { Box } from './body';
import { onDraw, Spring, SPRINGS, wake, type Feel } from './spring';

export type Axis = 'x' | 'y';
/** Draws a block that rests at `rest` as if it were at `now`. `null` = it is at rest. */
export type Draw = (now: Box | null, rest: Box) => void;

const ZERO: Box = { x: 0, y: 0, w: 0, h: 0 };
const near = (a: Box, b: Box) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5;

/** Room that somebody left behind and the others have not taken yet. */
interface Ghost {
  before: number;
  size: Spring;
}

export class PackNode {
  readonly kids: PackNode[] = [];
  readonly m = new Spring(1, SPRINGS.pack);
  up: PackNode | null = null;
  el: HTMLElement | null = null;
  axis: Axis;
  draw: Draw | null = null;
  /** More to draw than the size: ringing edges. */
  busy: (() => boolean) | null = null;
  /** How it goes to a new size after a change of layout. */
  tempo: Feel = SPRINGS.pack;
  /** How big it is in the first frame of a new pack, 1 = at rest. */
  born = 1;
  rest: Box = ZERO;
  now: Box = ZERO;
  /** Layout changes of this pack happen at once (while a finger or a transition moves the whole of it). */
  frozen = false;

  #measured = false;
  #planned = false;
  #active = false;
  #ghosts: Ghost[] = [];
  #offDraw: (() => void) | null = null;
  #observer: ResizeObserver | null = null;

  constructor(axis: Axis) {
    this.axis = axis;
  }

  get root(): PackNode {
    let node: PackNode = this;
    while (node.up) node = node.up;
    return node;
  }

  /** The element is in the document. Returns the way out. */
  attach(el: HTMLElement, up: PackNode | null): () => void {
    this.el = el;
    this.up = up;
    if (up) {
      up.kids.push(this);
      up.root.plan();
    } else {
      this.#offDraw = onDraw(() => this.#frame());
      this.#observer = new ResizeObserver(() => this.measure(false));
      this.#observer.observe(el);
      this.plan();
    }
    return () => {
      if (up) {
        const at = up.kids.indexOf(this);
        const root = up.root;
        if (at >= 0) up.kids.splice(at, 1);
        const size = up.axis === 'x' ? this.now.w : this.now.h;
        if (root.#measured && size > 1) up.#ghosts.push({ before: at, size: new Spring(size, SPRINGS.pack) });
        root.plan();
      }
      this.#offDraw?.();
      this.#observer?.disconnect();
      this.#offDraw = this.#observer = null;
      this.m.stop();
      this.up = null;
      this.#measured = false;
    };
  }

  /** Measures once after the present commit, before the frame is painted. */
  plan(): void {
    if (this.up) return this.root.plan();
    if (this.#planned) return;
    this.#planned = true;
    queueMicrotask(() => {
      this.#planned = false;
      if (this.el) this.measure(!this.frozen);
    });
  }

  /** The only place that reads layout. */
  measure(animate: boolean): void {
    const { el } = this;
    if (!el || this.up || !el.isConnected) return;
    // An opening screen squeezes the blocks around it with transforms of its own: they are not the layout.
    const borrowed = this.#undress();
    this.#read(el, animate);
    for (const [other, transform] of borrowed) other.style.transform = transform;
  }

  /** Takes off every transform that somebody has put on a block or on what holds it. */
  #undress(): [HTMLElement, string][] {
    const taken: [HTMLElement, string][] = [];
    const visit = (node: PackNode): void => {
      for (const kid of node.kids) {
        for (let at = kid.el; at && at !== node.el; at = at.parentElement) {
          if (!at.style.transform) continue;
          taken.push([at, at.style.transform]);
          at.style.transform = '';
        }
        visit(kid);
      }
    };
    visit(this);
    return taken;
  }
  #read(el: HTMLElement, animate: boolean): void {
    const frame = el.getBoundingClientRect();
    if (!frame.width) return;
    // Somebody may be scaling the whole pack right now, and a change of tabs squeezes it from the sides only.
    const across = el.offsetWidth / frame.width || 1;
    const down = el.offsetHeight / frame.height || 1;
    const fresh = !this.#measured;
    let moved = false;
    const visit = (node: PackNode): void => {
      const at = node.el?.getBoundingClientRect() ?? frame;
      const rest: Box = { x: (at.left - frame.left) * across, y: (at.top - frame.top) * down, w: at.width * across, h: at.height * down };
      const before = node.#measured ? node.now : null;
      node.kids.sort((a, b) => (a.el && b.el && a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_PRECEDING ? 1 : -1));
      if (!near(rest, node.rest)) {
        moved = true;
        if (node !== this) {
          const key = node.up?.axis === 'x' ? 'w' : 'h';
          if (fresh && node.born !== 1) node.m.set(node.born).tune(node.tempo).to(1);
          else if (fresh || !animate) node.m.set(1);
          else if (before && rest[key] > 1) node.m.set(before[key] / rest[key]).tune(node.tempo).to(1);
          else if (!before) node.m.set(node.born === 1 ? 0.02 : node.born).tune(node.tempo).to(1);
        }
      }
      node.rest = rest;
      if (!node.#measured || fresh || !animate) node.now = rest;
      node.#measured = true;
      node.kids.forEach(visit);
    };
    visit(this);
    if (fresh || !animate) this.#clearGhosts();
    else this.#eachGhost((ghost) => void ghost.size.to(0));
    if (moved || this.#active) {
      this.#active = true;
      // Drawn at once: the browser must not paint the new layout before the first step.
      this.#frame();
      wake();
    }
  }

  /** Swells (or shrinks) this block, and the stacks it lies in give it room. */
  scale(factor: number, feel: Feel): void {
    for (let node: PackNode | null = this; node?.up; node = node.up) node.m.tune(feel).to(factor);
    this.root.stir();
  }
  /** The same, following a finger or a clock: no spring in between. */
  hold(factor: number): void {
    for (let node: PackNode | null = this; node?.up; node = node.up) node.m.set(factor);
    this.root.stir();
  }
  press(on: boolean): void {
    this.scale(on ? 1.2 : 1, on ? SPRINGS.press : SPRINGS.release);
  }
  /** Something has started to move. */
  stir(): void {
    const { root } = this;
    root.#active = true;
    wake();
  }

  /* ─── every frame ─── */

  #frame(): void {
    if (!this.#active || !this.#measured) return;
    const still = this.#still();
    this.#place(this.rest, still);
    if (still) this.#active = false;
  }
  #still(): boolean {
    this.#ghosts = this.#ghosts.filter(({ size }) => !size.still || size.p > 0.5);
    return this.m.still && this.m.p === 1 && !this.#ghosts.length && !this.busy?.() && this.kids.every((kid) => kid.#still());
  }
  #clearGhosts(): void {
    this.#ghosts = [];
    this.kids.forEach((kid) => kid.#clearGhosts());
  }
  #eachGhost(run: (ghost: Ghost) => void): void {
    this.#ghosts.forEach(run);
    this.kids.forEach((kid) => kid.#eachGhost(run));
  }
  #place(now: Box, still: boolean): void {
    this.now = now;
    this.draw?.(still ? null : now, this.rest);
    const { kids, rest } = this;
    if (!kids.length) return;
    const along = this.axis === 'x';
    const size = (box: Box) => (along ? box.w : box.h);
    const start = (box: Box) => (along ? box.x : box.y);
    const taken = kids.reduce((sum, kid) => sum + size(kid.rest), 0);
    const wanted = kids.reduce((sum, kid) => sum + size(kid.rest) * Math.max(0, kid.m.p), 0) + this.#ghosts.reduce((sum, { size: s }) => sum + Math.max(0, s.p), 0);
    const room = Math.max(0, size(now) - (size(rest) - taken));
    const unit = wanted > 0 ? room / wanted : 0;
    const crossFrom = along ? rest.y : rest.x;
    const cross = along ? (rest.h ? now.h / rest.h : 1) : rest.w ? now.w / rest.w : 1;
    let shift = start(now) - start(rest);
    kids.forEach((kid, i) => {
      for (const { before, size: s } of this.#ghosts) if (before === i) shift += Math.max(0, s.p) * unit;
      const length = size(kid.rest) * Math.max(0, kid.m.p) * unit;
      const at = start(kid.rest) + shift;
      shift += length - size(kid.rest);
      const box: Box = along
        ? { x: at, y: now.y + (kid.rest.y - crossFrom) * cross, w: length, h: kid.rest.h * cross }
        : { x: now.x + (kid.rest.x - crossFrom) * cross, y: at, w: kid.rest.w * cross, h: length };
      kid.#place(box, still);
    });
  }
}
