/** The hooks of the data client on a page without looks. The engine behind the demo is a few lines, so only the client is tested. */
import { memo, StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  data, engineInfo, onSessionNeeded, startApi, useCountdown, useMedia, useMutation, useOnline, usePages, useProblem, useQuery, useSession, type SessionNeed,
} from '../../../src/view/api';
import { ApiError, type Api, type MethodName } from '../../../src/view/api/contract';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const now = () => new Date().toISOString();

function tinyDemo(): Api {
  const listeners = new Set<(id: string | null) => void>();
  let person: string | null = null;
  let saved = false;
  const bookings: { id: string }[] = [];
  const answers: Partial<Record<MethodName, (args: Record<string, unknown>) => unknown>> = {
    'session.get': () => ({ me: person && { id: person, name: 'Ola', termsAccepted: true, blocked: null, isAdmin: false }, hasVenues: false, unread: 0, now: now() }),
    'venues.list': ({ cursor }) => {
      const from = Number(cursor ?? 0);
      return { items: Array.from({ length: 3 }, (_, i) => ({ id: `v${from + i}`, name: `Lokal ${from + i}`, saved: from + i === 0 && saved })), cursor: from < 3 ? String(from + 3) : null };
    },
    'points.get': () => ({ balance: 100 + bookings.length }),
    'bookings.create': () => {
      bookings.push({ id: `b${bookings.length}` });
      return bookings.at(-1);
    },
    'saves.set': async () => {
      await wait(150);
      throw new ApiError('not_found', {});
    },
  };
  let files = 0;
  return {
    mode: 'demo',
    demo: { stands: async () => [], reset: async () => {} },
    async call(method: MethodName, args: Record<string, unknown> = {}) {
      await wait(5);
      if (method.startsWith('points') && !person) throw new ApiError('not_signed_in', {});
      const answer = answers[method];
      if (!answer) throw new ApiError('server', { ref: method });
      return structuredClone(await answer(args));
    },
    auth: {
      providers: [],
      signInWith: async () => null,
      cancelProvider: () => {},
      onProviderEnd: () => () => {},
      suggestedName: () => null, suggestedSurname: () => null,
      ways: async () => [],
      connect: async () => null,
      disconnect: async () => [],
      changeEmail: async () => ({ resendAt: now(), shownCode: '123456' }),
      confirmEmail: async (email: string) => ({ email }),
      sendCode: async () => ({ resendAt: now(), shownCode: '123456' }),
      async verifyCode() {
        person = 'ola';
        for (const listener of listeners) listener(person);
        return { personId: person };
      },
      async signOut() {
        person = null;
        for (const listener of listeners) listener(null);
      },
      onChange(listener) {
        listeners.add(listener);
        listener(person);
        return () => void listeners.delete(listener);
      },
    },
    media: {
      upload: () => Promise.reject(new ApiError('server', { ref: null })),
      uploadVoice: () => Promise.reject(new ApiError('server', { ref: null })),
      uploadFilm: () => Promise.reject(new ApiError('server', { ref: null })),
      async url(ref) {
        files++;
        if (ref === 'public/venue/gone.jpg') throw new ApiError('not_found', {});
        if (files > 20) throw new ApiError('server', { ref: 'asked too often' });
        return 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
      },
    },
  } as Api;
}

let renders = 0;
const Clock = memo(function Clock({ until }: { until: string }) {
  const left = useCountdown(until);
  useEffect(() => void renders++);
  return <p id="left">{Math.ceil(left / 1000)}</p>;
});

function Page() {
  const session = useSession();
  const online = useOnline();
  const venues = usePages('venues.list', {});
  const points = useQuery('points.get');
  const save = useMutation('saves.set', {
    optimistic: (change, { id, saved }) => change('venues.list', (page) => ({ ...page, items: page.items.map((item) => (item.id === id ? { ...item, saved } : item)) })),
  });
  const book = useMutation('bookings.create');
  const problem = useProblem(save.error);
  const photo = useMedia('asset/kawa.webp');
  const gone = useMedia('public/venue/gone.jpg');
  const [need, setNeed] = useState<SessionNeed | null>(null);
  const [until] = useState(() => new Date(data.serverNow() + 3_000).toISOString());
  useEffect(() => onSessionNeeded(setNeed), []);
  const first = venues.data?.items[0];
  return (
    <main>
      <p id="engine">{engineInfo().mode} {String(engineInfo().why)}</p>
      <p id="me">{session?.me?.name ?? 'nikt'}</p>
      <p id="online">{online ? 'jest' : 'brak'}</p>
      <p id="venues">{venues.status} {venues.data?.items.length ?? 0} {venues.old ? 'stare' : 'świeże'}</p>
      <p id="saved">{first?.saved ? 'zapisany' : 'nie'}</p>
      <p id="problem">{problem?.title ?? ''}</p>
      <p id="points">{points.data?.balance ?? points.error?.code ?? '…'}</p>
      <p id="book">{book.data ? 'zarezerwowane' : book.error ? book.error.code : 'nic'}</p>
      {photo.url && <img id="photo" src={photo.url} alt="" />}
      <p id="gone">{gone.error?.code ?? ''}</p>
      <Clock until={until} />
      <button onClick={() => void venues.loadMore()} hidden={!venues.hasMore}>Więcej</button>
      <button onClick={() => void save.run({ type: 'venue', id: 'v0', saved: true })}>Serce</button>
      <button onClick={() => void book.run({ venueId: 'v0', date: '2026-12-31', time: '19:00', party: 2, name: 'Ola' })}>Rezerwuj</button>
      {need && (
        <div role="dialog">
          <b>{need.lack} {need.reason}</b>
          <button onClick={() => void data.engine.auth.verifyCode('a@b.pl', '123456').then(() => (setNeed(null), need.resume()))}>Zaloguj</button>
          <button onClick={() => (setNeed(null), need.cancel())}>Zamknij</button>
        </div>
      )}
    </main>
  );
}

const started = performance.now();
void startApi({ demo: tinyDemo }).then(() => {
  Object.assign(window, { data, startedIn: performance.now() - started, renders: () => renders });
  createRoot(document.getElementById('root') as HTMLElement).render(<StrictMode><Page /></StrictMode>);
});
