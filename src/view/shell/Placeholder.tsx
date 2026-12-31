/** What stands in place of a screen: while it loads, when it broke, and when it has not been built yet. */
import { useEffect, useState } from 'react';
import { defineCopy, useT } from '../i18n/core';
import { Button } from '../kit/Button';
import { Doodle } from '../kit/Drawing';
import type { BrokenProps } from './ErrorBoundary';
import { barwa, type Barwa } from '../theme';
import './placeholder.css';

const copy = defineCopy({
  pl: {
    soonTitle: 'Jeszcze nie ma', soonText: 'Ten ekran dopiero powstaje. Niczego tu nie udajemy, wróć za jakiś czas.',
    brokenTitle: 'Zacięło się', brokenText: 'Ten ekran się zaciął. To nasz błąd, nie Twój. Reszta aplikacji działa.',
    retry: 'Spróbuj ponownie', restart: 'Uruchom od nowa', back: 'Wróć', loading: 'Wczytujemy',
  },
  en: {
    soonTitle: 'Not here yet', soonText: 'This screen is still being built. Nothing here is pretend, so come back in a while.',
    brokenTitle: 'Got stuck', brokenText: 'This screen got stuck. That one is on us. The rest of the app works.',
    retry: 'Try again', restart: 'Restart the app', back: 'Back', loading: 'Loading',
  },
  it: {
    soonTitle: 'Non c’è ancora', soonText: 'Questa schermata è in costruzione. Qui non fingiamo niente: torna tra un po’.',
    brokenTitle: 'Bloccata', brokenText: 'Questa schermata si è bloccata. È colpa nostra, non tua. Il resto dell’app funziona.',
    retry: 'Riprova', restart: 'Riavvia l’app', back: 'Indietro', loading: 'Carichiamo',
  },
});

/** Honest: this place exists in the plan, not in the app. */
export function NotReady({ name, onBack }: { name?: string; onBack?: () => void }) {
  const t = useT(copy);
  return (
    <div className="stand-in" data-route={name}>
      <div className="stand-in-big">
        <Doodle />
        <h2>{t('soonTitle')}</h2>
        <p>{t('soonText')}</p>
      </div>
      {onBack && <Button onPress={onBack}>{t('back')}</Button>}
    </div>
  );
}

export function Stuck({ retry, back, restart }: BrokenProps) {
  const t = useT(copy);
  return (
    <div className="stand-in" role="alert">
      <div className="stand-in-big">
        <Doodle />
        <h2>{t('brokenTitle')}</h2>
        <p>{t('brokenText')}</p>
      </div>
      <Button onPress={restart ?? retry}>{t(restart ? 'restart' : 'retry')}</Button>
      {back && <Button tone="block" onPress={back}>{t('back')}</Button>}
    </div>
  );
}

const Row = ({ at }: { at: number }) => <div className="peek-row" style={{ opacity: 1 - at * 0.17, animationDelay: `${at * 70}ms` }}><i /><span><b /><small /></span></div>;

/** The shape of a list, and only when the wait is long enough to be noticed. `light`: a whole screen stands in this colour, so nothing flashes white before it. */
export function Waiting({ rows = 4, light }: { rows?: number; light?: Barwa }) {
  const t = useT(copy);
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), 160);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="stand-in" role="status" aria-label={t('loading')} data-light={light !== undefined || undefined} {...(light !== undefined && barwa(light))}>
      {late && <div className="stand-in-title" />}
      {late && Array.from({ length: rows }, (_, i) => <Row key={i} at={i} />)}
    </div>
  );
}
