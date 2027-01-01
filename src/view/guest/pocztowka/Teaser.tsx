/** The way to the card of today: a whole small card beside a button, right after a tap. The profile shows the day in its own way (`ja/Teraz.tsx`). */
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

/** Its place is kept from the start, so that the button beside it does not move away from under a finger. */
export function Teaser(_: { look?: 'small' }) {
  const t = useT(copy);
  const f = useFormat();
  const { card, status } = useCard();
  const shown = card?.day.day === dayOf(data.serverNow()) ? card : null;
  const there = shown !== null;
  // The page grows out of this corner in the colour of the card, so it has to be here before the finger is.
  useEffect(() => { if (there) return afterCalm(() => void preload('guest.postcard').catch(() => {}), WAITS_MS); }, [there]);
  if (!shown) return status === 'error' ? null : <span className="pz-peek" />;
  const { day, town } = shown;
  const name = f.pick(town.name);
  return (
    <button
      type="button" className="pz-peek" data-press="" data-theme="light" {...barwa(faceOf(day))}
      aria-label={t('open', { town: name, date: f.date(day.day, 'weekday') })}
      onClick={(event) => { feel('klocek'); router.push('guest.postcard', {}, pressOf(event, event.currentTarget, 'postcard')); }}
    >
      <span className="pz-peek-paper">
        <span className="pz-peek-words"><small>{t('after')}</small><Nazwa as="b" max={21} lines={1}>{name}</Nazwa></span>
        <span className="pz-peek-things" aria-hidden="true">
          {day.stops.slice(-1).map(({ venue }) => <Rzecz key={venue.id} picture={venue.cover} kind={venue.kind} hue={venue} size={50} turn={-9} />)}
        </span>
      </span>
    </button>
  );
}
