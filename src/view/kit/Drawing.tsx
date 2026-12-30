import type { VenueKind } from '../api/contract';
import { Icon, type IconName } from './icons';

/** The little line drawing of the original empty states: a glass with a face, two sparks. It draws itself once. */
export function Doodle({ size = 132 }: { size?: number }) {
  return (
    <svg className="k-doodle" width={size} height={size * (96 / 132)} viewBox="0 0 132 96" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g className="k-doodle-body">
        <circle className="k-draw" pathLength="1" cx="56" cy="42" r="24" strokeWidth="2" />
        <path className="k-draw" pathLength="1" d="M74 60l16 16" strokeWidth="2.4" />
        <path className="k-doodle-eyes" d="M48 38v3M64 38v3" strokeWidth="2.2" />
        <path className="k-draw k-doodle-mouth" pathLength="1" d="M48 52c3-3.4 11-3.4 14 0" strokeWidth="2" />
      </g>
      <path className="k-spark" d="M100 24l1.6 4.3 4.3 1.6-4.3 1.6-1.6 4.3-1.6-4.3-4.3-1.6 4.3-1.6z" strokeWidth="1.3" />
      <path className="k-spark" d="M18 66l1.4 3.8 3.8 1.4-3.8 1.4-1.4 3.8-1.4-3.8-3.8-1.4 3.8-1.4z" strokeWidth="1.2" />
    </svg>
  );
}

/** What stands for a kind of place where there is no photograph, and on its chip. */
export const KIND_ICON: Record<VenueKind, IconName> = {
  cafe: 'cup', sweets: 'cake', restaurant: 'fork', bar: 'glass', club: 'music', culture: 'film', shop: 'shop', beauty: 'scissors', stay: 'bed', other: 'pin',
};

export const NoPhoto = ({ icon }: { icon: IconName }) => <Icon name={icon} size={28} weight={1.5} className="k-nophoto" />;
