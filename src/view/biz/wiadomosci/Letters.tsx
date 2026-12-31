/** What guests write to the venue and to nobody else. Whoever waits comes first, and most answers take one touch. */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { data, isApiError, useMutation, usePages } from '../../api';
import type { GuestLetters } from '../../api/contract';
import { TEXT } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Area, Button, Empty, feel, Icon, Line, PageHead, Person, say, Screen, Segments, TextButton, Wait } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Plate } from '../dzis/Plate';
import { Refused, Trouble, useBiz } from '../lokal/common';
import { copy } from './copy';
import './wiadomosci.css';

/** So many of a conversation are on the card at once. */
const SHOWN = 3;
/** Read = it was on the screen for a moment, not only passed by. */
const READ_MS = 900;

export default function Letters({ entryKey }: ScreenProps<'biz.letters'>) {
  const t = useT(copy);
  const { venueId, error, again } = useBiz();
  const [show, setShow] = useState<'waiting' | 'all'>('waiting');
  const list = usePages('biz.letters.list', { venueId, ...(show === 'waiting' && { waiting: true }) }, { enabled: venueId !== '', pollMs: 15_000 });
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const back = () => router.back();
  const items = list.data?.items ?? [];
  const failed = error ?? (list.status === 'error' ? list.error : null);
  return (
    <Screen className="w-screen" scroll scrollRef={box} left={<Plate />} onClose={back}>
      <PageHead bar={false} title={t('title')} />
      {failed ? (
        isApiError(failed, 'not_allowed') ? <Empty title={t('outsider')}>{t('outsiderText')}</Empty> : <Trouble error={failed} onAgain={() => { again(); void list.refetch(); }} />
      ) : (
        <>
          <Segments label={t('title')} value={show} onChange={setShow} options={[{ id: 'waiting', name: t('waiting') }, { id: 'all', name: t('all') }]} />
          {list.status === 'loading' ? <Wait blocks={[1.2, 1]} /> : null}
          {list.status === 'ready' && !items.length ? <Empty title={t(show === 'waiting' ? 'done' : 'none')}>{t(show === 'waiting' ? 'doneText' : 'noneText')}</Empty> : null}
          {items.map((one, i) => <One key={one.id} turn={Math.min(i, 5)} venueId={venueId} thread={one} />)}
          {list.hasMore ? <Button look="soft" busy={list.loadingMore} onPress={() => void list.loadMore()}>{t('more')}</Button> : null}
          {items.length ? <p className="w-lead"><Icon name="lock" size={18} weight={2.2} />{t('lead')}</p> : null}
        </>
      )}
    </Screen>
  );
}

function One({ thread, venueId, turn }: { thread: GuestLetters; venueId: string; turn: number }) {
  const t = useT(copy);
  const f = useFormat();
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState('');
  const [whole, setWhole] = useState(false);
  const [asking, setAsking] = useState(false);
  // It stays marked while one reads, although the venue has already seen it.
  const [fresh] = useState(thread.unread > 0);
  const reply = useMutation('biz.letters.reply');
  const close = useMutation('biz.letters.close');
  const { run: seen } = useMutation('biz.letters.seen');
  const { id, unread } = thread;
  useEffect(() => {
    if (!unread) return;
    const timer = setTimeout(() => void seen({ venueId, threadId: id }), READ_MS);
    return () => clearTimeout(timer);
  }, [unread, seen, venueId, id]);

  const send = async (words: string) => {
    if (!words || reply.busy) return;
    const done = await reply.run({ venueId, threadId: id, text: words });
    if (!done.ok) return done.error && feel('odmowa');
    feel('poszlo');
    say(t('sent', { name: thread.guest }));
    setWriting(false);
    setText('');
  };
  const shut = async (closed: boolean) => {
    const done = await close.run({ venueId, threadId: id, closed });
    if (done.ok) feel(closed ? 'zatrzask' : 'zgoda');
    setAsking(false);
  };
  const shown = whole ? thread.letters : thread.letters.slice(-SHOWN);
  const hidden = thread.letters.length - shown.length;
  const last = thread.letters.at(-1);
  const theirs = thread.letters.filter(({ from }) => from === 'guest').at(-1);
  const problem = reply.error ?? close.error;
  return (
    <article className="w-one k-rise" data-waiting={thread.waiting || undefined} style={{ '--turn': turn } as CSSProperties}>
      <header>
        <Person name={thread.guest} id={id} size={44} silent />
        <span><b>{thread.guest}</b><small>{f.relative(thread.at, { now: data.serverNow() })}</small></span>
        {thread.closed ? <em>{t('closed')}</em> : fresh ? <em data-fresh="">{t('fresh')}</em> : null}
      </header>
      {hidden ? <TextButton onPress={() => setWhole(true)}>{t('earlier', { count: hidden })}</TextButton> : null}
      <ol>
        {shown.map((one) => <li key={one.id} data-from={one.from} data-last={one === last || undefined}>{one.from === 'venue' ? <small>{t('you')}</small> : null}<p>{one.text}</p></li>)}
      </ol>
      {problem ? <Refused error={problem} /> : null}
      {thread.closed ? null : writing ? (
        <div className="w-write k-quick">
          <Area label={t('write')} rows={2} max={TEXT.reply} value={text} onChange={setText} autoFocus />
          <Line><Button look="soft" onPress={() => setWriting(false)}>{t('back')}</Button><Button busy={reply.busy} disabled={!text.trim()} onPress={() => void send(text.trim())}>{t('send')}</Button></Line>
        </div>
      ) : (
        <div className="w-quick" role="group" aria-label={t('quick')} data-busy={reply.busy || undefined}>
          {thread.waiting ? ([t('r1'), t('r2'), t('r3'), t('r4')]).map((words) => <button key={words} type="button" data-press="" disabled={reply.busy} onClick={() => { feel('klocek'); void send(words); }}>{words}</button>) : null}
          <button type="button" data-own="" data-press="" disabled={reply.busy} onClick={() => { feel('dotyk'); setWriting(true); }}><Icon name="edit" size={18} weight={2.3} />{t('own')}</button>
          {thread.waiting ? <button type="button" data-own="" data-press="" disabled={reply.busy} onClick={() => { feel('zatrzask'); void seen({ venueId, threadId: id, done: true }); }}><Icon name="check" size={18} weight={2.5} />{t('enough')}</button> : null}
        </div>
      )}
      {asking ? (
        <div className="w-write k-quick" role="alert"><p>{t('closeAsk')}</p><Line><Button look="soft" onPress={() => setAsking(false)}>{t('keep')}</Button><Button busy={close.busy} onPress={() => void shut(true)}>{t('closeYes')}</Button></Line></div>
      ) : (
        <footer>
          <TextButton onPress={() => (thread.closed ? void shut(false) : setAsking(true))}>{t(thread.closed ? 'reopen' : 'close')}</TextButton>
          {theirs ? <TextButton onPress={() => sheets.open('report-social', { target: 'venue_letter', targetId: theirs.id })}>{t('report')}</TextButton> : null}
        </footer>
      )}
    </article>
  );
}
