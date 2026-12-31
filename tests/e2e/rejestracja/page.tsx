/** The questions after signing in, over a bright wall that stands for the app. `?google` = the name and surname are known already. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { data, startApi, useQuery } from '../../../src/view/api';
import { ApiError } from '../../../src/view/api/contract';
import Rejestracja from '../../../src/view/guest/rejestracja/Rejestracja';
import { dress } from '../../../src/view/shell/Frame';
import { barwa } from '../../../src/view/theme';

function Page() {
  const [done, setDone] = useState<string | null>(null);
  const me = useQuery('session.get').data?.me;
  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden' }}>
      <main {...barwa(22)} style={{ position: 'absolute', inset: 0, background: 'var(--glow)', padding: 40 }}>
        <p id="under">Pod spodem jest aplikacja</p>
        <p id="me">{JSON.stringify(me)}</p>
      </main>
      {done === null ? <Rejestracja onDone={({ name }) => setDone(name)} onLeave={() => setDone('-')} /> : <p id="done" style={{ position: 'absolute', bottom: 40, left: 40 }}>{done}</p>}
    </div>
  );
}

async function start() {
  await startApi({ demo: () => import('../../../src/view/api/demo').then(({ createDemo }) => createDemo()) });
  const { auth } = data.engine;
  const { shownCode } = await auth.sendCode('nowa.osoba@example.com', 'pl');
  await auth.verifyCode('nowa.osoba@example.com', shownCode ?? '');
  if (location.search === '?google') Object.assign(auth, { suggestedName: () => 'Ola', suggestedSurname: () => 'Nowak' });
  Object.assign(globalThis, { __data: data, __ApiError: ApiError });
  data.refreshAll();
  dress();
  const root = document.getElementById('root');
  if (root) createRoot(root).render(<Page />);
}
void start();
