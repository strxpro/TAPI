/**
 * Touch and sound written as a score: what happens `t` milliseconds after the start.
 *
 *   [{ t: 0, type: 'rigid' }, { t: 0, sound: 'stamp' }, { t: 90, type: 'soft', intensity: 0.5 }]
 *
 * The same player runs on the phone and in the browser; only `fire` differs.
 */
export type HapticType =
  | 'selection'
  | 'light'
  | 'medium'
  | 'heavy'
  | 'soft'
  | 'rigid'
  | 'success'
  | 'warning'
  | 'error';

export type SoundName =
  | 'tick'
  | 'tap'
  | 'pop'
  | 'swoosh'
  | 'stamp'
  | 'coin'
  | 'success'
  | 'error'
  | 'reveal'
  | 'charge'
  | 'sent'
  | 'drop'
  | 'bubble'
  | 'boom'
  | 'confetti'
  | 'stick'
  | 'ice'
  | 'crack';

export interface HapticStep {
  t: number;
  type: HapticType;
  /**
   * 0–1, default 1. The phone's API offers steps, not a scale: a lower number picks a weaker kind
   * of tap ("heavy" at 0.4 feels like "light"). 0 is silence. Ignored by success, warning, error.
   */
  intensity?: number;
}
export interface SoundStep {
  t: number;
  sound: SoundName;
  /** 0–1, default 1. The sounds themselves are already quiet. */
  volume?: number;
}
export type Step = HapticStep | SoundStep;
export type Pattern = readonly Step[];

export const HAPTICS: readonly HapticType[] = ['selection', 'light', 'medium', 'heavy', 'soft', 'rigid', 'success', 'warning', 'error'];
export const SOUNDS: readonly SoundName[] = [
  'tick', 'tap', 'pop', 'swoosh', 'stamp', 'coin', 'success', 'error', 'reveal', 'charge',
  'sent', 'drop', 'bubble', 'boom', 'confetti', 'stick', 'ice', 'crack',
];

export const MAX_STEPS = 256;
export const MAX_MS = 15_000;
/** The motor needs this long to stop: two taps closer than that feel like one blurred one. */
export const MIN_GAP = 20;
/** Phone timers wake once per frame. Firing up to half a frame early halves the average error. */
const EARLY = 8;
/** A sound this late no longer belongs to what the finger did. */
const STALE_SOUND = 120;

const isHaptic = (step: Step): step is HapticStep => 'type' in step;

const NOTICE: readonly HapticType[] = ['success', 'warning', 'error'];
const WEIGHT: Record<HapticType, number> = { selection: 0.6, light: 1, soft: 1.2, medium: 2, rigid: 2.2, heavy: 3, success: 4, warning: 4, error: 4 };
const weight = (step: HapticStep) =>
  NOTICE.includes(step.type) ? WEIGHT[step.type] : WEIGHT[step.type] * (step.intensity ?? 1);

const unit = (value: unknown) =>
  value === undefined ? 1 : typeof value === 'number' && value >= 0 ? Math.min(1, value) : null;

/** Sorts, checks and thins out a pattern. `null` = it did not come from our code. */
export function readPattern(value: unknown): Step[] | null {
  if (!Array.isArray(value) || value.length > MAX_STEPS) return null;
  const steps: Step[] = [];
  for (const raw of value as unknown[]) {
    if (typeof raw !== 'object' || raw === null) return null;
    const { t, type, intensity, sound, volume } = raw as Record<string, unknown>;
    if (typeof t !== 'number' || !(t >= 0 && t <= MAX_MS)) return null;
    if (HAPTICS.includes(type as HapticType)) {
      const strength = unit(intensity);
      if (strength === null) return null;
      if (strength > 0) steps.push({ t, type: type as HapticType, intensity: strength });
    } else if (SOUNDS.includes(sound as SoundName)) {
      const loudness = unit(volume);
      if (loudness === null) return null;
      if (loudness > 0) steps.push({ t, sound: sound as SoundName, volume: loudness });
    } else {
      return null;
    }
  }
  steps.sort((a, b) => a.t - b.t);
  return merge(steps);
}

/** Of haptics closer than MIN_GAP only the strongest stays. */
function merge(steps: Step[]): Step[] {
  const kept: Step[] = [];
  let last: { index: number; step: HapticStep } | null = null;
  for (const step of steps) {
    if (!isHaptic(step)) {
      kept.push(step);
    } else if (last && step.t - last.step.t < MIN_GAP) {
      if (weight(step) > weight(last.step)) {
        const stronger: HapticStep = { ...step, t: last.step.t };
        kept[last.index] = stronger;
        last = { index: last.index, step: stronger };
      }
    } else {
      last = { index: kept.length, step };
      kept.push(step);
    }
  }
  return kept;
}

/** One light tap belongs to where the finger is now: this late it says something untrue. What has happened is always told. */
const STALE_TAP = 90;
export const isTooLate = (steps: readonly Step[], late: number): boolean =>
  late > STALE_TAP && steps.every((step) => step.t <= EARLY && (!isHaptic(step) || weight(step) <= WEIGHT.soft));

export interface PlayerParts {
  now(): number;
  /** Calls back after `ms`; returns a way to call it off. */
  wait(ms: number, then: () => void): () => void;
  haptic(step: HapticStep): void;
  sound(step: SoundStep): void;
  /** `id` was stopped: silence what still rings. Only for a pattern stopped before its end. */
  cut?(sounds: SoundName[]): void;
}

interface Running {
  steps: Step[];
  next: number;
  startedAt: number;
  cancel: () => void;
}

const UNNAMED = '';

/**
 * Plays patterns on time.
 *  - The first step fires before `play` returns.
 *  - Times count from the start, so a late step does not push the later ones.
 *  - After a hang the missed taps are not fired in a burst: only the strongest of them.
 *  - Without an id a new longer pattern replaces the previous one; a single tap does not,
 *    so typing or scrolling never cuts a celebration short.
 */
export class PatternPlayer {
  private readonly running = new Map<string, Running>();

  constructor(private readonly parts: PlayerParts) {}

  play(steps: readonly Step[], id: string = UNNAMED): void {
    const first = steps[0];
    if (!first) return;
    const single = steps.every((step) => step.t <= EARLY);
    if (single && id === UNNAMED) {
      for (const step of steps) this.fire(step);
      return;
    }
    this.stop(id);
    const run: Running = { steps: [...steps], next: 0, startedAt: this.parts.now(), cancel: () => {} };
    this.running.set(id, run);
    this.advance(id, run);
  }

  /** Without an id: everything. */
  stop(id?: string): void {
    for (const [key, run] of id === undefined ? [...this.running] : [[id, this.running.get(id)] as const]) {
      if (!run) continue;
      run.cancel();
      this.running.delete(key);
      const started = run.steps.slice(0, run.next).filter((step) => !isHaptic(step));
      if (started.length) this.parts.cut?.(started.map((step) => (step as SoundStep).sound));
    }
  }

  get busy(): boolean {
    return this.running.size > 0;
  }

  private fire(step: Step): void {
    if (isHaptic(step)) this.parts.haptic(step);
    else this.parts.sound(step);
  }

  private advance(id: string, run: Running): void {
    const elapsed = this.parts.now() - run.startedAt;
    let strongest: HapticStep | null = null;
    for (; run.next < run.steps.length; run.next++) {
      const step = run.steps[run.next];
      if (!step || step.t > elapsed + EARLY) break;
      if (!isHaptic(step)) {
        if (elapsed - step.t < STALE_SOUND) this.parts.sound(step);
      } else if (!strongest || weight(step) >= weight(strongest)) {
        strongest = step;
      }
    }
    if (strongest) this.parts.haptic(strongest);

    const upcoming = run.steps[run.next];
    if (!upcoming) {
      this.running.delete(id);
      return;
    }
    run.cancel = this.parts.wait(Math.max(0, upcoming.t - elapsed - EARLY), () => this.advance(id, run));
  }
}

/* ─────────────────────────────────────────── what a step means on each phone ── */

export type IosTap =
  | { call: 'selection' }
  | { call: 'impact'; style: 'light' | 'medium' | 'heavy' | 'soft' | 'rigid' }
  | { call: 'notification'; type: 'success' | 'warning' | 'error' };

export function iosTap({ type, intensity = 1 }: HapticStep): IosTap {
  switch (type) {
    case 'success':
    case 'warning':
    case 'error':
      return { call: 'notification', type };
    case 'selection':
      return { call: 'selection' };
    case 'soft':
      return intensity >= 0.5 ? { call: 'impact', style: 'soft' } : { call: 'selection' };
    case 'rigid':
      if (intensity >= 0.6) return { call: 'impact', style: 'rigid' };
      return intensity >= 0.3 ? { call: 'impact', style: 'light' } : { call: 'selection' };
    default: {
      const level = Math.round((type === 'heavy' ? 3 : type === 'medium' ? 2 : 1) * intensity);
      return level === 0 ? { call: 'selection' } : { call: 'impact', style: (['light', 'medium', 'heavy'] as const)[level - 1] ?? 'light' };
    }
  }
}

/** The four strengths every Android has had from the start, weakest first. */
export type AndroidTap = 'clock-tick' | 'context-click' | 'virtual-key' | 'long-press' | 'reject';
const ANDROID: readonly AndroidTap[] = ['clock-tick', 'context-click', 'virtual-key', 'long-press'];

export function androidTap({ type, intensity = 1 }: HapticStep, sdk: number): AndroidTap {
  switch (type) {
    case 'success':
    case 'warning':
      return 'long-press';
    case 'error':
      return sdk >= 30 ? 'reject' : 'long-press';
    case 'selection':
      return 'clock-tick';
    case 'soft':
      return intensity >= 0.5 ? 'context-click' : 'clock-tick';
    case 'rigid':
      return intensity >= 0.6 ? 'virtual-key' : intensity >= 0.3 ? 'context-click' : 'clock-tick';
    default:
      return ANDROID[Math.round((type === 'heavy' ? 3 : type === 'medium' ? 2 : 1) * intensity)] ?? 'clock-tick';
  }
}

/**
 * iPhone plays success, warning and error as short rhythms. Android has one tap for each, so the
 * rhythm is written out.
 */
export function forAndroid(steps: readonly Step[], sdk: number): Step[] {
  const out: Step[] = [];
  for (const step of steps) {
    if (!isHaptic(step)) out.push(step);
    else if (step.type === 'success') out.push({ t: step.t, type: 'medium', intensity: 1 }, { t: step.t + 110, type: 'heavy', intensity: 1 });
    else if (step.type === 'warning') out.push({ t: step.t, type: 'heavy', intensity: 1 }, { t: step.t + 140, type: 'medium', intensity: 1 });
    else if (step.type === 'error' && sdk < 30) {
      for (const at of [0, 90, 180]) out.push({ t: step.t + at, type: 'heavy', intensity: 1 });
    } else out.push(step);
  }
  return merge(out.sort((a, b) => a.t - b.t));
}
