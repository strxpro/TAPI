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

/** The ball leaves the "t", sits down on the "i", and the word stands. */
const OUT = 1105;
const LAND = OUT + 490;
const STILL = LAND + 290;
const AT = {
  fall: 410, hit: 770, out: OUT, a: OUT + 90, p: OUT + 205, i: OUT + 315, land: LAND, still: STILL,
  lift: STILL + 50, middle: STILL + 290, grow: STILL + 396, deep: STILL + 468, end: STILL + 1200,
} as const;
type Letter = 't' | 'a' | 'p' | 'i';
const LETTERS: readonly Letter[] = ['t', 'a', 'p', 'i'];
/** When each letter leaves for the pin and when it is in. The gaps get shorter: a wave, not a queue. */
const FLY: Readonly<Record<Letter, readonly [number, number]>> = {
  t: [STILL + 68, STILL + 312], a: [STILL + 126, STILL + 368], p: [STILL + 178, STILL + 418], i: [STILL + 224, STILL + 462],
};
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
    bend: spring(t - AT.hit + 210, 420, 25) * (1 - spring(kick, 640, 17)) - 0.12 * Math.exp(-(((t - AT.out + 45) / 50) ** 2)),
    squash: push(t - AT.hit, 5.6, 1500, 19) - 0.05 * hump(t, AT.hit - 200, 180, AT.hit - 12, 25) - push(kick, 1.8, 900, 20),
    lean: -push(kick, 330, 420, 15) - 3.2 * hump(t, AT.out - 230, 230, AT.out, 120),
    droop: push(t - AT.hit - 12, 620, 1100, 15),
    ball: null,
    swell: 0,
  };
}

/**
 * One gravity from the edge of the screen to the landing, in px, because the eye sees the glass and not the sign. The foot
 * of the "t" gives the direction of the throw and the "i" its end; from the two follow the gravity and the speed off the
 * foot, and by trying, how much of its speed the ball loses when it drops into the letter.
 * `k`: px in a unit while the ball is in the letter. `drop0`: how fast it already is at the edge of the screen.
 */
function rideOf(k: number, from: readonly [number, number], to: readonly [number, number], slope: number, height: number) {
  const T = (AT.land - AT.out) / 1000;
  const falls = (AT.hit - AT.fall) / 1000;
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const g = (2 * (dy + dx * slope)) / (T * T);
  const vx = dx / T;
  const vy = (dy - (g * T * T) / 2) / T;
  const drop0 = Math.max(0, height / falls - (g * falls) / 2);
  const { end } = track(0, letterAt(AT.out).bend);
  const goal = Math.hypot(vx, vy) / k;
  const n = AT.out - AT.hit;
  const s = new Float32Array(n + 1);
  const v = new Float32Array(n + 1);
  const run = (into: number, kick: number): void => {
    let at = -BALL;
    let now = (drop0 + g * falls) / k;
    for (let i = 0; i <= n; i++) {
      s[i] = at;
      v[i] = now;
      now += ((g / k) * track(Math.max(0, at), 1).dy - Math.max(0, now - into) * 60 * Math.exp(-Math.max(0, at + BALL) / 14) + (at > end / 2 ? kick : 0)) / 1000;
      at += now / 1000;
    }
  };
  let kick = 0;
  let into = 0;
  for (let j = 0; j < 12; j++) {
    let [low, high] = [5, 900];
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
    const q = Math.floor(i);
    return mix(all[q] ?? 0, all[q + 1] ?? 0, i - q);
  };
  return { g, drop0, falls, x0: from[0], y0: from[1], vx, vy, end, s: (t: number) => look(s, t), v: (t: number) => look(v, t) };
}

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
  /** The ball has a colour of its own: it is painted over the hole it makes in the letter. */
  const coloured = paints.pin !== paints.ink;
  /** From outside in: the pin itself, the light in it, and the rest. */
  const waves = [paints.pin, paints.paper, ...paints.waves];
  /** px in one unit of the sign: the "t" alone, then the whole word. */
  const wordK = Math.min(1.1, (W * 0.76) / WORD.box.w);
  const soloK = Math.min(wordK * 2.45, (H * 0.39) / 137);
  /** While the ball rides: a little smaller, so its whole way fits on the screen. */
  const rideK = soloK * 0.76;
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
  const base = {
    x0: W / 2 - (37 - STEM) * soloK, y0: midY + 68.5 * soloK,
    xr: W * 0.19, yr: midY + 68.5 * rideK,
    x1: W / 2 - (181 - STEM) * wordK, y1: midY + 59.5 * wordK,
  };
  /** The "t" steps aside before the ball comes. While the ball falls and rides nothing else moves; the view opens for the word only when the ball is in the air. */
  function camera(t: number): Matrix {
    const a = softer(span(t, 110, AT.fall - 20));
    const b = softer(span(t, AT.out - 20, AT.land - 130));
    const k = Math.exp(mix(mix(Math.log(soloK), Math.log(rideK), a), Math.log(wordK), b));
    return [k, 0, 0, k, mix(mix(base.x0, base.xr, a), base.x1, b) - STEM * k, mix(mix(base.y0, base.yr, a), base.y1, b)];
  }
  const onGlass = (m: Matrix, x: number, y: number): [number, number] => [m[0] * x + m[4], m[3] * y + m[5]];
  const word = camera(AT.end);
  const stand = camera(AT.out - 30);
  const top = onGlass(stand, 0, -137 - BALL)[1];
  const ride = (() => {
    const foot = letterAt(AT.out);
    const last = track(track(0, foot.bend).end, foot.bend);
    return rideOf(rideK, onGlass(stand, ...whole(last.x, last.y, foot)), onGlass(word, DOT.x, DOT.y), -last.dy / last.dx, top + BALL * rideK * 1.4);
  })();
  /** The ball on the glass, px, while it falls, rides and flies. `s`: how far along the letter it is, when it is in it. */
  function ballAt(t: number, shape: Shape): { x: number; y: number; vx: number; vy: number; s: number | null } {
    if (t < AT.hit) {
      const x = (t - AT.fall) / 1000;
      return { x: base.xr, y: top - ride.drop0 * (ride.falls - x) - (ride.g * (ride.falls * ride.falls - x * x)) / 2, vx: 0, vy: ride.drop0 + ride.g * x, s: null };
    }
    if (t < AT.out) {
      const s = ride.s(t);
      const v = ride.v(t) * rideK;
      const q = track(Math.max(0, s), shape.bend);
      const [x, y] = onGlass(camera(t), ...whole(q.x, q.y + Math.min(0, s), shape));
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
    // The ball: pulled long by its speed, rolling. In the letter it is a part of its shape, so there it is drawn in the units of the sign.
    const long = 1 + Math.min(0.2, Math.hypot(b.vx, b.vy) / 7000);
    const dir = (Math.atan2(b.vy, b.vx) * 180) / Math.PI;
    const stretched = times(place((b.x - cam[4]) / cam[0], (b.y - cam[5]) / cam[0], 1, 1, dir), [long, 0, 0, 1 / Math.sqrt(long), 0, 0]);
    const spin = 2.4 * (t < AT.hit ? (t - AT.hit) * 0.12 : ride.s(t) + BALL) + (air ? 230 * (1 - Math.exp(-(t - AT.out) / 115)) : 0);
    const ball = drop(BALL, 0, stretched) + glint(BALL, times(stretched, place(0, 0, 1, 1, spin - dir)));
    // While the ball is in the "t" both are one shape, so the ball is a hole in the ink.
    if (b.s !== null) {
      shape.ball = b.s;
      shape.swell = 3.6 * smooth(span(b.s, -6, 12)) * (1 - smooth(span(b.s, ride.end - 12, ride.end + 2)));
    }
    const inside = t > AT.hit - 28 && !air;
    write('t', 'd', t < AT.hit - 220 || t > AT.still - 80 ? L.t : outlineOf(shape) + (inside ? ball : ''));
    // The landing: the pin and the top of the "i" give together.
    const hit = t - AT.land;
    const hitX = push(hit, (ride.vx / wordK) * 0.62, 900, 27);
    const hitY = push(hit, Math.min(470, (ride.vy + (ride.g * (AT.land - AT.out)) / 1000) / wordK), 1900, 36);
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
    if (air && hit < 0) {
      // Its tail grows behind it, trails the way it flies, and hangs down just before the landing.
      const p = span(t, AT.out, AT.land);
      const tail = 1.5 * smooth(span(p, -0.02, 0.3)) - 0.5 * smooth(span(p, 0.3, 0.85));
      const tilt = ((Math.atan2(b.vx, -b.vy) * 180) / Math.PI) * (1 - smooth(span(p, 0, 0.93)));
      const pull = 1 + (long - 1) * (1 - p * 0.6);
      const m = times(place(b.x, b.y, 1, 1, tilt), [1 / Math.sqrt(pull), 0, 0, pull, 0, 0]);
      const r = mix(BALL * rideK, PIN * word[0], smooth(span(t, AT.out, AT.land - 60)));
      const shine = 1 - smooth(span(t, AT.out + 60, AT.out + 250));
      move('pin', place(0, 0));
      write('pin', 'd', drop(r * (1 - 0.13 * Math.max(0, tail - 1)), tail, m) + (shine > 0.02 ? glint(r * mix(0.4, 1, shine), times(m, place(0, 0, 1, 1, spin))) : ''));
      return;
    }
    const flat = clamp(hitY / 60, -0.12, 0.2) + crouch * 0.02;
    move('pin', cam);
    write('pin', 'd', air ? drop(PIN, 1, place(DOT.x + hitX, TIP + hitY + crouch - hop, 1 + flat, 1 - flat, -push(hit, 300, 620, 21), 0, -DOT.y + TIP)) : ball);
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
      // The last wave would lie over the screen for one more frame.
      box.style.display = 'none';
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
