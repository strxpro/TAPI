/**
 * The ground the ball runs over: the streets of the pack, painted once on a sheet that is then only tilted, turned and pushed.
 * Houses are the same roofs a few times one over another, so they stand up whichever way one looks. No WebGL and no network.
 */
import type { Group, Mini } from '../../map/mini';
import { spotAt, type Spot, type Way } from '../../map/streets';
import { GUEST_DARK, GUEST_LIGHT } from '../../map';
import { mix, tones, type Look } from '../../theme';

/** Pixels in one metre, right under the ball. */
export const PX = 3.3;
/** How far the painted piece reaches from its middle, m: the ground, and the houses on it. */
export const GROUND = 215;
export const HOUSES = 150;
/** One storey over another, px, and how many. */
export const STOREY = 3.4;
export const STOREYS = 5;
/** So wide a road stays open for the ribbon, m. */
const CLEAR = 19;

export interface Sheets {
  ground: HTMLCanvasElement;
  /** From the lowest to the roof. */
  houses: HTMLCanvasElement[];
}
export interface Scene {
  mini: Mini;
  /** Metres in one unit of the drawing. */
  unit: number;
  way: Way;
  /** The colour of the place one goes to and of what one goes with. */
  hue: number;
  ribbon: number;
  look: Look;
  font: string;
  /** Which way is up on the screen, degrees: names of streets are written for that eye. */
  heading: number;
  at: Spot;
  ratio: number;
}

const ROOFS = [355, 92, 293] as const;
const roofGroups = ['roof0', 'roof1', 'roof2'] as const;
/** Metres. */
const WIDTH: Partial<Record<Group, number>> = { path: 2.6, street: 7.2, avenue: 10.5, motorway: 13 };

export function coloursOf(hue: number, look: Look) {
  const map = look === 'dark' ? GUEST_DARK : GUEST_LIGHT;
  const own = tones(hue, look);
  const night = look === 'dark';
  return {
    land: night ? mix(own.pale, own.mist, 0.35) : mix(own.glow, own.full, 0.34),
    street: night ? mix(own.glow, own.mist, 0.1) : own.surf, edge: night ? own.mist : mix(own.full, own.deep, 0.22),
    park: map.park, meadow: map.meadow, sand: map.sand, water: map.water, rail: own.deep, name: night ? own.ink : own.deep, halo: night ? own.mist : own.surf,
    // At night the houses keep their lights on.
    walls: ROOFS.map((one) => (night ? mix(tones(92, 'light').full, tones(one, 'dark').glow, 0.45) : mix(tones(one, 'light').full, tones(one, 'light').deep, 0.3))),
    roofs: ROOFS.map((one) => (night ? tones(one, 'dark').glow : mix(tones(one, 'light').glow, own.surf, 0.18))),
  };
}

/** Paints in small steps, so that nothing that moves has to wait. */
export function* painting({ ground, houses }: Sheets, scene: Scene): Generator<void, void> {
  const { mini, unit, way, at, ratio, heading } = scene;
  const colours = coloursOf(scene.hue, scene.look);
  const start = (canvas: HTMLCanvasElement, reach: number, sharp: number) => {
    const size = Math.round(2 * reach * PX * sharp);
    if (canvas.width !== size) canvas.width = canvas.height = size;
    const pen = canvas.getContext('2d')!;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, size, size);
    pen.lineCap = pen.lineJoin = 'round';
    const k = PX * sharp;
    /** In units of the drawing, and in metres. */
    const units = () => pen.setTransform(k * unit, 0, 0, k * unit, size / 2 - at.x * k, size / 2 - at.y * k);
    const metres = () => pen.setTransform(k, 0, 0, k, size / 2 - at.x * k, size / 2 - at.y * k);
    const [x0, y0, x1, y1] = [(at.x - reach) / unit, (at.y - reach) / unit, (at.x + reach) / unit, (at.y + reach) / unit];
    const seen = mini.cells.filter(({ box: [w, n, e, s] }) => e > x0 && w < x1 && s > y0 && n < y1);
    return { pen, size, seen, units, metres };
  };

  const { pen, size, seen, units, metres } = start(ground, GROUND, ratio);
  pen.fillStyle = colours.land;
  pen.fillRect(0, 0, size, size);
  units();
  const fill = (group: Group, colour: string) => {
    pen.fillStyle = colour;
    for (const { paths } of seen) if (paths[group]) pen.fill(paths[group], 'evenodd');
  };
  const stroke = (group: Group, wide: number, colour: string) => {
    pen.strokeStyle = colour;
    pen.lineWidth = wide / unit;
    for (const { paths } of seen) if (paths[group]) pen.stroke(paths[group]);
  };
  fill('green', colours.meadow);
  fill('garden', colours.park);
  fill('sand', colours.sand);
  stroke('stream', 3, colours.water);
  fill('water', colours.water);
  yield;
  fill('square', colours.street);
  for (const group of ['path', 'street', 'avenue', 'motorway'] as const) stroke(group, WIDTH[group]! + 1.8, colours.edge);
  yield;
  for (const group of ['path', 'street', 'avenue', 'motorway'] as const) stroke(group, WIDTH[group]!, colours.street);
  stroke('rail', 1.6, colours.rail);
  yield;

  // Names lie on the street, for the eye that looks from behind the ball.
  metres();
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.font = `700 5.6px ${scene.font}`;
  for (const [ux, uy, turn, long, name] of mini.names ?? []) {
    const [x, y] = [ux * unit, uy * unit];
    if (Math.abs(x - at.x) > GROUND || Math.abs(y - at.y) > GROUND || pen.measureText(name).width > long * unit) continue;
    const upside = Math.cos(((turn - heading) * Math.PI) / 180) < 0;
    pen.save();
    pen.translate(x, y);
    pen.rotate(((turn + (upside ? 180 : 0)) * Math.PI) / 180);
    pen.fillStyle = colours.name;
    pen.fillText(name, 0, 0);
    pen.restore();
  }

  // The ribbon with small arrows on it, and dots where it leaves the street.
  const paper = tones(scene.ribbon, 'light');
  const trace = (points: readonly Spot[]) => {
    pen.beginPath();
    points.forEach(({ x, y }, i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
    pen.stroke();
  };
  const last = way.line[way.line.length - 1]!;
  pen.strokeStyle = paper.ink;
  pen.lineWidth = 2.6;
  pen.setLineDash([0.1, 5]);
  trace([way.from, way.line[0]!]);
  trace([last, way.to]);
  pen.setLineDash([]);
  pen.lineWidth = 8.4;
  trace(way.line);
  pen.strokeStyle = paper.full;
  pen.lineWidth = 6;
  trace(way.line);
  pen.strokeStyle = paper.surf;
  pen.lineWidth = 1.1;
  for (let m = 9; m < way.metres - 6; m += 15) {
    const spot = spotAt(way, m);
    if (Math.abs(spot.x - at.x) > GROUND || Math.abs(spot.y - at.y) > GROUND) continue;
    const ahead = spotAt(way, m + 1.5);
    const angle = Math.atan2(ahead.y - spot.y, ahead.x - spot.x);
    pen.beginPath();
    for (const [i, side] of [-1, 0, 1].entries()) {
      const [dx, dy] = [side === 0 ? 1.2 : -0.5, side * 1.5];
      const [x, y] = [spot.x + dx * Math.cos(angle) - dy * Math.sin(angle), spot.y + dx * Math.sin(angle) + dy * Math.cos(angle)];
      if (i) pen.lineTo(x, y);
      else pen.moveTo(x, y);
    }
    pen.stroke();
  }
  yield;

  for (const [i, canvas] of houses.entries()) {
    const roof = i === houses.length - 1;
    // Only the edges of the roofs are looked at closely.
    const floor = start(canvas, HOUSES, Math.min(roof ? 1.5 : 1, ratio));
    floor.units();
    for (const [k, group] of roofGroups.entries()) {
      floor.pen.fillStyle = (roof ? colours.roofs : colours.walls)[k]!;
      for (const { paths } of floor.seen) if (paths[group]) floor.pen.fill(paths[group], 'evenodd');
    }
    // Along the way the houses step back, or they would stand in front of the ribbon.
    floor.metres();
    floor.pen.globalCompositeOperation = 'destination-out';
    floor.pen.lineWidth = CLEAR;
    floor.pen.beginPath();
    way.line.forEach(({ x, y }, k) => (k ? floor.pen.lineTo(x, y) : floor.pen.moveTo(x, y)));
    floor.pen.stroke();
    floor.pen.globalCompositeOperation = 'source-over';
    yield;
  }
}

/* ── the eye behind the ball ── */

export interface Eye {
  /** Where the ball stands on the screen, px. */
  x: number;
  y: number;
  /** Degrees: how far the ground leans back, and which way one looks. */
  tilt: number;
  heading: number;
  /** 1 = `PX` pixels in a metre. */
  scale: number;
}
export const FAR = 880;
/** The move of the whole sheet; `gx`, `gy`: the point of the sheet under the ball, px; `up`: how high over the ground it hangs. */
export const lay = ({ x, y, tilt, heading, scale }: Eye, gx: number, gy: number, up = 0): string =>
  `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) perspective(${FAR}px) rotateX(${tilt.toFixed(3)}deg) rotateZ(${(-heading).toFixed(3)}deg) translateZ(${up.toFixed(2)}px) scale(${scale.toFixed(4)}) translate(${(-gx).toFixed(2)}px,${(-gy).toFixed(2)}px)`;
/** Where something `dx`, `dy` metres from the ball stands on the screen and how large it looks. `null`: behind the eye. */
export function seenAt({ x, y, tilt, heading, scale }: Eye, dx: number, dy: number): { x: number; y: number; size: number } | null {
  const [a, lean] = [(-heading * Math.PI) / 180, (tilt * Math.PI) / 180];
  const [px, py] = [dx * PX * scale, dy * PX * scale];
  const [rx, ry] = [px * Math.cos(a) - py * Math.sin(a), px * Math.sin(a) + py * Math.cos(a)];
  const depth = FAR - ry * Math.sin(lean);
  if (depth < 60) return null;
  const size = FAR / depth;
  return { x: x + rx * size, y: y + ry * Math.cos(lean) * size, size };
}
