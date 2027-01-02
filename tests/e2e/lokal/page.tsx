/** The real app with the screens of a venue, coupons and bookings, so a broken folder of another team does not stop these tests. */
import { createRoot } from 'react-dom/client';
import { data, engineInfo, onSessionNeeded, startApi, useOnline, useSession } from '../../../src/view/api';
import dojazd from '../../../src/view/guest/dojazd';
import ja from '../../../src/view/guest/ja';
import lokal from '../../../src/view/guest/lokal';
import mapa from '../../../src/view/guest/mapa';
import relacje from '../../../src/view/guest/relacje';
import rezerwacja from '../../../src/view/guest/rezerwacja';
import { router, sheets, startShell, worlds } from '../../../src/view/shell/app';
import { Boot } from '../../../src/view/shell/Boot';
import { shellFeature } from '../../../src/view/shell/DemoBadge';
import { dress, Frame, linkFailed } from '../../../src/view/shell/Frame';

function App() {
  return <Frame session={useSession()} online={useOnline()} demo={engineInfo().mode === 'demo'} queue={0} />;
}
async function load() {
  const api = await startApi({ demo: () => import('../../../src/view/api/demo').then(({ createDemo }) => createDemo()) });
  startShell({ api, features: [lokal, rezerwacja, mapa, dojazd, ja, relacje, shellFeature], onSessionNeeded, onLinkFailed: linkFailed });
  Object.assign(window, { data, router, sheets, worlds });
  return <App />;
}
dress();
const root = document.getElementById('root');
if (root) createRoot(root).render(<Boot intro={false} load={load} />);
