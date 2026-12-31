/**
 * What the hand feels and the ear hears, by name (docs/DESIGN.md, "Wibracje"), written as a score: which tap how many
 * milliseconds after the start. An iPhone in Expo has six single taps and no scale of strength, so a feeling is made of
 * which taps follow each other and how closely. Light and dense beats heavy: `selection` is a tooth of a wheel, `soft` a round
 * give, `light` a fingertip, `rigid` a crisp click, `medium` and `heavy` are kept for what really lands.
 * Taps stand at least 30 ms apart: closer than that the motor blurs them into one.
 */
import type { HapticType, Pattern, SoundName } from '../../bridge/pattern';

type Tap = readonly [t: number, type: HapticType, intensity?: number];
type Ring = readonly [sound: SoundName, volume?: number, t?: number];
/** The taps come first: the finger is told before the ear, and the phone plays in this order. */
const score = (taps: readonly Tap[], ...rings: readonly Ring[]): Pattern => [
  ...taps.map(([t, type, intensity = 1]) => ({ t, type, intensity })),
  ...rings.map(([sound, volume = 1, t = 0]) => ({ t, sound, volume })),
];

/** Counts down like a wheel that loses speed. The last step is the result: show the winner then. */
const WHEEL = [0, 60, 125, 200, 290, 400, 540] as const;
export const DRAW_MS = 720;

export const PATTERNS = {
  /* ── under the finger ── */
  /** Something passes under the finger and cannot be taken. */
  szept: score([[0, 'selection']]),
  /** The finger goes in: a round give. The other half of a press is `PUSZCZENIE`. */
  ugiecie: score([[0, 'soft']]),
  /** Pressed. */
  dotyk: score([[0, 'light']], ['tap', 0.4]),
  /** One tooth of anything that slides: a carousel, a row, a wheel, a list. */
  przeskok: score([[0, 'selection']], ['tick', 0.7]),
  /** Far enough: letting go now does something else than a moment ago. */
  prog: score([[0, 'light'], [36, 'selection']], ['pop', 0.3]),
  /** The end of a list, the edge of a map: soft on soft, it goes no further. */
  kres: score([[0, 'soft'], [60, 'soft']]),
  /** Chosen, switched on, one step deeper. */
  wybor: score([[0, 'selection'], [34, 'light']], ['pop', 0.4]),
  /** A block sits down on its place. */
  klocek: score([[0, 'soft'], [42, 'selection']], ['tap', 0.6]),
  /** It catches: a tooth, then a crisp click. */
  zatrzask: score([[0, 'selection'], [36, 'rigid']], ['pop', 0.6]),
  /** Not now: two knocks from inside. */
  opor: score([[0, 'light'], [66, 'light']], ['tap', 0.35], ['tap', 0.22, 66]),
  /** Thrown: a wheel that runs out. */
  rozped: score([[0, 'light'], [32, 'selection'], [74, 'selection'], [132, 'selection']], ['swoosh', 0.35]),
  /** Something grows until it is the whole screen. */
  rosnie: score([[0, 'selection'], [34, 'selection'], [70, 'light'], [112, 'soft']], ['swoosh', 0.5]),
  /** A thing has come down on its place and hops once more. */
  laduje: score([[0, 'soft'], [70, 'selection'], [112, 'selection']], ['tap', 0.7]),
  /** One tick of a hold, see `growing`. */
  narasta: score([[0, 'selection']]),

  /* ── something has happened ── */
  /** A coupon breaks open and its splinters fall. */
  pekniecie: score([[0, 'rigid'], [38, 'medium'], [86, 'light'], [132, 'selection'], [182, 'selection']], ['reveal']),
  /** A sheet of ice breaks; the taps fall with the pieces of the recording. */
  lod: score([[0, 'heavy'], [34, 'rigid'], [74, 'light'], [112, 'selection'], [330, 'light'], [362, 'selection'], [394, 'selection']], ['ice']),
  /** A thin crack runs through the ice under a step. */
  rysa: score([[0, 'light'], [42, 'selection'], [160, 'selection']], ['crack']),
  /** The phone has touched the stand. */
  bum: score([[0, 'heavy'], [48, 'medium'], [104, 'soft']], ['boom', 0.8]),
  punkty: score([[0, 'rigid'], [60, 'selection'], [104, 'selection'], [156, 'selection']], ['coin']),
  stempel: score([[0, 'heavy'], [58, 'soft'], [116, 'selection']], ['stamp']),
  /** The mist lifts. */
  mgla: score([[0, 'selection'], [46, 'selection'], [88, 'selection'], [128, 'light'], [172, 'soft']], ['reveal', 0.7]),
  oferta: score([[0, 'soft'], [58, 'light'], [104, 'light']], ['bubble', 0.8]),
  zgoda: score([[0, 'success']], ['success']),
  odmowa: score([[0, 'warning']], ['error', 0.7]),
  /** Taken back: the click the other way round. */
  cofnij: score([[0, 'light'], [46, 'soft']], ['drop', 0.45]),
  swiat: score([[0, 'selection'], [32, 'selection'], [64, 'light'], [98, 'light'], [138, 'medium']], ['swoosh']),

  /* ── conversations: they happen in a pocket, so seven moments have to differ without looking ── */
  /** Mine has left: a click, then something slides away. */
  poszlo: score([[0, 'rigid'], [46, 'selection']], ['sent', 0.8]),
  /** Theirs has come while I am looking: a drop. */
  przyszlo: score([[0, 'soft'], [110, 'selection']], ['drop', 0.8]),
  /** A reaction hops onto a message. */
  reakcja: score([[0, 'light'], [66, 'rigid']], ['bubble']),
  /** A loud message shakes the screen. */
  glosno: score([[0, 'heavy'], [80, 'heavy'], [160, 'heavy'], [290, 'medium']], ['boom']),
  /** One bang, then paper falling where it wants. */
  konfetti: score([[0, 'heavy'], [130, 'light'], [185, 'selection'], [270, 'light'], [320, 'selection'], [430, 'selection'], [580, 'selection']], ['confetti']),
  losowanie: score([...WHEEL.map((t) => [t, 'selection'] as const), [DRAW_MS, 'rigid'], [DRAW_MS + 90, 'medium']], ...WHEEL.map((t) => ['tick', 1, t] as const), ['coin', 1, DRAW_MS]),
  /** Pressed on, and the edges smoothed down. */
  naklejka: score([[0, 'rigid'], [60, 'soft'], [105, 'selection']], ['stick']),
} as const satisfies Record<string, Pattern>;

export type FeelName = keyof typeof PATTERNS;

/** `dotyk` for a finger that has already been felt going in: it springs back, lighter than it went. */
export const PUSZCZENIE = score([[0, 'selection']], ['tap', 0.4]);

/** What the next tap may swallow: teeth, which only say that something passes. */
export const TEETH: readonly FeelName[] = ['przeskok', 'szept', 'narasta'];

/** One tick of a hold. `scale` 0.6 → 3.2 while it fills: from a tooth to a click. */
export function growing(scale: number): Pattern {
  return score([[0, scale < 1.1 ? 'selection' : scale < 1.8 ? 'soft' : scale < 2.6 ? 'light' : 'rigid']]);
}

/** When the ticks of a hold fall: every 150 ms at first, every 34 ms at the end. */
export function* beats(from: number, whole: number): Generator<number> {
  for (let t = from + 150; t < whole; t += 150 - 116 * (t / whole)) yield t;
}
/** The whole hold in one piece, so the phone keeps the time by itself: denser and crisper, over a tone that climbs with it. */
export function filling(from: number, whole: number): Pattern {
  const taps = [...beats(from, whole)].flatMap((t) => growing(0.6 + (t / whole) * 2.6).map((step) => ({ ...step, t: Math.round(t - from) })));
  return [...taps, { t: 0, sound: 'charge', volume: 0.7 }];
}
