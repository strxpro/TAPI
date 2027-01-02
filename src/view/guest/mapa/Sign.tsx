/** A place on the map: a pin in its colour with its sign in it. The closer the map, the more of it opens; the sign steps into the corner. */
import { memo, useState } from 'react';
import type { Photo, VenueKind, VenuePin } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Icon, Okno, PinShape, ZnakLokalu } from '../../kit';
import type { PinState } from '../../map';
import { barwa, hueFor, KIND_HUE, type Barwa } from '../../theme';
import { Halo } from '../miasto/Halo';
import { copy } from './copy';
import './sign.css';

/** Everything a pin shows. Places and events look the same from here. */
export interface Spot {
  id: string;
  name: string;
  kind: VenueKind;
  hue: Barwa;
  /** Whose sign it carries. An event of the town has a calendar there. */
  venue: Pick<VenuePin, 'name' | 'kind' | 'hue' | 'logo'> | null;
  /** "4,7" */
  rating: string | null;
  cover: Photo | null;
  /** Shut for sure. */
  shut: boolean;
  /** When it is not open: what is known about it in two words. */
  state: string | null;
  visited: boolean;
  offer: boolean;
  sponsored: boolean;
  /** One word under the name: when it opens, when it starts. */
  note: string | null;
}

/** group: a number · small: the sign · photo: a window and the name · door: a big window and the way in */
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
export const WIDTH: Record<Form, number> = { group: 50, small: 46, photo: 66, chosen: 104, door: 118 };
/** The sign inside the pin, and in the corner of the open window, px. */
const LOGO = 28;

export const Sign = memo(function Sign({ spot, form, count, others, above, covered, lifted }: { spot: Spot; form: Form; count: number; others: readonly VenueKind[]; /** The chosen pin stands under this one: „Reklama” goes over the head. */ above: boolean; /** It lies under the chosen one: its label would stick out from behind. */ covered: boolean; /** I stand right under it: its name goes over its head. */ lifted?: boolean }) {
  const t = useT(copy);
  const open = form === 'photo' || form === 'door' || form === 'chosen';
  // A window that has opened once keeps its photo, so it can close and open again without a blink.
  const [seen, setSeen] = useState(open);
  if (open && !seen) setSeen(true);
  const group = form === 'group';
  const kind = group ? major(others) : null;
  const size = WIDTH[form];
  return (
    <span className="sign" data-form={form} data-closed={(spot.shut && !group) || undefined} style={{ width: size, height: Math.round(size * 1.046) }} {...barwa(kind ? KIND_HUE[kind] : spot.hue)}>
      {group ? <span className="sign-behind" {...backOf(others, kind)}><PinShape size={44} /></span> : null}
      <span className="sign-body" style={{ width: BASE, height: BASE * 1.046, transform: `translateX(-50%) scale(${(size / BASE).toFixed(4)})` }}>
        <PinShape size={BASE} rim={4} className="sign-edge" />
        <PinShape size={BASE} className="sign-field" />
        {seen && !group ? <Okno className="sign-window" size={BASE} photo={spot.cover} kind={spot.kind} hue={hueFor(spot.hue)} /> : null}
      </span>
      {!group && spot.venue ? <span className="sign-halo"><Halo venue={spot} size={size} /></span> : null}
      {group ? <b className="sign-word">{count}</b> : <span className="sign-logo">{spot.venue ? <ZnakLokalu venue={spot.venue} size={LOGO} /> : <i><Icon name="calendar" size={18} weight={2.3} /></i>}</span>}
      {spot.visited && !group ? <i className="sign-been"><Icon name="check" size={11} weight={3} /></i> : null}
      {spot.offer ? <i className="sign-offer"><Icon name="tag" size={12} weight={2.2} /></i> : null}
      {form === 'small' && spot.sponsored && !covered ? <small className="sign-ad" data-above={above || undefined}>{t('ad')}</small> : null}
      {open ? (
        <span className="sign-plate" data-over={(lifted && form === 'chosen') || undefined}>
          <b>{spot.name}</b>
          {form === 'door' ? <em>{t('enter')}<Icon name="next" size={13} weight={2.8} /></em> : null}
          {form === 'chosen' ? <small>{spot.sponsored ? t('ad') : null}</small> : <small>{[spot.sponsored ? t('ad') : null, spot.rating && form === 'photo' ? `★\u00a0${spot.rating}` : null, spot.state ?? (form === 'door' ? spot.note : null)].filter(Boolean).join(' · ')}</small>}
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
