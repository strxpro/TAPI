/** „Album”: every place of the town as a pin, the map that has been uncovered, all the stamps. */
import { useState } from 'react';
import { useQuery, useTown } from '../../api';
import type { VenuePin } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Empty, feel, Offline, Photo, PinShape, pinPath, pressOf, Problem, TextButton, Wait, ZnakLokalu } from '../../kit';
import { router, sheets } from '../../shell/app';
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
  const all = useQuery('venues.pins', { town: town.id });
  // In a town where no venue has joined yet the album holds the places from the list, like the tile of the profile.
  const joined = all.data?.filter((pin) => !pin.listed);
  const pins = joined?.length ? joined : all.data;
  const quarters = useQuery('map.stats', { town: town.id }).data?.my?.quarters;
  const [whole, setWhole] = useState(false);
  if (!pins) return all.status !== 'error' ? <Wait rows={4} /> : all.error.code === 'offline' ? <Offline onAgain={all.refetch} /> : <Problem onAgain={all.refetch} />;
  if (!pins.length) return <Empty icon="map" title={f.pick(town.name)} next={{ name: t('otherTown'), onPress: () => void sheets.open('town', {}) }}>{t('noPlaces')}</Empty>;
  const seen = pins.filter(({ visited }) => visited);
  const rest = pins.filter(({ visited }) => !visited);
  // Some of what is missing always stands beside what is there.
  const few = Math.max(PAGE - rest.length, Math.min(seen.length, PAGE - 3));
  const shown = whole ? [...seen, ...rest].slice(0, ALBUM) : [...seen.slice(0, few), ...rest].slice(0, PAGE);
  return (
    <Group title={f.pick(town.name)}>
      <p className="me-lead">{!seen.length ? t('albumNone', { count: pins.length }) : rest.length ? t('albumKnown', { seen: seen.length, count: pins.length }) : t('albumDone')}</p>
      <p className="me-lead">{t('albumWhy')}</p>
      <div className="me-album">{shown.map((pin) => <Slot key={pin.id} pin={pin} />)}</div>
      {!whole && pins.length > PAGE ? <TextButton onPress={() => setWhole(true)}>{t('albumMore')}</TextButton> : null}
      {quarters?.all ? <Row icon="map" hue={195} sub={t('quartersOf', { seen: quarters.seen, count: quarters.all })} onPress={() => router.select('guest.map')}>{t('quarters')}</Row> : null}
      {seen.length ? <Row icon="crown" hue={78} onPress={(press) => router.push('guest.visits', {}, press)}>{t('albumAll')}</Row> : null}
    </Group>
  );
}
