import { createRoot } from 'react-dom/client';
import features from 'tapi:screens';
import { onSessionNeeded, startApi, engineInfo, useOnline, useQuery, useSession } from './api';
import { boot, native } from './feel/bridge';
import { listenToHands } from './feel/hands';
import { watchLightness } from './motion/lzej';
import { router, startShell, useNav } from './shell/app';
import { Boot } from './shell/Boot';
import { afterCalm } from './shell/calm';
import { shellFeature } from './shell/DemoBadge';
import { dress, Frame, linkFailed } from './shell/Frame';
import { preload, registerFeatures } from './shell/routes';
import { welcomeWaits } from './shell/Welcome';

const INTRO_KEY = 'tapi.intro';
/** The counters of use can wait until everything that is seen has come. */
const QUIETLY_MS = 2500;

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

/** The code of the screen that is about to be shown. A broken one says so in its own place. */
const screenReady = () => preload(router.screen.name).catch(() => {});

async function load() {
  registerFeatures([...features, shellFeature]);
  // The screen and the data are fetched side by side, and the first picture waits for both: no placeholder in between.
  const screen = screenReady();
  const api = await startApi({ demo: () => import('./api/demo').then(({ createDemo }) => createDemo()) });
  startShell({ api, features: [], onSessionNeeded, onLinkFailed: linkFailed });
  await screen;
  afterCalm(() => void import('./guest/wejscie/quietly').catch(() => {}), QUIETLY_MS);
  // A link may have led somewhere else by now.
  await screenReady();
  return <App />;
}

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');
dress();
listenToHands();
watchLightness();
createRoot(root).render(<Boot intro={first} load={load} />);
