/**
 * feel('klocek')            one named pattern; the names are in docs/DESIGN.md
 * feel('narasta', 1.8)      a tick of a hold, 0.6 → 3.2
 * muteFeel(true)            silence for this visit (tests, a presentation)
 *
 * What the person switched off in settings (`feel.set` in bridge.ts) is respected by the bridge itself.
 */
import { feel as bridge } from './bridge';
import { growing, PATTERNS, type FeelName } from './patterns';

export type { FeelName } from './patterns';

let muted = false;
let played = 0;
let before: { name: FeelName | null; at: number } = { name: null, at: 0 };
/** Two things that end together (three numbers, two blocks) are one moment for the hand, ms. */
const SAME_MS = 60;

/** How many have been played: tells whether somebody has already answered this touch. */
export const feelCount = (): number => played;

export const muteFeel = (value: boolean): void => {
  muted = value;
};

declare global {
  interface Window {
    /** Names played so far, when a test has put an array here. */
    __feelLog?: string[];
  }
}

export function feel(name: FeelName, scale = 1): void {
  const now = performance.now();
  if (name === before.name && name !== 'narasta' && name !== 'dotyk' && now - before.at < SAME_MS) return;
  before = { name, at: now };
  played++;
  window.__feelLog?.push(name);
  if (muted) return;
  bridge.play(name === 'narasta' ? growing(scale) : PATTERNS[name]);
}
