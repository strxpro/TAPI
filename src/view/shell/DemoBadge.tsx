/** "Pokaz": one small mark that the data are samples. A touch explains it and changes the sample person. */
import { useState } from 'react';
import { engineInfo, switchEngine, useSession } from '../api';
import { feel } from '../feel/feel';
import { app } from '../feel/bridge';
import { defineCopy, useLocale, useT } from '../i18n/core';
import { glossary } from '../i18n/glossary';
import { demoPeople, sheets } from './app';
import { defineFeature } from './routes';
import type { SheetProps } from './sheets';
import type { DemoPerson } from './world';

const copy = defineCopy({
  pl: {
    title: 'To jest pokaz',
    text: 'Lokale, ludzie i oferty są przykładowe. Wszystko działa naprawdę i zapisuje się tylko w tym telefonie.',
    owner: 'Właściciel', guest: 'Gość', now: 'to Ty', busy: 'Chwila', live: 'Przejdź do prawdziwej aplikacji',
    failed: 'Nie udało się. Spróbuj jeszcze raz.',
  },
  en: {
    title: 'This is a demo',
    text: 'The venues, people and offers are samples. Everything really works, and it is saved on this phone only.',
    owner: 'Owner', guest: 'Guest', now: 'you', busy: 'One moment', live: 'Go to the real app',
    failed: 'That did not work. Try again.',
  },
  it: {
    title: 'Questa è una demo',
    text: 'Locali, persone e offerte sono esempi. Tutto funziona davvero e resta salvato solo su questo telefono.',
    owner: 'Titolare', guest: 'Ospite', now: 'sei tu', busy: 'Un attimo', live: 'Passa all’app vera',
    failed: 'Non è andata. Riprova.',
  },
});

export function DemoBadge({ shown }: { shown: boolean }) {
  const word = glossary[useLocale()].state.demo;
  return (
    <button type="button" className="demo-mark" hidden={!shown} onClick={() => (feel('dotyk'), void sheets.open('demo'))}>
      <span data-tone="nav">{word}</span>
    </button>
  );
}

function Demo({ close }: SheetProps<'demo'>) {
  const t = useT(copy);
  const me = useSession()?.me;
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const people = demoPeople();

  const become = (person: DemoPerson) => {
    setBusy(person.email);
    setFailed(false);
    people?.switchTo(person).then(
      () => {
        feel('zatrzask');
        close();
      },
      () => {
        setBusy(null);
        setFailed(true);
      },
    );
  };
  return (
    <div className="demo">
      <div className="demo-big" data-tone="amber">
        <h2>{t('title')}</h2>
        <p>{t('text')}</p>
      </div>
      {failed && <p role="alert">{t('failed')}</p>}
      {people?.list().map((person) => {
        const mine = person.email === me?.email;
        return (
          <button key={person.email} type="button" data-tone={mine ? 'active' : 'block'} disabled={busy !== null || mine} onClick={() => become(person)}>
            {person.name || t(person.role)}
            <small>{busy === person.email ? t('busy') : mine ? t('now') : person.name ? t(person.role) : ''}</small>
          </button>
        );
      })}
      {engineInfo().canGoLive && (
        <button type="button" data-tone="block" onClick={() => void switchEngine('live').catch(() => app.restart())}>
          {t('live')}
        </button>
      )}
    </div>
  );
}

/** Registered next to the teams' features in main.tsx. */
export const shellFeature = defineFeature({ sheets: { demo: async () => ({ default: Demo }) } });
