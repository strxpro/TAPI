/** The whole app, with the router within reach of the test: a screen of the business world opens straight from its name. */
import { createRoot } from 'react-dom/client';
import features from 'tapi:screens';
import { data, onSessionNeeded, startApi, useOnline, useSession } from '../../../src/view/api';
import { router, sheets, startShell, worlds } from '../../../src/view/shell/app';
import { Boot } from '../../../src/view/shell/Boot';
import { shellFeature } from '../../../src/view/shell/DemoBadge';
import { dress, Frame, linkFailed } from '../../../src/view/shell/Frame';

const App = () => <Frame session={useSession()} online={useOnline()} demo queue={0} />;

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
