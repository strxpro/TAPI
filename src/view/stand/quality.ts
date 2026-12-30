/**
 * Watches the frame times and lowers the resolution until the picture is smooth.
 * Plain numbers, so it can be tested on its own.
 */

const STEPS = [1, 0.8, 0.64, 0.5] as const;
/** 50 frames per second. */
const SLOW_MS = 20;
const SAMPLE = 24;

export class Governor {
  /** Share of the full resolution to draw at. */
  scale: number = STEPS[0];
  /** Even the smallest picture is too slow: stop moving by itself. */
  exhausted = false;

  private level = 0;
  private times: number[] = [];
  /** Median at the moment the first step down was taken. */
  private first = 0;
  private locked = false;

  /** `ms` between two frames of a running animation. `true` = `scale` has changed. */
  push(ms: number): boolean {
    // A longer gap is a pause (hidden tab, a busy page), not a slow frame.
    if (this.locked || ms > 400) return false;
    this.times.push(ms);
    if (this.times.length < SAMPLE) return false;
    const middle = [...this.times].sort((a, b) => a - b)[SAMPLE / 2] ?? 0;
    this.times = [];

    if (middle <= SLOW_MS) return false;
    if (this.level === 0) this.first = middle;
    else if (this.level === 2 && middle > this.first * 0.93 && middle < 40) {
      // 2.4 times fewer pixels and no gain: the clock itself is slow (battery saver runs at 30 fps).
      this.locked = true;
      return this.set(0);
    }
    if (this.level === STEPS.length - 1) {
      this.exhausted = middle > 50;
      this.locked = true;
      return false;
    }
    return this.set(this.level + 1);
  }

  /** Forget half-collected samples after a pause. */
  rest() {
    this.times = [];
  }

  private set(level: number): boolean {
    this.level = level;
    this.scale = STEPS[level] ?? 1;
    return true;
  }
}
