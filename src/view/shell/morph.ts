/**
 * The picture of one thing that grows into a screen, without any idea of routes: given a rectangle it draws the screen
 * inside it, first in the colour of the thing, carries the shared name and photo along and lets the page underneath
 * step back. A window or an icon of the menu starts as a pin, everything else with its own corners.
 * Only `transform`, `opacity` and `clip-path` change. Measured once, before the first frame.
 */
import { windowPath } from '../kit/okno/shape';
import type { Box } from '../motion/body';
import { clamp, lerp, smooth } from '../motion/spring';
import { wear } from './light';
import { colourOf, hueOf, isPin } from './source';

/** The corner while a screen is in the air; on the ground it has none. */
const AIR = 30;
/** The colour of the thing goes away between these two moments. */
const DYE = [0.125, 0.625] as const;
/** Small, the window looks at the page where it stands; near the end the page is carried by the window, and by the finger. */
const CARRIED = [0.1, 0.75] as const;
/** How small the page underneath gets, and how pale. */
const STEPS_BACK = 0.035;
const FADES = 0.45;
/** The thing that steps out of a window is not cut off by the first frame, px. */
const SPILL = 60;
/** The photo is in its place before the rest of the screen appears around it, and the words hurry out of its way. */
const LEAD = { photo: 1.6, words: 2.3 };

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

/** A shared piece: `data-share="word"` in the block and in the screen. */
class Shared {
  readonly #far: HTMLElement;
  readonly #farCorner: number;
  readonly #nearCorner: number;
  readonly #near: HTMLElement;
  readonly #photo: boolean;
  /** Sizes of the two letterings: words grow by their letters, never by the shape of their boxes. */
  readonly #letters: { near: Letters; far: Letters };
  /** The photo of the screen has not come yet: the one from the block stands for it all the way. */
  readonly #waiting: boolean;
  /** It stood outside the block: the page would show it a second time. */
  readonly #source: HTMLElement | null;

  constructor(host: HTMLElement, private readonly target: HTMLElement, source: HTMLElement, beside: boolean, private readonly from: Box, private readonly to: Box, photo: boolean, private readonly lead: number, private readonly pin: boolean) {
    this.#photo = photo;
    this.#letters = { near: lettersOf(source), far: lettersOf(target) };
    this.#waiting = photo && !target.querySelector('img[data-shown]') && source.querySelector('img[data-shown]') !== null;
    this.#nearCorner = cornerOf(source, from);
    this.#farCorner = cornerOf(target, to);
    this.#near = ghostOf(source, from);
    this.#far = ghostOf(target, to);
    // Letters over photographs, as on the block and on the screen.
    this.#near.style.zIndex = this.#far.style.zIndex = photo ? '0' : '1';
    host.append(this.#near, this.#far);
    target.style.visibility = 'hidden';
    this.#source = beside ? source : null;
    if (beside) source.style.visibility = 'hidden';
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
    if (this.#photo) {
      const at = { x, y: lerp(oy + from.y * k, py + to.y * far, t), w: lerp(from.w * k, to.w * far, t), h: lerp(from.h * k, to.h * far, t) };
      this.#crop(this.#near, from, at, this.#nearCorner, q, this.pin ? SPILL * (1 - smooth(q, 0, 0.35)) : 0);
      this.#crop(this.#far, to, at, this.#farCorner, q);
    } else {
      const { near: a, far: b } = this.#letters;
      const size = lerp(a.size * k, b.size * far, t);
      const y = lerp(oy + (from.y + a.middle) * k, py + (to.y + b.middle) * far, t);
      this.#near.style.transform = `translate(${x}px,${y - (a.middle * size) / a.size}px) scale(${size / a.size})`;
      this.#far.style.transform = `translate(${x}px,${y - (b.middle * size) / b.size}px) scale(${size / b.size})`;
    }
    // The same shape in the same colour: the new one covers the old one before the old one goes.
    if (this.#waiting) {
      this.#far.style.opacity = '0';
      return;
    }
    // A tall window and a wide frame crop the same photograph differently: they change over when their shapes have met.
    const [starts, ends] = !this.#photo ? [0.02, 0.14] : this.pin ? [0.42, 0.62] : [0, 0.1];
    this.#far.style.opacity = String(smooth(q, starts, ends));
    // Two faces of letters never match: a short change instead of a long double exposure.
    this.#near.style.opacity = String(1 - (!this.#photo ? smooth(q, 0.02, 0.14) : this.pin ? smooth(q, ends, ends + 0.12) : smooth(q, 0.3, 0.5)));
  }

  /** A photo is cropped, never stretched. */
  #crop(ghost: HTMLElement, natural: Box, at: Box, corner: number, q: number, spill = 0): void {
    const scale = Math.max(at.w / natural.w, at.h / natural.h);
    const cutX = Math.max(0, natural.w - at.w / scale) / 2;
    const cutY = Math.max(0, natural.h - at.h / scale) / 2;
    const round = lerp(this.#nearCorner, this.#farCorner, clamp(q, 0, 1)) / scale;
    ghost.style.borderRadius = `${corner}px`;
    ghost.style.clipPath = cutX + cutY + round < 0.5 ? 'none' : `inset(${cutY - spill}px ${cutX - spill}px round ${round}px)`;
    ghost.style.transform = `translate(${at.x - cutX * scale}px,${at.y - cutY * scale}px) scale(${scale})`;
  }

  remove(): void {
    this.#near.remove();
    this.#far.remove();
    this.target.style.visibility = '';
    if (this.#source) this.#source.style.visibility = '';
  }
}

export class MorphPicture {
  readonly #ghosts: HTMLElement;
  /** What stood beside the block flies over the window, not inside it. */
  readonly #over: HTMLElement;
  readonly #block: HTMLElement | null;
  readonly #blockGhost: HTMLElement | null = null;
  /** The block is one plain colour: the layer itself is painted in it and the copy carries only the words. */
  readonly #plain: boolean = false;
  readonly #corner: number;
  readonly #pin: boolean;
  readonly #dye: HTMLElement;
  readonly #sources = new Map<string, { element: HTMLElement; box: Box; beside: boolean }>();
  readonly #twins = new Map<string, HTMLElement>();
  readonly #shared = new Map<string, Shared>();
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
    this.#corner = block ? cornerOf(skinOf(block), this.home) : 20;
    this.#pin = pin;
    this.#ghosts = document.createElement('div');
    this.#ghosts.className = 'ghosts';
    this.#ghosts.setAttribute('aria-hidden', 'true');
    this.#over = this.#ghosts.cloneNode() as HTMLElement;
    this.#dye = document.createElement('div');
    this.#dye.className = 'dye';
    // A window has no paint under it, only a colour that it belongs to.
    const hue = !colour && block && pin ? hueOf(block) : null;
    if (hue !== null) wear(this.#dye, hue);
    else if (colour) this.#dye.style.backgroundColor = colour;
    // Bare words on the page have no colour of their own; a pin takes the one of the menu.
    else if (!pin) this.#dye.style.backgroundColor = 'transparent';
    this.layer.append(this.#dye);
    if (!block || block.querySelector('canvas, video, iframe') || this.home.w * this.home.h > frame.width * frame.height * 0.7) return;
    const ghost = ghostOf(block, this.home);
    this.#plain = getComputedStyle(skinOf(block)).backgroundImage === 'none' && getComputedStyle(block).backgroundImage === 'none';
    const plain = { borderRadius: '0', clipPath: 'none', visibility: 'visible' };
    Object.assign(ghost.style, plain);
    Object.assign(skinOf(ghost).style, plain);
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
    this.layer.append(this.#ghosts);
    this.#over.style.zIndex = '7';
    this.layer.after(this.#over);
    block.style.visibility = 'hidden';
    this.pair();
  }

  /** Finds the other half of each shared piece. The new screen may still be loading, so it is asked again. */
  pair(): void {
    if (this.#shared.size === this.#sources.size) return;
    const measured = this.body.style.transform;
    this.body.style.transform = 'none';
    const targets = sharedOf(this.body);
    for (const [name, { element, box, beside }] of this.#sources) {
      if (this.#shared.has(name)) continue;
      const target = targets.get(name);
      // A name that has not been fitted into its room yet would arrive in the wrong size.
      if (!target || (target.matches('.nazwa') && !target.style.fontSize)) continue;
      const to = boxOf(target, this.frame);
      if (to.w < 1 || to.h < 1 || to.y > this.frame.height) continue;
      const picture = PICTURES.has(name);
      this.#shared.set(name, new Shared(beside ? this.#over : this.#ghosts, target, element, beside, box, to, picture, beside ? 1 : this.#sources.has('photo') ? (picture ? LEAD.photo : LEAD.words) : 1, name === 'photo' && this.#pin));
      const twin = this.#twins.get(name);
      if (twin) twin.style.visibility = 'hidden';
    }
    this.body.style.transform = measured;
  }

  draw(R: Box, q: number): void {
    const { frame, home } = this;
    if (q < 0.35) this.pair();
    const page = pageIn(R, frame, q);
    // Near the end it is the whole screen again, so its last corners leave with the last pixels.
    const corner = lerp(this.#corner, AIR, smooth(q, 0, 0.4)) * (1 - smooth(q, 0.9, 0.995));
    this.layer.style.clipPath = `path('${windowPath(R, this.#pin ? smooth(q, 0, 0.7) : 1, corner)}')`;
    this.body.style.transform = `translate(${page.x}px,${page.y}px) scale(${page.s})`;
    this.#dye.style.opacity = String(1 - smooth(q, ...DYE));
    if (this.#blockGhost) {
      const near = R.w / home.w;
      this.#blockGhost.style.opacity = String(1 - (this.#plain ? smooth(q, 0, 0.2) : smooth(q, 0.1, 0.6)));
      this.#blockGhost.style.transform = `translate(${R.x}px,${R.y}px) scale(${near},${this.#plain ? near : R.h / home.h})`;
      for (const shared of this.#shared.values()) shared.draw(q, R, near, page, home);
    } else if (!this.#pin) {
      this.layer.style.opacity = String(smooth(q, 0, 0.16));
    }
    if (!this.below) return;
    // Around the card, so the place it left does not slide away under it.
    this.below.style.transformOrigin = `${home.x + home.w / 2}px ${home.y + home.h / 2}px`;
    this.below.style.transform = `scale(${1 - STEPS_BACK * clamp(q, 0, 1)})`;
    this.below.style.opacity = String(1 - FADES * clamp(q, 0, 1));
  }

  remove(): void {
    for (const shared of this.#shared.values()) shared.remove();
    this.#ghosts.remove();
    this.#over.remove();
    this.#dye.remove();
    if (this.#block) this.#block.style.visibility = '';
    if (this.below) this.below.style.transform = this.below.style.transformOrigin = this.below.style.opacity = '';
    clearWindow(this.layer, this.body);
  }
}

export interface Page { x: number; y: number; s: number }
/** Where the full-size page stands behind the window `R`. At rest it does not move: only the window opens. */
export function pageIn(R: Box, frame: { width: number; height: number }, q: number): Page {
  const carried = smooth(q, ...CARRIED);
  const s = 1 - (1 - R.w / frame.width) * lerp(0.3, 1, carried);
  const spare = { x: frame.width - R.w, y: frame.height - R.h };
  const fx = spare.x > 1 ? clamp(R.x / spare.x, 0, 1) : 0;
  const fy = spare.y > 1 ? clamp(R.y / spare.y, 0, 1) : 0;
  return { s, x: R.x - (frame.width * s - R.w) * fx, y: R.y - (frame.height * s - R.h) * fy * (1 - carried) };
}

export function clearWindow(layer: HTMLElement, body: HTMLElement): void {
  for (const name of ['clipPath', 'opacity', 'transform'] as const) layer.style[name] = '';
  body.style.transform = body.style.opacity = '';
}
