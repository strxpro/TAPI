/** The real app with the surprise of the day and the shop. `test.section` is the part of „Odkrywaj” on a floor of its own. */
import { createRoot } from 'react-dom/client';
import { data, engineInfo, onSessionNeeded, startApi, useOnline, useSession } from '../../../src/view/api';
import ja from '../../../src/view/guest/ja';
import lokal from '../../../src/view/guest/lokal';
import nagrody from '../../../src/view/guest/nagrody';
import rezerwacja from '../../../src/view/guest/rezerwacja';
import stuknij from '../../../src/view/guest/stuknij';
import zdrapka from '../../../src/view/guest/zdrapka';
import { demoPeople, router, sheets, startShell, worlds } from '../../../src/view/shell/app';
import { Boot } from '../../../src/view/shell/Boot';
import { shellFeature } from '../../../src/view/shell/DemoBadge';
import { dress, Frame, linkFailed } from '../../../src/view/shell/Frame';
import { defineFeature } from '../../../src/view/shell/routes';

declare module '../../../src/view/shell/routes' {
  interface RouteParams { 'guest.test-section': object }
}
const section = defineFeature({ routes: { 'guest.test-section': () => import('./Section') } });

function App() {
  return <Frame session={useSession()} online={useOnline()} demo={engineInfo().mode === 'demo'} queue={0} />;
}
async function load() {
  const api = await startApi({ demo: () => import('../../../src/view/api/demo').then(({ createDemo }) => createDemo()) });
  startShell({ api, features: [ja, lokal, nagrody, rezerwacja, stuknij, zdrapka, section, shellFeature], onSessionNeeded, onLinkFailed: linkFailed });
  Object.assign(window, { data, demoPeople, router, sheets, worlds });
  return <App />;
}
dress();
const root = document.getElementById('root');
if (root) createRoot(root).render(<Boot intro={false} load={load} />);
