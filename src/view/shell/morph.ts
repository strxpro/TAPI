/**
 * The picture of one opening block, without any idea of routes: given a rectangle it draws the screen inside it,
 * carries the shared word and photo along and squeezes everything that was around the block.
 * Only `transform`, `opacity` and `clip-path` change. Measured once, before the first frame.
 */
import { GAP } from '../theme/tokens';
import type { Box } from '../motion/body';
import { clamp, lerp, smooth } from '../motion/spring';

/** The corner while a block is in the air; on the ground a full screen has none. */
const AIR = 46;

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
  for (const element of root.querySelectorAll<HTMLElement>('[data-share]')) {
    const name = element.dataset.share ?? '';
    if (!found.has(name)) found.set(name, element);
  }
  const word = root.querySelector<HTMLElement>('.k-word');
  if (word && !found.has('word')) found.set(`word:${word.textContent}`, word);
  const photo = root.querySelector<HTMLElement>('.k-photo');
  if (photo && !found.has('photo')) found.set('photo', photo);
  return found;
}

/** Everything a text would lose when it is taken out of its block. */
const INHERITED = ['color', 'fontFamily', 'fontSize', 'fontWeight', 'fontStretch', 'fontVariationSettings', 'letterSpacing', 'lineHeight', 'textAlign', 'textTransform', 'whiteSpace'] as const;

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

/** A shared piece: `data-share="word"` in the block and in the screen. */
class Shared {
  readonly #far: HTMLElement;
  readonly #farCorner: number;
  readonly #nearCorner: number;
  readonly #near: HTMLElement;
  readonly #photo: boolean;
  /** The photo of the screen has not come yet: the one from the block stands for it all the way. */
  readonly #waiting: boolean;

  constructor(host: HTMLElement, private readonly target: HTMLElement, source: HTMLElement, private readonly from: Box, private readonly to: Box, photo: boolean) {
    this.#photo = photo;
    this.#waiting = photo && !target.querySelector('img[data-shown]') && source.querySelector('img[data-shown]') !== null;
    this.#nearCorner = cornerOf(source, from);
    this.#farCorner = cornerOf(target, to);
    this.#near = ghostOf(source, from);
    this.#far = ghostOf(target, to);
    // Letters over photographs, as on the block and on the screen.
    this.#near.style.zIndex = this.#far.style.zIndex = photo ? '0' : '1';
    host.append(this.#near, this.#far);
    target.style.visibility = 'hidden';
  }

  /** `near` and `far`: how much the block and the screen are scaled at the moment. */
  draw(q: number, R: Box, near: { x: number; y: number }, far: number): void {
    const { from, to } = this;
    const t = smooth(q, 0, 1);
    const at = {
      x: R.x + lerp(from.x * near.x, to.x * far, t),
      y: R.y + lerp(from.y * near.y, to.y * far, t),
      w: lerp(from.w * near.x, to.w * far, t),
      h: lerp(from.h * near.y, to.h * far, t),
    };
    this.#place(this.#near, from, at, this.#nearCorner, q);
    this.#place(this.#far, to, at, this.#farCorner, q);
    // The same shape in the same colour: the new one covers the old one before the old one goes.
    if (this.#waiting) {
      this.#far.style.opacity = '0';
      return;
    }
    this.#far.style.opacity = String(this.#photo ? smooth(q, 0, 0.1) : smooth(q, 0.04, 0.3));
    this.#near.style.opacity = String(1 - smooth(q, 0.3, 0.5));
  }

  #place(ghost: HTMLElement, natural: Box, at: Box, corner: number, q: number): void {
    if (!this.#photo) {
      ghost.style.transform = `translate(${at.x}px,${at.y}px) scale(${at.w / natural.w},${at.h / natural.h})`;
      return;
    }
    // A photo is cropped, never stretched.
    const scale = Math.max(at.w / natural.w, at.h / natural.h);
    const cutX = Math.max(0, natural.w - at.w / scale) / 2;
    const cutY = Math.max(0, natural.h - at.h / scale) / 2;
    const round = lerp(this.#nearCorner, this.#farCorner, clamp(q, 0, 1)) / scale;
    ghost.style.borderRadius = `${corner}px`;
    ghost.style.clipPath = `inset(${cutY}px ${cutX}px round ${round}px)`;
    ghost.style.transform = `translate(${at.x - cutX * scale}px,${at.y - cutY * scale}px) scale(${scale})`;
  }

  remove(): void {
    this.#near.remove();
    this.#far.remove();
    this.target.style.visibility = '';
  }
}

interface Neighbour {
  element: HTMLElement;
  box: Box;
  side: 'above' | 'below' | 'left' | 'right';
}

/** Whatever stands beside the block on any level, up to the screen itself. */
function neighboursOf(block: HTMLElement, screen: HTMLElement, frame: DOMRect, home: Box): Neighbour[] {
  const found: Neighbour[] = [];
  for (let node: HTMLElement | null = block; node && node !== screen; node = node.parentElement) {
    for (const element of node.parentElement?.children ?? []) {
      if (element === node || !(element instanceof HTMLElement) || element.dataset.still !== undefined) continue;
      const box = boxOf(element, frame);
      if (!box.w || !box.h || box.y > frame.height || box.y + box.h < 0) continue;
      const side = box.y + box.h <= home.y + 1 ? 'above' : box.y >= home.y + home.h - 1 ? 'below' : box.x + box.w <= home.x + 1 ? 'left' : box.x >= home.x + home.w - 1 ? 'right' : null;
      if (side) found.push({ element, box, side });
    }
  }
  return found;
}

export class MorphPicture {
  readonly #ghosts: HTMLElement;
  readonly #block: HTMLElement | null;
  readonly #blockGhost: HTMLElement | null = null;
  readonly #neighbours: Neighbour[] = [];
  readonly #corner: number;
  readonly #sources = new Map<string, { element: HTMLElement; box: Box }>();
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
    below: HTMLElement | null,
    block: HTMLElement | null,
    home: Box,
    private readonly frame: DOMRect,
  ) {
    this.#block = block;
    this.home = block ? boxOf(block, frame) : home;
    this.#corner = block ? cornerOf(skinOf(block), this.home) : 44;
    this.#ghosts = document.createElement('div');
    this.#ghosts.className = 'ghosts';
    this.#ghosts.setAttribute('aria-hidden', 'true');
    if (!block) return;
    this.#neighbours = below ? neighboursOf(block, below, frame, this.home) : [];
    this.layer.style.backgroundColor = getComputedStyle(skinOf(block)).backgroundColor;
    const ghost = ghostOf(block, this.home);
    const plain = { borderRadius: '0', clipPath: 'none', visibility: 'visible' };
    Object.assign(ghost.style, plain);
    Object.assign(skinOf(ghost).style, plain);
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
      this.#sources.set(name, { element, box: { ...box, x: box.x - this.home.x, y: box.y - this.home.y } });
    }
    this.layer.append(this.#ghosts);
    block.style.visibility = 'hidden';
    this.pair();
  }

  /** Finds the other half of each shared piece. The new screen may still be loading, so it is asked again. */
  pair(): void {
    if (this.#shared.size === this.#sources.size) return;
    const measured = this.body.style.transform;
    this.body.style.transform = 'none';
    const targets = sharedOf(this.body);
    for (const [name, { element, box }] of this.#sources) {
      if (this.#shared.has(name)) continue;
      const target = targets.get(name);
      if (!target) continue;
      const to = boxOf(target, this.frame);
      if (to.w < 1 || to.h < 1 || to.y > this.frame.height) continue;
      this.#shared.set(name, new Shared(this.#ghosts, target, element, box, to, name === 'photo'));
      const twin = this.#twins.get(name);
      if (twin) twin.style.visibility = 'hidden';
    }
    this.body.style.transform = measured;
  }

  draw(R: Box, q: number): void {
    const { frame, home } = this;
    if (q < 0.35) this.pair();
    paintWindow(this.layer, this.body, R, frame, lerp(this.#corner, q > 0.995 ? 0 : AIR, smooth(q, 0, 0.5)));
    if (this.#blockGhost) {
      this.body.style.opacity = String(smooth(q, 0.3, 0.8));
      this.#blockGhost.style.opacity = String(1 - smooth(q, 0.1, 0.6));
      this.#blockGhost.style.transform = `translate(${R.x}px,${R.y}px) scale(${R.w / home.w},${R.h / home.h})`;
      const near = { x: R.w / home.w, y: R.h / home.h };
      for (const shared of this.#shared.values()) shared.draw(q, R, near, R.w / frame.width);
    } else {
      this.layer.style.opacity = String(smooth(q, 0, 0.3));
    }
    for (const { element, box, side } of this.#neighbours) {
      let k: number;
      if (side === 'above') k = (R.y - GAP) / Math.max(1, home.y - GAP);
      else if (side === 'below') k = (frame.height - R.y - R.h - GAP) / Math.max(1, frame.height - home.y - home.h - GAP);
      else if (side === 'left') k = (R.x - GAP) / Math.max(1, home.x - GAP);
      else k = (frame.width - R.x - R.w - GAP) / Math.max(1, frame.width - home.x - home.w - GAP);
      k = clamp(k, 0.001, 1);
      const end = side === 'below' ? frame.height : side === 'right' ? frame.width : 0;
      element.style.transformOrigin = '0 0';
      element.style.transform =
        side === 'above' || side === 'below'
          ? `translateY(${end + (box.y - end) * k - box.y}px) scaleY(${k})`
          : `translateX(${end + (box.x - end) * k - box.x}px) scaleX(${k})`;
    }
  }

  remove(): void {
    for (const shared of this.#shared.values()) shared.remove();
    this.#ghosts.remove();
    if (this.#block) this.#block.style.visibility = '';
    for (const { element } of this.#neighbours) element.style.transform = element.style.transformOrigin = '';
    clearWindow(this.layer, this.body);
  }
}

/** Shows a full-size screen through the rectangle R, as wide as it, cut at the bottom. */
export function paintWindow(layer: HTMLElement, body: HTMLElement, R: Box, frame: DOMRect, corner: number): void {
  const right = frame.width - R.x - R.w;
  const bottom = frame.height - R.y - R.h;
  layer.style.clipPath = `inset(${R.y}px ${right}px ${bottom}px ${R.x}px round ${Math.max(0, corner)}px)`;
  body.style.transform = `translate(${R.x}px,${R.y}px) scale(${R.w / frame.width})`;
}

export function clearWindow(layer: HTMLElement, body: HTMLElement): void {
  for (const name of ['clipPath', 'opacity', 'backgroundColor'] as const) layer.style[name] = '';
  body.style.transform = body.style.opacity = '';
}
