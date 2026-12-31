/** The plan round the sign of the venue: thirty pieces of a trial go out one a day, a paid plan is one line that gets shorter, BASE a thin one that never ends. */
import type { PlanState } from '../../api/contract';
import { PIECES, type Left } from './left';
import './ring.css';

/** The stroke lies between the edge of the box and the sign: 100 units are the whole ring. */
const at = { x: 3.5, y: 3.5, width: 93, height: 93, rx: 30, pathLength: PIECES } as const;
/** `gone` pieces are left out at the beginning, clockwise from the top left corner. */
const dashes = (on: number, gone: number) => `0 ${gone} ${Array.from({ length: on }, () => '.6 .4').join(' ')} 0 ${PIECES}`;

export function Ring({ size, by, left }: { size: number; by: PlanState['by'] | undefined; left: Left | null }) {
  const trial = by === 'trial' && left;
  return (
    <svg className="pl-ring" data-by={by} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <rect {...at} className="pl-ring-off" strokeDasharray={trial ? dashes(PIECES, 0) : undefined} />
      {left ? <rect {...at} className="pl-ring-on" strokeDasharray={trial ? dashes(left.pieces, PIECES - left.pieces) : `0 ${PIECES * (1 - left.share)} ${PIECES * left.share} ${PIECES}`} /> : null}
    </svg>
  );
}
