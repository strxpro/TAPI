/** The real app with only the daily screens of a venue in it, so that these tests do not wait for other teams. */
import { createRoot } from 'react-dom/client';
import { data, onSessionNeeded, startApi, useOnline, useSession } from '../../../src/view/api';
import dzis from '../../../src/view/biz/dzis';
import odbierz from '../../../src/view/biz/odbierz';
import plan from '../../../src/view/biz/plan';
import rezerwacje from '../../../src/view/biz/rezerwacje';
import start from '../../../src/view/biz/start';
import zespol from '../../../src/view/biz/zespol';
import { router, sheets, startShell, worlds } from '../../../src/view/shell/app';
import { Boot } from '../../../src/view/shell/Boot';
import { shellFeature } from '../../../src/view/shell/DemoBadge';
import { dress, Frame, linkFailed } from '../../../src/view/shell/Frame';

const App = () => <Frame session={useSession()} online={useOnline()} demo queue={0} />;

async function load() {
  const api = await startApi({ demo: () => import('../../../src/view/api/demo').then(({ createDemo }) => createDemo()) });
  startShell({ api, features: [dzis, odbierz, plan, rezerwacje, start, zespol, shellFeature], onSessionNeeded, onLinkFailed: linkFailed });
  // The doors other teams build (the switch of worlds, buttons of the card): a test opens the place itself.
  Object.assign(globalThis, { __shell: { router, sheets, worlds, data } });
  return <App />;
}
const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');
dress();
createRoot(root).render(<Boot intro={false} load={load} />);
