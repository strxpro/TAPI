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
import { LEADING, tie, type Line } from '../../kit/okno/fit';
import type { Box } from '../../kit/okno/shape';
import { branches, crackBetween, platesNear, star, type Point } from './crack';

/** Height of the card in widths: that of a postcard held upright. */
export const TALL = 1.4;
/** The map goes on under the edge of the window by this much, px: it lies deeper than the paper and moves the other way. */
export const UNDER = 14;
/** More things than this are a pile. The number on the card and the list on the back have all of them. */
export const MOST = 5;
/** Nothing is written smaller than this, px on the screen: the smallest letters of the app. */
export const LEAST = 12.5;
/** For one thing on the card, for two… its size and the width of the strip with its name, in widths of the card. */
const SIZES = [0.56, 0.4, 0.35, 0.3, 0.27] as const;
const NAMES = [0.8, 0.5, 0.47, 0.46, 0.44] as const;
const FONTS = [0.056, 0.05, 0.047, 0.045, 0.043] as const;
/** How much smaller the things may get and how much narrower the strips, one after another; the last two only where even two things have no room. */
const TRIES = [[1, 1], [0.92, 1], [0.92, 0.92], [0.84, 1], [0.84, 0.92], [0.76, 1], [0.76, 0.92], [0.68, 0.84], [0.62, 0.84]] as const;
const LAST = 2;
const ZOOM = { near: 15.2, far: 9, alone: 14.35 } as const;
/** A hole in the ice is as big as the thing in it, but never more than so many plates from its middle. */
const HOLE = 9;

export interface Tag {
  /** The whole name, never cut. */
  lines: string[];
  font: number;
  w: number;
  h: number;
  /** The sign in it. */
  sign: number;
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
  /** Places of the day that no thing stands for: „i jeszcze 3”, in the point of the window. */
  rest: (Point & { text: string; font: number; w: number; h: number }) | null;
  /** The two corners the point of the window leaves free. `y`: the line the number stands on; `notes`: those of the words under it. */
  count: { x: number; y: number; font: number; small: number; notes: number[] };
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
  /** At most `MOST` of them stand as things: as many as have room with all of their names. */
  stops: readonly (LatLng & { name: string })[];
  /** What the corner says: the number and the words under it. */
  corner: { count: string; notes: readonly string[] };
  /** „i jeszcze 3” */
  rest(count: number): string;
  /** Real widths of the letters: `widthOf` and `fitName` of the kit. */
  measure(text: string): number;
  title(width: number, room: { max: number; lines: number; height: number }): Line[];
}

const clamp = (low: number, value: number, high: number): number => Math.max(low, Math.min(high, value));

/** Between two lines of a name, in sizes of its letters. */
export const TAG_LINE = 1.08;
/** The most even way of putting the words on `count` lines. */
function rowsOf(words: readonly string[], count: number, measure: (text: string) => number): string[] {
  if (count === 1) return [words.join(' ')];
  let [best, least]: [string[], number] = [[], Infinity];
  for (let i = 1; i <= words.length - count + 1; i++) {
    const rows = [words.slice(0, i).join(' '), ...rowsOf(words.slice(i), count - 1, measure)];
    const wide = Math.max(...rows.map(measure));
    if (wide < least) [best, least] = [rows, wide];
  }
  return best;
}
/**
 * The strip with the name under a thing, at most `most` wide. A long name first has smaller letters, then another line; it is never cut
 * and its letters are never smaller than `least`. A word that is longer than the strip goes on in the next line.
 */
export function tagOf(name: string, font: number, most: number, measure: (text: string) => number, least = LEAST): Tag {
  const [top, low] = [Math.max(font, least), least];
  // Around the letters, in sizes of them: the edge, the sign and the gap after it.
  const signOf = (rows: number) => (rows > 1 ? 1.9 : 1.42);
  const around = (rows: number) => signOf(rows) + 1.08;
  const room = Math.max(3, most / low - around(2));
  const words = tie(name.trim()).split(' ').flatMap((word) => {
    const parts: string[] = [''];
    for (const sign of word) {
      if (measure(parts.at(-1)! + sign) > room) parts.push('');
      parts[parts.length - 1] += sign;
    }
    return parts;
  });
  let found: { rows: string[]; size: number } | null = null;
  for (let count = 1; count <= Math.min(words.length, 6); count++) {
    const rows = rowsOf(words, count, measure);
    const size = Math.min(top, most / (Math.max(...rows.map(measure)) + around(count)));
    if (!found || size > found.size) found = { rows, size };
    // One line that is a little smaller is better than two.
    if (found.size >= Math.max(low, top * 0.88)) break;
    if (found.size >= low && count >= 2) break;
  }
  const { rows, size } = found!;
  const sign = signOf(rows.length) * size;
  return { lines: rows, font: size, sign, w: Math.max(...rows.map(measure)) * size + around(rows.length) * size, h: Math.max(sign + size * 0.44, rows.length * TAG_LINE * size + size * 0.7) };
}

/** A thing with the strip under it: `x`, `y` of both is the middle of the thing. */
export interface Standing {
  foot: Point;
  /** Width and height of the strip. */
  w: number;
  tag: number;
  size: number;
}
const homeOf = ({ foot, size }: Standing): Point => ({ x: foot.x, y: foot.y - size * 0.44 });
/** The strip lies over the lower edge of the thing by a third of a line. */
const tagTop = ({ size, tag }: Pick<Standing, 'size' | 'tag'>): number => size * 0.47 - Math.min(tag * 0.14, size * 0.04);

/**
 * Things that would lie on each other step aside, each as little as it must; none leaves the `zone` and none lies on what is `still`.
 * `from`: where they begin; without it at their own places.
 */
export function spread(things: readonly Standing[], zone: Box, still: readonly Box[] = [], from?: readonly Point[]): Point[] {
  // Places under one address begin a step apart, so that each knows which way to go.
  const home = things.map(homeOf);
  const at = home.map((own, i) => (from ? { ...from[i]! } : { x: own.x + Math.cos(i * 2.4) * things[i]!.size * 0.08, y: own.y + Math.sin(i * 2.4) * things[i]!.size * 0.08 }));
  const box = things.map((one) => ({ w: Math.max(one.size * 0.84, one.w) + 6, up: one.size * 0.47, down: tagTop(one) + one.tag + 3 }));
  // With places to begin at it is settled soon, or never.
  const turns = from ? 160 : 420;
  let was = at.map((one) => ({ ...one }));
  for (let turn = 0; turn < turns; turn++) {
    // Towards its own place, less and less: in the end only room counts.
    const pull = turn < 200 && !from ? 0.03 : 0;
    at.forEach((one, i) => {
      one.x += (home[i]!.x - one.x) * pull;
      one.y += (home[i]!.y - one.y) * pull;
    });
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) {
        const [a, b, p, q] = [at[i]!, at[j]!, box[i]!, box[j]!];
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        if (turn < 120 && !from) {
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
      for (const hard of still) {
        const [left, right] = [one.x + w / 2 - hard.x, hard.x + hard.w - one.x + w / 2];
        const [over, under] = [one.y + down - hard.y, hard.y + hard.h - one.y + up];
        if (left <= 0 || right <= 0 || over <= 0 || under <= 0) continue;
        // Up, or past it on the side where there is less of the way.
        if (over <= Math.min(left, right) * 1.2) one.y -= over;
        else one.x += left < right ? -left : right;
      }
      one.x = clamp(zone.x + w / 2, one.x, Math.max(zone.x + w / 2, zone.x + zone.w - w / 2));
      one.y = clamp(zone.y + up, one.y, Math.max(zone.y + up, zone.y + zone.h - down));
    });
    if ((from || turn >= 200) && at.every(({ x, y }, i) => Math.abs(x - was[i]!.x) + Math.abs(y - was[i]!.y) < 0.01)) break;
    was = at.map((one) => ({ ...one }));
  }
  return at;
}

const shared = (a: Box, b: Box, air: number): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + air) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + air);
const bodyOf = ({ size }: Standing, { x, y }: Point): Box => ({ x: x - size * 0.4, y: y - size * 0.42, w: size * 0.8, h: size * 0.84 });
const stripOf = (one: Standing, { x, y }: Point): Box => ({ x: x - one.w / 2, y: y + tagTop(one), w: one.w, h: one.tag });
/**
 * How much thing `i`, standing at `p`, takes away from the names, the corners and the edge; nothing when it stands well. Two things
 * may touch, two names or a name and a thing may not.
 */
function harm(i: number, p: Point, things: readonly Standing[], at: readonly Point[], zone: Box, still: readonly Box[], air = 0): number {
  const one = things[i]!;
  const [body, strip] = [bodyOf(one, p), stripOf(one, p)];
  const out = Math.max(0, zone.x - strip.x) + Math.max(0, strip.x + strip.w - zone.x - zone.w) + Math.max(0, zone.y - (p.y - one.size * 0.47)) + Math.max(0, strip.y + strip.h - zone.y - zone.h);
  let sum = out * one.size;
  for (const hard of still) sum += shared(hard, strip, air) + shared(hard, body, air);
  at.forEach((q, j) => {
    if (j === i) return;
    const other = things[j]!;
    const [its, name] = [bodyOf(other, q), stripOf(other, q)];
    sum += shared(strip, name, air) + shared(strip, its, air) + shared(body, name, air) + Math.max(0, one.size * 0.74 - Math.hypot(p.x - q.x, p.y - q.y)) * one.size;
  });
  return sum;
}
/** Whether every name can be read and nothing lies on a corner. */
const clear = (things: readonly Standing[], at: readonly Point[], zone: Box, still: readonly Box[]): boolean => things.every((_, i) => harm(i, at[i]!, things, at, zone, still) < 0.5);

/** Where pushing is not enough: one after another tries a step aside and stays where it does less harm. The same steps every time. */
function mend(things: readonly Standing[], from: readonly Point[], zone: Box, still: readonly Box[]): Point[] {
  const at = from.map((one) => ({ ...one }));
  let luck = 7;
  const next = (): number => (luck = (luck * 16_807) % 2_147_483_647) / 2_147_483_647 - 0.5;
  const STEPS = 160 * things.length;
  for (let step = 0; step < STEPS; step++) {
    const i = step % things.length;
    const now = harm(i, at[i]!, things, at, zone, still, 3);
    if (!now) {
      if (step % 16 === 0 && clear(things, at, zone, still)) break;
      continue;
    }
    const far = zone.w * (0.7 * (1 - step / STEPS) ** 2 + 0.03);
    const there = { x: at[i]!.x + next() * far, y: at[i]!.y + next() * far };
    if (harm(i, there, things, at, zone, still, 3) < now) at[i] = there;
  }
  return at;
}

/** Where things stand well when they cannot stand at their own places: parts of the zone. */
const SPOTS: readonly (readonly (readonly [number, number])[])[] = [
  [[0.5, 0.42]],
  [[0.28, 0.24], [0.72, 0.58]], [[0.72, 0.24], [0.28, 0.58]], [[0.5, 0.2], [0.5, 0.66]], [[0.25, 0.4], [0.75, 0.4]],
  [[0.5, 0.18], [0.24, 0.55], [0.76, 0.55]], [[0.24, 0.22], [0.76, 0.22], [0.5, 0.62]], [[0.27, 0.16], [0.73, 0.4], [0.3, 0.62]], [[0.73, 0.16], [0.27, 0.4], [0.7, 0.62]],
  [[0.25, 0.2], [0.75, 0.2], [0.25, 0.56], [0.75, 0.56]], [[0.5, 0.14], [0.24, 0.42], [0.76, 0.42], [0.5, 0.72]],
  [[0.25, 0.16], [0.75, 0.16], [0.25, 0.48], [0.75, 0.48], [0.5, 0.8]], [[0.5, 0.14], [0.22, 0.32], [0.78, 0.32], [0.3, 0.62], [0.72, 0.62]],
];
/** Which thing goes to which spot, so that all of them together go the least way. */
function matched(from: readonly Point[], spots: readonly Point[]): Point[] {
  let [best, least]: [Point[], number] = [[], Infinity];
  const put = (done: Point[], left: readonly Point[], way: number): void => {
    if (way >= least) return;
    if (!left.length) return void ([best, least] = [done, way]);
    left.forEach((spot, i) => put([...done, spot], left.filter((_, j) => j !== i), way + (spot.x - from[done.length]!.x) ** 2 + (spot.y - from[done.length]!.y) ** 2));
  };
  put([], spots, 0);
  return best;
}
/** The best places for these things, or nothing when they have no room. */
function settle(things: readonly Standing[], zone: Box, still: readonly Box[]): Point[] | null {
  const home = things.map(homeOf);
  const starts = SPOTS.filter((spots) => spots.length === things.length).map((spots) => matched(home, spots.map(([x, y]) => ({ x: zone.x + x * zone.w, y: zone.y + y * zone.h }))));
  const pushed = [undefined, ...starts].map((from) => ({ at: spread(things, zone, still, from), dear: from ? 1.15 : 1 }));
  const good = pushed.filter(({ at }) => clear(things, at, zone, still));
  // Only the most hopeful ones are worth the longer way.
  const all = ({ at }: { at: Point[] }): number => at.reduce((sum, one, i) => sum + harm(i, one, things, at, zone, still), 0);
  const tried = good.length ? good : pushed.sort((one, other) => all(one) - all(other)).slice(0, 3).map(({ at, dear }) => ({ at: mend(things, at, zone, still), dear })).filter(({ at }) => clear(things, at, zone, still));
  let [best, least]: [Point[] | null, number] = [null, Infinity];
  for (const { at, dear } of tried) {
    // Their own places are worth something: a map is a map.
    const way = at.reduce((sum, one, i) => sum + Math.hypot(one.x - home[i]!.x, one.y - home[i]!.y), 0) * dear;
    if (way < least) [best, least] = [at, way];
  }
  return best;
}
/** The first, the last and what lies evenly between them. */
const some = (all: number, few: number): number[] => Array.from({ length: few }, (_, i) => (few === 1 ? all - 1 : Math.round((i * (all - 1)) / (few - 1))));

export function planOf({ w, h, town, stops, corner, rest, measure, title }: PlanOf): Plan {
  const pad = w * 0.058;
  const date = { x: pad, y: pad, font: Math.max(LEAST, w * 0.044) };
  const lines = title(w - 2 * pad, { max: w * 0.27, lines: 2, height: w * 0.25 });
  const letters = lines[0]?.size ?? w * 0.2;
  const name = { x: pad, y: date.y + date.font * 1.2, w: w - 2 * pad, size: letters, lines: lines.map(({ text }) => text) };
  const pinTop = name.y + lines.length * letters * LEADING + w * 0.045;
  const pinLow = h - pad * 0.8;
  const pinW = Math.min(w * 0.92, (pinLow - pinTop) / 1.02);
  const pin: Box = { x: (w - pinW) / 2, y: pinTop, w: pinW, h: pinLow - pinTop };

  /* ── the two corners ── */
  const small = Math.max(LEAST, w * 0.042);
  const notes = corner.notes.map((_, i) => h - pad - small * 0.2 - (corner.notes.length - 1 - i) * small * 1.2);
  const count = { x: pad, y: (notes[0] ?? h - pad) - small * 1.15, font: w * 0.2, small, notes };
  const points = { x: w - pad - w * 0.115, y: h - pad - w * 0.115, d: w * 0.25 };
  const air = w * 0.02;
  const number: Box = { x: 0, y: count.y - count.font * 0.76 - air, w: pad + Math.max(measure(corner.count) * count.font, ...corner.notes.map((note) => measure(note) * small)) + air, h };
  // Round, but its teeth turn: as big as the square around it.
  const seal: Box = { x: points.x - points.d / 2 - air, y: points.y - points.d / 2 - air, w, h };

  /* ── as many things as have room with their whole names ── */
  const world = stops.map(tilesOf);
  const [xs, ys] = [world.map(({ x }) => x), world.map(({ y }) => y)];
  const [wide, high] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  const alone = stops.length === 1;
  const target = { x: pin.x + pin.w / 2, y: pin.y + pin.h * (alone ? 0.56 : 0.54) };
  const [roomX, roomY] = [pin.w * 0.6, pin.h * 0.4];
  const fits = Math.min(roomX / (wide || 1e-12), roomY / (high || 1e-12));
  // A bigger picture is the same picture, only bigger: the zoom counts from a card 360 wide.
  const bigger = Math.log2(w / 360);
  // Around a single place more of the town is seen: a street and a square say more than three roofs.
  const zoom = clamp(ZOOM.far + bigger, 14 + Math.log2(fits / 512), (alone ? ZOOM.alone : ZOOM.near) + bigger);
  const px = 512 * 2 ** (zoom - 14);
  const middle = { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 };
  const center = toLatLng({ x: middle.x + (pin.x + pin.w / 2 - target.x) / px, y: middle.y + (pin.y + pin.h / 2 - target.y) / px });
  const view: MiniView = { center, zoom, width: pin.w + 2 * UNDER, height: pin.h + 2 * UNDER };
  const onCard = (at: LatLng): Point => {
    const { x, y } = projectMini(view, at);
    return { x: x + pin.x - UNDER, y: y + pin.y - UNDER };
  };
  const feet = stops.map(onCard);
  const restOf = (left: number): Plan['rest'] => {
    if (!left) return null;
    const [text, font] = [rest(left), Math.max(LEAST, w * 0.043)];
    return { text, font, w: measure(text) * font + font * 1.3, h: font * 1.85, x: (number.x + number.w + seal.x) / 2, y: h - pad * 0.8 - w * 0.175 };
  };
  let size: number = w * SIZES[0];
  let things: Thing[] = [];
  let left: Plan['rest'] = null;
  for (let few = Math.min(MOST, stops.length); few > 0; few--) {
    left = restOf(stops.length - few);
    const still = [number, seal, ...(left ? [{ x: left.x - left.w / 2 - air / 2, y: left.y - left.h / 2 - air / 2, w: left.w + air, h: left.h + air }] : [])];
    const which = some(stops.length, few);
    let spots: Point[] | null = null;
    let tags: Tag[] = [];
    for (const [by, narrow] of few > 2 ? TRIES.slice(0, -LAST) : TRIES) {
      tags = which.map((i) => tagOf(stops[i]!.name, w * FONTS[few - 1]!, w * NAMES[few - 1]! * narrow, measure));
      // Fewer things are better than a word cut in two only to have them all.
      if (few > 2 && narrow < 1 && tags.some(({ lines }, k) => lines.join('').length + lines.length - 1 > stops[which[k]!]!.name.trim().length)) continue;
      size = w * SIZES[few - 1]! * by;
      const zone: Box = { x: pad * 0.5, y: pin.y - size * 0.06, w: w - pad, h: h - pad * 0.7 - pin.y + size * 0.06 };
      const standing = which.map((i, k): Standing => ({ foot: feet[i]!, w: tags[k]!.w, tag: tags[k]!.h, size }));
      spots = settle(standing, zone, still) ?? (few === 1 && by < 0.65 ? spread(standing, zone, still) : null);
      if (spots) break;
    }
    if (!spots) continue;
    things = spots.map((at, k): Thing => {
      const [index, tag] = [which[k]!, tags[k]!];
      const foot = feet[index]!;
      return {
        ...at, index, size, foot, turn: [-5, 6, -3, 7, -6][k % 5]!,
        away: Math.hypot(at.x - foot.x, at.y + size * 0.44 - foot.y) > size * 0.42,
        tag: { ...tag, x: at.x, y: at.y + tagTop({ size, tag: tag.h }) + tag.h / 2 },
      };
    });
    break;
  }

  /* ── the ice ── */
  const anchor = cityOf(town).center;
  const scale = iceScale(anchor, zoom);
  const metres = stops.map(metresFrom(anchor));
  const far = alone ? (pin.w * 0.4) / scale : Math.min(HOLE * PLATE_M, (size * 0.4) / scale);
  const cracks = metres.slice(1).map((to, i) => crackBetween(metres[i]!, to));
  const stars = metres.map((at) => star(at, alone ? far * 1.25 : far * 2.3));
  return {
    w, h, pad, date, name, pin, things, rest: left, view, anchor, scale, origin: onCard(anchor), cracks, stars, hairs: [...cracks, ...stars.flat()].flatMap(branches),
    holes: metres.map((at) => platesNear([at], far)), count, points,
  };
}
