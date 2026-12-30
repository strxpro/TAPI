/** The whole app, all three worlds, with a door for the tests: the shell on `globalThis.__shell`. */
import { createRoot } from 'react-dom/client';
import features from 'tapi:screens';
import { data, onSessionNeeded, startApi, useOnline, useQuery, useSession } from '../../../src/view/api';
import { router, sheets, startShell, useNav, worlds } from '../../../src/view/shell/app';
import { Boot } from '../../../src/view/shell/Boot';
import { shellFeature } from '../../../src/view/shell/DemoBadge';
import { dress, Frame, linkFailed } from '../../../src/view/shell/Frame';

function App() {
  const session = useSession();
  const admin = useNav().nav.world === 'admin' && Boolean(session?.me?.isAdmin);
  const queue = useQuery('admin.queue.list', {}, { enabled: admin }).data;
  return <Frame session={session} online={useOnline()} demo queue={queue ? Object.values(queue.counts).reduce((sum, count) => sum + count, 0) : 0} />;
}

async function load() {
  const api = await startApi({ demo: () => import('../../../src/view/api/demo').then(({ createDemo }) => createDemo()) });
  startShell({ api, features: [...features, shellFeature], onSessionNeeded, onLinkFailed: linkFailed });
  Object.assign(globalThis, { __shell: { router, sheets, worlds, data } });
  return <App />;
}
const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');
dress();
createRoot(root).render(<Boot intro={false} load={load} />);
