import type { CSSProperties, ReactNode } from 'react';
import Image from 'next/image';
import type { Photo, VenueKind } from '@tapi/api/contract';
import { Rysunek } from '@tapi/kit/okno/drawings';
import { cutSpot, OUT, outside, photoSpot, type Scene, type Spot } from '@tapi/kit/okno/place';
import { PIN, pinPath } from '@tapi/kit/okno/shape';
import { photoSource } from '@/lib/media';
import o from '@/styles/okno.module.css';

/** Two windows: the pin of the logo, and a taller one for a whole first screen. */
const TALL = { pin: PIN, okno: 1.3 } as const;
type Shape = keyof typeof TALL;

/** The outlines every window of the page is cut with. Once in the layout. */
export const Outlines = () => (
  <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
    <defs>
      {(Object.keys(TALL) as Shape[]).map((shape) => (
        <clipPath key={shape} id={`ksztalt-${shape}`} clipPathUnits="objectBoundingBox"><path d={pinPath(100, 100 * TALL[shape])} transform={`scale(0.01 ${1 / (100 * TALL[shape])})`} /></clipPath>
      ))}
    </defs>
  </svg>
);

const part = (v: number): string => `${(v * 100).toFixed(2)}%`;
const put = ({ x, y, w }: Spot, tall: number): CSSProperties => ({ left: part(x), top: part(y / tall), width: part(w) });

interface Props {
  photo: Photo | null | undefined;
  kind?: VenueKind;
  shape?: Shape;
  /** Widths for `next/image`: how wide the window is on the page. */
  sizes: string;
  /** On the first screen. */
  first?: boolean;
  /** Only the photograph, without the thing that steps out: for small windows. */
  flat?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * The window of the app on a page: a photograph in a pin and the thing cut out of it, a little in front of the frame.
 * Where they lie is counted by the app itself (kit/okno/place.ts), here in parts of the window, so it fits any width.
 */
export function Okno({ photo, kind = 'other', shape = 'pin', sizes, first = false, flat = false, className = '', children }: Props) {
  const tall = TALL[shape];
  const source = photoSource(photo ?? null);
  const eager = first ? ({ loading: 'eager', fetchPriority: 'high' } as const) : {};
  if (!photo || !source) {
    return <span className={`${o.okno} ${className}`} style={{ aspectRatio: 1 / tall }} aria-hidden="true"><span className={o.pane} data-empty="" style={{ clipPath: `url(#ksztalt-${shape})` }}><Rysunek kind={kind} className={o.drawn} /></span>{children}</span>;
  }
  const box = { x: 0, y: 0, w: 1, h: tall };
  const cutSource = flat || !photo.cut ? null : photoSource({ ...photo, ref: photo.cut.ref });
  const cut = cutSource && photo.cut ? photo.cut : null;
  const scene: Scene = {
    ratio: photo.width / photo.height, focal: photo.focal, ...(photo.zoom && { zoom: photo.zoom }),
    cut: cut && { ratio: cut.width / cut.height, ...(cut.at && { at: cut.at }), ...(cut.pose && { pose: cut.pose }), ...(cut.behind && { behind: cut.behind }) },
  };
  // The spot of the app adds one px of spare to a photograph; here one is the whole window.
  const big = { x: 0, y: 0, w: 1000, h: 1000 * tall };
  const small = ({ x, y, w }: Spot): Spot => ({ x: x / 1000, y: y / 1000, w: w / 1000 });
  const at = photoSpot(big, scene, 0);
  const thing = cut ? cutSpot(big, scene, at, 0) : null;
  const held = cut?.at ? outside(big, scene) : null;
  // The thing steps out above and beside the arch, and goes behind the frame where the pin gets narrow.
  const [left, right, top] = [held && held.left > -500 ? 0 : -OUT * 2, held && held.right < 1500 ? 1 : 1 + OUT * 2, held && held.top > -500 ? 0 : -OUT * 3];
  return (
    <span className={`${o.okno} ${className}`} style={{ aspectRatio: 1 / tall }}>
      <span className={o.pane} style={{ clipPath: `url(#ksztalt-${shape})`, backgroundColor: photo.color }}>
        <Image src={source} width={photo.width} height={photo.height} alt="" sizes={sizes} style={put(small(at), tall)} {...eager} />
        {thing && cut && cutSource && <Image src={cutSource} width={cut.width} height={cut.height} alt="" sizes={sizes} style={put(small(thing), tall)} {...eager} />}
      </span>
      {thing && cut && cutSource && (
        <span className={o.out} style={{ clipPath: `polygon(${part(left)} ${part(top)}, ${part(right)} ${part(top)}, ${part(right)} 58%, ${part(left)} 58%)` }}>
          <Image src={cutSource} width={cut.width} height={cut.height} alt="" sizes={sizes} style={put(small(thing), tall)} {...eager} />
        </span>
      )}
      {children}
    </span>
  );
}
