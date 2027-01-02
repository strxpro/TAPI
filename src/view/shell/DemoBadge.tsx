/** "Pokaz": one small mark that the data are samples. A touch explains it and changes the sample person. */
import { useEffect, useState } from 'react';
import { engineInfo, switchEngine, useSession } from '../api';
import { feel } from '../feel/feel';
import { app } from '../feel/bridge';
import { defineCopy, useLocale, useT } from '../i18n/core';
import { glossary } from '../i18n/glossary';
import { Button, Icon, SheetHead } from '../kit';
import { look } from '../theme';
import { demoPeople, pointOf, openDoor, sheets, useNav, worlds } from './app';
import { measure } from './measure';
import { defineFeature, type World } from './routes';
import type { Point } from './router';
import type { SheetProps } from './sheets';
import type { DemoPerson } from './world';

const copy = defineCopy({
  pl: {
    title: 'To jest pokaz',
    text: 'Lokale, ludzie i oferty są przykładowe. Zapisują się tylko w tym telefonie. Zajrzyj, gdzie chcesz.',
    owner: 'Konto przykładowe: punkty, znajomi, firma', guest: 'Zaczyna od zera', now: 'to Ty', busy: 'Chwila', live: 'Przejdź do prawdziwej aplikacji', city: 'Miasto', cityText: 'Tak widzi TAPI gość', venue: 'Firma', venueText: 'Pulpit właściciela lokalu', panel: 'Admin', panelText: 'Zgłoszenia, lokale i treści', here: 'Tu jesteś', people: 'Kim jesteś',
    smooth: 'Sprawdź płynność', smoothText: 'TAPI samo przejdzie po zakładkach i zmierzy Twój telefon', failed: 'Nie udało się. Spróbuj jeszcze raz.',
  },
  en: {
    title: 'This is a demo',
    text: 'The venues, people and offers are samples, saved on this phone only. Look anywhere you like.',
    owner: 'Sample account: points, friends, a venue', guest: 'Starts from nothing', now: 'you', busy: 'One moment', live: 'Go to the real app', city: 'City', cityText: 'What a guest sees', venue: 'Business', venueText: 'The desk of a venue owner', panel: 'Admin', panelText: 'Requests, venues and content', here: 'You are here', people: 'Who you are',
    smooth: 'Check how smooth it is', smoothText: 'TAPI goes through the tabs by itself and measures your phone', failed: 'That did not work. Try again.',
  },
  it: {
    title: 'Questa è una demo',
    text: 'Locali, persone e offerte sono esempi, salvati solo su questo telefono. Guarda dove vuoi.',
    owner: 'Account di esempio: punti, amici, un locale', guest: 'Parte da zero', now: 'sei tu', busy: 'Un attimo', live: 'Passa all’app vera', city: 'Città', cityText: 'Quello che vede l’ospite', venue: 'Azienda', venueText: 'Il pannello del titolare', panel: 'Admin', panelText: 'Richieste, locali e contenuti', here: 'Sei qui', people: 'Chi sei',
    smooth: 'Controlla la fluidità', smoothText: 'TAPI passa da solo tra le schede e misura il tuo telefono', failed: 'Non è andata. Riprova.',
  },
});

/** The mark stands in a row of its own above the content. When the content has gone up into that row, it steps aside. */
function useRowTaken(screen: string, shown: boolean): boolean {
  const [taken, setTaken] = useState(false);
  useEffect(() => {
    let now = false;
    let first = 0;
    const look = () => {
      const layer = [...document.querySelectorAll('.layer:not([data-away])')].at(-1);
      setTaken((now = [...(layer?.querySelectorAll('.k-view') ?? [])].some(({ scrollTop }) => scrollTop > 6)));
    };
    // Not inside the change of the screen: asking for a place there would lay the whole of it out once more.
    first = requestAnimationFrame(() => (first = requestAnimationFrame(look)));
    const scrolled = ({ target }: Event) => void (target instanceof Element && target.matches('.k-view') && target.scrollTop > 6 !== now && look());
    document.addEventListener('scroll', scrolled, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(first);
      document.removeEventListener('scroll', scrolled, { capture: true });
    };
  }, [screen, shown]);
  return taken;
}

/** `night`: the screen under it is dark whatever the theme (the scanner), so the mark takes the dark colours too. */
export function DemoBadge({ shown, screen, world, night }: { shown: boolean; screen: string; world: World; night: boolean }) {
  const taken = useRowTaken(screen, shown);
  const word = glossary[useLocale()].state.demo;
  return (
    <button type="button" className="demo-mark" data-world={world} data-theme={night ? 'dark' : undefined} hidden={!shown || taken} onClick={() => (feel('dotyk'), void sheets.open('demo'))}>
      <span>{word}</span>
    </button>
  );
}

const DOORS = [['guest', 'city', 'cityText', 'pin'], ['biz', 'venue', 'venueText', 'shop'], ['admin', 'panel', 'panelText', 'eye']] as const;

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
      <SheetHead title={t('title')} sub={t('text')} />
      {failed && <p role="alert">{t('failed')}</p>}
      {DOORS.map(([to, word, text, icon]) => (
        <button key={to} type="button" className="demo-door" disabled={busy !== null} onClick={(event) => void visit(to, pointOf(event))}>
          <i data-world={to} data-theme={look()}><Icon name={icon} size={21} /></i>
          <span>{t(word)}<small>{busy === to ? t('busy') : to === world ? t('here') : t(text)}</small></span>
          <Icon name="next" size={15} weight={2.2} />
        </button>
      ))}
      <h3>{t('people')}</h3>
      <div className="demo-people">
        {people?.list().map((person) => {
          const mine = person.email === me?.email;
          const name = person.name || t(person.role);
          return (
            <button key={person.email} type="button" className="demo-person" data-mine={mine || undefined} disabled={busy !== null || mine} onClick={() => void become(person)}>
              <i aria-hidden="true">{name.charAt(0)}</i>
              <span>{name}<small>{busy === person.email ? t('busy') : mine ? t('now') : person.name ? t(person.role) : ''}</small></span>
              {mine && <Icon name="check" size={16} weight={2.4} />}
            </button>
          );
        })}
      </div>
      <button type="button" className="demo-door" disabled={busy !== null} onClick={() => { close(); void measure(); }}>
        <i><Icon name="chart" size={21} /></i>
        <span>{t('smooth')}<small>{t('smoothText')}</small></span>
        <Icon name="next" size={15} weight={2.2} />
      </button>
      {engineInfo().canGoLive && <Button tone="block" onPress={() => void switchEngine('live').catch(() => app.restart())}>{t('live')}</Button>}
    </div>
  );
}

/** Registered next to the teams' features in main.tsx. */
export const shellFeature = defineFeature({ sheets: { demo: async () => ({ default: Demo }), me: () => import('./Panel'), legal: () => import('../legal/Sheet'), smooth: () => import('./Smooth') }, cards: { news: () => import('./Notifications') } });
