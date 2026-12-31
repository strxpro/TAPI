/** A sheet of ice over the lower part of the screen: the plates of the map. It freezes, cracks, turns into colours and flies up. */
import type { VenueKind } from '../../../api/contract';
import { cellOf, keyOf, layIce, PLATE_M, plateAt } from '../../../map/ice';
import { GUEST_DARK, GUEST_LIGHT } from '../../../map/colors';
import { clamp, onTick } from '../../../motion';
import { KIND_HUE, look, mix, tones } from '../../../theme';
import { feel } from '../../../feel/feel';
import { crackBetween, rimOf, star, type Point } from '../crack';
import { Splinters } from '../splinters';

export interface Place {
  w: number;
  h: number;
  /** Where the ice begins, and the point it is struck at. */
  top: number;
  hit: Point;
}

/** A plate is this wide, px. */
const PLATE = 62;
/** ms. */
const AT = { freeze: 0, frozen: 460, crack: 660, cracked: 900, dye: 930, dyed: 1_300, burst: 1_380, wish: 1_640, over: 3_300 } as const;
/** All the colours of the kinds of places, none twice in a row. */
const HUES = (Object.keys(KIND_HUE) as VenueKind[]).filter((kind) => kind !== 'club').map((kind) => KIND_HUE[kind]);
const TICKS = 5;

interface Pane {
  key: number;
  rim: Point[];
  /** 0–1: how far from the hit. */
  far: number;
  paint: string;
}

/** Plays once. Returns the way out in the middle of it. */
export function play({ ice, air, place, wish, over }: { ice: HTMLCanvasElement; air: HTMLCanvasElement; place: Place; wish(): void; over(): void }): () => void {
  const { w, h, top, hit } = place;
  const colors = look() === 'dark' ? GUEST_DARK : GUEST_LIGHT;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const scale = PLATE / PLATE_M;
  const px = ({ x, y }: Point): Point => ({ x: hit.x + x * scale, y: hit.y + y * scale });
  const fulls = HUES.map((hue) => tones(hue, 'light').full);

  /* which plates, and in which order the wave comes to them */
  const panes: Pane[] = [];
  const open = new Set<number>();
  const [across, down] = [Math.ceil(w / PLATE) + 1, Math.ceil(h / PLATE) + 1];
  for (let j = -down; j <= down; j++) {
    for (let i = -across; i <= across; i++) {
      const key = keyOf(i, j);
      const plate = plateAt(i, j);
      const middle = px({ x: i * PLATE_M + plate.x, y: j * PLATE_M + plate.y });
      // The ice hangs like a festoon: lowest under the hit, where the frame of the place points.
      const edge = top + (1 - Math.min(1, Math.abs(middle.x - w / 2) / (w / 2)) ** 2) * (hit.y - top);
      if (middle.y < edge) { open.add(key); continue; }
      if (middle.y > h + PLATE || middle.x < -PLATE || middle.x > w + PLATE) continue;
      panes.push({ key, rim: rimOf(key).map(px), far: Math.hypot(middle.x - hit.x, middle.y - hit.y), paint: fulls[Math.abs(i * 3 + j * 5) % fulls.length]! });
    }
  }
  const furthest = Math.max(1, ...panes.map(({ far }) => far));
  for (const pane of panes) pane.far /= furthest;
  panes.sort((a, b) => b.far - a.far);

  /* the finished sheet, let through plate by plate */
  const size = (canvas: HTMLCanvasElement) => {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    const pen = canvas.getContext('2d');
    pen?.setTransform(ratio, 0, 0, ratio, 0, 0);
    return pen;
  };
  const whole = document.createElement('canvas');
  const [pen, plan] = [size(ice), size(whole)];
  if (!pen || !plan) { over(); return () => {}; }
  layIce(plan, { anchor: { lat: 0, lng: 0 }, opacity: 0.93, open, trail: [] }, colors, { x: hit.x, y: hit.y, scale, width: w, height: h });
  const through = pen.createPattern(whole, 'no-repeat');
  through?.setTransform(new DOMMatrix().scale(1 / ratio));
  const splinters = new Splinters(air, { x: 0, y: 0, w, h });
  const trace = (rim: readonly Point[]) => {
    pen.beginPath();
    rim.forEach(({ x, y }, k) => pen[k ? 'lineTo' : 'moveTo'](x, y));
    pen.closePath();
  };
  const freeze = ({ rim }: Pane) => {
    if (!through) return;
    trace(rim);
    pen.fillStyle = through;
    pen.fill();
    // Its neighbour below has its own light on the shared side.
    pen.strokeStyle = through;
    pen.lineWidth = 3;
    pen.stroke();
  };
  const dye = ({ rim, paint }: Pane) => {
    trace(rim);
    pen.fillStyle = paint;
    pen.fill();
    pen.lineWidth = 2;
    pen.lineJoin = 'round';
    pen.strokeStyle = colors.crack;
    pen.stroke();
    // The sun comes from the upper left, as over the whole map.
    const middle = { x: rim.reduce((sum, { x }) => sum + x, 0) / rim.length, y: rim.reduce((sum, { y }) => sum + y, 0) / rim.length };
    rim.forEach((a, k) => {
      const b = rim[(k + 1) % rim.length]!;
      const lit = (a.x + b.x) / 2 + (a.y + b.y) / 2 < middle.x + middle.y;
      if (!lit) return;
      pen.fillStyle = mix(paint, colors.crack, 0.5);
      pen.beginPath();
      pen.moveTo(a.x, a.y);
      pen.lineTo(b.x, b.y);
      pen.lineTo(b.x + (middle.x - b.x) * 0.2, b.y + (middle.y - b.y) * 0.2);
      pen.lineTo(a.x + (middle.x - a.x) * 0.2, a.y + (middle.y - a.y) * 0.2);
      pen.closePath();
      pen.fill();
    });
  };
  const ways = star({ x: 0, y: 0 }, (Math.min(w, h - hit.y) * 0.62) / scale).map((way) => way.map(px));
  const crack = (from: number, to: number) => {
    pen.lineCap = pen.lineJoin = 'round';
    // Only ice can crack: nothing is drawn where there is none.
    pen.globalCompositeOperation = 'source-atop';
    for (const way of ways) {
      const [a, b] = [Math.floor(from * (way.length - 1)), Math.ceil(to * (way.length - 1))];
      if (b <= a) continue;
      for (const [color, line, off] of [[colors.crack, 5, 1.2], [colors.iceSide, 2.4, 0]] as const) {
        pen.strokeStyle = color;
        pen.lineWidth = line;
        pen.beginPath();
        for (let k = a; k <= b; k++) pen[k === a ? 'moveTo' : 'lineTo'](way[k]!.x + off, way[k]!.y + off);
        pen.stroke();
      }
    }
    pen.globalCompositeOperation = 'source-over';
  };

  let time = 0;
  let [frozen, cracked, dyed, ticks] = [0, 0, panes.length, 0];
  const cues: { at: number; run(): void }[] = [
    { at: AT.freeze, run: () => feel('mgla') },
    { at: AT.crack, run: () => feel('rysa') },
    {
      at: AT.burst,
      run() {
        feel('konfetti');
        ice.width = ice.height = 0;
        // Struck from below: everything goes up.
        splinters.throw(panes.map(({ rim }) => rim), { x: w / 2, y: h + PLATE * 2 }, {
          paints: panes.map(({ paint }) => [paint, colors.crack] as const), whole: true, force: Math.sqrt(h / 844) * 1.15, up: 1.75, life: 1.75, wave: 0.00035,
        });
      },
    },
    { at: AT.wish, run: wish },
    { at: AT.over, run: over },
  ];
  const off = onTick((dt) => {
    time += Math.min(dt, 0.05) * 1000;
    const part = (from: number, to: number) => clamp((time - from) / (to - from), 0, 1);
    for (const goal = Math.round(part(AT.freeze, AT.frozen) * panes.length); frozen < goal; frozen++) freeze(panes[frozen]!);
    if (time < AT.burst) {
      const now = part(AT.crack, AT.cracked);
      if (now > cracked) { crack(cracked, now); cracked = now; }
      // The far ones froze first; the colour goes the other way, out of the crack.
      const wave = part(AT.dye, AT.dyed);
      while (dyed > 0 && panes[dyed - 1]!.far <= wave * 1.001 && wave > 0) dye(panes[--dyed]!);
      if (wave * TICKS > ticks) feel('narasta', 0.8 + (ticks++ / TICKS) * 2.2);
    }
    while (cues.length && cues[0]!.at <= time) cues.shift()!.run();
    return cues.length > 0;
  });
  return () => {
    off();
    splinters.stop();
    ice.width = ice.height = whole.width = whole.height = 0;
  };
}
