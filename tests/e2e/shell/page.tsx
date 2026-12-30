/** The smallest frame around the shell, without any looks: what every real frame has to do, and nothing more. */
import { createElement, StrictMode, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import type { Api, Session } from '../../../src/view/api/contract';
import { ErrorBoundary } from '../../../src/view/shell/ErrorBoundary';
import { gate, router, sheets, startShell, useNav, useScroll, useSessionInShell, worlds } from '../../../src/view/shell/app';
import { defineFeature, screenOf, sheetOf, TABS, type ScreenProps } from '../../../src/view/shell/routes';
import type { Entry, SheetEntry } from '../../../src/view/shell/router';
import type { SheetProps } from '../../../src/view/shell/sheets';
import { app } from '../../../src/view/feel/bridge';
import { useLocale } from '../../../src/view/i18n/core';

function City({ entryKey }: ScreenProps<'guest.city'>) {
  const box = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState(0);
  // Like a real list: the content arrives after the screen.
  useEffect(() => void setTimeout(() => setRows(60), 60), []);
  useScroll(entryKey, box);
  return (
    <div id="list" ref={box} style={{ height: 500, overflowY: 'auto' }}>
      <div>
        {Array.from({ length: rows }, (_, i) => (
          <button key={i} style={{ display: 'block', height: 60 }} onClick={() => router.push('guest.venue', { venueId: `v${i}` })}>
            Lokal {i}
          </button>
        ))}
      </div>
    </div>
  );
}
function Venue({ params }: ScreenProps<'guest.venue'>) {
  return <h1>{JSON.stringify(params)}</h1>;
}
let broken = true;
function Broken() {
  if (broken) throw new Error('zepsuty ekran');
  return <h1>Naprawiony</h1>;
}
function SignIn({ params, close }: SheetProps<'sign-in'>) {
  return (
    <div>
      <h2>Konto: {params.reason}</h2>
      <button onClick={() => close(true)}>Gotowe</button>
    </div>
  );
}

const session = (signedIn: boolean): Session =>
  ({
    me: signedIn ? { id: 'ola', name: 'Ola', email: 'ola@example.com', termsAccepted: true, blocked: null, isAdmin: false } : null,
    hasVenues: signedIn,
    flags: { biz_signup: true },
  }) as unknown as Session;

function Layer({ entry }: { entry: Entry | SheetEntry }) {
  const isSheet = 'sheet' in entry;
  const Screen = (isSheet ? sheetOf(entry.sheet as 'search') : screenOf(entry.name)) as ComponentType<Record<string, unknown>> | null;
  const name = isSheet ? entry.sheet : entry.name;
  return (
    <section data-screen={name}>
      <ErrorBoundary resetKey={entry.key} onBack={() => router.back()} onRestart={() => app.restart()}>
        <Suspense fallback="…">
          {Screen ? createElement(Screen, { params: entry.params, entryKey: entry.key, active: true, close: (result?: unknown) => sheets.close(entry.key, result) }) : name}
        </Suspense>
      </ErrorBoundary>
    </section>
  );
}

function Frame() {
  const { nav, transition } = useNav();
  const [now, setNow] = useState<Session | undefined>(undefined);
  useSessionInShell(now);
  Object.assign(window, { setSession: (signedIn: boolean) => setNow(session(signedIn)) });
  useEffect(() => app.ready(), []);
  useEffect(() => {
    if (transition?.phase === 'run') router.settle(transition.id);
  }, [transition]);
  const top = nav.stacks[nav.tabs[nav.world]].at(-1);
  return (
    <main lang={useLocale()}>
      {top && <Layer key={top.key} entry={top} />}
      {nav.sheets.map((sheet) => <Layer key={sheet.key} entry={sheet} />)}
      <nav>
        {TABS[nav.world].map((tab) => (
          <button key={tab} aria-pressed={tab === nav.tabs[nav.world]} onClick={() => router.select(tab)}>{tab}</button>
        ))}
      </nav>
    </main>
  );
}

const features = [
  defineFeature({
    routes: {
      'guest.city': async () => ({ default: City }),
      'guest.venue': async () => ({ default: Venue }),
      'guest.help': async () => ({ default: Broken }),
    },
    sheets: { 'sign-in': async () => ({ default: SignIn }) },
  }),
];
const failed: string[] = [];
Object.assign(window, { router, sheets, gate, worlds, failed, repair: () => (broken = false) });
const root = document.getElementById('root');
if (root) {
  startShell({ api: { mode: 'live' } as Api, features, onLinkFailed: (why) => failed.push(why) });
  createRoot(root).render(<StrictMode><Frame /></StrictMode>);
}
