/** "Pokaz": one small mark that the data are samples. A touch explains it and changes the sample person. */
import { useEffect, useState } from 'react';
import { engineInfo, switchEngine, useSession } from '../api';
import { feel } from '../feel/feel';
import { app } from '../feel/bridge';
import { defineCopy, useLocale, useT } from '../i18n/core';
import { glossary } from '../i18n/glossary';
import { demoPeople, pointOf, openDoor, sheets, useNav, worlds } from './app';
import { defineFeature, type World } from './routes';
import type { Point } from './router';
import type { SheetProps } from './sheets';
import type { DemoPerson } from './world';

const copy = defineCopy({
  pl: {
    title: 'To jest pokaz',
    text: 'Lokale, ludzie i oferty są przykładowe. Zapisują się tylko w tym telefonie. Zajrzyj, gdzie chcesz.',
    owner: 'Właściciel', guest: 'Gość', now: 'to Ty', busy: 'Chwila', live: 'Przejdź do prawdziwej aplikacji', city: 'Miasto', venue: 'Firma', panel: 'Admin', here: 'tu jesteś',
    failed: 'Nie udało się. Spróbuj jeszcze raz.',
  },
  en: {
    title: 'This is a demo',
    text: 'The venues, people and offers are samples, saved on this phone only. Look anywhere you like.',
    owner: 'Owner', guest: 'Guest', now: 'you', busy: 'One moment', live: 'Go to the real app', city: 'City', venue: 'Venue', panel: 'Admin', here: 'you are here',
    failed: 'That did not work. Try again.',
  },
  it: {
    title: 'Questa è una demo',
    text: 'Locali, persone e offerte sono esempi, salvati solo su questo telefono. Guarda dove vuoi.',
    owner: 'Titolare', guest: 'Ospite', now: 'sei tu', busy: 'Un attimo', live: 'Passa all’app vera', city: 'Città', venue: 'Locale', panel: 'Admin', here: 'sei qui',
    failed: 'Non è andata. Riprova.',
  },
});

/** The mark stands in a row of its own above the content. When the content has gone up into that row, it steps aside. */
function useRowTaken(screen: string, shown: boolean): boolean {
  const [taken, setTaken] = useState(false);
  useEffect(() => {
    const look = () => {
      const layer = [...document.querySelectorAll('.layer:not([data-away])')].at(-1);
      setTaken([...(layer?.querySelectorAll('.k-view') ?? [])].some(({ scrollTop }) => scrollTop > 6));
    };
    look();
    document.addEventListener('scroll', look, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', look, { capture: true });
  }, [screen, shown]);
  return taken;
}

export function DemoBadge({ shown, screen }: { shown: boolean; screen: string }) {
  const taken = useRowTaken(screen, shown);
  const word = glossary[useLocale()].state.demo;
  return (
    <button type="button" className="demo-mark" hidden={!shown || taken} onClick={() => (feel('dotyk'), void sheets.open('demo'))}>
      <span data-tone="nav">{word}</span>
    </button>
  );
}

const DOORS = [['guest', 'city', 'pink'], ['biz', 'venue', 'biz'], ['admin', 'panel', 'admin']] as const;

function Demo({ close }: SheetProps<'demo'>) {
  const t = useT(copy);
  const me = useSession()?.me;
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const people = demoPeople();

  const { world } = useNav().nav;
  const locale = useLocale();

  const attempt = async (what: string, work: () => Promise<void>) => {
    setBusy(what);
    setFailed(false);
    try {
      await work();
    } catch {
      setBusy(null);
      setFailed(true);
    }
  };
  const become = (person: DemoPerson) =>
    attempt(person.email, async () => {
      await people?.switchTo(person, locale);
      feel('zatrzask');
      close();
    });
  /** Straight into any world: the sample owner may open all of them, so that is who walks in. */
  const visit = (to: World, origin: Point) =>
    attempt(to, async () => {
      await openDoor(to, locale);
      close();
      if (to !== world) await worlds.enter(to, { origin });
    });
  return (
    <div className="demo">
      <div className="demo-big" data-tone="amber">
        <h2>{t('title')}</h2>
        <p>{t('text')}</p>
      </div>
      {failed && <p role="alert">{t('failed')}</p>}
      {DOORS.map(([to, word, tone]) => (
        <button key={to} type="button" className="demo-door" data-tone={tone} disabled={busy !== null} onClick={(event) => void visit(to, pointOf(event))}>
          {t(word)}
          <small>{busy === to ? t('busy') : to === world ? t('here') : ''}</small>
        </button>
      ))}
      {people?.list().map((person) => {
        const mine = person.email === me?.email;
        return (
          <button key={person.email} type="button" data-tone={mine ? 'active' : 'block'} disabled={busy !== null || mine} onClick={() => void become(person)}>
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
export const shellFeature = defineFeature({ sheets: { demo: async () => ({ default: Demo }), legal: () => import('../legal/Sheet') } });
