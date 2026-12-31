/** For somebody who runs a place: its name, and the card that is already waiting. */
import { useEffect, useState } from 'react';
import { useProblem, useQuery } from '../../../api';
import type { VenueCard } from '../../../api/contract';
import { TEXT } from '../../../config/business';
import { useLocale, useT } from '../../../i18n/core';
import { glossary } from '../../../i18n/glossary';
import { Button, feel, Okno, TextButton } from '../../../kit';
import { barwa } from '../../../theme';
import { Live } from '../Live';
import { cleanName } from '../entry';
import { steps } from './copy';
import { Step } from './Step';

/** The place that is theirs, or only a name when it is not on the list yet. */
export interface Mine {
  name: string;
  id: string | null;
}
const SHOWN = 3;

export function VenueAsk({ value, onType, onMine, onBack }: { value: string; onType(value: string): void; onMine(mine: Mine): void; onBack(): void }) {
  const t = useT(steps);
  const w = glossary[useLocale()];
  const clean = cleanName(value);
  const [asked, setAsked] = useState(clean);
  useEffect(() => {
    const timer = setTimeout(() => setAsked(clean), 260);
    return () => clearTimeout(timer);
  }, [clean]);
  const long = asked.length >= 2;
  const found = useQuery('venues.list', { q: asked, limit: SHOWN }, { enabled: long, keepPrevious: true });
  const problem = useProblem(found.error);
  // The search looks at streets and districts too; here somebody types a name.
  const named = ({ name }: VenueCard): number => (name.toLowerCase().startsWith(asked.toLowerCase()) ? 0 : name.toLowerCase().includes(asked.toLowerCase()) ? 1 : 2);
  const rows = long && found.status === 'ready' ? [...found.data.items].sort((a, b) => named(a) - named(b)) : [];
  const none = long && asked === clean && found.status === 'ready' && !rows.length;
  const [picked, setPicked] = useState<VenueCard | null>(null);
  const mine = rows.find(({ id }) => id === picked?.id) ?? null;
  const go = () => {
    if (mine) return onMine({ name: mine.name, id: mine.id });
    if (clean.length >= 2) onMine({ name: clean, id: null });
  };
  return (
    <Step ask={t('venueAsk')} onBack={onBack} onSubmit={go}
      foot={<Button arrow disabled={clean.length < 2} onPress={go}>{mine ? t('venueMine') : t('venueAdd', { name: clean })}</Button>}>
      <Live label={t('venueLabel')} sample={t('venueSample')} value={value} onChange={(next) => { onType(next); setPicked(null); }} room="132px" most={92} maxLength={TEXT.venueName} autoComplete="organization" autoCapitalize="words" autoCorrect="off" spellCheck={false} enterKeyHint="search" />
      {rows.length ? (
        <ul className="ws-cards" aria-live="polite">{rows.map((venue) => (
          <li key={venue.id} {...barwa(venue)}>
            <button type="button" data-press="" aria-pressed={mine?.id === venue.id} onClick={() => { feel('zatrzask'); setPicked(mine?.id === venue.id ? null : venue); }}>
              <Okno photo={venue.cover} kind={venue.kind} hue={venue} size={62} tall={1.24} calmAt="none" />
              <span><b>{venue.name}</b><small>{venue.district ?? ''}</small></span>
            </button>
          </li>
        ))}</ul>
      ) : problem && long ? <p className="we-note" role="alert">{`${problem.title}. ${problem.body}`} <TextButton onPress={found.refetch}>{w.buttons.retry}</TextButton></p>
        : none ? <p className="ws-sub">{t('venueNone')}</p> : null}
    </Step>
  );
}
