/**
 * The app's sounds, computed: the browser can make them without downloading files, and
 * `node assets/sounds/make.mjs` writes them as .wav for the phone. All are short, quiet and start and end at
 * zero, so nothing clicks. The names in recorded.ts are played from recordings; here are their stand-ins.
 */
import type { SoundName } from './pattern';

export const RATE = 44_100;

/** Mixing happens on this canvas: seconds in, samples out. */
class Take {
  readonly data: Float32Array<ArrayBuffer>;
  constructor(seconds: number) {
    this.data = new Float32Array(Math.ceil(seconds * RATE));
  }

  /** Adds `wave(seconds since at)` shaped by `envelope`. */
  add(at: number, length: number, wave: (t: number) => number, envelope: (t: number) => number): this {
    const from = Math.round(at * RATE);
    const count = Math.min(Math.round(length * RATE), this.data.length - from);
    for (let i = 0; i < count; i++) {
      const t = i / RATE;
      this.data[from + i] = (this.data[from + i] ?? 0) + wave(t) * envelope(t) * fade(t, length);
    }
    return this;
  }

  /** Sets the loudest sample and closes both ends. */
  finish(peak: number): Float32Array<ArrayBuffer> {
    const loudest = this.data.reduce((max, v) => Math.max(max, Math.abs(v)), 0) || 1;
    for (let i = 0; i < this.data.length; i++) this.data[i] = ((this.data[i] ?? 0) / loudest) * peak;
    return this.data;
  }
}

const TAU = Math.PI * 2;
/** 1 ms in, 6 ms out: short enough to stay crisp, long enough not to click. */
const fade = (t: number, length: number) => Math.min(1, t / 0.001, (length - t) / 0.006);
const decay = (seconds: number) => (t: number) => Math.exp(-t / seconds);
const sine = (hz: number) => (t: number) => Math.sin(TAU * hz * t);

/** Pitch sliding from `a` to `b` with time constant `speed`. The phase is integrated, so it never jumps. */
const slide = (a: number, b: number, speed: number) => (t: number) =>
  Math.sin(TAU * (b * t + (a - b) * speed * (1 - Math.exp(-t / speed))));

/** Struck wood or glass: partials that die faster the higher they are. */
const struck = (hz: number, partials: readonly (readonly [ratio: number, level: number, life: number])[]) => (t: number) =>
  partials.reduce((sum, [ratio, level, life]) => sum + level * Math.sin(TAU * hz * ratio * t) * Math.exp(-t / life), 0);

/** The same "random" numbers every time, so the files do not change between runs. */
function noise(seed: number, lowpass: (t: number) => number): (t: number) => number {
  let state = seed;
  let value = 0;
  return (t) => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7fffffff;
    const white = state / 0x3fffffff - 1;
    const k = 1 - Math.exp((-TAU * lowpass(t)) / RATE);
    value += k * (white - value);
    return value;
  };
}

const BELL = [[1, 1, 0.16], [2.01, 0.32, 0.09], [3.02, 0.12, 0.05]] as const;
const GLASS = [[1, 1, 0.3], [2, 0.22, 0.16], [4.07, 0.08, 0.06]] as const;
const flat = () => 1;
/** Rounds off the attack of a note. */
const soft = (level: number) => (t: number) => level * Math.min(1, t / 0.005);

/** Peaks are far below full scale: these lie under a touch, they do not announce themselves. */
const RECIPES: Record<SoundName, () => Float32Array<ArrayBuffer>> = {
  // A notch of a dial.
  tick: () => new Take(0.15).add(0, 0.02, struck(2400, [[1, 1, 0.003], [1.7, 0.4, 0.002]]), flat).finish(0.12),
  // A fingertip on a wooden counter.
  tap: () =>
    new Take(0.15)
      .add(0, 0.07, slide(310, 190, 0.012), decay(0.016))
      .add(0, 0.02, struck(1350, [[1, 0.35, 0.004]]), flat)
      .finish(0.2),
  // Something small appears.
  pop: () => new Take(0.16).add(0, 0.1, slide(300, 620, 0.02), decay(0.028)).finish(0.18),
  // A sheet of paper slides past.
  swoosh: () =>
    new Take(0.34)
      .add(0, 0.32, noise(7, (t) => 500 + 2600 * Math.sin((Math.PI * t) / 0.32) ** 2), (t) => Math.sin((Math.PI * t) / 0.32) ** 2)
      .finish(0.11),
  // A rubber stamp hits the card: thump, paper, table.
  stamp: () =>
    new Take(0.32)
      .add(0, 0.2, slide(190, 72, 0.02), decay(0.055))
      .add(0, 0.05, noise(11, () => 2600), decay(0.01))
      .add(0.055, 0.09, slide(140, 95, 0.015), (t) => 0.32 * decay(0.02)(t))
      .finish(0.34),
  // Two notes a fourth apart, the points counter ticks up.
  coin: () => new Take(0.46).add(0, 0.12, struck(1318.5, BELL), flat).add(0.07, 0.38, struck(1760, BELL), flat).finish(0.17),
  // A rising major chord, each note rings into the next.
  success: () =>
    new Take(0.95)
      .add(0, 0.6, struck(523.25, GLASS), soft(0.8))
      .add(0.09, 0.6, struck(659.25, GLASS), soft(0.8))
      .add(0.18, 0.75, struck(783.99, GLASS), soft(0.9))
      .add(0.18, 0.7, struck(1046.5, GLASS), soft(0.5))
      .finish(0.24),
  // Two soft low notes going down: "no", without scolding.
  error: () =>
    new Take(0.36)
      .add(0, 0.13, struck(233.08, [[1, 1, 0.07], [2, 0.3, 0.04]]), soft(1))
      .add(0.12, 0.22, struck(185, [[1, 1, 0.09], [2, 0.3, 0.05]]), soft(1))
      .finish(0.24),
  // The fog lifts: air opening up and high notes scattered over it.
  reveal: () => {
    const take = new Take(1.3).add(0, 1.1, noise(23, (t) => 300 + 5200 * (t / 1.1) ** 2), (t) => 0.75 * Math.sin((Math.PI * t) / 1.1) ** 1.5);
    [1046.5, 1318.5, 1568, 2093, 2637].forEach((hz, i) => {
      take.add(0.16 + i * 0.105, 0.55, struck(hz, GLASS), soft(0.3 - i * 0.035));
    });
    return take.finish(0.2);
  },
  // Grows under a held finger for 900 ms; stop it when the finger lifts.
  charge: () => {
    const length = 0.95;
    return new Take(length)
      .add(0, length, (t) => Math.sin(TAU * (150 * t + 125 * t * t)), (t) => 0.25 + 0.75 * (t / length) ** 1.5)
      .add(0, length, (t) => Math.sin(TAU * 2 * (150 * t + 125 * t * t)), (t) => 0.25 * (t / length) ** 2)
      .add(0, length, sine(75), () => 0.2)
      .finish(0.14);
  },
  // Off it goes: a flick and air closing behind it.
  sent: () =>
    new Take(0.24)
      .add(0, 0.12, slide(420, 980, 0.05), (t) => 0.8 * decay(0.035)(t))
      .add(0.02, 0.2, noise(31, (t) => 900 + 5200 * (t / 0.2)), (t) => 0.7 * Math.sin((Math.PI * t) / 0.2) ** 2)
      .finish(0.13),
  // A drop falls into water: down, then its ring a little higher.
  drop: () =>
    new Take(0.3)
      .add(0, 0.1, slide(1180, 640, 0.018), decay(0.03))
      .add(0.075, 0.2, struck(880, GLASS), (t) => soft(0.5)(t) * decay(0.07)(t))
      .finish(0.15),
  // Two bubbles, the second one bigger.
  bubble: () =>
    new Take(0.22)
      .add(0, 0.07, slide(520, 940, 0.02), (t) => 0.6 * decay(0.02)(t))
      .add(0.07, 0.12, slide(400, 1050, 0.03), decay(0.032))
      .finish(0.16),
  // A big drum in a small room.
  boom: () =>
    new Take(0.62)
      .add(0, 0.55, slide(170, 52, 0.045), decay(0.14))
      .add(0, 0.05, noise(41, () => 1800), decay(0.012))
      .add(0.08, 0.4, slide(126, 58, 0.04), (t) => 0.55 * decay(0.09)(t))
      .add(0.16, 0.4, slide(112, 52, 0.04), (t) => 0.4 * decay(0.1)(t))
      .finish(0.34),
  // A party popper and paper coming down.
  confetti: () => {
    const take = new Take(0.85)
      .add(0, 0.09, slide(520, 130, 0.012), decay(0.022))
      .add(0, 0.3, noise(53, (t) => 7000 - 15_000 * t), decay(0.045));
    [2093, 2793, 2349, 3136, 2637].forEach((hz, i) => {
      take.add(0.13 + i * 0.085 + (i % 2) * 0.03, 0.16, struck(hz, [[1, 1, 0.035], [2.7, 0.2, 0.012]]), soft(0.22 - i * 0.03));
    });
    return take.finish(0.2);
  },
  // Wet paper slapped on a wall.
  stick: () =>
    new Take(0.2)
      .add(0, 0.05, noise(67, (t) => 5200 - 80_000 * t), decay(0.012))
      .add(0.004, 0.12, slide(260, 150, 0.015), (t) => 0.9 * decay(0.024)(t))
      .add(0.06, 0.1, noise(71, () => 1400), (t) => 0.5 * Math.sin((Math.PI * t) / 0.1) ** 2)
      .finish(0.24),
  // A sheet of ice gives way: the snap, what holds it from below, and pieces that ring as they fall.
  ice: () => {
    const take = new Take(0.95)
      .add(0, 0.06, noise(83, () => 9000), decay(0.009))
      .add(0, 0.12, slide(420, 130, 0.014), (t) => 0.55 * decay(0.03)(t))
      .add(0.045, 0.05, noise(89, () => 7000), (t) => 0.6 * decay(0.007)(t));
    [3520, 2794, 4186, 3136, 4699, 2489, 3951, 5274, 3322].forEach((hz, i) => {
      const at = 0.07 + 0.062 * i + 0.02 * ((i * 7) % 3);
      take.add(at, 0.2, struck(hz, [[1, 1, 0.05], [2.76, 0.35, 0.02]]), soft(0.34 - i * 0.03));
      take.add(at, 0.02, noise(97 + i, () => 8000), (t) => (0.3 - i * 0.025) * decay(0.003)(t));
    });
    return take.finish(0.28);
  },
  // One thin line runs through it, two snaps close together.
  crack: () =>
    new Take(0.2)
      .add(0, 0.03, noise(101, () => 9000), decay(0.004))
      .add(0.026, 0.03, noise(103, () => 6000), (t) => 0.7 * decay(0.005)(t))
      .add(0.026, 0.1, struck(3730, [[1, 0.3, 0.02], [2.7, 0.12, 0.008]]), flat)
      .finish(0.16),
};

export const render = (name: SoundName): Float32Array<ArrayBuffer> => RECIPES[name]();

/** 16-bit mono WAV. */
export function toWav(samples: Float32Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, v)) * 32767), true));
  return bytes;
}
