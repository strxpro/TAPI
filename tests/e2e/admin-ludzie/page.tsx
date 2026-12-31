/** The real app with the admin's features alone, so a broken folder of another team does not stop these tests. */
import { createRoot } from 'react-dom/client';
import kolejka from '../../../src/view/admin/kolejka';
import dziennik from '../../../src/view/admin/dziennik';
import lokale from '../../../src/view/admin/lokale';
import ludzie from '../../../src/view/admin/ludzie';
import biznes from '../../../src/view/admin/biznes';
import tresci from '../../../src/view/admin/tresci';
import wyslij from '../../../src/view/admin/wyslij';
import prosby from '../../../src/view/admin/prosby';
import faktury from '../../../src/view/admin/faktury';
import { data, engineInfo, onSessionNeeded, startApi, useOnline, useSession } from '../../../src/view/api';
import { router, sheets, startShell, worlds } from '../../../src/view/shell/app';
import { Boot } from '../../../src/view/shell/Boot';
import { shellFeature } from '../../../src/view/shell/DemoBadge';
import { dress, Frame, linkFailed } from '../../../src/view/shell/Frame';

function App() {
  return <Frame session={useSession()} online={useOnline()} demo={engineInfo().mode === 'demo'} queue={0} />;
}
async function load() {
  const api = await startApi({ demo: () => import('../../../src/view/api/demo').then(({ createDemo }) => createDemo()) });
  startShell({ api, features: [kolejka, lokale, wyslij, dziennik, ludzie, tresci, biznes, prosby, faktury, shellFeature], onSessionNeeded, onLinkFailed: linkFailed });
  Object.assign(window, { router, sheets, worlds, data });
  return <App />;
}
const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');
dress();
createRoot(root).render(<Boot intro={false} load={load} />);
