import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import type { VenueKind } from '../../api/contract';
import { feel, feelCount } from '../../feel/feel';
import type { Box } from '../../motion/body';
import { clamp, rubber } from '../../motion/spring';
import { barwa, KIND_HUE, type Barwa } from '../../theme';
import { PASSING_MS } from '../context';
import { Rysunek } from '../okno/drawings';
import { tie, type Widths } from '../okno/fit';
import { widthOf } from '../okno/measure';
import { zoom } from '../okno/Nazwa';
import { Okno } from '../okno/Okno';
import { cutOf, focalOf, refOf, useAddress, zoomOf, type Picture } from '../okno/picture';
import { around, photoSpot, type Cut } from '../okno/place';
import { PIN } from '../okno/shape';
import { watchNear, watchSize } from '../okno/watch';
import { Wycinek } from '../okno/Wycinek';
import { pressOf, type Press } from '../press';
import type { Wielkosc } from './bands';
import { Lone, type Grip, type Slot } from './wall';

/** rzecz: a cut-out on the colour of the place · zdjecie: a photo with the letters on a plate · okno: the pin with the thing stepping out */
export type Widok = 'rzecz' | 'zdjecie' | 'okno';
/** The colour of the field. `full` strong, `glow` quiet, `surf` white, `ink` dark. */
export type Pole = 'full' | 'glow' | 'surf' | 'ink';

export interface KafelProps {
  title: string;
  /** One quiet line: what it is and until when. */
  note?: ReactNode;
  /** A figure that is the main thing here: "11", "17:20". */
  big?: string | number;
  /** More under the letters, not to be pressed. */
  children?: ReactNode;
  /** A wish. In a `<Siatka>` without it: a rhythm of different sizes. */
  size?: Wielkosc;
  photo?: Picture;
  /** By itself `photo.cut`. `null`: only the photograph. */
  cut?: Cut | null;
  /** Without a photo there is a drawing of it. Without a photo and a kind: only letters. */
  kind?: VenueKind;
  /** By itself the colour of the `kind`. */
  hue?: Barwa;
  /** By itself: a large field gets the window, a photo without a cut-out fills the field, everything else is a thing on colour. */
  look?: Widok;
  field?: Pole;
  /** Not now: closed, sold out. Quieter, and just as easy to read. */
  dim?: boolean;
  /** It belongs to the guest: a white edge around the thing, like a sticker. */
  mine?: boolean;
  /** Something of its own in the top right corner: a bookmark, a badge. At least 44 px when it can be pressed. */
  corner?: ReactNode;
  /** Data is on its way. */
  wait?: boolean;
  /** `pin`: the pin in the middle of the field, in px of the screen. A window grows out of it. */
  onPress?(press: Press & { pin: Box }): void;
  /** Id of the element shared with the next screen, e.g. `venue-${id}`. */
  morph?: string;
  /** What a screen reader says instead of the letters. */
  label?: string;
  pressed?: boolean;
  /** Outside a `<Siatka>`: height in px (more when the letters need it). Without it the field fills its parent. */
  height?: number;
  className?: string;
  style?: CSSProperties;
}

/** Given by `<Siatka>` to each of its children. */
export const HangContext = createContext<{ slot: Slot; grip: Grip } | null>(null);

/** From the edge to the letters, px. */
const INSET = 15;
/** Distance of a plate from the edge, px. */
const PLATE = 8;
/** How far a thing steps over the edge. Not more than the gap, so it never lies on what the neighbour says. */
const OVER = 7;
/** The size a thing is laid out in; it is only ever scaled. */
const BASE = 180;
const CORNER = 26;
/** Letters of the title in px, by the size of the field. */
const TITLE: Record<Wielkosc, number> = { s: 20, m: 21, wysokie: 22, szerokie: 25, l: 30 };
const BIG: Record<Wielkosc, number> = { s: 42, m: 46, wysokie: 52, szerokie: 52, l: 64 };
/** Height of the pin in widths. */
const TALL = 1.16;
/** A finger that has moved this far was playing, not choosing, px. */
const PLAYED = 14;

/** A pin that stands in the middle of a field: the place a window grows out of. */
export function pinIn({ x, y, w, h }: Box): Box {
  const wide = Math.min(w, h) * 0.8;
  return { x: x + (w - wide) / 2, y: y + h / 2 - wide * 0.52, w: wide, h: wide * PIN };
}

/** Letters as big as they should be, narrower or smaller only when a word does not fit. */
function letters(el: HTMLElement, text: string, px: number, room: number, track = 0): void {
  let widest: Widths = [0, 0, 0];
  for (const word of text.split(/[ \n]+/)) {
    const wide = widthOf(word).map((w) => w + track * word.length) as unknown as Widths;
    if (wide[2] > widest[2]) widest = wide;
  }
  const [narrow, normal] = widest;
  const at = (stretch: number) => narrow + ((normal - narrow) * (stretch - 75)) / 25;
  const stretch = !normal || at(90) * px <= room ? 90 : clamp(75 + (25 * (room / px - narrow)) / (normal - narrow), 75, 90);
  // A word longer than any name is broken, or it would be written in letters nobody can read.
  const size = Math.max(px * 0.7, Math.min(px, (room * 0.985) / Math.max(0.01, at(stretch))));
  el.style.fontSize = `${size.toFixed(2)}px`;
  el.style.fontStretch = `${stretch.toFixed(1)}%`;
}

/** One field of the grid: a colour, a thing or a window that steps over its edge, and letters on a clean ground. */
export function Kafel(props: KafelProps) {
  const { title, note, big, children, size, photo, cut: given, kind: known, hue, look: asked, field, dim = false, mine = false, corner, wait = false, onPress, morph, label, pressed, height, className, style } = props;
  const kind = known ?? 'other';
  const hung = useContext(HangContext);
  const [lone] = useState(() => (hung ? null : new Lone(height ?? null)));
  const slot = (hung?.slot ?? lone?.slot)!;
  const grip = (hung?.grip ?? lone)!;

  const root = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLSpanElement>(null);
  const pic = useRef<HTMLImageElement>(null);
  const out = useRef<HTMLSpanElement>(null);
  const thing = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const name = useRef<HTMLElement>(null);
  const figure = useRef<HTMLElement>(null);
  const own = useRef<HTMLDivElement>(null);

  const [near, setNear] = useState(false);
  useEffect(() => (near || !root.current ? undefined : watchNear(root.current, () => setNear(true))), [near]);

  const ref = refOf(photo);
  const cut = given === undefined ? cutOf(photo) : given;
  /** Cut off on the left it cannot stand in the right corner: it belongs to its photograph. */
  const torn = !!cut?.at && cut.at.x < 0.012;
  const large = size === 'l' || size === 'szerokie';
  const first: Widok = asked ?? (wait || !ref ? 'rzecz' : cut && large ? 'okno' : cut && !torn ? 'rzecz' : 'zdjecie');
  const { url, gone } = useAddress(near && first === 'zdjecie' ? ref : null);
  const [broken, setBroken] = useState<string | null>(null);
  const failed = (near && first === 'zdjecie' && gone) || (url !== null && broken === url);
  const look: Widok = failed ? 'rzecz' : first;
  const [natural, setNatural] = useState<number | null>(null);
  const ratio = (typeof photo === 'object' && photo && photo.width / photo.height) || natural || 0.75;
  const { x: fx, y: fy } = focalOf(photo);
  const closer = zoomOf(photo);

  /** The thing itself: how wide for its height, and whether it was cut off by the edge of its photograph. */
  const drawn = look === 'rzecz' && (!cut || failed);
  /** The pin with everything that steps out of it: the letters keep away from the whole of it. */
  const window_ = useMemo(() => around({ x: 0, y: 0, w: BASE, h: BASE * TALL }, { ratio, focal: { x: fx, y: fy }, zoom: closer, cut: cut && { ratio: cut.width / cut.height, at: cut.at, pose: cut.pose, behind: cut.behind } }), [ratio, fx, fy, closer, cut]);
  const shape = look === 'okno' ? window_.w / window_.h : drawn || !cut ? 1 : cut.width / cut.height;
  const at = look === 'rzecz' && !drawn ? cut?.at : undefined;
  const bare = !ref && !cut && !known;
  const flush = !!at && (at.x + at.w > 0.988 || torn || at.y + (at.w * ratio) / shape > 0.98);

  /** Everything `draw` needs, measured when the field was last laid out. */
  const laid = useRef({ w: 0, h: 0, pw: 0, ph: 0, tw: 0, th: 0, base: 0, beside: false });
  const kind_ = size ?? 's';

  /** Where the thing is in a field of this size: the largest place that the letters leave free. */
  const spot = (w: number, h: number, s: number, beside: boolean): { x: number; y: number; w: number } => {
    const { tw, th } = laid.current;
    const over = flush ? 0 : look === 'okno' ? -10 : mine ? -1 : OVER;
    const right = tw ? INSET + tw * s + 8 : 0;
    const below = th ? INSET - 3 + th * s + 7 : 0;
    // Beside the letters it may be as high as the field and look out over its upper edge; below them it has the whole width.
    const room = beside ? { w: w + over - right, h: h + over + (flush ? 0 : OVER * 1.7) } : { w: w * (look === 'okno' ? 0.84 : 0.96) + over, h: h + over - below };
    const wide = Math.max(24, Math.min(room.w, room.h * shape));
    return { x: w + over - wide, y: h + over - wide / shape, w: wide };
  };
  const draw = ({ w, h }: Box, lift: number, lean: number) => {
    const { w: W, h: H, pw, ph, base, beside } = laid.current;
    if (!W || !pane.current) return;
    const s = Math.min(1, w / W, Math.max(0.8, h / H));
    pane.current.style.clipPath = `inset(0 ${(pw - w).toFixed(2)}px ${(ph - h).toFixed(2)}px 0 round ${CORNER}px)`;
    if (pic.current && base) {
      const more = 0.05 * lift;
      const at = photoSpot({ x: (-w * more) / 2, y: (-h * more) / 2, w: w * (1 + more), h: h * (1 + more) }, { ratio, focal: { x: fx, y: fy }, zoom: closer }, 0);
      pic.current.style.transform = `translate(${at.x.toFixed(2)}px,${at.y.toFixed(2)}px) scale(${(at.w / base).toFixed(5)})`;
    }
    if (thing.current && out.current) {
      const at = spot(w, h, s, beside);
      // A thing cut off by its photograph stays in the corner and grows only with the field, or its straight edge would show.
      const grown = flush ? 1 : 1 + 0.07 * lift;
      const pull = flush ? Math.max(0, lean * 0.3) : lean * 0.45;
      // It grows over the edge, away from the letters.
      const [ax, ay] = flush ? [1, 1] : [0.5, 0.1];
      const [dx, dy] = [at.w * ax, (at.w / shape) * ay];
      thing.current.style.transform = `translate(${(at.x + pull + dx).toFixed(2)}px,${(at.y + dy).toFixed(2)}px) rotate(${flush ? 0 : (lean * 0.16 - lift * 3.5).toFixed(2)}deg) scale(${((at.w / BASE) * grown).toFixed(5)}) translate(${(-BASE * ax).toFixed(2)}px,${((-BASE / shape) * ay).toFixed(2)}px)`;
      out.current.style.clipPath = flush ? `inset(-40px ${(pw - w).toFixed(2)}px ${(ph - h).toFixed(2)}px -40px round 0 0 ${CORNER}px 0)` : '';
    }
    if (text.current) text.current.style.transform = look === 'zdjecie' ? `translateY(${(h - H).toFixed(2)}px) scale(${s.toFixed(4)})` : s < 1 ? `scale(${s.toFixed(4)})` : '';
    if (own.current) own.current.style.transform = `translateX(${(w - W).toFixed(2)}px)`;
  };
  const skin = useRef({ draw, spot, title, big, look, kind: kind_, corner: !!corner, bare });
  skin.current = { draw, spot, title, big, look, kind: kind_, corner: !!corner, bare };

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    slot.skin = {
      el,
      fit(w) {
        const { look: now, kind: of, title: words, big: number, corner: taken, bare: alone } = skin.current;
        if (!text.current) return;
        // A wide field keeps its right side for the thing.
        const most = now === 'zdjecie' ? (w > 250 ? w * 0.74 : w - PLATE * 2) : w > 250 ? w * 0.56 : w - INSET * 2;
        text.current.style.maxWidth = `${most.toFixed(1)}px`;
        const room = most - (now === 'zdjecie' ? 26 : taken && w <= 250 ? 34 : 0);
        const scale = zoom();
        if (name.current) letters(name.current, tie(words), TITLE[of] * (number !== undefined ? 0.86 : 1) * scale, room);
        if (figure.current) letters(figure.current, String(number), BIG[of] * (alone ? 1.55 : 1) * scale, room, 0.025);
      },
      need() {
        const { current: node } = text;
        const box = laid.current;
        box.tw = node?.offsetWidth ?? 0;
        box.th = node?.offsetHeight ?? 0;
        if (skin.current.look === 'zdjecie') return box.th + PLATE * 2 + 52;
        const wide = parseFloat(node?.style.maxWidth || '0') > 145;
        return box.th + INSET * 2 + (wide ? 0 : 58);
      },
      rest(w, h, most) {
        const box = laid.current;
        Object.assign(box, { w, h, pw: most.w, ph: most.h });
        const put = (node: HTMLElement | null, wide: number, high: number) => node && Object.assign(node.style, { width: `${wide}px`, height: `${high}px` });
        put(el, w, h);
        put(pane.current, most.w, most.h);
        put(out.current, most.w, most.h);
        const { spot: place } = skin.current;
        const [side, under] = [place(w, h, 1, true), place(w, h, 1, false)];
        box.beside = side.w > under.w * 1.04;
        sizePic();
      },
      draw: (now, lift, lean) => {
        el.style.translate = `${now.x.toFixed(2)}px ${now.y.toFixed(2)}px`;
        skin.current.draw(now, lift, lean);
      },
    };
    return () => {
      slot.skin = null;
    };
  }, [slot]);
  /** The photograph is laid out as big as the field at rest, so it is sharp there. */
  const pictureSize = useRef({ ratio, fx, fy, closer });
  pictureSize.current = { ratio, fx, fy, closer };
  const sizePic = () => {
    const { w, h } = laid.current;
    if (!pic.current || !w) return;
    const { ratio: r, fx: x, fy: y, closer: nearer } = pictureSize.current;
    const wide = photoSpot({ x: 0, y: 0, w, h }, { ratio: r, focal: { x, y }, zoom: nearer }, 0).w;
    laid.current.base = wide;
    Object.assign(pic.current.style, { width: `${wide}px`, height: `${wide / r}px` });
  };

  useLayoutEffect(() => {
    sizePic();
    slot.fresh();
  });
  // New letters or another kind of picture: measured again, once for everybody who has changed.
  useLayoutEffect(() => grip.again(), [grip, title, note, big, children, kind_, look, shape, flush, bare, !corner]);
  useLayoutEffect(() => {
    const el = root.current;
    if (!lone || !el?.parentElement) return;
    const { clientWidth: w, clientHeight: h } = el.parentElement;
    lone.arrange(w, h);
    const off = watchSize(el.parentElement, (now) => lone.arrange(now.w, now.h));
    return () => {
      off();
      lone.end();
    };
  }, [lone]);

  /** Of the last touch: how far the finger went, and whether the hand has already felt it. */
  const touch = useRef({ far: 0, felt: false });
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const down = (event: PointerEvent<HTMLElement>) => {
    if (!onPress || event.button || stop.current) return;
    const { pointerId: id, clientX: x, clientY: y } = event;
    const el = event.currentTarget;
    let amount = 0.4;
    let pull = { x: 0, y: 0 };
    const bend = () => grip.hold(slot, amount, pull.x, pull.y);
    const timer = setTimeout(() => {
      amount = 1;
      touch.current.felt = true;
      feel('ugiecie');
      el.dataset.down = '';
      bend();
    }, PASSING_MS);
    touch.current = { far: 0, felt: false };
    bend();
    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== id) return;
      touch.current.far = Math.max(touch.current.far, Math.hypot(e.clientX - x, e.clientY - y));
      pull = { x: rubber(e.clientX - x, 44), y: rubber(e.clientY - y, 16) };
      bend();
    };
    const up = (e: globalThis.PointerEvent) => e.pointerId === id && stop.current?.();
    stop.current = () => {
      stop.current = null;
      clearTimeout(timer);
      delete el.dataset.down;
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      grip.drop();
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  };
  const press = (event: MouseEvent) => {
    const el = root.current;
    if (!onPress || !el || (event.detail && touch.current.far > PLAYED)) return;
    const made = pressOf(event, el, morph);
    const { x, y, width: w, height: h } = made.rect;
    const inside = look === 'okno' ? thing.current?.firstElementChild?.getBoundingClientRect() : null;
    const before = feelCount();
    onPress({ ...made, pin: inside ? { x: inside.x, y: inside.y, w: inside.width, h: inside.height } : pinIn({ x, y, w, h }) });
    // A tap quicker than the wait is felt too, unless what it did has already been.
    if (!touch.current.felt && feelCount() === before) feel('ugiecie');
  };

  const Hit = onPress ? 'button' : 'div';
  const paint: Pole = field ?? (dim ? 'glow' : look === 'okno' ? 'glow' : 'full');
  return (
    <div
      ref={root}
      className={`kafel ${className ?? ''}`}
      {...barwa(hue ?? KIND_HUE[kind])}
      {...(morph && { 'data-morph': morph })}
      data-look={look}
      data-field={paint}
      data-size={kind_}
      data-dim={dim || undefined}
      data-wait={wait || undefined}
      style={style}
    >
      <span ref={pane} className="kafel-pane" aria-hidden="true">
        {look === 'zdjecie' && url ? (
          <img
            ref={pic}
            className="kafel-pic"
            src={url}
            alt=""
            draggable={false}
            onLoad={(event) => {
              const img = event.currentTarget;
              if (typeof photo !== 'object') setNatural(img.naturalWidth / img.naturalHeight);
              void img.decode().catch(() => undefined).then(() => (img.dataset.shown = ''));
            }}
            onError={() => setBroken(url)}
          />
        ) : null}
      </span>
      {look !== 'zdjecie' && !wait && !bare ? (
        <span ref={out} className="kafel-out" aria-hidden="true">
          <span ref={thing} className="kafel-thing" style={{ width: BASE, height: BASE / shape }}>
            {!near ? null : look === 'okno' ? <Okno photo={photo} cut={cut} kind={kind} size={BASE} tall={TALL} calmAt="none" style={{ scale: BASE / window_.w, transformOrigin: '0 0', translate: `${(-window_.x * BASE) / window_.w}px ${(-window_.y * BASE) / window_.w}px` }} /> : drawn ? <Rysunek kind={kind} /> : <Wycinek cut={cut} kind={kind} size={shape >= 1 ? BASE : BASE / shape} edge={mine && !flush} />}
          </span>
        </span>
      ) : null}
      <Hit
        className="kafel-hit"
        {...(onPress && { type: 'button' as const, 'data-press': '', 'aria-label': label, 'aria-pressed': pressed, onClick: press, onPointerDown: down })}
        aria-busy={wait || undefined}
      >
        <span ref={text} className="kafel-text">
          {corner && look !== 'zdjecie' ? <i className="kafel-clear" /> : null}
          {big !== undefined ? <b ref={figure} className="kafel-big">{big}</b> : null}
          {title ? <b ref={name} className="kafel-title">{tie(title)}</b> : null}
          {note ? <span className="kafel-note">{typeof note === 'string' ? tie(note) : note}</span> : null}
          {children}
        </span>
      </Hit>
      {corner ? <div ref={own} className="kafel-corner">{corner}</div> : null}
    </div>
  );
}
