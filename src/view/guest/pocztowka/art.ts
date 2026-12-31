/** What stands on the card, painted once: the thing cut out of the cover of a place as a sticker, and the sign of the place. */
import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { VenueKind, VenueRef } from '../../api/contract';
import { bitmapOf, HEAD } from '../../biz/silnik/pen';
import { Rysunek } from '../../kit/okno/drawings';
import { cutOf, focalOf, refOf, zoomOf } from '../../kit/okno/picture';
import { photoSpot } from '../../kit/okno/place';
import { PIN, pinPath } from '../../kit/okno/shape';
import { letterOf, loadSigns, plateFor, sampleSign, ZNAK_CORNER } from '../../kit/znak/znak';
import { fontReady, hueFor, tones, type Tones } from '../../theme';
import { INK, WHITE } from '../../theme/colour';

export interface Art {
  /** The sticker with its white edge and shadow, `size` for its longer side without them; it stands in the middle of a square `BLEED` times as big. */
  thing(size: number, ratio: number): HTMLCanvasElement;
  /** The sign, `x`, `y` is its corner. */
  sign(pen: CanvasRenderingContext2D, x: number, y: number, size: number): void;
}
/** Room around a sticker for its edge, its shadow and its turn. */
export const BLEED = 1.3;
const EDGE = 0.032;

const canvasOf = (w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('no 2d canvas');
  return [canvas, pen];
};
const plate = (x: number, y: number, size: number): Path2D => {
  const path = new Path2D();
  const r = size * ZNAK_CORNER;
  path.moveTo(x + r, y);
  path.arcTo(x + size, y, x + size, y + size, r);
  path.arcTo(x + size, y + size, x, y + size, r);
  path.arcTo(x, y + size, x, y, r);
  path.arcTo(x, y, x + size, y, r);
  path.closePath();
  return path;
};

/** The drawing of a sample place as a picture: its paints are variables of the page, and here there is no page. */
async function drawnSign(venue: VenueRef): Promise<HTMLImageElement | null> {
  if (sampleSign(venue.logo) === undefined) await loadSigns();
  const sign = sampleSign(venue.logo);
  if (!sign) return null;
  const paints = Object.entries(sign.paints).map(([name, value]) => [name, /--l, ([^)]+)\)/.exec(value)?.[1] ?? value] as const);
  const inside = paints.reduce((svg, [name, color]) => svg.replaceAll(`var(${name})`, color), sign.inside);
  const image = new Image(192, 192);
  image.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 96 96">${inside}</svg>`)}`;
  await image.decode();
  return image;
}

async function signOf(venue: VenueRef): Promise<Art['sign']> {
  const { logo } = venue;
  const picture = await drawnSign(venue).catch(() => null) ?? (logo && sampleSign(logo) === null ? await bitmapOf(logo.ref).catch(() => null) : null);
  if (picture) {
    const least = Math.min(picture.width, picture.height);
    return (pen, x, y, size) => {
      pen.save();
      pen.clip(plate(x, y, size));
      pen.fillStyle = logo ? plateFor(logo.color) : WHITE;
      pen.fillRect(x, y, size, size);
      pen.drawImage(picture, (picture.width - least) / 2, (picture.height - least) / 2, least, least, x, y, size, size);
      pen.restore();
    };
  }
  const { deep, full, onfull } = tones(hueFor(venue), 'light');
  return (pen, x, y, size) => {
    pen.save();
    pen.clip(plate(x, y, size));
    pen.fillStyle = deep;
    pen.fillRect(x, y, size, size);
    pen.fillStyle = full;
    pen.fill(new Path2D(pinPath(size * 0.77, size * 0.806, x + size * 0.115, y + size * 0.1)));
    Object.assign(pen, { fillStyle: onfull, textAlign: 'center', textBaseline: 'alphabetic', font: `900 ${size * 0.54}px ${HEAD}` });
    pen.fillText(letterOf(venue.name), x + size / 2, y + size * 0.682);
    pen.restore();
  };
}

/** The thing of a kind of place, in the paints of this one: the drawing of the kit as a picture. */
async function drawnThing(kind: VenueKind, { glow, deep }: Tones): Promise<HTMLImageElement> {
  const box = document.createElement('div');
  const root = createRoot(box);
  flushSync(() => root.render(createElement(Rysunek, { kind })));
  const svg = box.firstElementChild!;
  svg.setAttribute('width', '480');
  svg.setAttribute('height', '480');
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = `.a{fill:${glow}}.b{fill:${deep}}.w{fill:${WHITE}}.k{fill:${INK}}.line-w,.line-b{fill:none;stroke:${WHITE};stroke-linejoin:round;stroke-linecap:round}.line-b{stroke:${deep}}`;
  svg.prepend(style);
  const image = new Image(480, 480);
  image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  root.unmount();
  await image.decode();
  return image;
}

/** The thing alone, without edge and shadow, in the middle of a canvas `side` px wide. */
type Bare = (pen: CanvasRenderingContext2D, side: number, size: number) => void;

async function bareOf(venue: VenueRef): Promise<Bare> {
  const cut = cutOf(venue.cover);
  const thing = cut && (await bitmapOf(cut.ref).catch(() => null));
  if (thing) {
    const ratio = thing.width / thing.height;
    return (pen, side, size) => {
      const w = ratio >= 1 ? size : size * ratio;
      pen.drawImage(thing, (side - w) / 2, (side - w / ratio) / 2, w, w / ratio);
    };
  }
  const ref = refOf(venue.cover);
  const photo = ref && (await bitmapOf(ref).catch(() => null));
  if (photo) {
    return (pen, side, size) => {
      const box = { w: size / PIN, h: size, x: (side - size / PIN) / 2, y: (side - size) / 2 };
      const spot = photoSpot(box, { ratio: photo.width / photo.height, focal: focalOf(venue.cover), zoom: zoomOf(venue.cover), cut: null }, 0);
      pen.save();
      pen.clip(new Path2D(pinPath(box.w, box.h, box.x, box.y)));
      pen.drawImage(photo, spot.x, spot.y, spot.w, (spot.w * photo.height) / photo.width);
      pen.restore();
    };
  }
  // No picture of the place at all: the thing of its kind, in a pin of its colour. The sign is in the strip with the name already.
  const paint = tones(hueFor(venue), 'light');
  const drawing = await drawnThing(venue.kind, paint);
  return (pen, side, size) => {
    const [w, x, y] = [size / PIN, (side - size / PIN) / 2, (side - size) / 2];
    pen.fillStyle = paint.full;
    pen.fill(new Path2D(pinPath(w, size, x, y)));
    pen.drawImage(drawing, x + w * 0.19, y + size * 0.15, w * 0.62, w * 0.62);
  };
}

export async function artOf(venue: VenueRef): Promise<Art> {
  await fontReady;
  const sign = await signOf(venue);
  const bare = await bareOf(venue);
  return {
    sign,
    thing(size, ratio) {
      const side = size * BLEED * ratio;
      const real = size * ratio;
      const [one, first] = canvasOf(side);
      bare(first, side, real);
      const [cut, pen] = canvasOf(side);
      // The thing moved around in a circle and filled with white is the thing with an even edge.
      for (let i = 0; i < 28; i++) pen.drawImage(one, Math.cos((i * Math.PI) / 14) * real * EDGE, Math.sin((i * Math.PI) / 14) * real * EDGE);
      pen.globalCompositeOperation = 'source-in';
      pen.fillStyle = WHITE;
      pen.fillRect(0, 0, side, side);
      pen.globalCompositeOperation = 'source-over';
      pen.drawImage(one, 0, 0);
      const [canvas, over] = canvasOf(side);
      Object.assign(over, { shadowColor: `${INK}59`, shadowBlur: real * 0.07, shadowOffsetY: real * 0.045, shadowOffsetX: real * 0.012 });
      over.drawImage(cut, 0, 0);
      one.width = one.height = cut.width = cut.height = 0;
      return canvas;
    },
  };
}
