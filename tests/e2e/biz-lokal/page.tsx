/** The real app with only the screens of the venue in it, the owner's and the guest's, so that these tests do not wait for other teams. */
import { createRoot } from 'react-dom/client';
import { onSessionNeeded, startApi, useOnline, useSession } from '../../../src/view/api';
import { startShell } from '../../../src/view/shell/app';
import { Boot } from '../../../src/view/shell/Boot';
import { shellFeature } from '../../../src/view/shell/DemoBadge';
import { dress, Frame, linkFailed } from '../../../src/view/shell/Frame';
import lokal from '../../../src/view/biz/lokal';
import menu from '../../../src/view/biz/menu';
import oferty from '../../../src/view/biz/oferty';
import opinie from '../../../src/view/biz/opinie';
import guest from '../../../src/view/guest/lokal';
import relacje from '../../../src/view/biz/relacje';

const App = () => <Frame session={useSession()} online={useOnline()} demo queue={0} />;

async function load() {
  const api = await startApi({ demo: () => import('../../../src/view/api/demo').then(({ createDemo }) => createDemo()) });
  startShell({ api, features: [guest, lokal, menu, oferty, opinie, relacje, shellFeature], onSessionNeeded, onLinkFailed: linkFailed });
  return <App />;
}
const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');
dress();
createRoot(root).render(<Boot intro={false} load={load} />);
