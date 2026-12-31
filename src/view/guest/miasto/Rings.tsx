/** Stories of places and of friends. The shape says it before the word does: a place is our pin, a friend is a face in a circle. */
import { memo } from 'react';
import type { MomentRing, StoryRing } from '../../api/contract';
import { feel, Icon, Person, Photo, Pietro, pinPath, PIN, pressOf, ZnakLokalu } from '../../kit';
import { useFormat, useT } from '../../i18n/core';
import { router, sheets } from '../../shell/app';
import { barwa } from '../../theme';
import type { City } from './data';
import { Invite } from './Invite';
import { newestMoment, newestPhoto, useCircles, useRings } from './told';
import { isSeen, useSeen } from './seen';
import { words } from './words';

const W = 92;
const INNER = 80;
const H = W * PIN;
const cut = (size: number) => ({ clipPath: `path('${pinPath(size)}')` });

export const Rings = memo(function Rings({ city, hue }: { city: City; hue: number }) {
  const t = useT(words);
  const rings = useRings(city);
  const { mine, friends, signedIn } = useCircles(city);
  const none = !rings.length && !friends.length && !mine;
  if (none && city.listed) return <Invite city={city} hue={hue} />;
  return (
    <Pietro hue={hue} title={t('stories')} full={false} id="stories">
      {none ? <p className="od-lead">{t('storiesNone')}</p> : (
        <ul className="od-rings">
          {mine ? <li><Face ring={mine} /></li> : null}
          {friends.slice(0, 8).map((ring) => <li key={ring.person.id}><Face ring={ring} /></li>)}
          {rings.slice(0, 12).map((ring) => <li key={ring.venue.id}><Place ring={ring} /></li>)}
        </ul>
      )}
      {signedIn ? null : <Enter>{t('storiesFriends')}</Enter>}
    </Pietro>
  );
});

function Place({ ring }: { ring: StoryRing }) {
  const t = useT(words);
  const seen = isSeen(ring, useSeen());
  const { venue } = ring;
  return (
    <button type="button" className="od-ring" data-seen={seen || undefined} aria-label={t('storyOfVenue', { name: venue.name })} {...barwa(venue)}
      onClick={(event) => {
        feel('rosnie');
        router.push('guest.stories', { venueId: venue.id }, pressOf(event, event.currentTarget.querySelector('.od-ring-in') ?? event.currentTarget, `story-${venue.id}`));
      }}>
      <span className="od-ring-pic" data-place="" style={{ width: W, height: H }}>
        <i style={{ ...cut(W), width: W, height: H }} />
        <span className="od-ring-in" data-morph={`story-${venue.id}`} style={{ ...cut(INNER), width: INNER, height: INNER * PIN }}><Photo photo={newestPhoto(ring)} /></span>
        <span className="od-ring-who"><ZnakLokalu venue={venue} size={34} rim /></span>
      </span>
      <b>{venue.name}</b><small>{t('ofVenue')}</small>
    </button>
  );
}
function Face({ ring }: { ring: MomentRing }) {
  const t = useT(words);
  const f = useFormat();
  const { person, me } = ring;
  const one = newestMoment(ring);
  return (
    <button type="button" className="od-ring" data-seen={ring.allSeen || undefined} aria-label={me ? t('yoursStory') : t('storyOfFriend', { name: person.name })} {...barwa({ id: person.id })}
      onClick={(event) => {
        feel('rosnie');
        router.push('guest.moments', { personId: person.id }, pressOf(event, event.currentTarget.querySelector('.od-ring-in') ?? event.currentTarget, `moment-${person.id}`));
      }}>
      <span className="od-ring-pic" style={{ width: W, height: H }}>
        <i style={{ width: W, height: W, borderRadius: '50%' }} />
        <span className="od-ring-in" data-morph={`moment-${person.id}`} style={{ width: INNER, height: INNER, borderRadius: '50%' }}>{one?.photo ? <Photo photo={one.photo} /> : <em>{one?.text}</em>}</span>
        <span className="od-ring-who"><Person name={person.name} id={person.id} avatar={person.avatar} size={34} silent /></span>
      </span>
      <b>{me ? t('yoursStory') : person.name.split(' ')[0]}</b><small>{me ? (one ? f.relative(one.at) : '') : t('ofFriend')}</small>
    </button>
  );
}

const Enter = ({ children }: { children: string }) => (
  <button type="button" className="od-line" data-press="" onClick={() => { feel('dotyk'); sheets.open('sign-in', { reason: 'crew' }); }}><Icon name="people" size={20} />{children}<Icon name="next" size={16} weight={2.6} /></button>
);
