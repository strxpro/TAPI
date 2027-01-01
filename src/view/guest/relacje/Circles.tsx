/** One row of circles: mine first, then my friends. What places tell lives in the city, in its own row of pins. */
import { memo } from 'react';
import { useQuery, useSession } from '../../api';
import type { MomentRing } from '../../api/contract';
import { useT } from '../../i18n/core';
import { feel, Icon, Otoczka, Person, pressOf } from '../../kit';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { momentIn } from '../miasto/told';
import { THEME_HUE } from '../rozmowa/look';
import { copy } from './copy';
import { InCircle } from './InCircle';
import './relacje.css';

const IN = 64;
/** One ball after another, ms. */
const TURN = 90;

export const Circles = memo(function Circles({ active }: { active: boolean }) {
  const t = useT(copy);
  const me = useSession()?.me;
  const all = useQuery('moments.circles', {}, { pollMs: active ? 60_000 : false }).data;
  const mine = all?.mine ?? null;
  const friends = (all?.circles ?? []).flatMap((one) => (one.of === 'friend' ? [one.ring] : []));
  return (
    <ul className="re-row" aria-label={t('stories')}>
      <li>
        <button type="button" className="re-ring" data-mine="" data-press="" aria-label={mine ? t('yours') : `${t('addShort')} ${t('add')}`} {...barwa({ id: me?.id ?? '' })}
          onClick={(event) => { feel('rosnie'); if (mine) router.push('guest.moment', { personId: mine.person.id }, pressOf(event, event.currentTarget)); else router.push('guest.moment-new', {}, pressOf(event, event.currentTarget)); }}>
          <span className="re-pic" data-round="">{mine ? <Otoczka size={IN} shape="kolo" parts={mine.moments.length} fresh={mine.moments.length} runs={`mine-${mine.moments.at(-1)?.id}`} /> : null}<span className="re-face">{mine ? <Newest ring={mine} /> : <Person name={me?.name ?? ''} id={me?.id ?? ''} avatar={me?.avatar ?? null} size={IN} silent />}</span></span>
          <b>{t(mine ? 'yoursShort' : 'addShort')}</b>
        </button>
        <button type="button" className="re-plus" data-press="" aria-label={t('add')} onClick={(event) => { feel('rosnie'); router.push('guest.moment-new', {}, pressOf(event, event.currentTarget)); }}><Icon name="plus" size={17} weight={3.2} /></button>
      </li>
      {friends.map((ring, i) => <li key={ring.person.id}><Friend ring={ring} late={i * TURN} /></li>)}
      {/* Nobody has one yet: the empty place beside mine says what it is. */}
      {all && !mine && !friends.length ? <li className="re-what" aria-hidden="true">{t('whatItIs')}</li> : null}
    </ul>
  );
});

function Newest({ ring }: { ring: MomentRing }) {
  const one = momentIn(ring);
  return <InCircle photo={one?.photo ?? null} text={one?.text ?? ''} hue={one?.theme ? THEME_HUE[one.theme] : { id: ring.person.id }} size={IN} />;
}
function Friend({ ring, late }: { ring: MomentRing; late: number }) {
  const t = useT(copy);
  const { person } = ring;
  return (
    <button type="button" className="re-ring" data-press="" aria-label={t('storyOf', { name: person.name })} {...barwa({ id: person.id })}
      onClick={(event) => { feel('rosnie'); router.push('guest.moment', { personId: person.id }, pressOf(event, event.currentTarget.querySelector('.re-face') ?? event.currentTarget, `moment-${person.id}`)); }}>
      <span className="re-pic" data-round=""><Otoczka size={IN} shape="kolo" parts={ring.moments.length} fresh={ring.moments.filter(({ seen }) => !seen).length} runs={`friend-${person.id}`} late={late} /><span className="re-face" data-morph={`moment-${person.id}`}><Newest ring={ring} /></span></span>
      <i className="re-who"><Person name={person.name} id={person.id} avatar={person.avatar} size={30} silent /></i>
      <b>{person.name.split(' ')[0]}</b>
    </button>
  );
}
