/** Gaps between frames while a finger scrolls: does this phone keep up? */

/** A frame this long has made the eye wait: two at 60 a second. */
const LATE = 30;
/** One frame in so many may be late. */
const SHARE = 0.22;
/** A phone saving its battery draws exactly every second frame: lighter for this visit, but that is not how it always is. */
const HALF = [29, 38] as const;

/** What the gaps say: it keeps up, it does not, or the phone saves its battery. */
export function judge(gaps: readonly number[]): 'keeps' | 'late' | 'saves' {
  const all = gaps.length || 1;
  const half = gaps.filter((ms) => ms >= HALF[0] && ms <= HALF[1]).length / all;
  const worse = gaps.filter((ms) => ms > HALF[1]).length / all;
  if (half > 0.8 && worse < 0.08) return 'saves';
  return gaps.filter((ms) => ms > LATE).length / all > SHARE ? 'late' : 'keeps';
}
