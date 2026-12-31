/**
 * The map kept in the app, as something that can travel. It draws the town once and then only moves the picture, so going from
 * pin to pin costs a phone nothing. What is on the screen is sharp; under it lies the whole town, coarser, for the way.
 */
import type { LatLng } from '../api/contract';
import { calm, clamp, onTick, wake } from '../motion';
import type { MapColors } from './colors';
import { tilesOf, toLatLng, type World } from './geo';
import type { CameraAt, Ground } from './ground';
import type { Ice } from './ice';
import { drawMini, unitsOf, type Mini } from './mini';
import { eyeOf, FLAT, fitView, pitchAt, toGround, toScreen, type Stance } from './tilt';
import { PIN_ATTRIBUTE, type Arrival, type CameraTarget, type City, type FitTarget, type MapMotion, type Padding } from './types';

export interface StillLook {
  colors: MapColors;
  /** For the names of streets. */
  font: string;
  quality: 'high' | 'low';
  /** `null`: nothing is covered. */
  ice: Ice | null;
  /** Houses are blocks; otherwise flat roofs a little aside of their walls. */
  blocks: boolean;
}

/** Where a picture was drawn: what stood in its middle, how close, and where that middle was. */
interface Drawn extends World {
  zoom: number;
  mx: number;
  my: number;
}
export interface StillEvents {
  /** Every frame it moves: pins follow. */
  frame: () => void;
  /** It stands. */
  moved: (byHand: boolean) => void;
  moveStart: () => void;
  tap: (at: LatLng) => void;
  longPress: (at: LatLng) => void;
}
interface Finger {
  x: number;
  y: number;
}
interface Flight {
  from: World & { zoom: number };
  to: World & { zoom: number };
  /** The free part of the screen changes on the way: a sheet has come. */
  pads: readonly [Padding, Padding] | null;
  /** The camera turns on the way. */
  stances: readonly [Stance, Stance] | null;
  /** What it stays like. `null`: as the map leans, north up. */
  free: Stance | null;
  /** How far out it goes on a long way, zooms. */
  dip: number;
  start: number;
  ms: number;
  done: (end: Arrival) => void;
}

/** The whole town at once, pixels: 12 MB of memory, less on a weak phone. */
const FAR_PIXELS = { high: 3_200_000, low: 1_600_000 } as const;
/** What is on the screen: a leaning picture is about twice as large. */
const NEAR_PIXELS = { high: 3_000_000, low: 1_100_000 } as const;
const SHARPEN_MS = 90;
/** The whole town is painted in so many strips. */
const STRIPS = 16;
/** Around the town, in tiles: there the picture still has water, greens and main roads (`around` in mini.ts). */
const AIR = 0.3;
/**
 * The soft picture: a small one, enlarged. It needs no filter, and one holds the whole town, so a map that glides behind something is
 * never painted on the way. `ratio`: its pixels for one of the screen.
 */
const SOFT = { ratio: 0.4, zoom: 15, strips: 5, wide: 1.8, high: 1.3, afterMs: 260 } as const;
/** Under the soft picture the sharp one is made only when the map has stood for so long. */
const UNDER_SOFT_MS = 420;
/** A finger that moved less than this wanted to touch, not to push, px. */
const SLOP = 7;
const LONG_MS = 520;
/** Two touches so close in time and place are one wish. */
const TWICE = { ms: 320, px: 30 } as const;
/** A pushed map stops after about four times this, s. */
const GLIDE_S = 0.16;
/** A picture enlarged or shrunk less than this looks the same. */
const SAME_ZOOM = 0.002;
/** From a plan to a model and back, ms. */
const LEAN_MS = 760;
/** The far end of the ground is small and lies under the light of the screen: farther than this many heights of the map nothing is painted sharply. */
const DEEP = 1.7;

export class StillMap implements Ground {
  readonly surface: HTMLElement;
  readonly maxZoom: number;
  motion: MapMotion;
  reducedMotion: boolean;

  /** The ground: a sheet the pictures lie on, which leans back. */
  readonly #plane = document.createElement('div');
  readonly #near = document.createElement('canvas');
  readonly #far = document.createElement('canvas');
  readonly #haze = document.createElement('canvas');
  readonly #on: StillEvents;
  readonly #city: City;
  /** False: a finger may touch the pins, the map stays where it is put. */
  hands = true;
  readonly #fingers = new Map<number, Finger>();
  /** One finger or two are moving it now. */
  #held = false;
  #glide: { vx: number; vy: number } | null = null;
  #byHand = false;
  #speed: { x: number; y: number; t: number }[] = [];
  #tap: { x: number; y: number; t: number } | null = null;
  #long: ReturnType<typeof setTimeout> | undefined;
  #look: StillLook;
  #mini: Mini | null = null;
  #at: World & { zoom: number };
  #padding: Padding;
  /** 0 a plan, 1 a model. */
  #lean: number;
  #leaning: { from: number; to: number; start: number } | null = null;
  /** Somebody walks with the camera behind the back. */
  #free: Stance | null = null;
  #width = 0;
  #height = 0;
  #nearAt: Drawn | null = null;
  #farAt: Drawn | null = null;
  #hazeAt: Drawn | null = null;
  /** The soft picture has the whole town, not only what is on the screen. */
  #hazeWhole = false;
  #dusk: ReturnType<typeof setTimeout> | undefined;
  /** 0: as sharp as ever, 1: only the soft picture is seen. */
  #soft = 0;
  #flight: Flight | null = null;
  #stop: (() => void) | null = null;
  #sharpen: ReturnType<typeof setTimeout> | undefined;
  #idle: ReturnType<typeof setTimeout> | undefined;
  #hidden = false;
  readonly #resize: ResizeObserver;

  constructor(options: StillLook & { box: HTMLElement; city: City; start: CameraAt; padding: Padding; lean: number; motion: MapMotion; reducedMotion: boolean; on: StillEvents }) {
    const { box, city, start, padding, lean, motion, reducedMotion, on, ...look } = options;
    this.surface = box;
    this.maxZoom = city.maxZoom;
    this.motion = motion;
    this.reducedMotion = reducedMotion;
    this.#on = on;
    this.#city = city;
    this.#look = look;
    this.#padding = padding;
    this.#lean = lean;
    this.#at = { ...tilesOf(start), zoom: start.zoom };
    for (const canvas of [this.#far, this.#near, this.#haze]) {
      canvas.className = 'tmap-still';
      canvas.setAttribute('aria-hidden', 'true');
    }
    this.#haze.classList.add('tmap-soft');
    this.#haze.hidden = true;
    this.#plane.className = 'tmap-plane';
    this.#plane.append(this.#far, this.#near, this.#haze);
    box.prepend(this.#plane);
    this.#measure();
    this.#resize = new ResizeObserver(() => {
      if (!this.#measure()) return;
      this.#draw();
      this.#place();
    });
    this.#resize.observe(box);
    box.addEventListener('pointerdown', this.#down);
    box.addEventListener('click', this.#click, { capture: true });
  }

  destroy(): void {
    this.#land('interrupted');
    this.#letGo();
    this.surface.removeEventListener('pointerdown', this.#down);
    this.surface.removeEventListener('click', this.#click, { capture: true });
    this.#glide = null;
    this.#resize.disconnect();
    clearTimeout(this.#sharpen);
    clearTimeout(this.#idle);
    clearTimeout(this.#dusk);
    for (const canvas of [this.#near, this.#far, this.#haze]) {
      // Safari keeps the memory of a canvas until it is small.
      canvas.width = canvas.height = 0;
      canvas.remove();
    }
    this.#plane.remove();
  }

  setMini(mini: Mini | null): void {
    if (mini === this.#mini) return;
    this.#mini = mini;
    this.#farAt = null;
    this.#far.width = this.#far.height = 0;
    this.#dropHaze();
    if (!mini) {
      this.#nearAt = null;
      this.#near.width = this.#near.height = 0;
    }
    this.#draw();
    this.#place();
  }

  setLook(look: StillLook): void {
    const { colors, font, quality, ice, blocks } = this.#look;
    if (look.colors === colors && look.font === font && look.quality === quality && look.ice === ice && look.blocks === blocks) return;
    this.#look = look;
    this.#farAt = null;
    this.#far.width = this.#far.height = 0;
    this.#dropHaze();
    this.#draw();
    this.#place();
  }

  /** How soft it is, 0 to 1, for a map that lies behind something and comes forward. Cheap: call it for every frame. */
  setSoft(soft: number): void {
    if (soft === this.#soft) return;
    const before = this.#soft;
    this.#soft = soft;
    if (soft > 0 && !this.#hazeAt) this.#drawHaze();
    if (before === 1) {
      // It comes forward: the sharp picture has to be there at once.
      if (!this.#sameNear()) this.#paintNear();
      this.#later();
    } else if (soft === 1) {
      clearTimeout(this.#idle);
      this.#far.width = this.#far.height = 0;
      this.#farAt = null;
    }
    this.#show();
    if (before === 0 || before === 1) this.#place();
  }

  /** Nobody pays for a picture that is not seen. */
  #show(): void {
    this.#near.hidden = this.#far.hidden = this.#hidden || (this.#soft === 1 && this.#hazeAt !== null);
    this.#haze.hidden = this.#hidden || this.#soft === 0 || !this.#hazeAt;
    this.#haze.style.opacity = this.#soft === 1 ? '' : this.#soft.toFixed(3);
  }

  #dropHaze(): void {
    clearTimeout(this.#dusk);
    this.#hazeAt = null;
    this.#hazeWhole = false;
    if (this.#soft > 0) this.#drawHaze();
    else this.#haze.width = this.#haze.height = 0;
    this.#show();
  }

  /** While the live map covers it: the same view, painted now, so that coming back costs nothing. */
  follow(view: CameraAt): void {
    if (!this.#hidden) return;
    this.#at = { ...tilesOf(view), zoom: view.zoom };
    if (!this.#sameNear()) this.#paintNear();
  }

  /** The live map covers it: nothing is drawn, and the big picture gives its memory back. */
  hide(hidden: boolean): void {
    if (hidden === this.#hidden) return;
    this.#hidden = hidden;
    this.#show();
    if (hidden) {
      this.#land('interrupted');
      clearTimeout(this.#idle);
      this.#far.width = this.#far.height = 0;
      this.#farAt = null;
    } else {
      if (!this.#sameNear()) this.#draw();
      this.#place();
    }
  }

  /* ─────────────────────────────────────────────────────── camera ── */

  center = (): LatLng => toLatLng(this.#at);
  zoom = (): number => this.#at.zoom;
  size = () => ({ width: this.#width, height: this.#height });
  get moving(): boolean {
    return this.#flight !== null || this.#glide !== null || this.#leaning !== null || this.#fingers.size > 0;
  }
  /** How the camera stands now. */
  #stance(zoom = this.#at.zoom): Stance {
    return this.#free ?? (this.#lean ? { pitch: this.#lean * pitchAt(zoom), bearing: 0 } : FLAT);
  }
  /** Only the live map can show it: the camera behind the back is nothing for a flat picture of the whole town. */
  get stance(): Stance | null {
    return this.#free;
  }

  setLean(lean: number): void {
    const to = this.#leaning?.to ?? this.#lean;
    if (lean === to) return;
    if (this.reducedMotion || calm() || this.#hidden) {
      this.#leaning = null;
      this.#lean = lean;
      this.#draw();
      return this.#place();
    }
    this.#leaning = { from: this.#lean, to: lean, start: performance.now() };
    this.#stop ??= onTick((dt) => this.#step(dt));
    wake();
  }

  #middle(): [number, number] {
    const { top, right, bottom, left } = this.#padding;
    return [(this.#width + left - right) / 2, (this.#height + top - bottom) / 2];
  }

  project(at: LatLng): { x: number; y: number; scale: number } {
    const { x, y } = tilesOf(at);
    const tile = 512 * 2 ** (this.#at.zoom - 14);
    const [mx, my] = this.#middle();
    const seen = toScreen({ x: (x - this.#at.x) * tile, y: (y - this.#at.y) * tile }, this.#stance(), eyeOf(this.#height));
    return { x: mx + seen.x, y: my + seen.y, scale: seen.scale };
  }

  unproject({ x, y }: { x: number; y: number }): LatLng {
    const [mx, my] = this.#middle();
    const tile = 512 * 2 ** (this.#at.zoom - 14);
    const g = toGround({ x: x - mx, y: y - my }, this.#stance(), eyeOf(this.#height));
    return toLatLng({ x: this.#at.x + g.x / tile, y: this.#at.y + g.y / tile });
  }

  look(view: CameraAt | null): void {
    if (!view) return void this.#settle();
    this.#land('interrupted');
    this.#glide = null;
    this.#at = { ...tilesOf(view), zoom: view.zoom };
    this.#free = view.pitch === undefined ? null : { pitch: view.pitch, bearing: view.bearing ?? 0 };
    this.#place();
  }

  setPadding(padding: Padding): void {
    const now = this.#padding;
    if ((['top', 'right', 'bottom', 'left'] as const).every((side) => now[side] === padding[side])) return;
    // What stood in the middle goes to the new middle.
    void this.#fly({ ...(this.#flight?.to ?? this.#at) }, this.motion.paddingMs, this.#flight ? this.#flight.free : this.#free, padding);
  }

  flyTo(at: LatLng, { zoom, ms = this.motion.flyMs, pitch, bearing = 0 }: CameraTarget = {}): Promise<Arrival> {
    return this.#fly({ ...tilesOf(at), zoom: Math.min(this.maxZoom, zoom ?? Math.max(this.#at.zoom, 15)) }, ms, pitch === undefined ? null : { pitch, bearing });
  }

  fit(points: readonly LatLng[], { zoom = 16.5, ms = this.motion.flyMs, margin = 48 }: FitTarget = {}): Promise<Arrival> {
    if (!points.length) return Promise.resolve('arrived');
    const room = typeof margin === 'number' ? { top: margin, right: margin, bottom: margin, left: margin } : { top: 48, right: 48, bottom: 48, left: 48, ...margin };
    const pads = this.#flight?.pads?.[1] ?? this.#padding;
    const free = { top: pads.top + room.top, right: pads.right + room.right, bottom: pads.bottom + room.bottom, left: pads.left + room.left };
    const lean = this.#leaning?.to ?? this.#lean;
    const view = fitView(points, { width: this.#width, height: this.#height, free, most: zoom, least: this.#city.minZoom, lean });
    // The margins are not a part of the free room for good: the same picture, seen from the middle that stays.
    const shift = { x: (room.left - room.right) / 2, y: (room.top - room.bottom) / 2 };
    const tile = 512 * 2 ** (view.zoom - 14);
    const g = toGround({ x: -shift.x, y: -shift.y }, { pitch: lean * pitchAt(view.zoom), bearing: 0 }, eyeOf(this.#height));
    const c = tilesOf(view.center);
    return this.#fly({ x: c.x + g.x / tile, y: c.y + g.y / tile, zoom: view.zoom }, ms);
  }

  #fly(to: World & { zoom: number }, ms: number, free: Stance | null = null, padding = this.#flight?.pads?.[1] ?? this.#padding): Promise<Arrival> {
    const before = this.#stance();
    this.#land('interrupted');
    this.#glide = null;
    const from = { ...this.#at };
    if (this.reducedMotion || calm() || ms < 20 || this.#hidden) {
      this.#at = to;
      this.#free = free;
      this.#padding = padding;
      this.#place();
      this.#settle();
      return Promise.resolve('arrived');
    }
    const far = (Math.hypot(to.x - from.x, to.y - from.y) * 512 * 2 ** (Math.min(from.zoom, to.zoom) - 14)) / Math.max(320, this.#width);
    return new Promise((done) => {
      const turns = Boolean(free || this.#free);
      const after = free ?? { pitch: (this.#leaning?.to ?? this.#lean) * pitchAt(to.zoom), bearing: 0 };
      this.#flight = { from, to, pads: padding === this.#padding ? null : [this.#padding, padding], stances: turns ? [before, { pitch: after.pitch, bearing: before.bearing + around(before.bearing, after.bearing) }] : null, free, dip: clamp(Math.log2(far / 1.5), 0, 1.6), start: performance.now(), ms, done };
      clearTimeout(this.#sharpen);
      this.#stop ??= onTick((dt) => this.#step(dt));
      wake();
    });
  }

  #step(dt: number): boolean {
    const flight = this.#flight;
    const leaning = this.#leaning;
    if (leaning) {
      const t = clamp((performance.now() - leaning.start) / LEAN_MS, 0, 1);
      this.#lean = leaning.from + (leaning.to - leaning.from) * this.motion.ease(t);
      if (t === 1) this.#leaning = null;
      if (!flight) {
        this.#place();
        if (t < 1) return true;
        this.#settle();
      }
    }
    if (!flight) return this.#roll(dt) || this.#rest();
    const { from, to, pads, stances, free, dip, start, ms } = flight;
    const t = clamp((performance.now() - start) / ms, 0, 1);
    const e = this.motion.ease(t);
    if (pads) {
      const [a, b] = pads;
      this.#padding = t === 1 ? b : { top: a.top + (b.top - a.top) * e, right: a.right + (b.right - a.right) * e, bottom: a.bottom + (b.bottom - a.bottom) * e, left: a.left + (b.left - a.left) * e };
    }
    if (stances) this.#free = t === 1 ? free : { pitch: stances[0].pitch + (stances[1].pitch - stances[0].pitch) * e, bearing: stances[0].bearing + (stances[1].bearing - stances[0].bearing) * e };
    this.#at = {
      x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e,
      zoom: from.zoom + (to.zoom - from.zoom) * e - dip * Math.sin(Math.PI * e),
    };
    this.#place();
    if (t < 1) return true;
    this.#at = { ...to };
    this.#place();
    this.#land('arrived');
    this.#settle();
    return this.#flight !== null || this.#leaning !== null || this.#rest();
  }
  /** The rest of a push. */
  #roll(dt: number): boolean {
    const glide = this.#glide;
    if (!glide) return false;
    const slow = Math.exp(-dt / GLIDE_S);
    const [x, y] = this.#middle();
    this.#push({ x, y }, { x: x + glide.vx * dt, y: y + glide.vy * dt });
    glide.vx *= slow;
    glide.vy *= slow;
    if (Math.hypot(glide.vx, glide.vy) > 12) return true;
    this.#glide = null;
    this.#settle();
    return false;
  }
  #rest(): false {
    this.#stop = null;
    return false;
  }

  #land(end: Arrival): void {
    const flight = this.#flight;
    this.#flight = null;
    flight?.done(end);
  }

  /* ─────────────────────────────────────────────────────── fingers ── */

  /** Moves the ground under a finger from one pixel to another; the town has an end. */
  #push(from: Finger, to: Finger, zoom = this.#at.zoom): void {
    const tile = 512 * 2 ** (zoom - 14);
    const eye = eyeOf(this.#height);
    const before = 512 * 2 ** (this.#at.zoom - 14);
    const [mx, my] = this.#middle();
    // Far away one pixel is a long way: a push up there must not throw the whole town.
    const low = (y: number) => Math.max(y - my, -0.42 * this.#height);
    const [a, b] = [toGround({ x: from.x - mx, y: low(from.y) }, this.#stance(), eye), toGround({ x: to.x - mx, y: low(to.y) }, this.#stance(zoom), eye)];
    const { south, west, north, east } = this.#city.bounds;
    const [nw, se] = [tilesOf({ lat: north, lng: west }), tilesOf({ lat: south, lng: east })];
    this.#at = { x: clamp(this.#at.x + a.x / before - b.x / tile, nw.x, se.x), y: clamp(this.#at.y + a.y / before - b.y / tile, nw.y, se.y), zoom };
    this.#place();
  }

  readonly #down = (event: PointerEvent): void => {
    this.#byHand = false;
    if (!this.hands || this.#hidden || event.button || this.#fingers.size > 1) return;
    // A finger stops whatever moves.
    this.#land('interrupted');
    this.#glide = null;
    this.#fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.#speed = [];
    if (this.#fingers.size > 1) return void clearTimeout(this.#long);
    window.addEventListener('pointermove', this.#move);
    window.addEventListener('pointerup', this.#up);
    window.addEventListener('pointercancel', this.#up);
    const at = this.#under(event);
    if (!(event.target instanceof Element && event.target.closest(`[${PIN_ATTRIBUTE}]`))) {
      this.#long = setTimeout(() => {
        this.#byHand = true;
        this.#on.longPress(at);
      }, LONG_MS);
    }
  };

  readonly #move = (event: PointerEvent): void => {
    const before = this.#fingers.get(event.pointerId);
    if (!before) return;
    const now = { x: event.clientX, y: event.clientY };
    if (!this.#held && this.#fingers.size === 1) {
      const far = Math.hypot(now.x - before.x, now.y - before.y);
      if (far < SLOP) return;
      clearTimeout(this.#long);
      this.#on.moveStart();
      // The ground takes the finger where the push began, not where the phone has told about it.
      before.x += ((now.x - before.x) * SLOP) / far;
      before.y += ((now.y - before.y) * SLOP) / far;
    }
    this.#held = this.#byHand = true;
    const [a, b] = [...this.#fingers.entries()].map(([id, at]) => (id === event.pointerId ? [at, now] : [at, at]));
    this.#fingers.set(event.pointerId, now);
    if (!a) return;
    if (!b) {
      this.#speed.push({ ...now, t: event.timeStamp });
      while (this.#speed.length > 2 && event.timeStamp - (this.#speed[0]?.t ?? 0) > 80) this.#speed.shift();
      const { left, top } = this.surface.getBoundingClientRect();
      return this.#push({ x: before.x - left, y: before.y - top }, { x: now.x - left, y: now.y - top });
    }
    // Two fingers: what lies between them stays between them.
    const [was, is] = [0, 1].map((when) => {
      const [p, q] = [a[when]!, b[when]!];
      return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, far: Math.max(24, Math.hypot(p.x - q.x, p.y - q.y)) };
    }) as [Finger & { far: number }, Finger & { far: number }];
    const { left, top } = this.surface.getBoundingClientRect();
    const zoom = clamp(this.#at.zoom + Math.log2(is.far / was.far), this.#city.minZoom, this.maxZoom);
    this.#push({ x: was.x - left, y: was.y - top }, { x: is.x - left, y: is.y - top }, zoom);
  };

  readonly #up = (event: PointerEvent): void => {
    if (!this.#fingers.delete(event.pointerId)) return;
    if (this.#fingers.size) return void (this.#speed = []);
    const [first, last] = [this.#speed[0], this.#speed.at(-1)];
    const held = this.#held;
    const onPin = event.target instanceof Element && event.target.closest(`[${PIN_ATTRIBUTE}]`);
    this.#letGo();
    if (!held) {
      if (event.type === 'pointerup' && !this.#byHand && !onPin) this.#touched(event);
      return;
    }
    const s = first && last && event.timeStamp - last.t < 60 ? (last.t - first.t) / 1000 : 0;
    if (s < 0.008 || !first || !last || this.reducedMotion || calm()) return this.#settle();
    this.#glide = { vx: clamp((last.x - first.x) / s, -3200, 3200), vy: clamp((last.y - first.y) / s, -3200, 3200) };
    this.#stop ??= onTick((dt) => this.#step(dt));
    wake();
  };

  /** Two quick touches in one place bring it closer, as on the live map. */
  #touched(event: PointerEvent): void {
    const { clientX: x, clientY: y, timeStamp: t } = event;
    const before = this.#tap;
    const twice = before && t - before.t < TWICE.ms && Math.hypot(x - before.x, y - before.y) < TWICE.px;
    this.#tap = twice ? null : { x, y, t };
    this.#on.tap(this.#under(event));
    if (!twice) return;
    const at = tilesOf(this.#under(event));
    const zoom = Math.min(this.maxZoom, this.#at.zoom + 1);
    const left = 2 ** (this.#at.zoom - zoom);
    void this.#fly({ x: at.x + (this.#at.x - at.x) * left, y: at.y + (this.#at.y - at.y) * left, zoom }, this.motion.flyMs / 2);
  }

  #letGo(): void {
    clearTimeout(this.#long);
    this.#fingers.clear();
    this.#held = false;
    window.removeEventListener('pointermove', this.#move);
    window.removeEventListener('pointerup', this.#up);
    window.removeEventListener('pointercancel', this.#up);
  }

  /** The click that ends a push is not for the pin it began on. */
  readonly #click = (event: MouseEvent): void => {
    if (!this.#byHand) return;
    this.#byHand = false;
    event.stopPropagation();
    event.preventDefault();
  };

  #under({ clientX, clientY }: PointerEvent): LatLng {
    const { left, top } = this.surface.getBoundingClientRect();
    return this.unproject({ x: clientX - left, y: clientY - top });
  }

  /* ────────────────────────────────────────────────────── pictures ── */

  #measure(): boolean {
    const { clientWidth, clientHeight } = this.surface;
    if (clientWidth === this.#width && clientHeight === this.#height) return false;
    this.#width = clientWidth;
    this.#height = clientHeight;
    return true;
  }

  /** What is on the screen, as sharp as the live map. */
  #draw(): void {
    if (this.#hidden) return;
    if (this.#soft === 1) {
      // Not seen now; the first look must not wait for it.
      if (!this.#hazeWhole) this.#drawHaze();
      clearTimeout(this.#sharpen);
      this.#sharpen = setTimeout(() => (this.moving ? this.#draw() : this.#paintNear()), UNDER_SOFT_MS);
      return;
    }
    this.#paintNear();
    this.#later();
  }
  #later(): void {
    clearTimeout(this.#idle);
    if (!this.#farAt) this.#idle = setTimeout(() => this.#drawFar(), 700);
  }

  /** The ground that is seen, px from the middle: for a picture that leans much more than the screen. */
  #ground(): { left: number; right: number; top: number; bottom: number } {
    const [mx, my] = this.#middle();
    const [w, h] = [this.#width, this.#height];
    // Painted for the lean it is going to have, or a turn would run out of town.
    const lean = Math.max(this.#lean, this.#leaning?.to ?? 0);
    const stance = this.#free ?? { pitch: lean * pitchAt(this.#at.zoom), bearing: 0 };
    if (!stance.pitch && !stance.bearing) return { left: mx, right: w - mx, top: my, bottom: h - my };
    const all = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => toGround({ x: x! - mx, y: y! - my }, stance, eyeOf(h)));
    const most = DEEP * h;
    const [xs, ys] = [all.map(({ x }) => clamp(x, -most, most)), all.map(({ y }) => clamp(y, -most, most))];
    return { left: -Math.min(...xs), right: Math.max(...xs), top: -Math.min(...ys), bottom: Math.max(...ys) };
  }

  #paintNear(): void {
    if (!this.#mini || !this.#width || !this.#height) return;
    const { colors, font, quality, ice, blocks } = this.#look;
    const { left, right, top, bottom } = this.#ground();
    const [width, height] = [Math.round(left + right), Math.round(top + bottom)];
    const most = Math.min(window.devicePixelRatio || 1, quality === 'low' ? 1.25 : 2);
    drawMini(this.#near, this.#mini, {
      center: toLatLng(this.#at), zoom: this.#at.zoom, width, height, padding: aside(left, top, width, height), colors, font, ...(ice ? { ice } : {}),
      ratio: Math.min(most, Math.sqrt(NEAR_PIXELS[quality] / (width * height))), ...(blocks && { eye: this.#eye() }),
    });
    this.#nearAt = { ...this.#at, mx: left, my: top };
    this.#near.style.width = `${width}px`;
    this.#near.style.height = `${height}px`;
    this.#place();
  }

  /** Where the camera hangs over the ground: from there one sees the sides of the houses. */
  #eye(): { pitch: number; bearing: number; far: number } {
    const lean = this.#leaning?.to ?? this.#lean;
    return { ...(this.#free ?? { pitch: lean * pitchAt(this.#at.zoom), bearing: 0 }), far: eyeOf(this.#height) };
  }

  /** The sharp picture is of this very view. */
  #sameNear(): boolean {
    const drawn = this.#nearAt;
    const tile = 512 * 2 ** (this.#at.zoom - 14);
    const { left, top } = this.#ground();
    return drawn !== null && Math.abs(drawn.zoom - this.#at.zoom) < SAME_ZOOM && Math.hypot((drawn.x - this.#at.x) * tile, (drawn.y - this.#at.y) * tile, left - drawn.mx, top - drawn.my) < 0.7;
  }

  /** First what is on the screen and a little beside it, at once; then the whole town, when nothing moves. */
  #drawHaze(): void {
    const mini = this.#mini;
    if (!mini || !this.#width || !this.#height) return;
    const { colors, ice, blocks } = this.#look;
    const seen = this.#ground();
    const [airX, airY] = [(this.#width * (SOFT.wide - 1)) / 2, (this.#height * (SOFT.high - 1)) / 2];
    const [ox, oy] = [seen.left + airX, seen.top + airY];
    const [width, height] = [ox + seen.right + airX, oy + seen.bottom + airY];
    drawMini(this.#haze, mini, {
      center: toLatLng(this.#at), zoom: this.#at.zoom, width, height, colors, ratio: SOFT.ratio, ...(ice ? { ice } : {}),
      padding: aside(ox, oy, width, height), ...(blocks && { eye: this.#eye() }),
    });
    this.#setHaze({ ...this.#at, mx: ox, my: oy }, width, height);
    this.#hazeWhole = false;
    clearTimeout(this.#dusk);
    this.#dusk = setTimeout(() => this.#drawDusk(document.createElement('canvas')), SOFT.afterMs);
  }

  #drawDusk(canvas: HTMLCanvasElement, at = 0): void {
    const mini = this.#mini;
    if (!mini || this.#hazeWhole) return;
    if (this.moving || this.#hidden) return void (this.#dusk = setTimeout(() => this.#drawDusk(canvas, at), 240));
    const { colors, ice, blocks } = this.#look;
    const { width, height, middle } = townBox(mini, SOFT.zoom);
    drawMini(canvas, mini, { center: toLatLng(middle), zoom: SOFT.zoom, width, height, colors, ratio: SOFT.ratio, ...(ice ? { ice } : {}), strip: { at, of: SOFT.strips }, ...(blocks && { eye: { ...this.#eye(), far: 0 } }) });
    if (at < SOFT.strips - 1) return void (this.#dusk = setTimeout(() => this.#drawDusk(canvas, at + 1), 40));
    this.#haze.width = canvas.width;
    this.#haze.height = canvas.height;
    this.#haze.getContext('2d', { alpha: false })?.drawImage(canvas, 0, 0);
    canvas.width = canvas.height = 0;
    this.#hazeWhole = true;
    this.#setHaze({ ...middle, zoom: SOFT.zoom, mx: width / 2, my: height / 2 }, width, height);
  }

  #setHaze(at: Drawn, width: number, height: number): void {
    soften(this.#haze);
    this.#haze.style.width = `${width}px`;
    this.#haze.style.height = `${height}px`;
    this.#hazeAt = at;
    this.#show();
    this.#place();
  }

  /** A strip at a time, and none while something moves: the next one can wait, a finger cannot. */
  #drawFar(at = 0, zoom = this.#at.zoom - 0.3): void {
    const mini = this.#mini;
    if (!mini || this.#hidden || this.#soft === 1) return;
    if (this.moving) return void (this.#idle = setTimeout(() => this.#drawFar(at, zoom), 300));
    const { width, height, middle } = townBox(mini, zoom);
    const { colors, ice, quality, blocks } = this.#look;
    drawMini(this.#far, mini, {
      center: toLatLng(middle), zoom, width, height, colors, ...(ice ? { ice } : {}),
      ratio: Math.min(1.5, Math.sqrt(FAR_PIXELS[quality] / (width * height))), strip: { at, of: STRIPS }, ...(blocks && { eye: { ...this.#eye(), far: 0 } }),
    });
    if (at < STRIPS - 1) return void (this.#idle = setTimeout(() => this.#drawFar(at + 1, zoom), 60));
    this.#far.style.width = `${width}px`;
    this.#far.style.height = `${height}px`;
    this.#farAt = { ...middle, zoom, mx: width / 2, my: height / 2 };
    this.#place();
  }

  /** Puts the pictures where the camera wants them. */
  #place(): void {
    const [mx, my] = this.#middle();
    const tile = 512 * 2 ** (this.#at.zoom - 14);
    const { pitch, bearing } = this.#stance();
    const { style } = this.#plane;
    style.transformOrigin = `${mx}px ${my}px`;
    style.transform = pitch || bearing ? `perspective(${eyeOf(this.#height)}px) rotateX(${pitch.toFixed(3)}deg) rotateZ(${(-bearing).toFixed(3)}deg)` : 'none';
    for (const [canvas, drawn] of [[this.#near, this.#nearAt], [this.#far, this.#farAt], [this.#haze, this.#hazeAt]] as const) {
      if (!drawn || canvas.hidden) continue;
      const scale = 2 ** (this.#at.zoom - drawn.zoom);
      canvas.style.transform = `translate3d(${mx + (drawn.x - this.#at.x) * tile - drawn.mx * scale}px,${my + (drawn.y - this.#at.y) * tile - drawn.my * scale}px,0) scale(${scale})`;
    }
    this.#on.frame();
  }

  /** It stands: a moment later the picture is sharp again. */
  #settle(): void {
    clearTimeout(this.#sharpen);
    this.#on.moved(this.#byHand);
    if (this.#sameNear()) return;
    if (this.#soft === 1) return this.#draw();
    this.#sharpen = setTimeout(() => {
      this.#draw();
      this.#place();
    }, SHARPEN_MS);
  }
}

/** The shorter way round, degrees. */
const around = (from: number, to: number): number => ((((to - from) % 360) + 540) % 360) - 180;
/** So much covered on each side puts the middle of a picture there. */
const aside = (x: number, y: number, width: number, height: number): Padding =>
  ({ left: Math.max(0, 2 * x - width), right: Math.max(0, width - 2 * x), top: Math.max(0, 2 * y - height), bottom: Math.max(0, height - 2 * y) });

/** The whole town and a little of what lies around it, px at a zoom, and its middle. */
function townBox({ at, size, grid }: Pick<Mini, 'at' | 'size' | 'grid'>, zoom: number): { width: number; height: number; middle: World } {
  const units = unitsOf({ grid });
  const tile = 512 * 2 ** (zoom - 14);
  const [wide, high] = [size[0] / units, size[1] / units];
  return { width: (wide + 2 * AIR) * tile, height: (high + 2 * AIR) * tile, middle: { x: at[0] + wide / 2, y: at[1] + high / 2 } };
}

/** Every pixel becomes the middle of itself and its neighbours: Safari has no `ctx.filter`. */
function soften(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx || !canvas.width || !canvas.height) return;
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const pen = copy.getContext('2d', { alpha: false });
  if (!pen) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
    pen.drawImage(canvas, 0, 0);
    ctx.globalAlpha = 1 / 2;
    ctx.drawImage(copy, dx, dy);
    ctx.globalAlpha = 1 / 3;
    ctx.drawImage(copy, -dx, -dy);
  }
  ctx.globalAlpha = 1;
  copy.width = copy.height = 0;
}
