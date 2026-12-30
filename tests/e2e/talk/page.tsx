/**
 * A conversation without looks: the smallest screen that uses everything `useTalk` gives. It tests the hook in a real
 * browser and is the example docs/CZAT.md points to. The server behind it is a few lines and lives in this file.
 */
import { memo, StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { readersOf, startApi, tally, useTalk, useTalkDraft, useUnsent, type TalkEvent, type TalkItem } from '../../../src/view/api';
import { ApiError, type Api, type MethodName, type TalkMessage } from '../../../src/view/api/contract';

/* ─── the server ─── */

const OLA = { id: 'ola', name: 'Ola Nowak', avatar: null };
const JAN = { id: 'jan', name: 'Jan Kos', avatar: null };
const calls: { method: MethodName; args: Record<string, unknown> }[] = [];
const server = { refuse: false, rev: 0, no: 0, readTo: 0, doing: [] as { personId: string; what: 'typing' }[], rows: [] as (TalkMessage & { rev: number; talkId: string })[] };

function say(talkId: string, text: string, more: Partial<TalkMessage> = {}): TalkMessage {
  const row = {
    id: `m${++server.no}`, no: server.no, at: new Date().toISOString(), author: JAN, me: false, key: null, content: { type: 'text' as const, text },
    reply: null, reactions: [], effect: null, mentions: [], editedAt: null, ...more, talkId, rev: ++server.rev,
  };
  server.rows.push(row);
  return row;
}
const talkOf = (id: string) => ({ id, name: id, people: [{ ...OLA, me: true, owner: true }, { ...JAN, me: false, owner: false }] });
const answers: Partial<Record<MethodName, (args: Record<string, unknown>, onceKey?: string) => unknown>> = {
  'session.get': () => ({ me: { ...OLA, termsAccepted: true, blocked: null, isAdmin: false }, hasVenues: false, unread: 0, now: new Date().toISOString() }),
  'talks.sync': ({ talkId, since, readTo }) => {
    const mine = server.rows.filter((row) => row.talkId === talkId && (since === undefined || row.rev > Number(since)));
    const before = server.readTo;
    server.readTo = Math.max(before, Number(readTo ?? 0));
    return {
      cursor: String(server.rev), fresh: since === undefined, messages: mine.reverse(), older: null, talk: since === undefined ? talkOf(String(talkId)) : null,
      reads: [{ personId: 'jan', no: server.no }], readTo: before, doing: server.doing,
    };
  },
  'talks.send': ({ talkId, content }, key) => {
    if (server.refuse) throw new ApiError('limit', { what: 'messages', max: 30, retryAt: null });
    return say(String(talkId), (content as { text: string }).text, { author: OLA, me: true, key: key ?? null });
  },
  'talks.react': ({ messageId, key }) => {
    const row = server.rows.find(({ id }) => id === messageId)!;
    row.reactions = key === null ? [] : [{ personId: 'ola', name: 'Ola', me: true, key: key as 'heart' }];
    row.rev = ++server.rev;
    return row;
  },
};
const tiny = {
  mode: 'demo', demo: { stands: async () => [], reset: async () => {} }, media: {},
  async call(method: MethodName, args: Record<string, unknown> = {}, options?: { onceKey?: string }) {
    calls.push({ method, args });
    await new Promise((resolve) => setTimeout(resolve, 30));
    const answer = answers[method];
    if (!answer) throw new ApiError('server', { ref: method });
    return structuredClone(answer(args, options?.onceKey));
  },
  auth: {
    onChange(listener: (id: string) => void) {
      listener('ola');
      return () => {};
    },
  },
} as unknown as Api;

/* ─── the screen ─── */

const drawn: Record<string, number> = {};

const Row = memo(function Row({ item, onHeart, onAgain, onDrop }: { item: TalkItem; onHeart: (item: TalkItem) => void; onAgain: (key: string) => void; onDrop: (key: string) => void }) {
  const { message, state } = item;
  const words = message.content.type === 'text' ? message.content.text : message.content.type;
  useEffect(() => {
    drawn[words] = (drawn[words] ?? 0) + 1;
  });
  return (
    <li data-key={item.key} data-state={state}>
      {item.day && <time>{item.day}</time>}
      {item.firstNew && <hr />}
      <span>{words}</span>
      {tally(message.reactions).map(({ key, count }) => <i key={key}>{key} {count}</i>)}
      {state === 'sent' && <button onClick={() => onHeart(item)}>Serce: {words}</button>}
      {state === 'failed' && <button onClick={() => onAgain(item.key)}>Ponów</button>}
      {state === 'failed' && <button onClick={() => onDrop(item.key)}>Usuń</button>}
    </li>
  );
});

function Field({ talkId, onSend }: { talkId: string; onSend: (text: string) => void }) {
  const [text, write] = useTalkDraft(talkId);
  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      onSend(text);
      write('');
    }}>
      <input aria-label="Wiadomość" value={text} onChange={(event) => write(event.target.value)} />
      <button>Wyślij</button>
    </form>
  );
}

function Conversation({ talkId, active }: { talkId: string; active: boolean }) {
  const [heard, setHeard] = useState<string[]>([]);
  const onEvent = (event: TalkEvent) => setHeard([...heard, event.type]);
  const { status, error, items, talk, doing, reads, send, react, resend, discard, seen, retry } = useTalk(talkId, { active, onEvent });
  const onHeart = useCallback(({ message }: TalkItem) => void react(message.id, message.reactions.some(({ me }) => me) ? null : 'heart'), [react]);
  const onDrop = useCallback((key: string) => void discard(key), [discard]);
  const last = items.findLast(({ state }) => state === 'sent')?.message;
  useEffect(() => {
    if (active && last) seen(last.no);
  }, [active, last, seen]);
  if (status === 'loading') return <p id="status">loading</p>;
  if (status === 'error') return <p id="status">{error?.code} <button onClick={retry}>Jeszcze raz</button></p>;
  return (
    <section>
      <p id="status">ready {talk?.name}</p>
      <p id="heard">{heard.join(' ')}</p>
      <p id="doing">{doing.map(({ person }) => person.name).join()}</p>
      <p id="readers">{last && talk ? readersOf(last, reads, talk.people).map(({ name }) => name).join() : ''}</p>
      <ol>{items.map((item) => <Row key={item.key} item={item} onHeart={onHeart} onAgain={resend} onDrop={onDrop} />)}</ol>
      <Field talkId={talkId} onSend={(text) => send({ type: 'text', text })} />
    </section>
  );
}

function Page() {
  const [talkId, setTalkId] = useState('ekipa');
  const [active, setActive] = useState(true);
  const unsent = useUnsent('ekipa');
  return (
    <main>
      <p id="unsent">{unsent ?? 'nic'}</p>
      <button onClick={() => setTalkId(talkId === 'ekipa' ? 'jan' : 'ekipa')}>Druga rozmowa</button>
      <button onClick={() => setActive(!active)}>Przykryj</button>
      <Conversation key={talkId} talkId={talkId} active={active} />
    </main>
  );
}

say('ekipa', 'raz');
say('ekipa', 'dwa');
say('jan', 'osobno');
void startApi({ demo: () => tiny }).then(() => {
  Object.assign(window, { server, say, calls, drawn });
  createRoot(document.getElementById('root') as HTMLElement).render(<StrictMode><Page /></StrictMode>);
});
