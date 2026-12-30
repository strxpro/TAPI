/** What stands in place of a screen: while it loads, when it broke, and when it has not been built yet. */
import { useEffect, useState } from 'react';
import { defineCopy, useT } from '../i18n/core';
import type { BrokenProps } from './ErrorBoundary';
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
      <div className="stand-in-big" data-tone="block">
        <h2>{t('soonTitle')}</h2>
        <p>{t('soonText')}</p>
      </div>
      {onBack && (
        <button type="button" data-tone="active" onClick={onBack}>
          {t('back')}
        </button>
      )}
    </div>
  );
}

export function Stuck({ retry, back, restart }: BrokenProps) {
  const t = useT(copy);
  return (
    <div className="stand-in" role="alert">
      <div className="stand-in-big" data-tone="amber">
        <h2>{t('brokenTitle')}</h2>
        <p>{t('brokenText')}</p>
      </div>
      <button type="button" data-tone="active" onClick={restart ?? retry}>
        {t(restart ? 'restart' : 'retry')}
      </button>
      {back && (
        <button type="button" data-tone="block" onClick={back}>
          {t('back')}
        </button>
      )}
    </div>
  );
}

/** Empty blocks, and only when the wait is long enough to be noticed. */
export function Waiting({ rows = 4 }: { rows?: number }) {
  const t = useT(copy);
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), 160);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="stand-in" role="status" aria-label={t('loading')}>
      {late && Array.from({ length: rows }, (_, i) => <div key={i} className="stand-in-wait" data-tone="block" style={{ flexGrow: i ? 1 : 2.4, animationDelay: `${i * 90}ms` }} />)}
    </div>
  );
}
