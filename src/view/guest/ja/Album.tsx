/** „Album”: every place of the town as a pin, the map that has been uncovered, all the stamps. */
import { useState } from 'react';
import { useQuery, useTown } from '../../api';
import type { VenuePin } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { feel, Photo, PinShape, pinPath, pressOf, TextButton, Wait, ZnakLokalu } from '../../kit';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { Group, Row } from '../ustawienia/parts';
import { copy } from './copy';

/** The first rows of the album. */
const PAGE = 16;
/** A town with hundreds of places is looked through on the map. */
const ALBUM = 60;

const SLOT = 64;
const SHAPE = { clipPath: `path('${pinPath(SLOT)}')` };

function Slot({ pin }: { pin: VenuePin }) {
  const t = useT(copy);
  return (
    <button type="button" className="me-slot" data-press="" data-seen={pin.visited || undefined} data-morph={`venue-${pin.id}`} {...barwa(pin)} aria-label={t(pin.visited ? 'albumSeen' : 'albumNew', { name: pin.name })}
      onClick={(event) => { feel('dotyk'); router.push('guest.venue', { venueId: pin.id }, pressOf(event, event.currentTarget, `venue-${pin.id}`)); }}>
      <span className="me-slot-pin">
        {pin.visited ? <span style={SHAPE}><Photo photo={pin.cover ?? null} /></span> : <PinShape size={SLOT} />}
        <ZnakLokalu venue={pin} size={pin.visited ? 30 : 32} rim={pin.visited} />
      </span>
      <small>{pin.name}</small>
    </button>
  );
}

/** Every place of the town as a pin: discovered ones are full, the rest is a dashed line that waits. */
export default function Album() {
  const t = useT(copy);
  const f = useFormat();
  const { town } = useTown();
  const pins = useQuery('venues.pins', { town: town.id }).data?.filter((pin) => !pin.listed);
  const quarters = useQuery('map.stats', { town: town.id }).data?.my?.quarters;
  const [whole, setWhole] = useState(false);
  if (!pins) return <Wait rows={4} />;
  if (!pins.length) return null;
  const seen = pins.filter(({ visited }) => visited);
  const rest = pins.filter(({ visited }) => !visited);
  // Some of what is missing always stands beside what is there.
  const few = Math.max(PAGE - rest.length, Math.min(seen.length, PAGE - 3));
  const shown = whole ? [...seen, ...rest].slice(0, ALBUM) : [...seen.slice(0, few), ...rest].slice(0, PAGE);
  return (
    <Group title={f.pick(town.name)} aside={<b className="me-of">{t('albumOf', { seen: seen.length, all: pins.length })}</b>}>
      <p className="me-lead">{rest.length ? t('albumLeft', { count: rest.length }) : t('albumDone')}</p>
      <div className="me-album">{shown.map((pin) => <Slot key={pin.id} pin={pin} />)}</div>
      {!whole && pins.length > PAGE ? <TextButton onPress={() => setWhole(true)}>{t('albumMore')}</TextButton> : null}
      {quarters?.all ? <Row icon="map" hue={195} sub={t('quartersOf', { seen: quarters.seen, count: quarters.all })} onPress={() => router.select('guest.map')}>{t('quarters')}</Row> : null}
      {seen.length ? <Row icon="crown" hue={78} onPress={(press) => router.push('guest.visits', {}, press)}>{t('albumAll')}</Row> : null}
    </Group>
  );
}
