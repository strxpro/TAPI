import type { CSSProperties } from 'react';
import type { VenueCard } from '../../api/contract';
import { useFormat, useLocale } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { feel, Icon, KIND_ICON, Photo, toneFor, type Press } from '../../kit';
import { average } from './parts';
import { pressOf } from '../../kit/press';

/** A place close to this one: the small card of the first design. */
export function VenueTile({ venue, turn, onPress }: { venue: VenueCard; turn: number; onPress(press: Press): void }) {
  const f = useFormat();
  const w = glossary[useLocale()];
  const morph = `near-${venue.id}`;
  const line = [w.venueKinds[venue.kind], venue.distanceM === null ? null : f.distance(venue.distanceM)].filter(Boolean).join(' · ');
  return (
    <button
      type="button" className="v-tile k-rise" data-press="" data-morph={morph} style={{ '--turn': Math.min(turn, 8) } as CSSProperties} aria-label={`${venue.name}, ${line}`}
      onPointerDown={() => feel('ugiecie')} onClick={(event) => onPress(pressOf(event, event.currentTarget, morph))}
    >
      <span className="v-tile-photo" data-tone={toneFor(venue.id)}>{venue.cover ? <Photo photo={venue.cover} /> : <Icon name={KIND_ICON[venue.kind]} size={28} weight={1.5} />}</span>
      <span className="v-tile-main">
        <b data-share="name">{venue.name}</b>
        <span>{venue.rating ? <><Icon name="star" size={11} filled /> {average(f, venue.rating.average)} · {venue.distanceM === null ? w.venueKinds[venue.kind] : f.distance(venue.distanceM)}</> : line}</span>
      </span>
    </button>
  );
}
