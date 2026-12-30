/** The real app with the screens of the crew, an evening and the day plan, so a broken folder of another team does not stop these tests. */
import { createRoot } from 'react-dom/client';
import { data, engineInfo, onSessionNeeded, startApi, useOnline, useSession } from '../../../src/view/api';
import ekipa from '../../../src/view/guest/ekipa';
import pokoj from '../../../src/view/guest/pokoj';
import plan from '../../../src/view/guest/plan';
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
  startShell({ api, features: [ekipa, pokoj, plan, wejscie, shellFeature], onSessionNeeded, onLinkFailed: linkFailed });
  Object.assign(window, { data, router, sheets, worlds });
  return <App />;
}
dress();
const root = document.getElementById('root');
if (root) createRoot(root).render(<Boot intro={false} load={load} />);
