/**
 * The welcome of TAPI. A ball falls into the "t", rides down inside it, is thrown off its foot, becomes the pin on the
 * way and lands on the "i"; the pin takes the letters in, grows over the screen, and the last of its waves is the real
 * first screen. Every moment is drawn from the clock alone: `draw(ms)` shows any frame, in any order.
 */
import type { FeelName } from '../../feel/patterns';
import { WORD } from '../word';
import { outlineOf, track, whole, type Shape } from './letter';
import { clamp, drop, glint, hump, mix, place, push, smooth, softer, span, spring, text, times, type Matrix } from './motion';

export type Mode = 'full' | 'short' | 'calm';
export interface Paints {
  /** The very first picture, the same as the splash of the phone. */
  paper: string;
  ink: string;
  pin: string;
  /** Under the light in the pin: what the waves are made of, from outside in. After the last one comes the screen. */
  waves: readonly string[];
}
export interface Options {
  /** What the welcome is drawn in. It covers the first screen exactly. */
  box: HTMLElement;
  /** The real first screen, asked for when it is about to be seen. */
  host: () => HTMLElement | null;
  mode: Mode;
  paints: Paints;
  /** What the hand feels, called at its moment while playing. */
  feel: (name: FeelName) => void;
  /** Until this is settled the welcome waits on the finished word, with the pin standing on the "i". */
  ready: Promise<unknown>;
  /** The screen begins to show: the menu may come up. */
  onShow: () => void;
}
export interface Play {
  readonly length: number;
  /** Draws the frame of this moment. */
  draw(ms: number): void;
  start(): Promise<void>;
  /** A touch: the rest goes by quickly. */
  hurry(): void;
  /** Takes everything away and leaves the screen exactly as it was. */
  end(): void;
  /** 1 is real time. */
  speed: number;
}

/* ─────────────────────────────────────────────────── the clock, in ms ── */

const AT = { fall: 300, hit: 555, out: 930, a: 1030, p: 1175, i: 1310, land: 1490, still: 1800, lift: 1850, middle: 2090, grow: 2196, deep: 2268, end: 3000 } as const;
type Letter = 't' | 'a' | 'p' | 'i';
const LETTERS: readonly Letter[] = ['t', 'a', 'p', 'i'];
/** When each letter leaves for the pin and when it is in. The gaps get shorter: a wave, not a queue. */
const FLY: Readonly<Record<Letter, readonly [number, number]>> = { t: [1868, 2112], a: [1926, 2168], p: [1978, 2218], i: [2024, 2262] };
export const LENGTH: Readonly<Record<Mode, number>> = { full: AT.end, short: 900, calm: 500 };
const TOUCHES: readonly (readonly [number, FeelName])[] = [
  [AT.hit, 'bum'], [AT.out, 'rozped'], [AT.a, 'przeskok'], [AT.p, 'przeskok'], [AT.i, 'przeskok'], [AT.land, 'laduje'],
  ...LETTERS.map((k) => [FLY[k][1], 'klocek'] as const), [AT.grow + 130, 'rosnie'],
];
/** The short one stands on the finished word for a moment and goes through the rest of the full one a little faster. */
const SHORT = { stand: 70, from: AT.still - 10 } as const;
const PACE = (AT.end - SHORT.from) / (LENGTH.short - SHORT.stand);
const fromShort = (ms: number): number => (ms < SHORT.stand ? SHORT.from : SHORT.from + (ms - SHORT.stand) * PACE);
const toShort = (ms: number): number => SHORT.stand + (ms - SHORT.from) / PACE;
/** The app is started behind the picture. On a slow phone the ball falls when that is over, at most so much later, ms. */
const PATIENCE = 700;
/** While the app is not there yet the pin hops on the "i" from time to time, ms. */
const HOP = { every: 1500, first: 900 } as const;

/* ──────────────────────────────────────── the ball, in units of the sign ── */

const [BALL, PIN, TIP, STEM] = [11.4, 22.5, -102, 35.5];
const DOT = { x: 339.5, y: -135.5 } as const;
/** What the "t" does by itself. The ride of the ball is worked out on this. */
function letterAt(t: number): Shape {
  const kick = t - AT.out;
  return {
    // The foot curls up when it sees the ball coming, gives under it, and springs back when it has thrown it.
    bend: spring(t - 385, 420, 25) * (1 - spring(kick, 640, 17)) - 0.12 * Math.exp(-(((t - AT.out + 45) / 50) ** 2)),
    squash: push(t - AT.hit, 5.6, 1500, 19) - 0.05 * hump(t, 380, 160, AT.hit - 12, 25) - push(kick, 1.8, 900, 20),
    lean: -push(kick, 330, 420, 15) - 3.2 * hump(t, 700, 230, AT.out, 120),
    droop: push(t - AT.hit - 12, 620, 1100, 15),
    ball: null,
    swell: 0,
  };
}

/**
 * One gravity from the edge of the screen to the landing. The throw has to end on the "i", so it gives the gravity,
 * the speed off the foot and, by trying, the speed into the letter.
 */
function rideOf() {
  const T = (AT.land - AT.out) / 1000;
  const foot = letterAt(AT.out);
  const { end } = track(0, foot.bend);
  const last = track(end, foot.bend);
  const [x0, y0] = whole(last.x, last.y, foot);
  const slope = -last.dy / last.dx;
  const [dx, dy] = [DOT.x - x0, DOT.y - y0];
  const g = (2 * (dy + dx * slope)) / (T * T);
  const vx = dx / T;
  const vy = (dy - (g * T * T) / 2) / T;
  const goal = Math.hypot(vx, vy);
  const n = AT.out - AT.hit;
  const s = new Float32Array(n + 1);
  const v = new Float32Array(n + 1);
  const run = (into: number, kick: number): void => {
    let at = -BALL;
    let now = 880;
    for (let i = 0; i <= n; i++) {
      s[i] = at;
      v[i] = now;
      now += (g * track(Math.max(0, at), 1).dy - Math.max(0, now - into) * 85 * Math.exp(-Math.max(0, at + BALL) / 9) + (at > end / 2 ? kick : 0)) / 1000;
      at += now / 1000;
    }
  };
  let kick = 0;
  let into = 0;
  for (let j = 0; j < 12; j++) {
    let [low, high] = [20, 700];
    for (let i = 0; i < 12; i++) {
      into = (low + high) / 2;
      run(into, kick);
      if ((s[n] ?? 0) > end) high = into;
      else low = into;
    }
    kick += (goal - (v[n] ?? 0)) * 6;
  }
  const over = (s[n] ?? 0) - end;
  for (let i = 0; i <= n; i++) s[i] = (s[i] ?? 0) - (over * i) / n;
  const look = (all: Float32Array, t: number): number => {
    const i = clamp(t - AT.hit, 0, n - 0.001);
    const k = Math.floor(i);
    return mix(all[k] ?? 0, all[k + 1] ?? 0, i - k);
  };
  return { g, x0, y0, vx, vy, end, angle: (Math.atan2(vy, vx) * 180) / Math.PI, s: (t: number) => look(s, t), v: (t: number) => look(v, t) };
}
let worked: ReturnType<typeof rideOf> | undefined;

/** How each letter goes into the pin: its middle, the way it swings out (in widths of the screen) and how far it turns. */
const PATHS: Readonly<Record<Letter, { x: number; y: number; bx: number; by: number; turn: number }>> = {
  t: { x: 37, y: -68, bx: -0.06, by: -0.34, turn: 75 }, a: { x: 136, y: -50, bx: -0.2, by: 0.3, turn: -60 },
  p: { x: 258, y: -31, bx: 0.2, by: 0.32, turn: 60 }, i: { x: 339.5, y: -48, bx: 0.1, by: -0.36, turn: -75 },
};
/** The middle of each letter's foot, when it comes up and from which side it swings. */
const RISE: Readonly<Record<Letter, { x: number; from: number; turn: number }>> = {
  t: { x: STEM, from: 10, turn: 0 }, a: { x: 136, from: AT.a, turn: -14 }, p: { x: 258, from: AT.p, turn: -11 }, i: { x: DOT.x, from: AT.i, turn: 9 },
};

const R0 = 160;
/** One wave after another, in depth. */
const STEP = 0.4;
interface Pin {
  x: number;
  y: number;
  r: number;
  turn: number;
}
const UNIT = drop(100, 1, place(0, 0));
const unit = (p: Pin): Matrix => place(p.x, p.y, p.r / 100, p.r / 100, p.turn);
type Part = Letter | `${Letter}2` | 'pin' | 'core' | 'hole';

export function play({ box, host: hostOf, mode, paints, feel, ready, onShow }: Options): Play {
  const { width: W, height: H } = box.getBoundingClientRect();
  const C = { x: W / 2, y: H * 0.465 };
  const ride = (worked ??= rideOf());
  /** The ball has a colour of its own: it is painted over the hole it makes in the letter. */
  const coloured = paints.pin !== paints.ink;
  /** From outside in: the pin itself, the light in it, and the rest. */
  const waves = [paints.pin, paints.paper, ...paints.waves];
  /** px in one unit of the sign: the "t" alone, then the whole word. */
  const wordK = Math.min(1.1, (W * 0.76) / WORD.box.w);
  const soloK = Math.min(wordK * 2.45, (H * 0.39) / 137);
  const midY = H * 0.485;

  /* ── what is on the screen ── */
  const L = WORD.parts;
  const eo = 'fill-rule="evenodd"';
  const letters = (suffix: string): string => LETTERS.map((k) => `<path data-k="${k}${suffix}" ${eo} d="${L[k]}"/>`).join('');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" fill="${paints.ink}"><defs><clipPath id="intro-pin"><path data-k="hole" d="${UNIT}"/></clipPath></defs>${letters('')}`
    + `<path data-k="pin" fill="${paints.pin}" ${eo}/><path data-k="core" fill="${paints.paper}" d="${UNIT}"/><g clip-path="url(#intro-pin)" fill="${paints.paper}">${letters('2')}</g></svg>`;
  const svg = box.firstElementChild as SVGSVGElement;
  const part = Object.fromEntries([...svg.querySelectorAll<SVGPathElement>('[data-k]')].map((x) => [x.dataset.k, x])) as Record<Part, SVGPathElement>;
  // Each wave is its own small picture that is only stretched: cutting the shape anew costs three times more.
  const rings = waves.map((colour) => {
    box.insertAdjacentHTML('beforeend', `<svg class="intro-wave" width="${2 * R0}" height="${2.49 * R0}"><path fill="${colour}" d="${drop(R0, 1, place(R0, R0))}"/></svg>`);
    return box.lastElementChild as SVGSVGElement;
  });
  // Only what has changed is written.
  const written = new Map<string, string>();
  const write = (k: Part, name: 'd' | 'transform' | 'visibility', value: string): void => {
    if (written.get(k + name) === value) return;
    written.set(k + name, value);
    part[k].setAttribute(name, value);
  };
  const show = (k: Part, on: boolean): void => write(k, 'visibility', on ? 'visible' : 'hidden');
  const move = (k: Part, m: Matrix): void => write(k, 'transform', text(m));

  /* ── where things are ── */
  const base = { x0: W / 2 - (37 - STEM) * soloK, y0: midY + 68.5 * soloK, x1: W / 2 - (181 - STEM) * wordK, y1: midY + 59.5 * wordK };
  /** The "t" stands in the middle, then moves aside to make room, and a moment later everything gets smaller. */
  function camera(t: number): Matrix {
    const go = softer(span(t, 500, 980));
    const k = Math.exp(mix(Math.log(soloK), Math.log(wordK), softer(span(t, 640, 1180))));
    return [k, 0, 0, k, mix(base.x0, base.x1, go) - STEM * k, mix(base.y0, base.y1, go)];
  }
  const word = camera(AT.end);
  const edge = -midY / soloK - 68.5 - BALL * 1.3;
  /** The ball while it falls, rides and flies. `s`: how far along the letter it is, when it is in it. */
  function ballAt(t: number, shape: Shape): { x: number; y: number; vx: number; vy: number; s: number | null } {
    if (t < AT.hit) {
      const all = (AT.hit - AT.fall) / 1000;
      const x = (t - AT.fall) / 1000;
      const v0 = (-137 - BALL - edge) / all - (ride.g * all) / 2;
      return { x: STEM, y: edge + v0 * x + (ride.g * x * x) / 2, vx: 0, vy: v0 + ride.g * x, s: null };
    }
    if (t < AT.out) {
      const s = ride.s(t);
      const v = ride.v(t);
      const q = track(Math.max(0, s), shape.bend);
      const [x, y] = whole(q.x, q.y + Math.min(0, s), shape);
      return { x, y, vx: q.dx * v, vy: q.dy * v, s };
    }
    const x = (Math.min(t, AT.land) - AT.out) / 1000;
    return { x: ride.x0 + ride.vx * x, y: ride.y0 + ride.vy * x + (ride.g * x * x) / 2, vx: ride.vx, vy: ride.vy + ride.g * x, s: null };
  }
  /** The pin on its way to the middle and in the middle, in px. It takes a breath with every letter. */
  function pinAt(t: number): Pin {
    const a = softer(span(t, AT.lift, AT.middle));
    const b = 1 - a;
    const x0 = word[0] * DOT.x + word[4];
    const y0 = word[0] * (DOT.y + 7) + word[5];
    const puff = t > AT.grow + 330 ? 0 : LETTERS.reduce((n, k) => n + push(t - FLY[k][1] + 14, 4.2, 1500, 34), 0);
    return {
      x: b * b * x0 + 2 * a * b * mix(x0, C.x, 0.25) + a * a * C.x,
      y: b * b * y0 + 2 * a * b * (y0 - H * 0.1) + a * a * C.y,
      r: mix(PIN * word[0], W * 0.165, spring(t - AT.lift, 260, 26)) * (1 + puff - 0.07 * hump(t, AT.grow - 26, 40, AT.grow + 30, 70)),
      turn: 16 * Math.sin(Math.PI * a) * b,
    };
  }
  /** The light in the middle of the pin, as a part of it: every letter adds some. */
  const lightAt = (t: number): number => LETTERS.reduce((n, k, i) => n + (i ? 0.095 : 0.17) * spring(t - FLY[k][1] + 20, 900, 30), 0);
  /** How far we have fallen into the pin: gathers speed, then goes evenly. */
  const full = Math.hypot(W / 2, Math.max(C.y, H - C.y)) * 1.03 + 6;
  const zEnd = Math.log(full / (W * 0.165)) + STEP * waves.length;
  const E = 0.27;
  const depth = (t: number): number => {
    const x = span(t, AT.grow, AT.end);
    return (zEnd * (x < E ? E * ((x / E) ** 3 - (x / E) ** 4 / 2) : x - E / 2)) / (1 - E / 2);
  };
  /** Every wave is the same pin further away: 0 is the pin itself, 1 the light in it, the last one the screen. Far ones lie a little aside, so the tunnel bends. */
  function waveAt(t: number, k: number): Pin {
    const c = pinAt(t);
    const z = depth(t);
    const x = span(t, AT.grow, AT.end);
    const bow = Math.sin(Math.PI * Math.min(1, x * 1.08));
    const way = x * 3.2 + 0.6;
    const born = k === 0 ? 1 : k === 1 ? mix(lightAt(t) / Math.exp(-STEP), 1, smooth(clamp(z / 0.9))) : smooth(clamp((z - 0.2 * (k - 1)) / 1.1));
    const r = Math.min(full, c.r * Math.exp(z - STEP * k) * born);
    const far = k ? clamp(-Math.log(Math.max(r, 1) / full) / 3) * bow : 0;
    return { x: c.x + Math.cos(way) * far * W * 0.06, y: c.y + Math.sin(way) * far * W * 0.06, r, turn: c.turn + 9 * far * Math.sin(k * 0.8 + x * 4) };
  }

  /* ── the word ── */
  /** `hop`: how high the pin is above the "i" while we wait, in units. */
  function drawWord(t: number, hop: number): void {
    const cam = camera(t);
    const shape = letterAt(t);
    const b = ballAt(t, shape);
    const air = t >= AT.out;
    const lifted = t > AT.lift;
    // The ball: pulled long by its speed, rolling.
    const long = 1 + Math.min(0.22, Math.hypot(b.vx, b.vy) / 5200) * (1 - span(t, AT.out + 40, AT.out + 240));
    const dir = (Math.atan2(b.vy, b.vx) * 180) / Math.PI;
    const pulled: Matrix = [long, 0, 0, 1 / Math.sqrt(long), 0, 0];
    const stretched = times(place(b.x, b.y, 1, 1, dir), pulled);
    const spin = 2.4 * (t < AT.hit ? (t - AT.hit) * 0.12 : ride.s(t) + BALL) + (air ? 230 * (1 - Math.exp(-(t - AT.out) / 115)) : 0);
    const shine = 1 - smooth(span(t, AT.out + 60, AT.out + 250));
    const r = mix(BALL, PIN, smooth(span(t, AT.out, 1280)));
    const mark = shine > 0.02 ? glint(r * mix(0.4, 1, shine), times(stretched, place(0, 0, 1, 1, spin - dir))) : '';
    // While the ball is in the "t" both are one shape, so the ball is a hole in the ink.
    if (b.s !== null) {
      shape.ball = b.s;
      shape.swell = 3.6 * smooth(span(b.s, -6, 12)) * (1 - smooth(span(b.s, ride.end - 12, ride.end + 2)));
    }
    const inside = t > AT.hit - 60 && !air;
    write('t', 'd', t < 375 || t > 1720 ? L.t : outlineOf(shape) + (inside ? drop(BALL, 0, stretched) + mark : ''));
    // The landing: the pin and the top of the "i" give together.
    const hit = t - AT.land;
    const hitX = push(hit, ride.vx * 0.62, 900, 27);
    const hitY = push(hit, ride.vy + (ride.g * (AT.land - AT.out)) / 1000, 1900, 36);
    const crouch = 7 * hump(t, AT.still - 10, 58, AT.lift, 35);
    for (const k of LETTERS) {
      const { x, from, turn } = RISE[k];
      const tall = spring(t - from, k === 't' ? 620 : 560, k === 't' ? 27 : 24);
      const wide = spring(t - from, 800, 38);
      const jump = -push(hit - (DOT.x - x) * 0.32, 60, 1300, 28);
      const give = k === 'i' ? (hitY + crouch) / 95 : 0;
      const skew = k === 'i' ? -hitX / 95 : 0;
      const z = span(t, ...FLY[k]);
      const flies = z > 0 && z < 1;
      let m = times(cam, times(place(x, jump, 1, 1, turn * (1 - tall), x, 0), [wide, 0, skew * wide, tall * (1 - give), x * (1 - wide), 0]));
      if (flies) {
        const o = PATHS[k];
        const c = waveAt(t, 0);
        const a = z ** 1.75;
        const u = 1 - a;
        const x0 = cam[0] * o.x + cam[4];
        const y0 = cam[0] * o.y + cam[5];
        const size = cam[0] * mix(1, 0.16, a ** 1.25) * (1 - smooth(span(z, 0.93, 1))) * (1 + 0.06 * Math.sin(Math.PI * span(z, 0, 0.35)));
        m = place(u * u * x0 + 2 * u * a * (mix(x0, c.x, 0.42) + o.bx * W) + a * a * c.x, u * u * y0 + 2 * u * a * (mix(y0, c.y, 0.42) + o.by * W) + a * a * c.y, size, size, o.turn * a, o.x, o.y);
      }
      show(k, t > from && z < 1);
      show(`${k}2`, flies);
      move(k, m);
      if (flies) move(`${k}2`, m);
    }
    // The ball in the air is already the pin: its tail is the tip.
    show('pin', t >= AT.fall && (coloured || !inside));
    show('core', lifted && lightAt(t) > 0.01);
    if (lifted) {
      const at = unit(waveAt(t, 0));
      write('pin', 'd', UNIT);
      move('pin', at);
      move('hole', at);
      move('core', unit(waveAt(t, 1)));
      return;
    }
    const tail = 1.85 * smooth(span(t, AT.out - 8, 1070)) - 0.85 * smooth(span(t, 1070, 1390));
    const tilt = t < 1150 ? mix(90 + ride.angle, 41, smooth(span(t, AT.out, 1150))) : 41 * (1 - smooth(span(t, 1150, AT.land + 40)));
    const flat = clamp(hitY / 60, -0.12, 0.2) + crouch * 0.02;
    const m = !air ? stretched
      : hit < 0 ? times(place(b.x, b.y, 1, 1, tilt), [1 / Math.sqrt(long), 0, 0, long, 0, 0])
      : place(DOT.x + hitX, TIP + hitY + crouch - hop, 1 + flat, 1 - flat, tilt - push(hit, 420, 620, 21), 0, -DOT.y + TIP);
    move('pin', cam);
    write('pin', 'd', drop(air ? r * (1 - 0.13 * Math.max(0, tail - 1)) : BALL, air ? tail : 0, m) + (t < AT.out + 260 ? mark : ''));
  }

  /* ── through the pin ── */
  let host: HTMLElement | null = null;
  let shown = false;
  /** Until it is needed the screen lies whole under the welcome, so the phone has it painted before it is shown. */
  function hideHost(): void {
    box.style.zIndex = '';
    if (host) host.style.transform = host.style.clipPath = host.style.zIndex = '';
  }
  function showHost(): void {
    if (host) {
      box.style.zIndex = '0';
      host.style.zIndex = '1';
    }
    if (shown) return;
    shown = true;
    onShow();
  }
  function drawWaves(t: number): void {
    let seen = true;
    for (let k = waves.length - 1; k >= 0; k--) {
      const p = waveAt(t, k);
      const ring = rings[k]!;
      const on = seen && p.r > 0.5;
      ring.style.visibility = on ? 'visible' : 'hidden';
      if (on) ring.style.transform = text(place(p.x, p.y, p.r / R0, p.r / R0, p.turn, R0, R0));
      if (p.r >= full) seen = false;
    }
    const p = waveAt(t, waves.length);
    host ??= hostOf();
    if (p.r < 0.5 || !host) return hideHost();
    showHost();
    // The screen comes nearer inside its pin and stands before the pin has passed its edges.
    const near = mix(0.7, 1, smooth(clamp(p.r / (W * 0.52))));
    host.style.pointerEvents = 'none';
    host.style.transformOrigin = `${C.x}px ${C.y}px`;
    host.style.transform = near < 1 ? `scale(${near.toFixed(4)})` : 'none';
    host.style.clipPath = p.r >= full ? 'none' : `path('${drop(p.r / near, 1, place(C.x + (p.x - C.x) / near, C.y + (p.y - C.y) / near, 1, 1, p.turn))}')`;
  }
  function moment(t: number, hop = 0): void {
    const late = t >= AT.deep;
    svg.style.display = late ? 'none' : 'block';
    if (late) return drawWaves(t);
    for (const ring of rings) ring.style.visibility = 'hidden';
    hideHost();
    drawWord(t, hop);
  }

  /* ── playing ── */
  const length = LENGTH[mode];
  const touches = mode === 'calm' ? [] : mode === 'full' ? TOUCHES : TOUCHES.filter(([t]) => t > SHORT.from).map(([t, name]) => [Math.round(toShort(t)), name] as const);
  const hold = mode === 'full' ? AT.still - 11 : mode === 'short' ? SHORT.stand - 1 : 0;
  let over = false;
  let fast = 1;
  let waiting = true;
  let waited = 0;
  let patience = mode === 'full' ? PATIENCE : 0;
  /** How high the pin is now, in units: a hop is finished before anything else begins. */
  let hop = 0;
  let done = (): void => undefined;
  const go = (): void => void (waiting = false);
  ready.then(go, go);

  const me: Play = {
    length,
    speed: 1,
    draw(ms) {
      const t = clamp(ms, 0, length);
      if (mode !== 'calm') {
        hop = waited > HOP.first && t <= hold ? Math.max(0, push((waited - HOP.first) % HOP.every, 300, 420, 7)) : 0;
        return moment(mode === 'short' ? fromShort(t) : t, hop);
      }
      moment(AT.still - 20);
      host ??= hostOf();
      if (!host || t === 0) return;
      showHost();
      host.style.opacity = smooth(span(t, 140, length)).toFixed(3);
    },
    hurry() {
      fast = Math.max(fast, 1.01);
    },
    end() {
      if (over) return;
      over = true;
      if (host) for (const name of ['transform', 'transformOrigin', 'clipPath', 'zIndex', 'opacity', 'pointerEvents'] as const) host.style[name] = '';
      done();
    },
    start: () => new Promise((resolve) => {
      done = resolve;
      let last = 0;
      let t = 0;
      const felt = [...touches];
      const step = (now: number): void => {
        if (over) return;
        const dt = last ? Math.min(50, now - last) : 0;
        last = now;
        if (fast > 1 && !waiting) fast = Math.min(Math.max(1.5, (length - t) / 240), fast + dt * 0.06);
        const stands = waiting && patience > 0 && t >= AT.fall - 20 && t < AT.hit;
        if (stands) patience -= fast > 1 ? patience : dt;
        else t += dt * me.speed * fast;
        if ((waiting || hop > 0.4) && t > hold) {
          t = hold;
          waited += dt * me.speed;
        } else waited = 0;
        let touch: FeelName | undefined;
        while (felt[0] && t >= felt[0][0]) touch = felt.shift()?.[1];
        if (touch) feel(touch);
        me.draw(t);
        if (t >= length) me.end();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }),
  };
  me.draw(0);
  return me;
}
