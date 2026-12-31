/** One row of circles: mine first, then friends and the places I follow. A friend is a face in a circle, a place is our pin with its sign. */
import { memo } from 'react';
import { useQuery, useSession } from '../../api';
import type { MomentRing, StoryRing } from '../../api/contract';
import { useT } from '../../i18n/core';
import { feel, Icon, Person, Photo, PIN, pinPath, pressOf, ZnakLokalu } from '../../kit';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { THEME_HUE } from '../rozmowa/look';
import { copy } from './copy';
import './relacje.css';

const W = 76;
const IN = 66;
const cut = (size: number) => ({ width: size, height: size * PIN, clipPath: `path('${pinPath(size)}')` });

export const Circles = memo(function Circles({ active }: { active: boolean }) {
  const t = useT(copy);
  const me = useSession()?.me;
  const all = useQuery('moments.circles', {}, { pollMs: active ? 60_000 : false }).data;
  const mine = all?.mine ?? null;
  return (
    <ul className="re-row" aria-label={t('stories')}>
      <li>
        <button type="button" className="re-ring" data-mine="" data-seen={mine ? undefined : ''} data-press="" aria-label={mine ? t('yours') : t('add')} {...barwa({ id: me?.id ?? '' })}
          onClick={(event) => { feel('rosnie'); if (mine) router.push('guest.moment', { personId: mine.person.id }, pressOf(event, event.currentTarget)); else router.push('guest.moment-new', {}, pressOf(event, event.currentTarget)); }}>
          <span className="re-face">{mine ? <Newest ring={mine} /> : <Person name={me?.name ?? ''} id={me?.id ?? ''} avatar={me?.avatar ?? null} size={IN} silent />}</span>
          <b>{t(mine ? 'yoursShort' : 'addShort')}</b>
        </button>
        <button type="button" className="re-plus" data-press="" aria-label={t('add')} onClick={(event) => { feel('rosnie'); router.push('guest.moment-new', {}, pressOf(event, event.currentTarget)); }}><Icon name="plus" size={17} weight={3.2} /></button>
      </li>
      {(all?.circles ?? []).map((one) => one.of === 'friend' ? <li key={one.ring.person.id}><Friend ring={one.ring} /></li> : <li key={one.ring.venue.id}><Place ring={one.ring} /></li>)}
    </ul>
  );
});

function Newest({ ring }: { ring: MomentRing }) {
  const one = [...ring.moments].reverse().find((moment) => moment.photo) ?? ring.moments.at(-1);
  if (one?.photo) return <Photo photo={one.photo} radius={0} />;
  return <em {...barwa(THEME_HUE[one?.theme ?? 'peach'])}>{one?.text?.split(/\s+/).slice(0, 4).join(' ')}</em>;
}
function Friend({ ring }: { ring: MomentRing }) {
  const t = useT(copy);
  const { person } = ring;
  return (
    <button type="button" className="re-ring" data-seen={ring.allSeen || undefined} data-press="" aria-label={t('storyOf', { name: person.name })} {...barwa({ id: person.id })}
      onClick={(event) => { feel('rosnie'); router.push('guest.moment', { personId: person.id }, pressOf(event, event.currentTarget.querySelector('.re-face') ?? event.currentTarget, `moment-${person.id}`)); }}>
      <span className="re-face" data-morph={`moment-${person.id}`}><Newest ring={ring} /></span>
      <i className="re-who"><Person name={person.name} id={person.id} avatar={person.avatar} size={30} silent /></i>
      <b>{person.name.split(' ')[0]}</b>
    </button>
  );
}
function Place({ ring }: { ring: StoryRing }) {
  const t = useT(copy);
  const { venue } = ring;
  const photo = [...ring.stories].reverse().find((story) => story.photo)?.photo ?? venue.cover;
  return (
    <button type="button" className="re-ring" data-place="" data-seen={ring.allSeen || undefined} data-press="" aria-label={t('storyOfPlace', { name: venue.name })} {...barwa(venue)}
      onClick={(event) => { feel('rosnie'); router.push('guest.stories', { venueId: venue.id }, pressOf(event, event.currentTarget.querySelector('.re-in') ?? event.currentTarget, `story-${venue.id}`)); }}>
      <span className="re-pin" style={cut(W)}><span className="re-in" data-morph={`story-${venue.id}`} style={cut(IN)}><Photo photo={photo} radius={0} /></span></span>
      <i className="re-who"><ZnakLokalu venue={venue} size={28} rim /></i>
      <b>{venue.name}</b>
    </button>
  );
}
