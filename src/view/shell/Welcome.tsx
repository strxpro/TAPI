/**
 * The first evening with the app: the door of the original design (sign in, or skip and look around) and then
 * three words about the bottom bar. Shown once per phone, never when a link brought the person to a place.
 */
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import type { Session } from '../api/contract';
import { boot, onBack, storage } from '../feel/bridge';
import { feel } from '../feel/feel';
import { defineCopy, useT } from '../i18n/core';
import { Icon } from '../kit/icons';
import { gate, pointOf, router, worlds } from './app';
import { Logo } from './Logo';
import { menu } from './menu';
import { TABS } from './routes';
import './welcome.css';

const copy = defineCopy({
  pl: {
    name: 'Witaj w TAPI', tagline: 'Odkrywaj miasto i wydarzenia', email: 'Zaloguj przez e-mail', or: 'lub', skip: 'Pomiń i przeglądaj', bizQ: 'Prowadzisz lokal?', biz: 'Zaloguj jako firma',
    next: 'Dalej', start: 'Zaczynam', leave: 'Pomiń', step: 'Krok {at} z {of}',
    cityTitle: 'Odkrywaj', cityText: 'Lokale, wydarzenia i oferty, które dzieją się dziś obok Ciebie.',
    tapTitle: 'Skanuj', tapText: 'W lokalu zbliż telefon do stojaka albo zeskanuj kod. Każda wizyta to punkty.',
    meTitle: 'Profil', meText: 'Punkty, nagrody, zapisane miejsca i ustawienia, wszystko w jednym.',
  },
  en: {
    name: 'Welcome to TAPI', tagline: 'Discover the city and its events', email: 'Continue with e-mail', or: 'or', skip: 'Skip and browse', bizQ: 'Own a venue?', biz: 'Sign in as a business',
    next: 'Next', start: 'Let’s go', leave: 'Skip', step: 'Step {at} of {of}',
    cityTitle: 'Discover', cityText: 'Places, events and offers happening near you today.',
    tapTitle: 'Scan', tapText: 'At a venue, hold your phone to the stand or scan its code. Every visit brings points.',
    meTitle: 'Profile', meText: 'Points, rewards, saved places and settings, all in one.',
  },
  it: {
    name: 'Benvenuto in TAPI', tagline: 'Scopri la città e i suoi eventi', email: 'Continua con e-mail', or: 'oppure', skip: 'Salta ed esplora', bizQ: 'Hai un locale?', biz: 'Accedi come azienda',
    next: 'Avanti', start: 'Si parte', leave: 'Salta', step: 'Passo {at} di {of}',
    cityTitle: 'Scopri', cityText: 'Locali, eventi e offerte di oggi vicino a te.',
    tapTitle: 'Scansiona', tapText: 'Nel locale avvicina il telefono all’espositore o scansiona il codice. Ogni visita vale punti.',
    meTitle: 'Profilo', meText: 'Punti, premi, locali salvati e impostazioni, tutto insieme.',
  },
});

const KEY = 'shell.welcome';
/** Asked once, before the first picture. */
export const welcomeWaits = (firstStart: boolean): boolean => firstStart && !boot.opened && storage.get(KEY) === null;

const STEPS = [
  { tab: 'guest.city', title: 'cityTitle', text: 'cityText' },
  { tab: 'guest.tap', title: 'tapTitle', text: 'tapText' },
  { tab: 'guest.me', title: 'meTitle', text: 'meText' },
] as const;

export function Welcome({ session, onEnd }: { session: Session | undefined; onEnd: () => void }) {
  const t = useT(copy);
  const [part, setPart] = useState<'door' | 'leaving' | 'tour'>('door');
  const box = useRef<HTMLDivElement>(null);
  const signedIn = Boolean(session?.me);

  const seen = useCallback((then: 'tour' | 'end') => {
    void storage.set(KEY, '1').catch(() => {});
    setPart('leaving');
    setTimeout(() => (then === 'tour' ? setPart('tour') : onEnd()), 320);
  }, [onEnd]);
  // Somebody who was signed in before this door existed has nothing to do at it.
  const asked = useRef(false);
  useEffect(() => {
    if (signedIn && part === 'door' && !asked.current) seen('end');
  }, [signedIn, part, seen]);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);

  if (part === 'tour') return <Tour onEnd={onEnd} />;
  const signIn = () => {
    feel('dotyk');
    asked.current = true;
    void gate.ask('account').then((done) => {
      if (done) seen('tour');
      else asked.current = false;
    });
  };
  const business = (event: MouseEvent) => {
    feel('dotyk');
    asked.current = true;
    void worlds.enter('biz', { origin: pointOf(event) }).then((how) => {
      if (how === 'entered') seen('end');
      else asked.current = false;
    });
  };
  return (
    <div ref={box} className="hello" role="dialog" aria-label={t('name')} tabIndex={-1} data-leaving={part === 'leaving' || undefined}>
      <div className="hello-top">
        <Logo width={182} draw />
        <p className="logo-motto">tap · take · go</p>
        <h1>{t('tagline')}</h1>
      </div>
      <div className="hello-ways">
        <button type="button" className="hello-way" onClick={signIn}>
          <Icon name="mail" size={19} weight={1.7} /><span>{t('email')}</span><Icon name="next" size={15} weight={2} />
        </button>
        <p className="hello-or"><span>{t('or')}</span></p>
        <button type="button" className="hello-skip" onClick={() => { feel('dotyk'); seen('tour'); }}>{t('skip')}</button>
        <p className="hello-biz">{t('bizQ')} <button type="button" onClick={business}>{t('biz')}</button></p>
      </div>
    </div>
  );
}

/** The ball of the menu goes from one tab to another and opens its door. A tap anywhere goes on, "Pomiń" ends it. */
function Tour({ onEnd }: { onEnd: () => void }) {
  const t = useT(copy);
  const [at, setAt] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const next = useRef<HTMLButtonElement>(null);
  const step = STEPS[at] ?? STEPS[0];
  const last = at === STEPS.length - 1;
  const end = useCallback(() => {
    setLeaving(true);
    setTimeout(onEnd, 220);
  }, [onEnd]);
  const go = () => {
    feel(last ? 'dotyk' : 'przeskok');
    if (last) end();
    else setAt(at + 1);
  };
  useEffect(() => onBack(end), [end]);
  const tab = TABS.guest.indexOf(step.tab);
  useEffect(() => menu.to(tab), [tab]);
  useEffect(() => () => menu.to((TABS.guest as readonly string[]).indexOf(router.tab)), []);
  useEffect(() => next.current?.focus({ preventScroll: true }), []);
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label={t(step.title)} data-leaving={leaving || undefined} onKeyDown={(event) => event.key === 'Escape' && end()}>
      <div className="tour-light" onClick={go} aria-hidden="true" />
      <div className="tour-card">
        <div className="tour-dots" role="img" aria-label={t('step', { at: at + 1, of: STEPS.length })}>
          {STEPS.map(({ tab }, i) => <i key={tab} data-on={i <= at || undefined} />)}
        </div>
        <div key={at} className="tour-words" aria-live="polite">
          <h2>{t(step.title)}</h2>
          <p>{t(step.text)}</p>
        </div>
        <div className="tour-ways">
          <button type="button" onClick={() => { feel('dotyk'); end(); }}>{t('leave')}</button>
          <button ref={next} type="button" className="tour-next" onClick={go}>{t(last ? 'start' : 'next')}<Icon name="arrow" size={14} weight={2.6} /></button>
        </div>
      </div>
    </div>
  );
}
