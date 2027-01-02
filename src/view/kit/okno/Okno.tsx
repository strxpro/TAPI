import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import type { VenueKind } from '../../api/contract';
import { calm, clamp, lerp, onDraw, smooth, Spring, wake } from '../../motion/spring';
import { barwa, type Barwa } from '../../theme';
import { Rysunek } from './drawings';
import { nameOf, noteSize, useCopy, type Need } from '../kopia';
import { cutOf, focalOf, isDark, refOf, useAddress, zoomOf, type Picture } from './picture';
import { cutSpot, inFrame, OUT, outside, photoSpot, type Cut, type Scene, type Spot } from './place';
import { boxPts, mixPts, pathOf, PIN, pinPts, windowPath, type Box } from './shape';
import { watchSeen, watchSize, type Size } from './watch';

export interface OknoHandle {
  readonly el: HTMLElement;
  /**
   * Shows the window `part` open: 0 a pin, 1 the whole element. No React, no reading of layout: made for every frame.
   * `box`: where it is now, in px from the corner of the element; by itself it goes from `home` to the whole element.
   * `pop`: how far the thing has come out in front of the frame, 0–1.
   */
  draw(part: number, now?: { box?: Box; pop?: number }): void;
  /** Resolves when the pictures are decoded. Ask before the window starts to grow. */
  ready(): Promise<void>;
}

export interface OknoProps {
  /** A photo from the data, the id of a sample or an address. Without it there is a drawing of the `kind`. */
  photo?: Picture;
  /** The thing from the photo that steps out in front of the frame. By itself: `photo.cut`, when the data has it. */
  cut?: Cut | null;
  kind?: VenueKind;
  /** Whose colours. By itself: of the element around it. */
  hue?: Barwa;
  /** Width in px of a window that is not going to open. Without it the element fills its parent and `home` says where the pin is. */
  size?: number;
  /** Height of the pin in widths, up to about 1.9. */
  tall?: number;
  home?: Box | ((room: Size) => Box);
  /** How open, 0–1. A spring is followed by itself, without rendering. */
  open?: number | Spring;
  /** Corner of the fully open window, px. */
  corner?: number;
  /** Light in the colour of the place around the pin. */
  glow?: boolean;
  /** A photo without a cut-out drifts slowly while it is on the screen. */
  alive?: boolean;
  /** Where the open photo grows quiet, so that letters can be read. */
  calmAt?: 'bottom' | 'top' | 'both' | 'none';
  /** What is in it. Without it the window is decoration. */
  alt?: string;
  /** In front of everything. Appears as the window opens. */
  children?: ReactNode;
  ref?: Ref<OknoHandle | null>;
  className?: string;
  style?: CSSProperties;
}

const shown = new Set<string>();
/** A drawing stands whole in the middle of the window. */
const DRAWN: Cut = { ref: '', width: 1, height: 1, pose: { pin: [0.5, 0.47, 0.66], full: [0.5, 0.5, 0.7] } };
/** A pin in the middle of the room, for a window whose owner has not said where it is. */
const middle = (tall: number) => ({ w, h }: Size): Box => {
  const width = Math.min(w * 0.76, (h * 0.86) / tall);
  return { x: (w - width) / 2, y: (h - width * tall) / 2, w: width, h: width * tall };
};

/** The window: a photograph seen through the pin, and the thing from it that steps out in front. */
export function Okno({ photo, cut: given, kind = 'other', hue, size, tall = PIN, home, open = 0, corner = 0, glow = false, alive = false, calmAt = 'bottom', alt, children, ref, className, style }: OknoProps) {
  const root = useRef<HTMLSpanElement>(null);
  const pane = useRef<HTMLSpanElement>(null);
  const pic = useRef<HTMLImageElement>(null);
  const out = useRef<HTMLSpanElement>(null);
  const thing = useRef<HTMLImageElement | HTMLSpanElement>(null);
  const wash = useRef<HTMLElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLElement>(null);

  const { url, gone } = useAddress(refOf(photo));
  const [broken, setBroken] = useState<string | null>(null);
  const empty = gone || (url !== null && broken === url);
  const cut = empty ? DRAWN : (given === undefined ? cutOf(photo) : given);
  const cutUrl = useAddress(empty ? null : (cut?.ref ?? null)).url;
  /** Natural proportions, for a picture the data says nothing about. */
  const [natural, setNatural] = useState<number | null>(null);
  const ratio = (typeof photo === 'object' && photo && photo.width / photo.height) || natural || 0.75;

  const { x: fx, y: fy } = focalOf(photo);
  const closer = zoomOf(photo);
  const scene = useMemo<Scene>(
    () => ({ ratio, focal: { x: fx, y: fy }, zoom: closer, cut: cut && { ratio: cut.width / cut.height, at: cut.at, pose: cut.pose, behind: cut.behind } }),
    [ratio, fx, fy, closer, cut],
  );

  /** What was drawn last, so that a new photo or a new size is drawn in the same place. */
  const now = useRef<{ part: number; box: Box | null; pop: number }>({ part: typeof open === 'number' ? open : open.p, box: null, pop: 1 });
  const room = useRef<Size>(size ? { w: size, h: size * tall } : { w: 0, h: 0 });
  const base = useRef({ photo: 0, cut: 0 });
  /** What the pictures are laid out in: no more points than that are kept. */
  const [needs, setNeeds] = useState<{ photo: Need | null; cut: Need | null }>({ photo: null, cut: null });
  if (typeof photo === 'object') noteSize(url, photo?.width, photo?.height);
  if (cut) noteSize(cutUrl, cut.width, cut.height);
  const src = useCopy(url, needs.photo);
  const cutSrc = useCopy(cutUrl, needs.cut);

  const paint = () => {
    const { w: W, h: H } = room.current;
    if (!W || !H || !pane.current) return;
    const { pop } = now.current;
    const part = clamp(now.current.part, 0, 1);
    const from = size ? { x: 0, y: 0, w: W, h: H } : typeof home === 'function' ? home(room.current) : (home ?? middle(tall)(room.current));
    const box = now.current.box ?? { x: lerp(from.x, 0, part), y: lerp(from.y, 0, part), w: lerp(from.w, W, part), h: lerp(from.h, H, part) };
    const shape = windowPath(box, part, corner);
    pane.current.style.clipPath = `path('${shape}')`;

    // Half open and staying so: a frame on the page.
    const framed = part === open && part > 0 && part < 1;
    const spot = photoSpot(box, scene, part, framed);
    const put = (node: HTMLElement | null, { x, y, w }: Spot, wide: number) => {
      if (node && wide) node.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${(w / wide).toFixed(5)})`;
    };
    put(pic.current, spot, base.current.photo);
    if (scene.cut && out.current) {
      const high = from.h / from.w;
      const asked = cutSpot(box, scene, spot, part, high);
      const at = framed && !scene.cut.at ? inFrame(box, asked, scene.cut.ratio) : asked;
      const grown = scene.cut.at ? 1 : lerp(0.84, 1, pop);
      const w = at.w * grown;
      put(thing.current, { x: at.x + (at.w - w) / 2, y: at.y + ((at.w - w) / scene.cut.ratio) * 0.7, w }, base.current.cut);
      const edge = part < 0.999 ? outside(box, scene, high, framed ? at : undefined) : null;
      if (edge) {
        const { left, right, low } = edge;
        const top = lerp(Math.max(low.left, low.right), edge.top, pop);
        const cx = box.x + box.w / 2;
        // It goes behind the frame along a slant, not along a step.
        const slant = box.w * 0.12;
        const n = (...points: number[]) => points.map((v) => v.toFixed(1)).join(' ');
        const [lowLeft, lowRight] = [Math.max(top, low.left), Math.max(top, low.right)];
        const [sideLeft, sideRight] = [Math.max(left, box.x - box.w * OUT), Math.min(right, box.x + box.w * (1 + OUT))];
        out.current.style.clipPath = `path('${shape}M${n(left, top)}H${n(right)}V${n(Math.max(top, lowRight - slant))}H${n(sideRight)}L${n(box.x + box.w, lowRight)}H${n(cx)}V${n(lowLeft)}H${n(box.x)}L${n(sideLeft, Math.max(top, lowLeft - slant))}H${n(left)}Z')`;
      } else if (pop < 0.999) {
        // Wide enough for anything that sticks out, and still a shape the pin can turn into.
        const free = boxPts({ x: box.x - box.w, y: box.y - box.h, w: box.w * 3, h: box.h * 3 });
        const frame = part <= 0 ? pinPts(box) : mixPts(pinPts(box), boxPts(box, corner), part);
        out.current.style.clipPath = `path('${pathOf(mixPts(frame, free, Math.max(0, pop) ** 2.2))}')`;
      } else out.current.style.clipPath = 'none';
    }
    if (wash.current) Object.assign(wash.current.style, { opacity: smooth(part, 0.1, 0.8).toFixed(3), clipPath: `path('${windowPath({ x: box.x - 0.6, y: box.y - 0.6, w: box.w + 1.2, h: box.h + 1.2 }, part, corner)}')` });
    if (over.current) {
      over.current.style.opacity = smooth(part, 0.35, 0.85).toFixed(3);
      over.current.style.visibility = part > 0.35 ? 'visible' : 'hidden';
    }
    if (light.current) {
      light.current.style.transform = `translate(${(box.x + box.w / 2).toFixed(1)}px,${(box.y + box.h * 0.46).toFixed(1)}px) scale(${(box.w / 100).toFixed(3)})`;
      light.current.style.opacity = (1 - smooth(part, 0.3, 0.9)).toFixed(3);
    }
  };
  const draw = useRef(paint);

  /** Pictures are laid out as big as they are ever going to be, and only made smaller: sharp all the way. */
  const settle = () => {
    const { w, h } = room.current;
    if (!w || !h) return;
    const box = { x: 0, y: 0, w, h };
    const spot = photoSpot(box, scene, size ? 0 : 1);
    base.current = { photo: spot.w, cut: scene.cut ? cutSpot(box, scene, spot, size ? 0 : 1).w : 0 };
    if (pic.current) Object.assign(pic.current.style, { width: `${spot.w}px`, height: `${spot.w / scene.ratio}px` });
    if (thing.current && scene.cut) Object.assign(thing.current.style, { width: `${base.current.cut}px`, height: `${base.current.cut / scene.cut.ratio}px` });
    const { photo: wide, cut: thingWide } = base.current;
    const same = (need: Need | null, width: number) => Math.abs((need?.w ?? 0) - width) < 1;
    setNeeds((was) => (same(was.photo, wide) && same(was.cut, thingWide) ? was : {
      photo: { w: wide, h: wide / scene.ratio, fit: 'exact' },
      cut: scene.cut && thingWide ? { w: thingWide, h: thingWide / scene.cut.ratio, fit: 'exact', clear: true } : null,
    }));
    paint();
  };
  const layout = useRef(settle);
  useLayoutEffect(() => {
    draw.current = paint;
    layout.current = settle;
    if (typeof open === 'number') now.current.part = open;
    if (size) room.current = { w: size, h: size * tall };
    settle();
  });
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || size) return;
    room.current = { w: el.clientWidth, h: el.clientHeight };
    layout.current();
    return watchSize(el, (next) => {
      room.current = next;
      layout.current();
    });
  }, [size]);
  useEffect(() => {
    if (!(open instanceof Spring)) return;
    const follow = () => {
      if (now.current.part === open.p) return;
      now.current.part = open.p;
      draw.current();
    };
    const off = onDraw(follow);
    wake();
    return off;
  }, [open]);
  useEffect(() => (alive && root.current ? watchSeen(root.current) : undefined), [alive]);

  useImperativeHandle(ref, () => ({
    get el() {
      return root.current as HTMLElement;
    },
    draw(part, { box, pop } = {}) {
      now.current = { part, box: box ?? null, pop: pop ?? now.current.pop };
      root.current?.setAttribute('data-live', '');
      draw.current();
    },
    async ready() {
      const pictures = [pic.current, thing.current].filter((node): node is HTMLImageElement => node instanceof HTMLImageElement);
      await Promise.all(pictures.map((node) => node.decode().catch(() => undefined)));
    },
  }), []);

  const onLoad = (address: string) => (event: { currentTarget: HTMLImageElement }) => {
    const img = event.currentTarget;
    // Decoded first, shown after: a picture never appears in stripes and never stops a movement.
    void img.decode().catch(() => undefined).then(() => {
      shown.add(address);
      img.dataset.shown = '';
    });
  };
  return (
    <span
      ref={root}
      className={`okno ${className ?? ''}`}
      {...(hue !== undefined && barwa(hue))}
      {...(alt ? { role: 'img', 'aria-label': alt } : children ? {} : { 'aria-hidden': true })}
      data-over={!empty && isDark(photo) ? 'dark' : 'light'}
      data-live={open instanceof Spring || undefined}
      data-drift={(alive && !cut && !calm()) || undefined}
      style={{ ...(size && { width: size, height: size * tall }), ...style }}
    >
      {glow ? <i ref={light} className="okno-glow" /> : null}
      <span ref={pane} className="okno-pane" data-empty={empty || undefined}>
        {url && src && !empty ? (
          <span className="okno-drift">
            <img
              ref={pic}
              className="okno-pic"
              src={src}
              data-of={nameOf(url)}
              alt=""
              draggable={false}
              decoding="async"
              data-shown={shown.has(src) ? '' : undefined}
              onLoad={(event) => {
                if (typeof photo !== 'object') setNatural(event.currentTarget.naturalWidth / event.currentTarget.naturalHeight);
                onLoad(src)(event);
              }}
              onError={() => setBroken(url)}
            />
          </span>
        ) : null}
      </span>
      {cut ? (
        <span ref={out} className="okno-out">
          {empty ? (
            <span ref={thing} className="okno-thing" data-shown=""><Rysunek kind={kind} /></span>
          ) : cutSrc ? (
            <img ref={thing as Ref<HTMLImageElement>} className="okno-thing" src={cutSrc} alt="" decoding="async" draggable={false} data-shown={shown.has(cutSrc) ? '' : undefined} onLoad={onLoad(cutSrc)} />
          ) : null}
        </span>
      ) : null}
      {/* Over the thing too: a dark sleeve under dark letters could not be read. */}
      {calmAt !== 'none' ? <i ref={wash} className="okno-wash" data-at={calmAt} /> : null}
      {children ? <div ref={over} className="okno-over">{children}</div> : null}
    </span>
  );
}
