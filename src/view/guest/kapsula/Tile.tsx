/** One capsule on a shelf: how it stands (open, shut, ready), its name and what it waits for. */
import type { CapsuleCard } from '../../api/contract';
import { useT } from '../../i18n/core';
import { feel, Icon, Person, pressOf } from '../../kit';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { dye } from '../ekipa/go';
import { THEME_HUE } from '../rozmowa/look';
import { copy } from './copy';
import { useSaid } from './say';
import { Shell } from './Shell';
import './kapsula.css';

const APART = { filling: 0.42, sealed: 0, ready: 0.1, opened: 0.62 } as const;

export function CapsuleTile({ capsule: one, ground }: { capsule: CapsuleCard; ground: number }) {
  const t = useT(copy);
  const { line, days, who } = useSaid()(one);
  return (
    <button type="button" className="ka-tile" data-state={one.state} data-press="" data-morph={`capsule-${one.id}`} aria-label={`${one.name}. ${line}. ${who}`} {...barwa(dye(THEME_HUE[one.theme], ground))}
      onClick={(event) => { feel('rosnie'); router.push('guest.capsule', { capsuleId: one.id }, pressOf(event, event.currentTarget, `capsule-${one.id}`)); }}>
      <Shell size={74} part={APART[one.state]} />
      <span className="ka-tile-main">
        <b>{one.name}</b>
        <small>{line}</small>
        <span className="ka-tile-who">{one.people.slice(0, 5).map(({ person, added }) => <span key={person.id} data-added={added || undefined}><Person name={person.name} id={person.id} avatar={person.avatar} size={26} silent /></span>)}{one.people.length < 3 ? <i>{who}</i> : null}</span>
      </span>
      {one.state === 'sealed' && days !== null ? <span className="ka-days"><b>{days}</b><small>{t('daysWord', { count: days })}</small></span> : one.state === 'ready' ? <span className="ka-go"><Icon name="sparks" size={24} weight={2.3} /></span> : <Icon name="next" size={20} weight={2.6} />}
    </button>
  );
}
