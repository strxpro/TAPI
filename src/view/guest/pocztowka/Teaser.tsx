/** The way to the card of the day: a corner of it that sticks out of something else. Nothing at all when there is no card. */
import { useEffect } from 'react';
import { data } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { feel, Nazwa, pressOf, Rzecz } from '../../kit';
import { dayOf } from '../../map/trail';
import { router } from '../../shell/app';
import { afterCalm } from '../../shell/calm';
import { preload } from '../../shell/routes';
import { barwa } from '../../theme';
import { copy } from './copy';
import { faceOf } from './look';
import { useCard } from './useCard';
import './teaser.css';

/** Its own entrance goes first. */
const WAITS_MS = 700;

/**
 * `pocket`: as wide as its parent, the lower half under the next thing. `small`: a whole small card of today beside a
 * button, right after a tap; its place is kept from the start, so that the button does not move away from under a finger.
 */
export function Teaser({ look }: { look: 'pocket' | 'small' }) {
  const t = useT(copy);
  const f = useFormat();
  const { card, status } = useCard();
  const small = look === 'small';
  const shown = card && (!small || card.day.day === dayOf(data.serverNow())) ? card : null;
  const there = shown !== null;
  // The page grows out of this corner in the colour of the card, so it has to be here before the finger is.
  useEffect(() => { if (there) return afterCalm(() => void preload('guest.postcard').catch(() => {}), WAITS_MS); }, [there]);
  if (!shown) return small && status !== 'error' ? <span className="pz-peek" data-look={look} /> : null;
  const { day, town } = shown;
  const name = f.pick(town.name);
  return (
    <button
      type="button" className="pz-peek" data-look={look} data-press="" data-theme="light" {...barwa(faceOf(day))}
      aria-label={t('open', { town: name, date: f.date(day.day, 'weekday') })}
      onClick={(event) => { feel('klocek'); router.push('guest.postcard', {}, pressOf(event, event.currentTarget, 'postcard')); }}
    >
      <span className="pz-peek-paper">
        <span className="pz-peek-words"><small>{small ? t('after') : f.date(day.day, 'weekday')}</small><Nazwa as="b" max={small ? 21 : 29} lines={1}>{name}</Nazwa></span>
        <span className="pz-peek-things" aria-hidden="true">
          {day.stops.slice(small ? -1 : -3).map(({ venue }, i) => <Rzecz key={venue.id} picture={venue.cover} kind={venue.kind} hue={venue} size={small ? 50 : 44} turn={[-9, 7, -4][i]!} />)}
        </span>
      </span>
    </button>
  );
}
