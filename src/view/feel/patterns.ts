/**
 * What the hand feels, by name (docs/DESIGN.md, "Wibracje"). The numbers there are milliseconds of a motor:
 * shake, pause, shake… Phones in Expo play steps, not lengths, so the same rhythm is written with steps:
 * up to 10 ms = selection, 14–30 = medium, `bum` and `stempel` = heavy, `zgoda` and `odmowa` = notification.
 */
import type { HapticType, Pattern, SoundName } from '../../bridge/pattern';

/** The rhythm from the design, for the showcase and the tests. */
export const RHYTHM = {
  dotyk: [6],
  ugiecie: [10],
  przeskok: [4],
  klocek: [14],
  zatrzask: [8, 24, 12],
  opor: [4, 30, 4],
  rozped: [12, 18, 6],
  narasta: [5],
  pekniecie: [18, 22, 40],
  bum: [45, 20, 25],
  punkty: [22],
  stempel: [30],
  mgla: [5, 30, 7, 26, 9, 22, 12],
  oferta: [16, 40, 10],
  zgoda: [14, 30, 26],
  odmowa: [30, 40, 12],
  cofnij: [10, 18, 6],
  swiat: [8, 14, 14, 14, 24, 14, 38],
} as const satisfies Record<string, readonly number[]>;

export type FeelName = keyof typeof RHYTHM;

const NOTICE: Partial<Record<FeelName, HapticType>> = { zgoda: 'success', odmowa: 'warning' };
const HEAVY: readonly FeelName[] = ['bum', 'stempel'];

/** Only moments that mean something make a sound; a pressed block never does. */
const SOUND: Partial<Record<FeelName, { name: SoundName; volume?: number }>> = {
  zatrzask: { name: 'pop', volume: 0.5 },
  pekniecie: { name: 'reveal' },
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

function build(name: FeelName): Pattern {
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

export const PATTERNS = Object.fromEntries((Object.keys(RHYTHM) as FeelName[]).map((name) => [name, build(name)])) as Record<FeelName, Pattern>;

/** One tick of a hold. `scale` 0.6 → 3.2 while it fills: the taps get heavier. */
export function growing(scale: number): Pattern {
  if (scale < 1.1) return [{ t: 0, type: 'selection' }];
  if (scale < 1.8) return [{ t: 0, type: 'light' }];
  if (scale < 2.6) return [{ t: 0, type: 'medium' }];
  return [{ t: 0, type: 'heavy', intensity: 0.8 }];
}
