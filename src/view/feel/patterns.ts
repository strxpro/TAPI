/**
 * What the hand feels, by name (docs/DESIGN.md, "Wibracje"). The numbers there are milliseconds of a motor:
 * shake, pause, shake… Phones in Expo play steps, not lengths, so the same rhythm is written with steps:
 * up to 10 ms = selection, 14–30 = medium, `bum` and `stempel` = heavy, `zgoda` and `odmowa` = notification.
 */
import type { HapticType, Pattern, SoundName } from '../../bridge/pattern';

/** The rhythm from the design, for the showcase and the tests. */
export const RHYTHM = {
  /** The hour changes and nothing else does. */
  szept: [3],
  dotyk: [8],
  ugiecie: [10],
  /** Chosen, switched on, one step deeper. */
  wybor: [12],
  /** Something grows until it is the whole screen. */
  rosnie: [6, 30, 9, 26, 14],
  /** A thing has come down on its place. */
  laduje: [10, 20, 22],
  przeskok: [4],
  klocek: [14],
  zatrzask: [8, 24, 12],
  opor: [4, 30, 4],
  rozped: [12, 18, 6],
  narasta: [5],
  pekniecie: [18, 22, 40],
  /** A sheet of ice breaks and its pieces fall: a hard snap, then lighter and lighter. */
  lod: [36, 24, 16, 34, 9, 40, 5],
  /** A thin crack runs through the ice under a step. */
  rysa: [9, 24, 5],
  bum: [45, 20, 25],
  punkty: [22],
  stempel: [55, 30, 26],
  mgla: [5, 30, 7, 26, 9, 22, 12],
  oferta: [16, 40, 10],
  zgoda: [14, 30, 26],
  odmowa: [30, 40, 12],
  cofnij: [10, 18, 6],
  swiat: [8, 14, 14, 14, 24, 14, 38],
} as const satisfies Record<string, readonly number[]>;

/** Counts down like a wheel that loses speed. The last step is the result: show the winner then. */
const WHEEL = [0, 60, 125, 200, 290, 400, 540] as const;
export const DRAW_MS = 720;

/**
 * Conversations. Written step by step, because the soft and the rigid tap have no length in the rhythm above,
 * and a chat happens in a pocket: seven moments have to differ without looking.
 */
const CHAT = {
  /** Mine has left: a click, then something slides away. */
  poszlo: [
    { t: 0, type: 'rigid', intensity: 0.7 },
    { t: 46, type: 'selection' },
    { t: 0, sound: 'sent', volume: 0.6 },
  ],
  /** Theirs has come while I am looking: a drop. */
  przyszlo: [
    { t: 0, type: 'soft' },
    { t: 110, type: 'selection' },
    { t: 0, sound: 'drop', volume: 0.6 },
  ],
  /** A reaction hops onto a message. */
  reakcja: [
    { t: 0, type: 'light' },
    { t: 70, type: 'medium' },
    { t: 0, sound: 'bubble', volume: 0.6 },
  ],
  /** A loud message shakes the screen. */
  glosno: [
    { t: 0, type: 'heavy' },
    { t: 80, type: 'heavy' },
    { t: 160, type: 'heavy' },
    { t: 290, type: 'medium' },
    { t: 0, sound: 'boom' },
  ],
  /** One bang, then paper falling where it wants. */
  konfetti: [
    { t: 0, type: 'heavy' },
    { t: 130, type: 'light' },
    { t: 185, type: 'selection' },
    { t: 270, type: 'light' },
    { t: 320, type: 'selection' },
    { t: 430, type: 'selection' },
    { t: 580, type: 'selection' },
    { t: 0, sound: 'confetti' },
  ],
  losowanie: [
    ...WHEEL.flatMap((t) => [{ t, type: 'selection' } as const, { t, sound: 'tick' } as const]),
    { t: DRAW_MS, type: 'rigid' },
    { t: DRAW_MS + 90, type: 'medium' },
    { t: DRAW_MS, sound: 'coin' },
  ],
  /** Pressed on, and the edges smoothed down. */
  naklejka: [
    { t: 0, type: 'rigid' },
    { t: 60, type: 'soft' },
    { t: 105, type: 'soft', intensity: 0.4 },
    { t: 0, sound: 'stick', volume: 0.8 },
  ],
} as const satisfies Record<string, Pattern>;

export type FeelName = keyof typeof RHYTHM | keyof typeof CHAT;

const NOTICE: Partial<Record<FeelName, HapticType>> = { zgoda: 'success', odmowa: 'warning' };
const HEAVY: readonly FeelName[] = ['bum', 'stempel'];

/** Only moments that mean something make a sound; a pressed block never does. */
const SOUND: Partial<Record<FeelName, { name: SoundName; volume?: number }>> = {
  zatrzask: { name: 'pop', volume: 0.5 },
  pekniecie: { name: 'reveal' },
  lod: { name: 'ice' },
  rysa: { name: 'crack' },
  punkty: { name: 'coin' },
  stempel: { name: 'stamp' },
  zgoda: { name: 'success' },
  odmowa: { name: 'error', volume: 0.7 },
  swiat: { name: 'swoosh' },
};

function strength(ms: number): { type: HapticType; intensity: number } {
  if (ms <= 6) return { type: 'selection', intensity: 1 };
  if (ms <= 10) return { type: 'light', intensity: 1 };
  if (ms <= 32) return { type: 'medium', intensity: Math.min(1, 0.6 + ms / 60) };
  return { type: 'heavy', intensity: 1 };
}

function build(name: keyof typeof RHYTHM): Pattern {
  const steps: Pattern[number][] = [];
  const notice = NOTICE[name];
  if (notice) steps.push({ t: 0, type: notice });
  else {
    let t = 0;
    RHYTHM[name].forEach((ms, i) => {
      if (i % 2 === 0) steps.push({ t, ...(HEAVY.includes(name) && i === 0 ? { type: 'heavy' as const, intensity: 1 } : strength(ms)) });
      t += ms;
    });
  }
  const sound = SOUND[name];
  if (sound) steps.push({ t: 0, sound: sound.name, volume: sound.volume ?? 1 });
  return steps;
}

const built = Object.fromEntries((Object.keys(RHYTHM) as (keyof typeof RHYTHM)[]).map((name) => [name, build(name)])) as Record<keyof typeof RHYTHM, Pattern>;
export const PATTERNS: Record<FeelName, Pattern> = { ...built, ...CHAT };

/** One tick of a hold. `scale` 0.6 → 3.2 while it fills: the taps get heavier. */
export function growing(scale: number): Pattern {
  if (scale < 1.1) return [{ t: 0, type: 'selection' }];
  if (scale < 1.8) return [{ t: 0, type: 'light' }];
  if (scale < 2.6) return [{ t: 0, type: 'medium' }];
  return [{ t: 0, type: 'heavy', intensity: 0.8 }];
}
