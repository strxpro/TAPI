/**
 * The picture of one thing that grows into a screen, without any idea of routes. One flat piece in the colour of the thing
 * (`Spot`) carries its shape over the whole glass, the screen comes up in it, the shared name and photo fly across, and the
 * page underneath steps back. Nothing that has words or pictures in it is ever cut: only `transform` and `opacity` change,
 * so the phone draws every piece once and then only moves it. Measured once, before the first frame.
 */
import { windowPath } from '../kit/okno/shape';
import type { Box } from '../motion/body';
import { clamp, lerp, smooth } from '../motion/spring';
import type { Barwa } from '../theme';
import { wear } from './light';
import { colourOf, hueOf, isPin } from './source';

/** Here the colour lies over the whole glass, and here it is gone again: a screen under a finger shows the page below. */
const COVERS = 0.5;
const PALES = [0.52, 0.76] as const;
/** The screen comes up in the colour; one that came from bare words has no colour and is there sooner. */
const RISES = [0.26, 0.52] as const;
const RISES_BARE = [0, 0.3] as const;
/** Small, the screen stands nearly where it will; near the end it is carried by its box, and by the finger. */
const CARRIED = [0.1, 0.75] as const;
/** How small the page underneath gets, and how pale. */
const STEPS_BACK = 0.035;
const FADES = 0.45;
/** The photo is in its place before the rest of the screen appears around it, and the words hurry out of its way. */
const LEAD = { photo: 1.6, words: 2.3 };
/** A spot is drawn at this part of its greatest size: small in memory, and its edge still looks sharp in flight. */
const DRAWN = 1 / 3;

export function boxOf(element: Element, frame: DOMRect): Box {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left - frame.left, y: top - frame.top, w: width, h: height };
}

function cornerOf(element: Element, box: Box): number {
  const half = Math.min(box.w, box.h) / 2;
  // A block in flight has square corners in the style sheet; the kit keeps the real radius on the element itself.
  const value = (element instanceof HTMLElement && element.style.borderRadius.split(' ')[0]) || getComputedStyle(element).borderTopLeftRadius;
  const size = Number.parseFloat(value) || 0;
  return Math.min(half, value.endsWith('%') ? (size / 100) * box.w : size);
}

/** The whole glass has to be inside the shape: how big it gets then. An arch and a point reach further out than corners do. */
export function coverOf(pin: boolean, home: Box, corner: number, room: Box): Box {
  if (pin) {
    const r = home.w / 2;
    const top = (0.27 * r) / home.h;
    const low = 1 - (0.42 * Math.min(home.h - r, (r * 12) / 11)) / home.h;
    const h = room.h / (low - top);
    return { x: room.x - room.w / 4, y: room.y - top * h, w: room.w * 1.5, h };
  }
  const cut = 2 - Math.SQRT2;
  const w = room.w / (1 - cut * Math.min(0.5, corner / home.w));
  const h = room.h / (1 - cut * Math.min(0.5, corner / home.h));
  return { x: room.x - (w - room.w) / 2, y: room.y - (h - room.h) / 2, w, h };
}
const mix = (a: Box, b: Box, t: number): Box => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) });

/** One flat piece of colour in the shape of the touched thing, stretched over what opens. It is the only thing that has a shape in flight. */
export class Spot {
  readonly el = document.createElement('div');
  readonly #size: { w: number; h: number };

  /** @param colour a colour of the page, a hue of the theme, or nothing: then the one of the place where it lies */
  constructor(private readonly home: Box, private readonly goal: Box, pin: boolean, corner: number, colour: { paint: string } | { hue: Barwa } | null) {
    const w = Math.max(home.w, goal.w * DRAWN);
    const h = Math.max(home.h, goal.h * DRAWN);
    this.#size = { w, h };
    this.el.className = 'air-spot';
    this.el.setAttribute('aria-hidden', 'true');
    if (colour && 'hue' in colour) wear(this.el, colour.hue);
    else if (colour) this.el.style.color = colour.paint;
    const path = windowPath({ x: 0, y: 0, w: home.w, h: home.h }, pin ? 0 : 1, corner);
    this.el.innerHTML = `<svg width="${w.toFixed(1)}" height="${h.toFixed(1)}" viewBox="0 0 ${home.w} ${home.h}" preserveAspectRatio="none"><path d="${path}"/></svg>`;
  }

  /** `part` 0: exactly the thing, 1: over everything. */
  draw(part: number, opacity: number, shift = { x: 0, y: 0 }): void {
    const { x, y, w, h } = mix(this.home, this.goal, part);
    this.el.style.transform = `translate(${(x + shift.x).toFixed(1)}px,${(y + shift.y).toFixed(1)}px) scale(${(w / this.#size.w).toFixed(4)},${(h / this.#size.h).toFixed(4)})`;
    this.el.style.opacity = opacity.toFixed(3);
  }
}

/** The coloured part of a block; `Block` of the kit keeps it one level lower. */
export const skinOf = (block: HTMLElement): HTMLElement => block.querySelector<HTMLElement>(':scope > .k-skin') ?? block;

/**
 * What travels from the block into the screen. By itself: the first word, when the screen repeats it, and the first
 * photo. Anything else (or a different choice) carries the same `data-share="name"` on both sides.
 */
function sharedOf(root: HTMLElement): Map<string, HTMLElement> {
  const found = new Map<string, HTMLElement>();
  for (const element of root.querySelectorAll<HTMLElement>('[data-share]:not([data-share-of])')) {
    const name = element.dataset.share ?? '';
    if (!found.has(name)) found.set(name, lettering(element));
  }
  const word = root.querySelector<HTMLElement>('.k-word');
  if (word && !found.has('word')) found.set(`word:${word.textContent}`, word);
  const photo = root.querySelector<HTMLElement>('.k-photo');
  if (photo && !found.has('photo')) found.set('photo', photo);
  return found;
}

/** A great name travels by its own letters, not by the box around them. */
const lettering = (element: HTMLElement): HTMLElement => element.querySelector<HTMLElement>('.nazwa') ?? element;
/** What belongs to the block and stands beside it on the page, like the great name over a window: `data-share="name" data-share-of="venue-…"`. */
function besideOf(page: HTMLElement | null, block: HTMLElement): Map<string, HTMLElement> {
  const found = new Map<string, HTMLElement>();
  const { morph } = block.dataset;
  if (page && morph) for (const element of page.querySelectorAll<HTMLElement>(`[data-share-of="${CSS.escape(morph)}"]`)) found.set(element.dataset.share ?? '', lettering(element));
  return found;
}
/** These are pictures: cropped, never written. The rest are words. */
const PICTURES: ReadonlySet<string> = new Set(['photo', 'logo']);

/** Everything a text would lose when it is taken out of its block. */
const INHERITED = ['color', 'fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'lineHeight', 'textAlign', 'textTransform', 'whiteSpace'] as const;

function ghostOf(element: HTMLElement, box: Box): HTMLElement {
  const ghost = element.cloneNode(true) as HTMLElement;
  for (const node of [ghost, ...ghost.querySelectorAll<HTMLElement>('[id], [data-morph], [role], [tabindex]')]) {
    node.removeAttribute('id');
    node.removeAttribute('data-morph');
    node.removeAttribute('role');
    node.removeAttribute('tabindex');
  }
  const looks = getComputedStyle(element);
  for (const name of INHERITED) ghost.style[name] = looks[name];
  // Tones like `tint` are mixed from the colours of the block around, and the copy has left it.
  for (const name of ['--of', '--oi']) ghost.style.setProperty(name, looks.getPropertyValue(name));
  Object.assign(ghost.style, {
    position: 'absolute', inset: 'auto', left: '0', top: '0', margin: '0', width: `${box.w}px`, height: `${box.h}px`,
    minWidth: '0', maxWidth: 'none', minHeight: '0', maxHeight: 'none', transformOrigin: '0 0', transition: 'none', animation: 'none', visibility: 'visible', opacity: '1',
  });
  return ghost;
}

interface Letters { size: number; middle: number }
/** How big the letters are and where the middle of the first line is, so two letterings lie exactly on each other. */
function lettersOf(element: HTMLElement): Letters {
  const looks = getComputedStyle(element);
  const size = Number.parseFloat(looks.fontSize) || 16;
  return { size, middle: (Number.parseFloat(looks.paddingTop) || 0) + (Number.parseFloat(looks.lineHeight) || size * 1.2) / 2 };
}

/** A photo in a frame that cuts it: the frame is stretched, the photo in it is not. */
class Cut {
  readonly el = document.createElement('div');
  constructor(readonly photo: HTMLElement, private readonly size: Box, corner: number | string) {
    this.el.className = 'air-cut';
    Object.assign(this.el.style, { width: `${size.w}px`, height: `${size.h}px`, borderRadius: typeof corner === 'string' ? corner : `${corner}px` });
    photo.style.borderRadius = photo.style.clipPath = '';
    this.el.append(photo);
  }
  draw(at: Box): void {
    const { w, h } = this.size;
    const [sx, sy] = [at.w / w, at.h / h];
    const k = Math.max(sx, sy);
    this.el.style.transform = `translate(${at.x}px,${at.y}px) scale(${sx},${sy})`;
    this.photo.style.transform = `translate(${(at.w - w * k) / 2 / sx}px,${(at.h - h * k) / 2 / sy}px) scale(${k / sx},${k / sy})`;
  }
}

/** The corner of `to` drawn in a box of another shape that will be stretched onto it. */
const cornerLike = (corner: number, to: Box, box: Box): string => `${(corner * box.w) / to.w}px / ${(corner * box.h) / to.h}px`;
/** A photo that came in the middle of the flight shows itself over this part of the way. */
const LATE_TAKES = 0.18;
const GIVES_WAY = [0.78, 0.98] as const;
/** A shared piece: `data-share="word"` in the block and in the screen. */
class Shared {
  readonly #near: HTMLElement | null;
  #far: HTMLElement;
  /** Photos only. */
  readonly #cuts: { near: Cut | null; far: Cut } | null = null;
  /** Sizes of the two letterings: words grow by their letters, never by the shape of their boxes. */
  readonly #letters: { near: Letters; far: Letters } | null = null;
  /** The photo of the screen has not come yet: the one from the block stands for it. */
  #waiting: boolean;
  /** How far the flight was when it came after all; it shows itself from there. */
  #late: number | null = null;
  /** Something of the page lies over it. */
  readonly #under: boolean;
  /** It stood outside the block: the page would show it a second time. */
  readonly #source: HTMLElement | null;

  constructor(host: HTMLElement, private readonly target: HTMLElement, source: HTMLElement, beside: boolean, private readonly from: Box, private readonly to: Box, photo: boolean, private readonly lead: number, private readonly pin: boolean) {
    this.#waiting = photo && !target.querySelector('img[data-shown]') && source.querySelector('img[data-shown]') !== null;
    const far = ghostOf(target, to);
    if (photo) {
      // The photo of a window goes with the copy of the window: a pin is not cut a second time.
      const near = pin && !this.#waiting ? null : new Cut(ghostOf(source, from), from, pin ? cornerLike(cornerOf(target, to), to, from) : cornerOf(source, from));
      this.#cuts = { near, far: new Cut(far, to, cornerOf(target, to)) };
      this.#near = near?.el ?? null;
      this.#far = this.#cuts.far.el;
    } else {
      this.#letters = { near: lettersOf(source), far: lettersOf(target) };
      this.#near = ghostOf(source, from);
      this.#far = far;
    }
    // Letters over photographs, as on the block and on the screen.
    for (const piece of [this.#near, this.#far]) {
      if (!piece) continue;
      piece.style.zIndex = photo ? '0' : '1';
      host.append(piece);
    }
    this.#under = photo && target.matches('[data-share-under]');
    target.style.visibility = 'hidden';
    this.#source = beside ? source : null;
    if (beside) source.style.visibility = 'hidden';
  }

  /** Everything that `draw` writes on. */
  get pieces(): HTMLElement[] {
    return [this.#near, this.#far, this.#cuts?.near?.photo, this.#cuts?.far.photo].filter((piece): piece is HTMLElement => Boolean(piece));
  }
  /** The photo of the screen has come in the middle of the flight. */
  get late(): boolean {
    return this.#waiting && this.#cuts !== null && this.target.querySelector('img[data-shown]') !== null;
  }
  take(q: number): void {
    if (!this.late || !this.#cuts) return;
    this.#waiting = false;
    this.#late = q;
    const far = new Cut(ghostOf(this.target, this.to), this.to, cornerOf(this.target, this.to));
    this.#far.replaceWith(far.el);
    far.el.style.zIndex = '0';
    this.#cuts.far = far;
    this.#far = far.el;
  }

  /** Under a copy that gives way the page has its own photo again. */
  uncover(q: number): void {
    if (!this.#under) return;
    const seen = q > GIVES_WAY[0] && !this.#waiting ? '' : 'hidden';
    if (this.target.style.visibility !== seen) this.target.style.visibility = seen;
  }

  /** `near`: how much the block is scaled at the moment, `page`: where the screen stands, `home`: where the block stood. */
  draw(q: number, R: Box, near: number, page: Page, home: Box): void {
    const { from, to } = this;
    const t = Math.min(1, smooth(q, 0, 1) * this.lead);
    // Beside the block it goes straight to its place on the glass; only at the end the page has it, and the finger on the page.
    const held = this.#source ? smooth(q, 0.75, 1) : 1;
    const far = lerp(1, page.s, held);
    const [px, py] = [page.x * held, page.y * held];
    const [ox, oy, k] = this.#source ? [home.x, home.y, 1] : [R.x, R.y, near];
    const x = lerp(ox + from.x * k, px + to.x * far, t);
    if (this.#cuts) {
      const at = { x, y: lerp(oy + from.y * k, py + to.y * far, t), w: lerp(from.w * k, to.w * far, t), h: lerp(from.h * k, to.h * far, t) };
      this.#cuts.near?.draw(at);
      this.#cuts.far.draw(at);
      const comes = this.pin ? smooth(q, 0.05, 0.28) : 1;
      const late = this.#late;
      if (this.#near) this.#near.style.opacity = String(this.#waiting || late !== null ? comes : 1 - smooth(q, 0.3, 0.5));
      // The same shape in the same colour: the new one covers the old one before the old one goes.
      // Words or a shade of the page lie over its photo (`data-share-under`): the copy gives way softly at the end.
      const ends = this.#under ? 1 - smooth(q, ...GIVES_WAY) : 1;
      if (this.#near && this.#under) this.#near.style.opacity = String(Number(this.#near.style.opacity) * ends);
      this.#far.style.opacity = String(ends * (this.#waiting ? 0 : late !== null ? smooth(q, late, late + clamp(1 - late, 0.01, LATE_TAKES)) : this.pin ? comes : smooth(q, 0, 0.1)));
    } else if (this.#letters && this.#near) {
      const { near: a, far: b } = this.#letters;
      const size = lerp(a.size * k, b.size * far, t);
      const y = lerp(oy + (from.y + a.middle) * k, py + (to.y + b.middle) * far, t);
      this.#near.style.transform = `translate(${x}px,${y - (a.middle * size) / a.size}px) scale(${size / a.size})`;
      this.#far.style.transform = `translate(${x}px,${y - (b.middle * size) / b.size}px) scale(${size / b.size})`;
      // Two faces of letters never match: a short change instead of a long double exposure.
      const over = smooth(q, 0.02, 0.14);
      this.#far.style.opacity = String(over);
      this.#near.style.opacity = String(1 - over);
    }
  }

  remove(): void {
    this.#near?.remove();
    this.#far.remove();
    this.target.style.visibility = '';
    if (this.#source) this.#source.style.visibility = '';
  }
}

/** Later than this nothing new joins the flight. */
const PAIRS_UNTIL = 0.35;
/** A name that has not been fitted into its room yet would arrive in the wrong size. */
const isFit = (target: HTMLElement | undefined): target is HTMLElement => target !== undefined && !(target.matches('.nazwa') && !target.style.fontSize);

export class MorphPicture {
  /** Everything that flies lies over the screen, and the spot under it. */
  readonly #ghosts: HTMLElement;
  readonly #spot: Spot | null;
  readonly #block: HTMLElement | null;
  readonly #blockGhost: HTMLElement | null = null;
  /** The block is one plain colour: the spot is painted in it and the copy carries only the words. */
  readonly #plain: boolean = false;
  readonly #pin: boolean;
  readonly #sources = new Map<string, { element: HTMLElement; box: Box; beside: boolean }>();
  readonly #twins = new Map<string, HTMLElement>();
  readonly #shared = new Map<string, Shared>();
  /** The new screen may still be loading: its other halves are looked for again when something in it has changed. */
  readonly #watch: MutationObserver;
  #changed = true;
  readonly home: Box;

  /**
   * @param block the touched block, `null` when it is not there any more (the list has changed)
   * @param home  where to land without it
   */
  constructor(
    private readonly layer: HTMLElement,
    private readonly body: HTMLElement,
    private readonly below: HTMLElement | null,
    block: HTMLElement | null,
    home: Box,
    private readonly frame: DOMRect,
    { pin = isPin(block), colour = block && colourOf(block) }: { pin?: boolean; colour?: string | null } = {},
  ) {
    this.#block = block;
    this.home = block ? boxOf(block, frame) : home;
    this.#pin = pin;
    this.#ghosts = document.createElement('div');
    this.#ghosts.className = 'ghosts';
    this.#ghosts.setAttribute('aria-hidden', 'true');
    this.#watch = new MutationObserver(() => (this.#changed = true));
    // A window has no paint under it, only a colour that it belongs to. Bare words on the page have none; a pin takes the one of the menu.
    const hue = !colour && block && pin ? hueOf(block) : null;
    const corner = block ? cornerOf(skinOf(block), this.home) : 20;
    const room = { x: 0, y: 0, w: frame.width, h: frame.height };
    this.#spot = colour || pin ? new Spot(this.home, coverOf(pin, this.home, corner, room), pin, corner, hue !== null ? { hue } : colour ? { paint: colour } : null) : null;
    if (this.#spot) layer.before(this.#spot.el);
    if (!block || block.querySelector('canvas, video, iframe') || this.home.w * this.home.h > frame.width * frame.height * 0.7) return;
    const ghost = ghostOf(block, this.home);
    this.#plain = getComputedStyle(skinOf(block)).backgroundImage === 'none' && getComputedStyle(block).backgroundImage === 'none';
    if (this.#plain) for (const piece of [ghost, skinOf(ghost)]) Object.assign(piece.style, { background: 'none', boxShadow: 'none', borderColor: 'transparent' });
    // It may have been cloned while it was still bending under the finger.
    const face = ghost.querySelector<HTMLElement>('.k-face');
    if (face) face.style.transform = face.style.opacity = '';
    this.#blockGhost = ghost;
    this.#ghosts.append(ghost);
    const twins = sharedOf(ghost);
    for (const [name, element] of sharedOf(block)) {
      const box = boxOf(element, frame);
      const twin = twins.get(name);
      if (twin) this.#twins.set(name, twin);
      this.#sources.set(name, { element, box: { ...box, x: box.x - this.home.x, y: box.y - this.home.y }, beside: false });
    }
    for (const [name, element] of besideOf(below, block)) {
      const box = boxOf(element, frame);
      if (!this.#sources.has(name) && box.w > 0) this.#sources.set(name, { element, box: { ...box, x: box.x - this.home.x, y: box.y - this.home.y }, beside: true });
    }
    layer.after(this.#ghosts);
    block.style.visibility = 'hidden';
    this.#watch.observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'data-shown'] });
    this.pair();
  }

  /** Everything that `draw` writes on. */
  get pieces(): HTMLElement[] {
    return [this.layer, this.below, this.#spot?.el, this.#blockGhost, ...[...this.#shared.values()].flatMap(({ pieces }) => pieces)].filter((piece): piece is HTMLElement => Boolean(piece));
  }

  /** The screen has got something that belongs to the flight: the other half of a word, or its photo. Then `take` it and draw anew. */
  hasNews(q: number): boolean {
    for (const shared of this.#shared.values()) shared.uncover(q);
    if (!this.#changed) return false;
    this.#changed = false;
    if ([...this.#shared.values()].some(({ late }) => late)) return true;
    if (q >= PAIRS_UNTIL || this.#shared.size === this.#sources.size) return false;
    const targets = sharedOf(this.body);
    return [...this.#sources.keys()].some((name) => !this.#shared.has(name) && isFit(targets.get(name)));
  }
  take(q: number): void {
    for (const shared of this.#shared.values()) shared.take(q);
    if (q < PAIRS_UNTIL) this.pair();
  }

  /** Finds the other half of each shared piece. */
  pair(): void {
    if (this.#shared.size === this.#sources.size) return;
    const stands = this.layer.style.transform;
    this.layer.style.transform = 'none';
    const targets = sharedOf(this.body);
    for (const [name, { element, box, beside }] of this.#sources) {
      if (this.#shared.has(name)) continue;
      const target = targets.get(name);
      if (!isFit(target)) continue;
      const to = boxOf(target, this.frame);
      if (to.w < 1 || to.h < 1 || to.y > this.frame.height) continue;
      const picture = PICTURES.has(name);
      const windowed = name === 'photo' && this.#pin;
      this.#shared.set(name, new Shared(this.#ghosts, target, element, beside, box, to, picture, beside ? 1 : this.#sources.has('photo') ? (picture ? LEAD.photo : LEAD.words) : 1, windowed));
      const twin = this.#twins.get(name);
      if (twin && !windowed) twin.style.visibility = 'hidden';
    }
    this.layer.style.transform = stands;
  }

  draw(R: Box, q: number): void {
    const { frame, home } = this;
    const page = pageIn(R, frame, q);
    this.layer.style.transform = `translate(${page.x.toFixed(1)}px,${page.y.toFixed(1)}px) scale(${page.s.toFixed(4)})`;
    const [from, to] = this.#spot ? RISES : RISES_BARE;
    this.layer.style.opacity = smooth(q, from, to).toFixed(3);
    // By itself the box goes straight; what a finger adds to that, the colour does too.
    const on = clamp(q, 0, 1);
    this.#spot?.draw(smooth(q, 0, COVERS), 1 - smooth(q, ...PALES), { x: R.x + R.w / 2 - lerp(home.x + home.w / 2, frame.width / 2, on), y: R.y + R.h / 2 - lerp(home.y + home.h / 2, frame.height / 2, on) });
    if (this.#blockGhost) {
      const near = R.w / home.w;
      this.#blockGhost.style.opacity = String(1 - (this.#plain ? smooth(q, 0, 0.2) : smooth(q, 0.1, 0.5)));
      this.#blockGhost.style.transform = `translate(${R.x}px,${R.y}px) scale(${near},${this.#plain ? near : R.h / home.h})`;
      for (const shared of this.#shared.values()) shared.draw(q, R, near, page, home);
    }
    if (!this.below) return;
    // Around the card, so the place it left does not slide away under it.
    this.below.style.transformOrigin = `${home.x + home.w / 2}px ${home.y + home.h / 2}px`;
    this.below.style.transform = `scale(${1 - STEPS_BACK * on})`;
    this.below.style.opacity = String(1 - FADES * on);
  }

  remove(): void {
    this.#watch.disconnect();
    for (const shared of this.#shared.values()) shared.remove();
    this.#ghosts.remove();
    this.#spot?.el.remove();
    if (this.#block) this.#block.style.visibility = '';
    if (this.below) this.below.style.transform = this.below.style.transformOrigin = this.below.style.opacity = '';
    this.layer.style.transform = this.layer.style.opacity = '';
  }
}

export interface Page { x: number; y: number; s: number }
/** Where the full-size page stands while its box is `R`. */
export function pageIn(R: Box, frame: { width: number; height: number }, q: number): Page {
  const carried = smooth(q, ...CARRIED);
  const s = 1 - (1 - R.w / frame.width) * lerp(0.3, 1, carried);
  const spare = { x: frame.width - R.w, y: frame.height - R.h };
  const fx = spare.x > 1 ? clamp(R.x / spare.x, 0, 1) : 0;
  const fy = spare.y > 1 ? clamp(R.y / spare.y, 0, 1) : 0;
  return { s, x: R.x - (frame.width * s - R.w) * fx, y: R.y - (frame.height * s - R.h) * fy * (1 - carried) };
}
