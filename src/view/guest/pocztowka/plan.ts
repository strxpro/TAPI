/**
 * Where everything lies on the card. One plan for the card on the screen and for the picture that is sent, so what is seen is what
 * the friend gets. All measures follow from the width. No DOM here.
 */
import type { LatLng } from '../../api/contract';
import type { TownAt } from '../../map/cities';
import { cityOf } from '../../map/cities';
import { tilesOf, toLatLng } from '../../map/geo';
import { iceScale, metresFrom, PLATE_M } from '../../map/ice';
import { projectMini, type MiniView } from '../../map/mini';
import { LEADING, type Line } from '../../kit/okno/fit';
import type { Box } from '../../kit/okno/shape';
import { branches, crackBetween, platesNear, star, type Point } from './crack';

/** Height of the card in widths: that of a postcard held upright. */
export const TALL = 1.4;
/** The map goes on under the edge of the window by this much, px: it lies deeper than the paper and moves the other way. */
export const UNDER = 14;
/** More things than this are a pile. The number on the card and the list on the back have all of them. */
export const MOST = 5;
const SIZES = [0.5, 0.39, 0.345, 0.3, 0.27] as const;
const ZOOM = { near: 15.2, far: 9 } as const;
/** A hole in the ice is as big as the thing in it, but never more than so many plates from its middle. */
const HOLE = 9;

export interface Tag {
  text: string;
  font: number;
  w: number;
  h: number;
}
export interface Thing extends Point {
  /** Which stop of the day it is. */
  index: number;
  /** Its longer side; `x`, `y` is its middle. */
  size: number;
  turn: number;
  /** Where the place really is. */
  foot: Point;
  /** It had to step aside so far that a line leads to its place. */
  away: boolean;
  tag: Tag & Point;
}
export interface Plan {
  w: number;
  h: number;
  pad: number;
  date: { x: number; y: number; font: number };
  name: { x: number; y: number; w: number; size: number; lines: string[] };
  pin: Box;
  things: Thing[];
  /** The two corners the point of the window leaves free. */
  count: { x: number; y: number; font: number };
  points: { x: number; y: number; d: number };
  view: MiniView;
  anchor: LatLng;
  /** px of the card in a metre, and where the anchor of the ice lies on it. */
  scale: number;
  origin: Point;
  /** One for each place after the first, in the order of the day; m from the anchor. */
  cracks: Point[][];
  /** What cracks around each place when its hole opens. */
  stars: Point[][][];
  hairs: Point[][];
  /** Plates that fall out around each place, in the same order. */
  holes: Set<number>[];
}
export interface PlanOf {
  w: number;
  h: number;
  town: TownAt;
  /** At most `MOST` of them stand as things. */
  stops: readonly (LatLng & { name: string })[];
  /** Real widths of the letters: `widthOf` and `fitName` of the kit. */
  measure(text: string): number;
  title(width: number, room: { max: number; lines: number; height: number }): Line[];
}

const clamp = (low: number, value: number, high: number): number => Math.max(low, Math.min(high, value));

/** The strip with the name under a thing: smaller letters for a long name, and only then a shorter name. */
export function tagOf(name: string, font: number, most: number, measure: (text: string) => number): Tag {
  const around = (size: number) => size * 2.45;
  const room = (size: number) => most - around(size);
  let text = name.trim();
  let size = Math.min(font, most / (measure(text) + 2.45));
  if (size < font * 0.74) {
    size = font * 0.74;
    while (text.length > 3 && measure(`${text}…`) * size > room(size)) text = text.slice(0, -1).trimEnd();
    text += '…';
  }
  return { text, font: size, w: measure(text) * size + around(size), h: size * 1.85 };
}

/** Things that would lie on each other step aside, each as little as it must, and none leaves the window for the corners. */
export function spread(things: readonly { foot: Point; w: number; size: number; tag: number }[], zone: Box): Point[] {
  // Places under one address begin a step apart, so that each knows which way to go.
  const at = things.map(({ foot, size }, i) => ({ x: foot.x + Math.cos(i * 2.4) * size * 0.08, y: foot.y - size * 0.44 + Math.sin(i * 2.4) * size * 0.08 }));
  const box = things.map(({ w, size, tag }) => ({ w: Math.max(size * 0.8, w) + 6, up: size * 0.47, down: size * 0.47 + tag * 0.86 }));
  const home = things.map(({ foot, size }) => ({ x: foot.x, y: foot.y - size * 0.44 }));
  for (let turn = 0; turn < 320; turn++) {
    // Towards its own place, less and less: in the end only room counts.
    const pull = turn < 200 ? 0.03 : 0;
    at.forEach((one, i) => {
      one.x += (home[i]!.x - one.x) * pull;
      one.y += (home[i]!.y - one.y) * pull;
    });
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) {
        const [a, b, p, q] = [at[i]!, at[j]!, box[i]!, box[j]!];
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        if (turn < 120) {
          // First every one finds its side, as round things do; only then the strips with names are counted.
          const [far, apart] = [Math.hypot(dx, dy) || 0.01, (things[i]!.size + things[j]!.size) * 0.62];
          if (far >= apart) continue;
          const push = ((apart - far) / far) * 0.2;
          a.x -= dx * push;
          a.y -= dy * push;
          b.x += dx * push;
          b.y += dy * push;
          continue;
        }
        const overX = (p.w + q.w) / 2 - Math.abs(dx);
        const overY = (dy >= 0 ? p.down + q.up : p.up + q.down) - Math.abs(dy);
        if (overX <= 0 || overY <= 0) continue;
        if (overX < overY * 1.15) {
          const push = ((dx < 0 ? -1 : dx > 0 ? 1 : i % 2 ? -1 : 1) * overX) / 2 * 0.5;
          a.x -= push;
          b.x += push;
        } else {
          const push = ((dy < 0 ? -1 : 1) * overY) / 2 * 0.5;
          a.y -= push;
          b.y += push;
        }
      }
    }
    at.forEach((one, i) => {
      const { w, up, down } = box[i]!;
      one.x = clamp(zone.x + w / 2, one.x, Math.max(zone.x + w / 2, zone.x + zone.w - w / 2));
      one.y = clamp(zone.y + up, one.y, Math.max(zone.y + up, zone.y + zone.h - down));
    });
  }
  return at;
}

export function planOf({ w, h, town, stops, measure, title }: PlanOf): Plan {
  const pad = w * 0.058;
  const shown = stops.slice(0, MOST);
  const n = shown.length;
  const date = { x: pad, y: pad, font: w * 0.044 };
  const lines = title(w - 2 * pad, { max: w * 0.27, lines: 2, height: w * 0.25 });
  const letters = lines[0]?.size ?? w * 0.2;
  const name = { x: pad, y: date.y + date.font * 1.2, w: w - 2 * pad, size: letters, lines: lines.map(({ text }) => text) };
  const pinTop = name.y + lines.length * letters * LEADING + w * 0.045;
  const pinLow = h - pad * 0.8;
  const pinW = Math.min(w * 0.92, (pinLow - pinTop) / 1.02);
  const pin: Box = { x: (w - pinW) / 2, y: pinTop, w: pinW, h: pinLow - pinTop };

  /* ── the map: all places of the day in the wide part of the window ── */
  const size = w * SIZES[clamp(0, n - 1, SIZES.length - 1)]!;
  const world = shown.map(tilesOf);
  const [xs, ys] = [world.map(({ x }) => x), world.map(({ y }) => y)];
  const [wide, high] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  const target = { x: pin.x + pin.w / 2, y: pin.y + pin.h * (n === 1 ? 0.62 : 0.56) };
  const [roomX, roomY] = [pin.w * 0.6, pin.h * 0.4];
  const fits = Math.min(roomX / (wide || 1e-12), roomY / (high || 1e-12));
  // A bigger picture is the same picture, only bigger: the zoom counts from a card 360 wide.
  const bigger = Math.log2(w / 360);
  const zoom = clamp(ZOOM.far + bigger, 14 + Math.log2(fits / 512), ZOOM.near + bigger);
  const px = 512 * 2 ** (zoom - 14);
  const middle = { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 };
  const center = toLatLng({ x: middle.x + (pin.x + pin.w / 2 - target.x) / px, y: middle.y + (pin.y + pin.h / 2 - target.y) / px });
  const view: MiniView = { center, zoom, width: pin.w + 2 * UNDER, height: pin.h + 2 * UNDER };
  const onCard = (at: LatLng): Point => {
    const { x, y } = projectMini(view, at);
    return { x: x + pin.x - UNDER, y: y + pin.y - UNDER };
  };

  /* ── the things ── */
  const font = w * [0.052, 0.047, 0.043, 0.04, 0.038][clamp(0, n - 1, 4)]!;
  const feet = shown.map(onCard);
  const tags = shown.map((stop) => tagOf(stop.name, font, w * [0.66, 0.5, 0.45, 0.44, 0.31][clamp(0, n - 1, 4)]!, measure));
  const zone: Box = { x: pad * 0.55, y: pin.y - size * 0.06, w: w - pad * 1.1, h: pin.h - w * 0.17 };
  const spots = spread(shown.map((_, i) => ({ foot: feet[i]!, w: tags[i]!.w, size, tag: tags[i]!.h })), zone);
  const things = spots.map((at, i): Thing => ({
    ...at, index: i, size, foot: feet[i]!, turn: [-5, 6, -3, 7, -6][i % 5]!,
    away: Math.hypot(at.x - feet[i]!.x, at.y + size * 0.44 - feet[i]!.y) > size * 0.42,
    tag: { ...tags[i]!, x: at.x, y: at.y + size * 0.47 + tags[i]!.h * 0.36 },
  }));

  /* ── the ice ── */
  const anchor = cityOf(town).center;
  const scale = iceScale(anchor, zoom);
  const metres = stops.map(metresFrom(anchor));
  const far = Math.min(HOLE * PLATE_M, (size * 0.4) / scale);
  const cracks = metres.slice(1).map((to, i) => crackBetween(metres[i]!, to));
  const stars = metres.map((at) => star(at, far * 2.3));
  return {
    w, h, pad, date, name, pin, things, view, anchor, scale, origin: onCard(anchor), cracks, stars, hairs: [...cracks, ...stars.flat()].flatMap(branches),
    holes: metres.map((at) => platesNear([at], far)),
    count: { x: pad, y: h - pad, font: w * 0.2 },
    points: { x: w - pad - w * 0.115, y: h - pad - w * 0.115, d: w * 0.25 },
  };
}
