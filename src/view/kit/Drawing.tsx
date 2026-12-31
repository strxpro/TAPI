import type { VenueKind } from '../api/contract';
import { Icon, type IconName } from './icons';
import { PIN, pinPath } from './okno/shape';

/** The empty state: a pin that is only an outline, because nobody stands in it yet. */
export function Doodle({ size = 84, icon }: { size?: number; icon?: IconName }) {
  return (
    <svg className="k-doodle" width={size} height={size * PIN} viewBox={`0 0 ${size} ${size * PIN}`} aria-hidden="true">
      <path d={pinPath(size)} />
      {icon ? <g transform={`translate(${size * 0.32} ${size * 0.33})`}><Icon name={icon} size={size * 0.36} weight={2} /></g> : null}
    </svg>
  );
}

/** What stands for a kind of place where there is no photograph, and on its chip. */
export const KIND_ICON: Record<VenueKind, IconName> = {
  cafe: 'cup', sweets: 'cake', restaurant: 'fork', bar: 'glass', club: 'music', culture: 'film', shop: 'shop', beauty: 'scissors', stay: 'bed', other: 'pin',
};

export const NoPhoto = ({ icon }: { icon: IconName }) => <Icon name={icon} size={28} weight={1.5} className="k-nophoto" />;
