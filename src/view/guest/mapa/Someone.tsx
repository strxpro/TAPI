/** A friend who has said „Jestem tu”: their face, where they are and since when, and the way there. Nobody is ever measured or followed. */
import type { Id, LatLng, Person as Someone1, VenueRef } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon, Nazwa, Person, pressOf, zoom } from '../../kit';
import { sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { openFriend } from '../ekipa/go';
import { copy } from './copy';

export interface Here extends LatLng {
  person: Someone1;
  venue: VenueRef;
  since: string;
}
export const hereId = (id: Id): string => `osoba-${id}`;

export function Someone({ here: { person, venue, lat, lng, since }, small, width, distance }: { here: Here; small: boolean; width: number; distance: number | null }) {
  const t = useT(copy);
  const f = useFormat();
  const name = person.name.split(' ')[0]!;
  const face = small ? 62 : 96;
  return (
    <div className="tuz some" data-small={small || undefined} {...barwa(venue)}>
      <button type="button" className="tuz-in" data-press="" aria-label={t('person', { name: person.name, venue: venue.name })} onPointerDown={() => feel('ugiecie')} onClick={(event) => (feel('rosnie'), openFriend(person.id, pressOf(event, event.currentTarget)))}>
        <span className="tuz-say">
          <span className="tuz-who"><small>{t('someoneAt')}</small></span>
          <span><Nazwa as="span" max={small ? 25 : 31} lines={2} width={width - face - 46} height={(small ? 44 : 58) * zoom()}>{person.name}</Nazwa></span>
          <small className="tuz-note"><b>{venue.name}</b><span>{t('since', { time: f.time(since) })}</span></small>
        </span>
        <span className="some-face"><Person id={person.id} name={person.name} avatar={person.avatar} size={face} silent /></span>
      </button>
      <div className="tuz-do">
        <button type="button" className="tuz-go" data-press="" onClick={() => (feel('rosnie'), sheets.open('way', { lat, lng, name: venue.name, distanceM: distance, person: { id: person.id, name } }))}><Icon name="route" size={19} weight={2.3} />{t('goToPerson', { name })}</button>
      </div>
    </div>
  );
}
