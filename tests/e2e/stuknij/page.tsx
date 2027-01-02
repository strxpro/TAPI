/** The real app with the tap, the map and the points, so a broken folder of another team does not stop these tests. */
import { createRoot } from 'react-dom/client';
import { data, engineInfo, onSessionNeeded, startApi, useOnline, useSession } from '../../../src/view/api';
import dojazd from '../../../src/view/guest/dojazd';
import ja from '../../../src/view/guest/ja';
import stuknij from '../../../src/view/guest/stuknij';
import mapa from '../../../src/view/guest/mapa';
import nagrody from '../../../src/view/guest/nagrody';
import powiadomienia from '../../../src/view/guest/powiadomienia';
import { demoPeople, router, sheets, startShell, worlds } from '../../../src/view/shell/app';
import { Boot } from '../../../src/view/shell/Boot';
import { shellFeature } from '../../../src/view/shell/DemoBadge';
import { dress, Frame, linkFailed } from '../../../src/view/shell/Frame';

function App() {
  return <Frame session={useSession()} online={useOnline()} demo={engineInfo().mode === 'demo'} queue={0} />;
}
async function load() {
  const api = await startApi({ demo: () => import('../../../src/view/api/demo').then(({ createDemo }) => createDemo()) });
  startShell({ api, features: [stuknij, mapa, dojazd, ja, nagrody, powiadomienia, shellFeature], onSessionNeeded, onLinkFailed: linkFailed });
  Object.assign(window, { data, demoPeople, router, sheets, worlds });
  return <App />;
}
dress();
const root = document.getElementById('root');
if (root) createRoot(root).render(<Boot intro={false} load={load} />);
