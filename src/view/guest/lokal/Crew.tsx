/** Who comes along: my own friends as faces that jump under the finger. Who is touched goes straight into the question with an hour. */
import { useState } from 'react';
import { useQuery, useSession } from '../../api';
import type { Id } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Button, feel, Icon, Person, PinShape } from '../../kit';
import { barwa } from '../../theme';
import { sheets } from '../../shell/app';
import { Floor, lightsOn, papersFor } from './Floor';
import type { Shown } from './Head';
import { first } from './InviteCrew';
import { plakatCopy } from './plakat-copy';

const MOST = 7;
/** Sizes of the faces and how far each hangs below the line, px: nobody stands in a grid. */
const HANGS = [[78, 0], [62, 26], [86, 6], [66, 34], [74, 2], [60, 24], [70, 8]] as const;

export function Crew({ venue }: { venue: Shown }) {
  const p = useT(plakatCopy);
  const signedIn = Boolean(useSession()?.me);
  const friends = useQuery('friends.list', {}, { enabled: signedIn });
  const [who, setWho] = useState<readonly Id[]>([]);
  const people = (friends.data ?? []).slice(0, MOST);
  if (venue.preview || (signedIn && friends.status === 'loading')) return null;
  const paper = papersFor(venue).side;
  const chosen = people.filter((one) => who.includes(one.id));
  const open = () => sheets.open('venue-invite', { venueId: venue.id, ...(who.length && { who }) });
  return (
    <Floor part="crew" edge="wave" paint="full" hue={paper}>
      <h2>{p(people.length ? 'whom' : 'whomNobody')}</h2>
      {people.length ? (
        <div className="l-gang">
          {people.map((one, i) => {
            const [size, low] = HANGS[i % HANGS.length]!;
            const on = who.includes(one.id);
            return (
              <button key={one.id} type="button" data-press="" aria-pressed={on} style={{ marginTop: low }} onClick={() => {
                feel(on ? 'cofnij' : 'wybor');
                setWho(on ? who.filter((id) => id !== one.id) : [...who, one.id]);
              }}>
                <span key={String(on)}><Person name={one.name} id={one.id} avatar={one.avatar} size={size} silent />{on ? <i><Icon name="check" size={16} weight={3} /></i> : null}</span>
                <b>{first(one.name)}</b>
              </button>
            );
          })}
        </div>
      ) : (
        <button type="button" className="l-gang l-gang-none" data-press="" aria-label={p('askAny')} onClick={() => { feel('dotyk'); open(); }}>
          {lightsOn(paper).map((hue, i) => <span key={hue} {...barwa(hue)}><PinShape size={[82, 104, 74][i]!} /><Icon name={i === 1 ? 'people' : 'plus'} size={i === 1 ? 34 : 24} weight={2.4} /></span>)}
        </button>
      )}
      <p className="l-about">{p(people.length ? 'whomPick' : 'whomText')}</p>
      <Button icon="people" onPress={open}>{chosen.length === 0 ? p('askAny') : chosen.length <= 2 ? p('ask', { names: chosen.map(({ name }) => first(name)).join(', ') }) : p('askMany', { count: chosen.length })}</Button>
    </Floor>
  );
}
