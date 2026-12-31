/** „Jesteś blisko …”: what the watch of the neighbourhood says while the app is open. The card opens the venue out of itself. */
import { useCallback, useState } from 'react';
import type { VenuePin } from '../api/contract';
import { useNearWatch } from '../api/useNear';
import { feel } from '../feel/feel';
import { defineCopy, useLocale, useT } from '../i18n/core';
import { glossary } from '../i18n/glossary';
import { Icon } from '../kit/icons';
import { Photo } from '../kit/Photo';
import { barwa } from '../theme';
import { router } from './app';
import { morphFrom } from './Transitions';
import './near.css';

const copy = defineCopy({
  pl: { near: 'Jesteś blisko', more: { one: 'i jeszcze {count} miejsce', few: 'i jeszcze {count} miejsca', many: 'i jeszcze {count} miejsc' }, open: 'Otwarte teraz', shut: 'Teraz zamknięte' },
  en: { near: 'You are near', more: { one: 'and {count} more place', other: 'and {count} more places' }, open: 'Open now', shut: 'Closed now' },
  it: { near: 'Sei vicino a', more: { one: 'e un altro posto', other: 'e altri {count} posti' }, open: 'Aperto ora', shut: 'Chiuso ora' },
});

export function Near({ shown }: { shown: boolean }) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const [found, setFound] = useState<VenuePin[]>([]);
  useNearWatch(useCallback((venues: VenuePin[]) => {
    feel('przyszlo');
    setFound(venues);
  }, []));
  const [venue, ...rest] = found;
  if (!venue || !shown) return null;
  const away = () => setFound([]);
  return (
    <aside className="near-card" role="status" data-morph={`venue-${venue.id}`} {...barwa(venue)}>
      <button type="button" className="near-go" onClick={(event) => {
        feel('dotyk');
        router.push('guest.venue', { venueId: venue.id }, morphFrom(event));
        away();
      }}>
        <Photo photo={venue.cover} size={56} radius={18} />
        <span><small>{t('near')}</small><b>{venue.name}</b><small>{t(venue.open ? 'open' : 'shut')}{rest.length > 0 && `, ${t('more', { count: rest.length })}`}</small></span>
      </button>
      <button type="button" className="near-x" aria-label={words.buttons.close} onClick={() => { feel('dotyk'); away(); }}><Icon name="close" size={18} weight={2.4} /></button>
    </aside>
  );
}
