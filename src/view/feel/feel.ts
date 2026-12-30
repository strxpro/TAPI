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
  window.__feelLog?.push(name);
  if (muted) return;
  bridge.play(name === 'narasta' ? growing(scale) : PATTERNS[name]);
}
