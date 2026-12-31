/** The real app with the postcard and every screen it leads to or comes from. */
import { createRoot } from 'react-dom/client';
import { data, engineInfo, onSessionNeeded, startApi, useOnline, useSession } from '../../../src/view/api';
import dojazd from '../../../src/view/guest/dojazd';
import ja from '../../../src/view/guest/ja';
import kapsula from '../../../src/view/guest/kapsula';
import lokal from '../../../src/view/guest/lokal';
import mapa from '../../../src/view/guest/mapa';
import miasto from '../../../src/view/guest/miasto';
import nagrody from '../../../src/view/guest/nagrody';
import pocztowka from '../../../src/view/guest/pocztowka';
import relacje from '../../../src/view/guest/relacje';
import rozmowa from '../../../src/view/guest/rozmowa';
import stuknij from '../../../src/view/guest/stuknij';
import wejscie from '../../../src/view/guest/wejscie';
import { router, sheets, startShell, worlds } from '../../../src/view/shell/app';
import { Boot } from '../../../src/view/shell/Boot';
import { shellFeature } from '../../../src/view/shell/DemoBadge';
import { dress, Frame, linkFailed } from '../../../src/view/shell/Frame';

function App() {
  return <Frame session={useSession()} online={useOnline()} demo={engineInfo().mode === 'demo'} queue={0} />;
}
async function load() {
  const api = await startApi({ demo: () => import('../../../src/view/api/demo').then(({ createDemo }) => createDemo()) });
  startShell({ api, features: [ja, kapsula, lokal, mapa, dojazd, miasto, nagrody, pocztowka, relacje, rozmowa, stuknij, wejscie, shellFeature], onSessionNeeded, onLinkFailed: linkFailed });
  Object.assign(window, { data, router, sheets, worlds });
  return <App />;
}
dress();
const root = document.getElementById('root');
if (root) createRoot(root).render(<Boot intro={false} load={load} />);
