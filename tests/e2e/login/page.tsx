/** Google and Apple through the real data client on a page without looks. The switch of the owner is turned on only here. */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { data, engineInfo, startApi, suggestedName, useProviders, useSession, useWays } from '../../../src/view/api';
import { LOGIN } from '../../../src/view/config/login';
import { boot } from '../../../src/view/feel/bridge';

Object.assign(LOGIN, { google: true, apple: true });
Object.assign(boot, { backend: { url: 'https://example.supabase.co', key: 'sb_publishable_test' } });

function Page() {
  const session = useSession();
  const door = useProviders('pl');
  const list = useWays('pl', Boolean(session?.me));
  return (
    <main>
      <p id="engine">{engineInfo().mode}</p>
      <p id="me">{session?.me?.name ?? 'nikt'}</p>
      <p id="name">{suggestedName()}</p>
      <p id="busy">{door.busy ? `${door.busy.provider} ${door.busy.step}` : ''}</p>
      <p id="trouble">{door.trouble ? `${door.trouble.provider} ${door.trouble.what}` : ''}</p>
      <p id="ways">{list.ways?.map((way) => `${way.provider}:${way.connected?.email ?? 'nie'}`).join(' ')}</p>
      {door.providers.map((provider) => <button key={provider} onClick={() => void door.start(provider)}>{provider}</button>)}
      <button onClick={door.cancel}>Wróć</button>
    </main>
  );
}

void startApi({ demo: async () => { throw new Error('no demo here'); } }).then(() => {
  Object.assign(window, { data });
  createRoot(document.getElementById('root') as HTMLElement).render(<StrictMode><Page /></StrictMode>);
});
