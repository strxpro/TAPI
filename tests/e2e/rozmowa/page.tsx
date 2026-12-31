/** The real app with the conversations and the evening, so a broken folder of another team does not stop these tests. */
import { createRoot } from 'react-dom/client';
import { data, engineInfo, onSessionNeeded, startApi, useOnline, useSession } from '../../../src/view/api';
import dojazd from '../../../src/view/guest/dojazd';
import lokal from '../../../src/view/guest/lokal';
import mapa from '../../../src/view/guest/mapa';
import miasto from '../../../src/view/guest/miasto';
import plan from '../../../src/view/guest/plan';
import pokoj from '../../../src/view/guest/pokoj';
import rozmowa from '../../../src/view/guest/rozmowa';
import wejscie from '../../../src/view/guest/wejscie';
import { router, sheets, startShell, worlds } from '../../../src/view/shell/app';
import { Boot } from '../../../src/view/shell/Boot';
import { defineFeature } from '../../../src/view/shell/routes';
import { shellFeature } from '../../../src/view/shell/DemoBadge';
import { dress, Frame, linkFailed } from '../../../src/view/shell/Frame';

/** The tab of friends belongs to another team: here it is only a place to come back to. */
const friends = defineFeature({ routes: { 'guest.crew': () => Promise.resolve({ default: () => <h1>Znajomi</h1> }) } });

function App() {
  return <Frame session={useSession()} online={useOnline()} demo={engineInfo().mode === 'demo'} queue={0} />;
}
async function load() {
  const api = await startApi({ demo: () => import('../../../src/view/api/demo').then(({ createDemo }) => createDemo()) });
  startShell({ api, features: [friends, rozmowa, pokoj, lokal, miasto, mapa, dojazd, plan, wejscie, shellFeature], onSessionNeeded, onLinkFailed: linkFailed });
  Object.assign(window, { data, router, sheets, worlds });
  return <App />;
}
dress();
const root = document.getElementById('root');
if (root) createRoot(root).render(<Boot intro={false} load={load} />);
