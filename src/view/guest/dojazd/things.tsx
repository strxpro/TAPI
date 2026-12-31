/** What one goes with, cut out of coloured paper: a shoe, a bike, a car and a tram. And the ball of the logo that shows the way. */
import type { ReactElement } from 'react';
import type { Travel } from '../../../bridge/links';
import { barwa } from '../../theme';
import { MARK } from '../../shell/word';

/** Four papers far from each other, none of them green. */
export const TRAVEL_HUE: Record<Travel, number> = { walk: 355, bike: 232, car: 92, tram: 293 };
export const TRAVELS: readonly Travel[] = ['walk', 'bike', 'car', 'tram'];

const Wheel = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g className="dj-wheel" style={{ transformOrigin: `${x}px ${y}px` }}>
    <circle cx={x} cy={y} r={r} fill="var(--night)" /><circle cx={x} cy={y} r={r * 0.5} fill="var(--white)" />
    <path d={`M${x - r * 0.5} ${y}H${x + r * 0.5}`} stroke="var(--night)" strokeWidth="2.6" />
  </g>
);

const DRAWN: Record<Travel, () => ReactElement> = {
  walk: () => (
    <>
      <path d="M12 42C12 34 14 18 17 15C20 12 27 17 33 17C39 17 41 11 46 13C51 16 55 27 66 33C78 39 90 38 93 48C94 53 93 57 90 57H16C13 57 12 53 12 42Z" fill="var(--full)" />
      <path d="M12 44C24 49 34 40 45 48C58 56 78 50 93 49C94 54 93 57 90 57H16C13 57 12 53 12 44Z" fill="var(--glow)" />
      <path d="M10 55H93C97 55 96 65 90 65H15C9 65 8 55 10 55Z" fill="var(--white)" />
      <path d="M10 60H94C93 63 92 65 90 65H15C11 65 10 63 10 60Z" fill="var(--night)" />
      <path d="M46 20L39 27M53 27L45 34M61 33L53 40" stroke="var(--white)" strokeWidth="4.6" strokeLinecap="round" />
      <path d="M17 15C20 12 27 17 33 17L30 27C24 28 18 26 15 24Z" fill="var(--night)" />
    </>
  ),
  bike: () => (
    <>
      <g className="dj-wheel" style={{ transformOrigin: '22px 48px' }}><circle cx="22" cy="48" r="16" fill="none" stroke="var(--night)" strokeWidth="5.4" /><path d="M22 34V62M8 48H36" stroke="var(--night)" strokeWidth="1.8" /></g>
      <g className="dj-wheel" style={{ transformOrigin: '80px 48px' }}><circle cx="80" cy="48" r="16" fill="none" stroke="var(--night)" strokeWidth="5.4" /><path d="M80 34V62M66 48H94" stroke="var(--night)" strokeWidth="1.8" /></g>
      <path d="M22 48L38 22H66L49 48H22M49 48L36 17M66 22L80 48" fill="none" stroke="var(--full)" strokeWidth="7.4" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M66 24L63 9H75" fill="none" stroke="var(--night)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M27 14H45C47 18 41 20 36 20C30 20 27 18 27 14Z" fill="var(--night)" />
      <circle cx="49" cy="48" r="6.4" fill="var(--white)" stroke="var(--night)" strokeWidth="3.4" />
    </>
  ),
  car: () => (
    <>
      <path d="M8 40C8 32 14 30 22 29L32 15C34 12 37 11 41 11H63C67 11 70 12 72 15L82 29C90 30 95 33 95 41V51C95 54 93 56 90 56H13C10 56 8 54 8 51Z" fill="var(--full)" />
      <path d="M31 29L38 19C39 18 40 17 42 17H49V29ZM54 17H62C64 17 66 18 67 20L73 29H54Z" fill="var(--white)" />
      <path d="M8 43H95V51C95 54 93 56 90 56H13C10 56 8 54 8 51Z" fill="var(--glow)" />
      <rect x="86" y="35" width="9" height="7" rx="3" fill="var(--white)" /><rect x="8" y="35" width="7" height="7" rx="3" fill="var(--night)" />
      <Wheel x={27} y={56} r={10} /><Wheel x={77} y={56} r={10} />
    </>
  ),
  tram: () => (
    <>
      <path d="M52 2L42 10H62ZM30 10H74" fill="none" stroke="var(--night)" strokeWidth="3.8" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M12 20C12 14 16 11 22 11H82C88 11 92 14 92 20V52C92 56 89 58 85 58H19C15 58 12 56 12 52Z" fill="var(--full)" />
      <path d="M12 40H92V52C92 56 89 58 85 58H19C15 58 12 56 12 52Z" fill="var(--glow)" />
      <rect x="18" y="18" width="16" height="17" rx="4" fill="var(--white)" /><rect x="38" y="18" width="12" height="30" rx="4" fill="var(--white)" /><rect x="54" y="18" width="12" height="30" rx="4" fill="var(--white)" /><rect x="70" y="18" width="16" height="17" rx="4" fill="var(--white)" />
      <path d="M44 18V48M60 18V48" stroke="var(--night)" strokeWidth="2" />
      <circle cx="26" cy="59" r="5.6" fill="var(--night)" /><circle cx="78" cy="59" r="5.6" fill="var(--night)" /><path d="M6 66H98" stroke="var(--night)" strokeWidth="3.6" strokeLinecap="round" />
    </>
  ),
};

/** `size`: how wide, px. */
export function Pojazd({ travel, size }: { travel: Travel; size: number }) {
  const Drawn = DRAWN[travel];
  return <svg className="dj-thing" width={size} height={(size * 70) / 104} viewBox="0 0 104 70" aria-hidden="true" {...barwa(TRAVEL_HUE[travel])}><Drawn /></svg>;
}

/** The ball of the welcome and of the menu: the same one goes along the street. */
export function Kulka({ size }: { size: number }) {
  return (
    <svg className="dj-ball" width={size} height={size} viewBox="-100 -100 200 200" aria-hidden="true" {...barwa(92)}>
      <circle r="97" fill="var(--full)" stroke="var(--white)" strokeWidth="9" /><path d={MARK.parts.t} fill="var(--night)" transform="translate(-1 6) scale(.86)" />
    </svg>
  );
}
