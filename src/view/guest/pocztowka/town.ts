/**
 * The town in the window of the card: under ice, broken around the places of that day, with a crack from one to the next and the steps
 * the phone has seen. `Thaw` lets the finished picture through piece by piece, so a frame of the movement costs one brush stroke.
 */
import { GUEST_LIGHT } from '../../map/colors';
import { layIce, layTrail, openPlates, PLATE_M } from '../../map/ice';
import { drawMini, projectMini, type Mini } from '../../map/mini';
import type { Trail } from '../../map/trail';
import { rimOf, type Point } from './crack';
import { UNDER, type Plan } from './plan';

/** A card is printed: by night it looks as it does by day, on the phone of the friend too. */
export const COLORS = GUEST_LIGHT;

/** Thicker than on the map: here the ice is what the picture is about. */
const ICE = 0.84;

/** From metres to CSS px of the canvas, which begins `UNDER` px outside of the window. */
const placeOf = ({ origin, pin, scale }: Plan) => ({ x, y }: Point): Point => ({ x: origin.x - pin.x + UNDER + x * scale, y: origin.y - pin.y + UNDER + y * scale });

const shapes = (plates: Iterable<number>, place: (p: Point) => Point, by = 1): Path2D => {
  const path = new Path2D();
  for (const key of plates) {
    rimOf(key).forEach((corner, k) => {
      const { x, y } = place(corner);
      path[k ? 'lineTo' : 'moveTo'](x * by, y * by);
    });
    path.closePath();
  }
  return path;
};
const lineOf = (way: readonly Point[], place: (p: Point) => Point, by = 1): Path2D => {
  const path = new Path2D();
  way.forEach((point, k) => {
    const { x, y } = place(point);
    path[k ? 'lineTo' : 'moveTo'](x * by, y * by);
  });
  return path;
};
export const crackPx = ({ scale, w }: Plan): number => Math.max(w * 0.009, Math.min(w * 0.016, scale * PLATE_M * 0.11));

/** `mini`: the map kept in the app; without it (a town that has none) the same ice lies on bare ground. */
export function paintTown(canvas: HTMLCanvasElement, mini: Mini | null, plan: Plan, { ratio, trail, broken }: { ratio: number; trail: Trail; broken: boolean }): void {
  const { view, anchor, scale } = plan;
  const { width, height } = view;
  const place = placeOf(plan);
  const open = new Set<number>(broken ? [...plan.holes.flatMap((hole) => [...hole]), ...openPlates(anchor, [], trail)] : []);
  const ice = { anchor, opacity: ICE, open, trail: broken ? trail : [] };
  if (mini) drawMini(canvas, mini, { ...view, colors: COLORS, ratio, ice });
  const pen = canvas.getContext('2d', { alpha: false });
  if (!pen) return;
  if (!mini) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.fillStyle = COLORS.sand;
    pen.fillRect(0, 0, width, height);
    layIce(pen, ice, COLORS, { ...projectMini(view, anchor), scale, width, height });
    layTrail(pen, ice, COLORS, (step) => projectMini(view, step), view.zoom);
  }
  if (!broken) return;
  pen.save();
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  // There is no crack where there is no ice.
  const left = shapes(open, place);
  left.rect(0, 0, width, height);
  pen.clip(left, 'evenodd');
  pen.lineCap = pen.lineJoin = 'round';
  const wide = crackPx(plan);
  const stroke = (path: Path2D, color: string, line: number) => {
    pen.strokeStyle = color;
    pen.lineWidth = line;
    pen.stroke(path);
  };
  const [ways, stars, hairs] = [plan.cracks, plan.stars.flat(), plan.hairs].map((some) => some.map((way) => lineOf(way, place))) as [Path2D[], Path2D[], Path2D[]];
  // Light on the side turned away from the sun, so that one looks into a gap and not at a line.
  pen.translate(wide * 0.32, wide * 0.4);
  hairs.forEach((path) => stroke(path, COLORS.crack, wide * 0.4));
  stars.forEach((path) => stroke(path, COLORS.crack, wide * 0.75));
  ways.forEach((path) => stroke(path, COLORS.crack, wide * 1.25));
  pen.translate(wide * -0.32, wide * -0.4);
  hairs.forEach((path) => stroke(path, COLORS.iceSide, wide * 0.3));
  stars.forEach((path) => stroke(path, COLORS.iceSide, wide * 0.6));
  ways.forEach((path) => stroke(path, COLORS.iceSide, wide * 1.15));
  ways.forEach((path) => stroke(path, COLORS.labelWater, wide * 0.52));
  pen.restore();
}

export class Thaw {
  #done: HTMLCanvasElement | null = document.createElement('canvas');
  readonly #place: (p: Point) => Point;
  readonly #ratio: number;
  /** Plates the guest has walked over, in that order. */
  readonly #walked: number[];
  #seen = 0;

  constructor(private readonly canvas: HTMLCanvasElement, mini: Mini | null, private readonly plan: Plan, trail: Trail) {
    this.#place = placeOf(plan);
    this.#ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.#walked = [...openPlates(plan.anchor, [], trail)];
    paintTown(canvas, mini, plan, { ratio: this.#ratio, trail: [], broken: false });
    paintTown(this.#done!, mini, plan, { ratio: this.#ratio, trail, broken: true });
  }

  #brush(paint: (pen: CanvasRenderingContext2D) => void): void {
    const pen = this.canvas.getContext('2d', { alpha: false });
    const through = this.#done && pen?.createPattern(this.#done, 'no-repeat');
    if (!pen || !through) return;
    pen.save();
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = pen.strokeStyle = through;
    pen.lineCap = pen.lineJoin = 'round';
    paint(pen);
    pen.restore();
  }
  #open(pen: CanvasRenderingContext2D, plates: Iterable<number>): void {
    const path = shapes(plates, this.#place, this.#ratio);
    // The bright rim of the ice lies half on its neighbours.
    pen.lineWidth = 4 * this.#ratio;
    pen.fill(path);
    pen.stroke(path);
  }

  /** The crack to place `k`, from `from` to `to` of its way (0–1). */
  crack(k: number, from: number, to: number): void {
    const way = this.plan.cracks[k - 1];
    if (!way) return;
    const last = way.length - 1;
    const at = (part: number): Point => {
      const i = Math.min(last - 1, Math.floor(part * last));
      const t = part * last - i;
      return { x: way[i]!.x + (way[i + 1]!.x - way[i]!.x) * t, y: way[i]!.y + (way[i + 1]!.y - way[i]!.y) * t };
    };
    const piece = [at(from), ...way.slice(Math.floor(from * last) + 1, Math.ceil(to * last)), at(to)];
    this.#brush((pen) => {
      pen.lineWidth = crackPx(this.plan) * 7 * this.#ratio;
      pen.stroke(lineOf(piece, this.#place, this.#ratio));
    });
  }
  /** The steps, as far as `part` of them. */
  walk(part: number): void {
    const to = Math.round(this.#walked.length * part);
    if (to <= this.#seen) return;
    const plates = this.#walked.slice(this.#seen, to);
    this.#seen = to;
    this.#brush((pen) => this.#open(pen, plates));
  }
  /** Plates around place `k` fall out. Returns their corners on the card. */
  open(k: number): Point[][] {
    const hole = this.plan.holes[k];
    if (!hole) return [];
    this.#brush((pen) => {
      this.#open(pen, hole);
      pen.lineWidth = crackPx(this.plan) * 5 * this.#ratio;
      this.plan.stars[k]!.forEach((way) => pen.stroke(lineOf(way, this.#place, this.#ratio)));
    });
    const { pin } = this.plan;
    return [...hole].map((key) => rimOf(key).map((corner) => {
      const { x, y } = this.#place(corner);
      return { x: x + pin.x - UNDER, y: y + pin.y - UNDER };
    }));
  }
  /** Everything there is to see, and nothing more to wait for. */
  finish(): void {
    if (!this.#done) return;
    this.canvas.getContext('2d', { alpha: false })?.drawImage(this.#done, 0, 0);
    this.drop();
  }
  drop(): void {
    if (this.#done) this.#done.width = this.#done.height = 0;
    this.#done = null;
  }
}
