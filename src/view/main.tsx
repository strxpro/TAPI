import { createRoot } from 'react-dom/client';
import features from 'tapi:screens';
import { onSessionNeeded, startApi, engineInfo, useOnline, useQuery, useSession } from './api';
import { boot, native } from './feel/bridge';
import { glossary } from './i18n/glossary';
import { locale } from './i18n/core';
import { startShell, useNav } from './shell/app';
import { Boot } from './shell/Boot';
import { shellFeature } from './shell/DemoBadge';
import { dress, Frame, linkFailed } from './shell/Frame';
import { welcomeWaits } from './shell/Welcome';

const INTRO_KEY = 'tapi.intro';

/** Once per start of the app; in a browser once per tab. A link goes straight to its place. */
function firstStart(): boolean {
  if (boot.opened) return false;
  if (native) return boot.start === 'cold';
  try {
    if (window.sessionStorage.getItem(INTRO_KEY)) return false;
    window.sessionStorage.setItem(INTRO_KEY, '1');
  } catch {
    // Without storage it plays every time.
  }
  return window.location.hash.length < 3;
}

const first = firstStart();
const welcome = welcomeWaits(first);

function App() {
  const session = useSession();
  const admin = useNav().nav.world === 'admin' && Boolean(session?.me?.isAdmin);
  const queue = useQuery('admin.queue.list', {}, { enabled: admin }).data;
  const waiting = queue ? Object.values(queue.counts).reduce((sum, count) => sum + count, 0) : 0;
  return <Frame session={session} online={useOnline()} demo={engineInfo().mode === 'demo'} queue={waiting} welcome={welcome} />;
}

async function load() {
  const api = await startApi({ demo: () => import('./api/demo').then(({ createDemo }) => createDemo()) });
  startShell({ api, features: [...features, shellFeature], onSessionNeeded, onLinkFailed: linkFailed });
  return <App />;
}

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');
dress();
createRoot(root).render(<Boot intro={first} load={load} />);
