/** A place on the map: a small window in the colour of its kind. The closer the map, the more of it opens. */
import { memo, useState, type ReactNode } from 'react';
import type { Person as Someone, Photo, VenueKind } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Icon, Okno, Person, PinShape, type IconName } from '../../kit';
import type { PinState } from '../../map';
import { barwa, hueFor, KIND_HUE, type Barwa } from '../../theme';
import { copy } from './copy';
import './sign.css';

/** Everything a pin shows. Places and events look the same from here. */
export interface Spot {
  id: string;
  name: string;
  kind: VenueKind;
  hue: Barwa;
  icon: IconName;
  /** "4,7" */
  rating: string | null;
  cover: Photo | null;
  open: boolean;
  visited: boolean;
  offer: boolean;
  sponsored: boolean;
  /** One word under the name: when it opens, when it starts. */
  note: string | null;
  /** Friends who say they are here. */
  friends: readonly Someone[];
}

/** group: a number · small: the rating · photo: a window and the name · door: a big window and the way in */
export type Form = 'group' | 'small' | 'photo' | 'door' | 'chosen';
/** Room a form takes around itself, px: a window with its name must not lie on the neighbour's. */
const NEEDS = { photo: 104, door: 158 } as const;
const FROM = { photo: 15.4, door: 17.5 } as const;

export function formOf({ count, selected, zoom, room }: PinState): Form {
  if (count > 1) return 'group';
  // Its name, its button and everything else are on the card.
  if (selected) return 'chosen';
  if (zoom >= FROM.door && room >= NEEDS.door) return 'door';
  return zoom >= FROM.photo && room >= NEEDS.photo ? 'photo' : 'small';
}

/** The window is laid out once, in this width, and only ever scaled. */
const BASE = 96;
export const WIDTH: Record<Form, number> = { group: 48, small: 46, photo: 64, chosen: 84, door: 114 };

export const Sign = memo(function Sign({ spot, form, count, others }: { spot: Spot; form: Form; count: number; others: readonly VenueKind[] }) {
  const t = useT(copy);
  const open = form === 'photo' || form === 'door' || form === 'chosen';
  // A window that has opened once keeps its photo, so it can close and open again without a blink.
  const [seen, setSeen] = useState(open);
  if (open && !seen) setSeen(true);
  const group = form === 'group';
  const inside: ReactNode = group ? count : (spot.rating ?? <Icon name={spot.icon} size={19} weight={2.1} />);
  const kind = group ? major(others) : null;
  const size = WIDTH[form];
  return (
    <span className="sign" data-form={form} data-closed={(!spot.open && !group) || undefined} style={{ width: size, height: Math.round(size * 1.046) }} {...barwa(kind ? KIND_HUE[kind] : spot.hue)}>
      {group ? <span className="sign-behind" {...backOf(others, kind)}><PinShape size={44} /></span> : null}
      <span className="sign-body" style={{ width: BASE, height: BASE * 1.046, transform: `translateX(-50%) scale(${(size / BASE).toFixed(4)})` }}>
        <PinShape size={BASE} className="sign-edge" />
        <PinShape size={BASE} className="sign-field" />
        {seen && !group ? <Okno className="sign-window" size={BASE} photo={spot.cover} kind={spot.kind} hue={hueFor(spot.hue)} /> : null}
      </span>
      <b className="sign-word">{inside}</b>
      {spot.visited && !group ? <i className="sign-been"><Icon name="check" size={11} weight={3} /></i> : null}
      {spot.offer ? <i className="sign-offer"><Icon name="tag" size={12} weight={2.2} /></i> : null}
      {spot.friends.length && !group ? <span className="sign-friends">{spot.friends.slice(0, 2).map((one) => <Person key={one.id} id={one.id} name={one.name} avatar={one.avatar} size={26} silent />)}</span> : null}
      {open ? (
        <span className="sign-plate">
          <b>{spot.name}</b>
          {form === 'door' ? <em>{t('enter')}<Icon name="next" size={13} weight={2.8} /></em> : null}
          {form === 'chosen' ? null : <small>{[spot.sponsored ? t('ad') : null, spot.rating && form === 'photo' ? `★ ${spot.rating}` : null, spot.open ? null : t('closed'), form === 'door' && spot.open ? spot.note : null].filter(Boolean).join(' · ')}</small>}
        </span>
      ) : null}
    </span>
  );
});

/** The kind most of them are of; `null` when no kind has half. */
function major(kinds: readonly VenueKind[]): VenueKind | null {
  const many = new Map<VenueKind, number>();
  for (const kind of kinds) many.set(kind, (many.get(kind) ?? 0) + 1);
  const [first] = [...many].sort((a, b) => b[1] - a[1]);
  return first ? first[0] : null;
}
/** What peeks out from behind a group: another kind that is in it, or the same one. */
const backOf = (kinds: readonly VenueKind[], front: VenueKind | null) => barwa(KIND_HUE[kinds.find((kind) => kind !== front) ?? front ?? 'other']);
