/**
 * For „Sprawdź płynność”: what this very phone does. Frames and gaps are counted while it runs, and every change of a tab is timed from
 * the finger to the first frame after it and to the moment everything stands. Nothing is guessed: what was not seen is `null`.
 */
import { lighter } from './lzej';
import { isMoving } from './spring';

export interface Smoothness {
  /** How long it was watched, ms. */
  ms: number;
  /** Frames a second while something moved or was scrolled; `null` when nothing did. */
  fps: number | null;
  /** The longest gap between two frames, ms. */
  longest: number | null;
  /** How many frames in a hundred came late. */
  late: number | null;
  tabs: { count: number; /** From the finger to the next frame, the worst one, ms. */ answer: number; /** To standing still, the middle one and the worst one, ms. */ whole: number; worst: number } | null;
  lighter: boolean;
}

const LATE = 30;
const SCROLLS = 160;
/** A tab that has not stood after this long was interrupted. */
const GIVES_UP = 4_000;

const middle = (all: number[]): number => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)] ?? 0;
/** A movement of the phone's own, not a loop that waits. */
const plays = (): boolean => document.getAnimations().some((one) => one.playState === 'running' && Number.isFinite(one.effect?.getComputedTiming().endTime ?? Infinity));

/** Counts from now on; `read()` at any moment, `stop()` takes it all off. */
export function watchSmoothness(): { read(): Smoothness; stop(): Smoothness } {
  const begun = performance.now();
  const gaps: number[] = [];
  const tabs: { answer: number; whole: number }[] = [];
  let scrolled = -Infinity;
  let last = 0;
  let tap: { at: number; answer: number | null; frames: number } | null = null;
  let frame = 0;
  const look = (at: number): void => {
    const busy = isMoving() || tap !== null || at - scrolled < SCROLLS;
    if (last && busy) gaps.push(at - last);
    last = at;
    if (tap) {
      tap.answer ??= performance.now() - tap.at;
      tap.frames += 1;
      if (performance.now() - tap.at > GIVES_UP) tap = null;
      // A few frames for the new screen to begin.
      else if (tap.frames > 4 && !isMoving() && !plays()) {
        tabs.push({ answer: tap.answer, whole: performance.now() - tap.at });
        tap = null;
      }
    }
    frame = requestAnimationFrame(look);
  };
  const onScroll = (): void => void (scrolled = performance.now());
  const onUp = (event: PointerEvent): void => {
    if (event.target instanceof Element && event.target.closest('nav button')) tap = { at: performance.now(), answer: null, frames: 0 };
  };
  addEventListener('scroll', onScroll, { capture: true, passive: true });
  addEventListener('pointerup', onUp, { capture: true, passive: true });
  frame = requestAnimationFrame(look);
  const read = (): Smoothness => {
    const sum = gaps.reduce((all, ms) => all + ms, 0);
    const wholes = tabs.map(({ whole }) => whole);
    return {
      ms: Math.round(performance.now() - begun),
      fps: gaps.length > 10 ? Math.round((1000 * gaps.length) / sum) : null,
      longest: gaps.length ? Math.round(Math.max(...gaps)) : null,
      late: gaps.length > 10 ? Math.round((100 * gaps.filter((ms) => ms > LATE).length) / gaps.length) : null,
      tabs: tabs.length ? { count: tabs.length, answer: Math.round(Math.max(...tabs.map(({ answer }) => answer))), whole: Math.round(middle(wholes)), worst: Math.round(Math.max(...wholes)) } : null,
      lighter: lighter(),
    };
  };
  return {
    read,
    stop() {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', onScroll, true);
      removeEventListener('pointerup', onUp, true);
      return read();
    },
  };
}

/**
 * One short line to copy and send. The same in every language: it is read by the people who make TAPI, and a screen in Polish, English
 * or Italian shows the numbers in its own words. `more`: what the phone said about itself (`app.probe`), ready to print.
 */
export function smoothnessLine(seen: Smoothness, more: readonly string[] = []): string {
  const parts = [
    seen.fps === null ? null : `${seen.fps} kl/s`,
    seen.longest === null ? null : `przerwa ${seen.longest} ms`,
    seen.late === null ? null : `spóźnione ${seen.late}%`,
    seen.tabs && `zakładka ${seen.tabs.answer}/${seen.tabs.whole}/${seen.tabs.worst} ms ×${seen.tabs.count}`,
    seen.lighter ? 'lżej' : null,
    ...more,
  ];
  return `TAPI ${parts.filter(Boolean).join(' · ')}`;
}
