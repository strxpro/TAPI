/**
 * The app's sounds, computed: the browser can make them without downloading files, and
 * `node assets/sounds/make.mjs` writes them as .wav for the phone. All are short, quiet and start and end at
 * zero, so nothing clicks. The names in recorded.ts are played from recordings; here are their stand-ins.
 *
 * One family with the recordings: a soft mallet on something round (`candy`), a little sharp when it is hit and
 * at rest a moment later, often with one smaller hop after it, all of it in the same small room. The notes are the
 * ones the recordings are made of: A, B, D and E, which go with their A major and their D minor alike.
 */
import type { SoundName } from './pattern';

export const RATE = 44_100;

/** How loud the loudest 50 ms are: the recordings are cut to the same measure (assets/sounds/make.mjs). */
export function loudness(samples: Float32Array): number {
  const window = Math.round(0.05 * RATE);
  let strongest = 0;
  for (let at = 0; at + window <= samples.length; at += window / 5) {
    let sum = 0;
    for (let i = at; i < at + window; i++) sum += (samples[i] ?? 0) ** 2;
    strongest = Math.max(strongest, Math.sqrt(sum / window));
  }
  return strongest;
}
const PEAK = 0.33;

/** Mixing happens on this canvas: seconds in, samples out. */
class Take {
  readonly data: Float32Array<ArrayBuffer>;
  constructor(seconds: number) {
    this.data = new Float32Array(Math.ceil(seconds * RATE));
  }

  /** Adds `wave(seconds since at)` shaped by `envelope`. */
  add(at: number, length: number, wave: (t: number) => number, envelope: (t: number) => number = flat): this {
    const from = Math.round(at * RATE);
    const count = Math.min(Math.round(length * RATE), this.data.length - from);
    for (let i = 0; i < count; i++) {
      const t = i / RATE;
      this.data[from + i] = (this.data[from + i] ?? 0) + wave(t) * envelope(t) * fade(t, length);
    }
    return this;
  }

  /** The room, the same for all: four walls close by, each echo duller than the one before. */
  room(wet = 0.2): this {
    const dry = this.data.slice();
    for (const [at, level] of WALLS) {
      const [late, dull] = [Math.round(at * RATE), 0.75 - at * 6];
      let value = 0;
      for (let i = late; i < dry.length; i++) {
        value += dull * ((dry[i - late] ?? 0) - value);
        this.data[i] = (this.data[i] ?? 0) + value * level * wet;
      }
    }
    return this;
  }

  /** Sets how loud it is (as `loudness` counts) and closes the end. */
  finish(loud: number): Float32Array<ArrayBuffer> {
    const { data } = this;
    const last = data.length - 1;
    const out = 0.03 * RATE;
    for (let i = 0; i < out; i++) data[last - i] = (data[last - i] ?? 0) * (i / out);
    let [peak, lean] = [0, 0];
    for (const v of data) [peak, lean] = [Math.max(peak, Math.abs(v)), lean + v / data.length];
    const gain = Math.min(loud / (loudness(data) || 1), PEAK / (peak || 1));
    for (let i = 0; i < data.length; i++) data[i] = ((data[i] ?? 0) - lean * Math.min(1, i / out, (last - i) / out)) * gain;
    return data;
  }
}
const WALLS = [[0.0113, 1], [0.0191, 0.8], [0.0297, 0.62], [0.0431, 0.45], [0.0617, 0.3], [0.0853, 0.18]] as const;

const TAU = Math.PI * 2;
const flat = () => 1;
/** 1 ms in, 6 ms out: short enough to stay crisp, long enough not to click. */
const fade = (t: number, length: number) => Math.min(1, t / 0.001, (length - t) / 0.006);
const decay = (seconds: number) => (t: number) => Math.exp(-t / seconds);
/** Swells and goes, `peak` = where it is the strongest, 0–1. */
const breath = (length: number, peak = 0.5) => (t: number) => {
  const x = Math.min(1, t / length);
  return Math.sin(Math.PI * (x < peak ? x / peak / 2 : 0.5 + (x - peak) / (1 - peak) / 2)) ** 2;
};

/** Pitch sliding from `a` to `b` with time constant `speed`. The phase is integrated, so it never jumps. */
const slide = (a: number, b: number, speed: number) => (t: number) =>
  Math.sin(TAU * (b * t + (a - b) * speed * (1 - Math.exp(-t / speed))));

/**
 * The family voice: a soft mallet on something round and full. `life` is how long the note rings, `bend` how much
 * higher it starts; the bar of a kalimba adds its fourth partial, which is gone almost at once.
 */
const candy = (hz: number, life: number, bend = 0.05, bright = 0.16) => {
  const body = slide(hz * (1 + bend), hz, 0.011);
  const second = slide(hz * 2 * (1 + bend), hz * 2, 0.011);
  return (t: number) =>
    Math.min(1, t / 0.003) *
    (body(t) * Math.exp(-t / life) + 0.12 * second(t) * Math.exp(-t / (life * 0.5)) + bright * Math.sin(TAU * hz * 3.94 * t) * Math.exp(-t / Math.min(0.022, life * 0.4)));
};
/** Something round rises: a bubble, a pop. It ends on its note. */
const rises = (from: number, to: number, life: number) => {
  const body = slide(from, to, 0.02);
  const second = slide(from * 2, to * 2, 0.02);
  return (t: number) => Math.min(1, t / 0.004) * (body(t) + 0.14 * second(t)) * Math.exp(-t / life);
};
const level = (by: number) => () => by;

/** The same "random" numbers every time, so the files do not change between runs. */
function noise(seed: number, lowpass: (t: number) => number): (t: number) => number {
  let state = seed;
  let [value, smooth] = [0, 0];
  return (t) => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7fffffff;
    const white = state / 0x3fffffff - 1;
    const k = 1 - Math.exp((-TAU * lowpass(t)) / RATE);
    value += k * (white - value);
    // Twice over: air without the hiss.
    smooth += k * (value - smooth);
    return smooth;
  };
}

const [E3, A3, B3, D4, E4, A4, D5, E5, A5, B5, D6, E6, A6, B6, E7] = [164.81, 220, 246.94, 293.66, 329.63, 440, 587.33, 659.26, 880, 987.77, 1174.66, 1318.51, 1760, 1975.53, 2637.02];

/** What repeats has a few faces: A, B, D of the same thing, never twice the same in a row. */
export const VARIANTS: Partial<Record<SoundName, number>> = { tick: 3, tap: 3, pop: 3, bubble: 2, drop: 2 };
const STEP = [1, B3 / A3, D4 / A3];

/** `up`: the interval of this variant. */
const RECIPES: Record<SoundName, (up: number) => Float32Array<ArrayBuffer>> = {
  // A wooden bead moves one notch.
  tick: (up) => new Take(0.15).add(0, 0.05, candy(A5 * up, 0.0085, 0.08, 0.22)).room(0.12).finish(0.014),
  // A fingertip on something soft and full.
  tap: (up) => new Take(0.17).add(0, 0.1, candy(A4 * up, 0.02, 0.24, 0.12)).add(0, 0.08, candy(A3 * up, 0.024, 0.2, 0), level(0.6)).room(0.22).finish(0.042),
  // Something small pops up, and settles.
  pop: (up) => new Take(0.22).add(0, 0.11, rises(E4 * up, E5 * up, 0.03)).add(0.085, 0.09, rises(A4 * up, E5 * up, 0.02), level(0.26)).room(0.22).finish(0.05),
  // A sheet of paper slides past.
  swoosh: () => new Take(0.4).add(0, 0.34, noise(7, (t) => 900 + 3400 * breath(0.34, 0.6)(t)), breath(0.34, 0.6)).room(0.2).finish(0.032),
  // A rubber stamp hits the card: thump, paper, table.
  stamp: () =>
    new Take(0.32)
      .add(0, 0.2, slide(230, E3, 0.016), decay(0.045))
      .add(0, 0.05, noise(11, () => 3400), decay(0.012))
      .add(0.06, 0.09, slide(190, E3, 0.012), (t) => 0.3 * decay(0.02)(t))
      .room(0.25)
      .finish(0.1),
  // Two mallet notes going up: the points counter.
  coin: () => new Take(0.46).add(0, 0.2, candy(A5, 0.05), level(0.8)).add(0.075, 0.36, candy(E6, 0.075)).room().finish(0.065),
  // A chord of small bells, one after another, each rings into the next.
  success: () => {
    const take = new Take(1.05);
    [A4, E4 * 2, A5, E6].forEach((hz, i) => take.add(i * 0.07, 0.8, candy(hz, 0.2 - i * 0.02), level(1 - i * 0.18)));
    return take.room(0.3).finish(0.085);
  },
  // Two soft low notes going down: "no", without scolding.
  error: () => new Take(0.42).add(0, 0.2, candy(D4, 0.06)).add(0.12, 0.28, candy(A3, 0.085), level(0.95)).room().finish(0.08),
  // Something opens: air under it, and bells that climb one over another.
  reveal: () => {
    const take = new Take(1.25).add(0, 0.8, noise(23, (t) => 500 + 3600 * (t / 0.8) ** 2), (t) => 0.55 * breath(0.8, 0.7)(t));
    [A4, E5, A5, B5, E6, A6].forEach((hz, i) => take.add(0.05 + i * 0.075, 0.55, candy(hz, 0.13 - i * 0.008, 0.03, 0.1), level(0.62 - i * 0.05)));
    return take.room(0.32).finish(0.06);
  },
  // Grows under a held finger until it is full; stop it when the finger lifts.
  charge: () => {
    const length = 1.2;
    const phase = (t: number) => TAU * (A3 * t + ((A4 - A3) / 2 / length) * t * t);
    // Little beads run along it, closer and closer: what the finger feels at the same time.
    const beads = (t: number) => 0.62 + 0.38 * Math.sin(TAU * (7 * t + 7 * t * t));
    return new Take(length + 0.05)
      .add(0, length, (t) => (Math.sin(phase(t)) + 0.3 * Math.sin(2 * phase(t)) * (t / length) + 0.12 * Math.sin(3 * phase(t)) * (t / length) ** 2) * beads(t), (t) => Math.min(1, t / 0.05) * (0.22 + 0.78 * (t / length) ** 1.4))
      .room(0.15)
      .finish(0.04);
  },
  // Off it goes: a flick up, and air closing behind it.
  sent: () => new Take(0.3).add(0, 0.12, rises(E5 / 1.5, E5, 0.026), level(0.9)).add(0.055, 0.13, rises(A4 * 1.4, A5, 0.03), level(0.8)).add(0.02, 0.22, noise(31, (t) => 1400 + 3600 * (t / 0.22)), (t) => 0.55 * breath(0.22, 0.4)(t)).room(0.24).finish(0.045),
  // A drop falls into water: down, then its ring a little higher.
  drop: (up) => new Take(0.34).add(0, 0.09, slide(D6 * up, D5 * up, 0.016), (t) => 0.8 * decay(0.022)(t)).add(0.07, 0.24, candy(A5 * up, 0.055, -0.12, 0.06), level(0.75)).room(0.3).finish(0.048),
  // Two bubbles, the second one bigger.
  bubble: (up) => new Take(0.26).add(0, 0.08, rises(A4 * up, E5 * up, 0.02), level(0.6)).add(0.066, 0.14, rises(D4 * 1.2 * up, A5 * up, 0.034)).room(0.24).finish(0.052),
  // A big soft drum in a small room.
  boom: () =>
    new Take(0.6)
      .add(0, 0.42, slide(300, A3 / 2, 0.03), decay(0.1))
      .add(0, 0.2, slide(600, A3, 0.022), (t) => 0.4 * decay(0.045)(t))
      .add(0, 0.09, candy(A4, 0.03, 0.4), level(0.4))
      .add(0, 0.05, noise(41, () => 2600), decay(0.014))
      .add(0.08, 0.3, slide(210, A3 / 2, 0.03), (t) => 0.5 * decay(0.07)(t))
      .add(0.16, 0.3, slide(190, A3 / 2, 0.03), (t) => 0.36 * decay(0.07)(t))
      .room(0.3)
      .finish(0.12),
  // A paper popper, and beads coming down wherever they want.
  confetti: () => {
    const take = new Take(0.9).add(0, 0.1, slide(620, A3, 0.012), (t) => 1.1 * decay(0.024)(t)).add(0, 0.2, noise(53, (t) => 5200 - 18_000 * t), decay(0.03));
    [A6, E6, B6, D6, E7, A5, B5].forEach((hz, i) => take.add(0.1 + i * 0.078 + (i % 2) * 0.026, 0.2, candy(hz, 0.036, 0.04, 0.05), level(0.42 - i * 0.042)));
    return take.room(0.3).finish(0.062);
  },
  // Pressed on with a thumb: a soft slap, then the edge smoothed down.
  stick: () =>
    new Take(0.26)
      .add(0, 0.12, candy(E4, 0.026, 0.4, 0.12))
      .add(0, 0.05, noise(67, (t) => 4200 - 50_000 * t), (t) => 0.9 * decay(0.012)(t))
      .add(0.07, 0.13, noise(71, () => 1900), (t) => 0.8 * breath(0.13, 0.35)(t))
      .add(0.15, 0.08, rises(E4, A4, 0.018), level(0.24))
      .room(0.2)
      .finish(0.055),
  // A sheet of ice gives way: the snap, and pieces that ring as they fall.
  ice: () => {
    const take = new Take(0.75).add(0.008, 0.06, noise(83, () => 9000), (t) => 1.6 * decay(0.012)(t)).add(0.008, 0.12, slide(740, 390, 0.014), (t) => 0.5 * decay(0.03)(t));
    [E7, A6, E7 * 1.5, B6, E7 * 1.12, A6 * 2].forEach((hz, i) => take.add(0.07 + 0.07 * i + 0.02 * ((i * 7) % 3), 0.2, candy(hz, 0.03, 0.02, 0.1), level(0.3 - i * 0.04)));
    return take.room(0.25).finish(0.07);
  },
  // One thin line runs through it, two snaps close together.
  crack: () => new Take(0.2).add(0, 0.03, noise(101, () => 9000), (t) => 1.6 * decay(0.005)(t)).add(0.038, 0.03, noise(103, () => 6000), decay(0.006)).add(0.038, 0.1, candy(E7, 0.014, 0.02), level(0.2)).room(0.15).finish(0.045),
};

export const render = (name: SoundName, variant = 0): Float32Array<ArrayBuffer> => RECIPES[name](STEP[variant] ?? 1);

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
