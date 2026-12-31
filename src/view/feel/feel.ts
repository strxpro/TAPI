/**
 * feel('klocek')            one named pattern; the names are in docs/DESIGN.md
 * feel('narasta', 1.8)      a tick of a hold, 0.6 → 3.2
 * const hush = fill(0, ms)  the whole hold at once; hush() when the finger lifts
 * muteFeel(true)            silence for this visit (tests, a presentation)
 *
 * What the person switched off in settings (`feel.set` in bridge.ts) is respected by the bridge itself.
 */
import type { Pattern } from '../../bridge/pattern';
import { feel as bridge } from './bridge';
import { filling, growing, PATTERNS, PUSZCZENIE, TEETH, type FeelName } from './patterns';

export type { FeelName } from './patterns';

let muted = false;
let played = 0;
let before: { name: FeelName | null; at: number } = { name: null, at: 0 };
/** The last thing that was sent, and the last tooth that was heard. */
let [sent, heard] = [0, 0];
/** Two things that end together (three numbers, two blocks) are one moment for the hand, ms. */
const SAME_MS = 60;
/** Teeth closer than this are a rattle: they are left out, never put off. A spinning wheel purrs at thirty a second. */
const TOOTH_MS = 32;
/** The ear needs more room than the finger. */
const HEARD_MS = 75;
/** The finger that is down now has been felt going in. */
let pressed = false;

/** How many have been played: tells whether somebody has already answered this touch. */
export const feelCount = (): number => played;

export const muteFeel = (value: boolean): void => {
  muted = value;
};
/** A new finger: nothing about it has been felt yet. */
export const newTouch = (): void => {
  pressed = false;
};

declare global {
  interface Window {
    /** Names played so far, when a test has put an array here. */
    __feelLog?: string[];
  }
}

export function feel(name: FeelName, scale = 1): void {
  const now = performance.now();
  if (name === before.name && name !== 'narasta' && name !== 'dotyk' && name !== 'przeskok' && now - before.at < SAME_MS) return;
  before = { name, at: now };
  played++;
  window.__feelLog?.push(name);
  if (muted) return;
  const tooth = TEETH.includes(name);
  if (tooth && now - sent < TOOTH_MS) return;
  sent = now;
  let pattern: Pattern = name === 'narasta' ? growing(scale) : name === 'dotyk' && pressed ? PUSZCZENIE : PATTERNS[name];
  if (name === 'ugiecie') pressed = true;
  if (tooth) {
    if (now - heard < HEARD_MS) pattern = pattern.filter((step) => 'type' in step);
    else heard = now;
  }
  bridge.play(pattern);
}

/** Something fills under a held finger, from `from` to `whole` ms. */
export function fill(from: number, whole: number): () => void {
  played++;
  return muted ? () => {} : bridge.hold(filling(from, whole));
}
