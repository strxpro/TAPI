import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { RoomMessage } from '../../api/contract';
import { TEXT } from '../../config/business';
import { useMutation, usePages, useProblem } from '../../api';
import { dateKey, useFormat, useT } from '../../i18n/core';
import { Empty, feel, Icon, Person, Photo, Text, toneFor, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import { cap, firstName, serverNow, Trouble, useWords } from '../ekipa/parts';
import { copy } from './copy';
import { outbox, useOutbox, type Pending } from './outbox';

/** Reading older messages: this far from the newest one. */
const AWAY = 80;

export function Chat({ roomId, active, onTyping }: { roomId: string; active: boolean; onTyping(typing: boolean): void }) {
  const t = useT(copy);
  const words = useWords();
  const talk = usePages('rooms.messages', { roomId }, { ...(active ? {} : { pollMs: false }) });
  const { list: pending, draft } = useOutbox(roomId);
  const box = useRef<HTMLDivElement>(null);
  const [fresh, setFresh] = useState(0);
  const send = useMutation('rooms.send', { reason: 'crew' });
  const problem = useProblem(send.error, serverNow());
  const messages = talk.data?.items ?? [];

  const post = async (text: string) => {
    const done = await send.run({ roomId, content: { type: 'text', text } });
    if (!done.ok) feel('odmowa');
    return done.ok ? { ok: true as const, id: done.value.id } : { ok: false as const };
  };
  useEffect(() => outbox.settle(roomId, new Set(messages.map(({ id }) => id))), [roomId, messages]);

  // The list hangs from its bottom, so the newest is always there. Somebody reading higher up keeps their place.
  const seen = useRef<{ newest: string | undefined; under: number }>({ newest: undefined, under: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    /** What lies below a message: only that can push the list, whatever loads above it. */
    const under = (id: string | undefined) => {
      const row = id === undefined ? null : el.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
      return row ? Math.round(el.getBoundingClientRect().bottom - row.getBoundingClientRect().bottom - el.scrollTop) : null;
    };
    const { newest: before, under: had } = seen.current;
    const now = under(before);
    if (now !== null && now !== had && el.scrollTop < -AWAY) el.scrollTop -= now - had;
    const newest = messages[0]?.id;
    if (before && newest !== before && el.scrollTop < -AWAY) {
      const at = messages.findIndex(({ id }) => id === before);
      const count = messages.slice(0, at < 0 ? 1 : at).filter(({ me, content }) => !me && content.type !== 'info').length;
      if (count) setFresh((many) => many + count);
    }
    seen.current = { newest, under: under(newest) ?? 0 };
  });
  const toNewest = () => {
    box.current?.scrollTo({ top: 0, behavior: 'smooth' });
    setFresh(0);
  };
  const say = (text: string) => {
    if (!text) return feel('opor');
    feel('dotyk');
    const kept = draft;
    outbox.send(roomId, text, serverNow(), post);
    if (kept.trim() !== text) outbox.write(roomId, kept);
    box.current?.scrollTo({ top: 0 });
  };

  if (talk.status === 'loading') return <Wait blocks={[0.6, 0.9, 0.6, 0.6]} />;
  if (talk.status === 'error') return <Trouble error={talk.error} onAgain={() => void talk.refetch()} />;
  // The answer to "send" and the next look at the list race: a message already in the list is not drawn twice.
  const taken = new Set<string>();
  const waiting = pending.filter((one) => {
    if (one.id !== null) return !messages.some(({ id }) => id === one.id);
    const twin = messages.find((m) => m.me && !taken.has(m.id) && m.content.type === 'text' && m.content.text === one.text && Date.parse(m.at) >= one.at - 1500);
    if (twin) taken.add(twin.id);
    return !twin;
  });
  const empty = !waiting.length && !messages.some(({ content }) => content.type !== 'info');
  return (
    <section className="chat-room" aria-label={t('chat')}>
      <div className="chat-frame">
        <div ref={box} className="chat" role="log" onMouseDown={(event) => {
          // A tap on "again" or on a message must not close the keyboard first: the list would move from under the finger.
          if (event.target instanceof Element && event.target.closest('button')) event.preventDefault();
        }} onScroll={(event) => {
          const el = event.currentTarget;
          if (el.scrollTop > -AWAY && fresh) setFresh(0);
          if (talk.hasMore && !talk.loadingMore && !talk.moreError && el.scrollHeight + el.scrollTop - el.clientHeight < 400) void talk.loadMore();
        }}>
          {[...waiting].reverse().map((one) => <Mine key={`p${one.key}`} one={one} onAgain={() => outbox.again(roomId, one.key, post)} onDrop={() => outbox.drop(roomId, one.key)} />)}
          {messages.map((message, i) => <Line key={message.id} roomId={roomId} message={message} older={messages[i + 1]} />)}
          {talk.moreError ? <button type="button" className="chat-pill" onClick={() => void talk.loadMore()}>{t('older')}. {t('again')}</button> : null}
        </div>
        {empty ? <div className="chat-empty"><Empty title={words.empty.chat.title}>{words.empty.chat.body}</Empty></div> : null}
        {fresh ? <button type="button" className="chat-fresh" data-press="" onClick={toNewest}>{t('fresh', { count: fresh })}</button> : null}
      </div>
      {problem && waiting.some(({ state }) => state === 'failed') ? <Text kind="note" className="chat-problem">{problem.body}</Text> : null}
      {draft ? null : <div className="chat-quick">{(['quick1', 'quick2', 'quick3'] as const).map((id) => <button key={id} type="button" data-press="" onPointerDown={(event) => event.preventDefault()} onClick={() => say(t(id))}>{t(id)}</button>)}</div>}
      <Composer draft={draft} onChange={(text) => outbox.write(roomId, text)} onSend={() => say(draft.trim())} onTyping={onTyping} />
    </section>
  );
}

function Composer({ draft, onChange, onSend, onTyping }: { draft: string; onChange(text: string): void; onSend(): void; onTyping(typing: boolean): void }) {
  const t = useT(copy);
  const field = useRef<HTMLTextAreaElement>(null);
  const left = TEXT.message - draft.length;
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [draft]);
  useEffect(() => () => onTyping(false), [onTyping]);
  return (
    <div className="chat-write">
      <div className="chat-field">
        <textarea ref={field} rows={1} value={draft} maxLength={TEXT.message} placeholder={t('write')} aria-label={t('write')} enterKeyHint="enter" autoCapitalize="sentences" onFocus={() => onTyping(true)} onBlur={() => onTyping(false)} onChange={(event) => onChange(event.target.value)} />
        {left <= 100 ? <span role="status" aria-label={t('left', { count: left })}>{left}</span> : null}
      </div>
      {/* The keyboard stays: the field must not lose its focus to the button. */}
      <button type="button" className="chat-send" data-press="" aria-label={t('send')} aria-disabled={!draft.trim()} onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()} onClick={onSend}><Icon name="arrow" size={20} weight={2.2} /></button>
    </div>
  );
}

function Mine({ one, onAgain, onDrop }: { one: Pending; onAgain(): void; onDrop(): void }) {
  const t = useT(copy);
  const failed = one.state === 'failed';
  return (
    <div className="chat-row" data-me="" data-state={one.state}>
      <div className="chat-bubble">{one.text}</div>
      {failed ? (
        <div className="chat-failed" role="alert">
          <span>{t('failed')}</span>
          <button type="button" data-main="" data-press="" onClick={onAgain}>{t('again')}</button>
          <button type="button" data-press="" onClick={onDrop}>{t('drop')}</button>
        </div>
      ) : one.state === 'waiting' ? <span className="chat-state">{t('sending')}</span> : null}
    </div>
  );
}

function Line({ roomId, message, older }: { roomId: string; message: RoomMessage; older: RoomMessage | undefined }) {
  const t = useT(copy);
  const f = useFormat();
  const { author, me, content, at } = message;
  const name = author.name ? firstName(author.name) : t('someone');
  const newDay = !older || dateKey(older.at) !== dateKey(at);
  const day = newDay ? <div key="day" className="chat-info">{cap(f.day(at, { now: serverNow() }))}</div> : null;
  if (content.type === 'info') {
    const venue = content.venue?.name ?? '';
    const said: Record<typeof content.info, string> = me
      ? { created: t('meCreated'), joined: t('meJoined'), left: t('meLeft'), voted: t('meVoted', { venue }), photo: t('mePhoto') }
      : { created: t('created', { name }), joined: t('joined', { name }), left: t('leftRoom', { name }), voted: t('voted', { name, venue }), photo: t('photo', { name }) };
    return <>{<div className="chat-info" data-id={message.id}>{said[content.info]}</div>}{day}</>;
  }
  const first = newDay || older.author.id !== author.id || older.content.type === 'info';
  const text = content.type === 'text' ? content.text : content.type === 'venue' ? content.venue.name : content.type === 'plan' ? content.plan.name : '';
  const menu = () => sheets.open('room-message', { roomId, messageId: message.id, authorId: author.id, author: name, mine: me, text });
  let bubble: ReactNode;
  if (content.type === 'removed') bubble = <div className="chat-bubble" data-gone="">{t('removed')}</div>;
  else if (content.type === 'text') bubble = <button type="button" className="chat-bubble" data-press="" aria-haspopup="dialog" onClick={menu}>{content.text}</button>;
  else if (content.type === 'venue') {
    const { venue } = content;
    bubble = (
      <button type="button" className="chat-card" data-press="" onClick={() => router.push('guest.venue', { venueId: venue.id })}>
        <span className="chat-photo" data-tone={toneFor(venue.id)}>{venue.cover ? <Photo photo={venue.cover} /> : <Icon name="pin" size={20} />}</span><span><b>{venue.name}</b></span><Icon name="next" size={15} />
      </button>
    );
  } else {
    const { plan } = content;
    const code = plan.shareCode;
    bubble = (
      <button type="button" className="chat-card" data-press="" disabled={code === null} onClick={() => code !== null && router.push('guest.plan', { shareCode: code })}>
        <span className="chat-photo" data-tone="sky">{plan.cover ? <Photo photo={plan.cover} /> : <Icon name="route" size={20} />}</span><span><b>{plan.name}</b><small>{code === null ? t('planGone') : t('dayPlan')}</small></span>{code === null ? null : <Icon name="next" size={15} />}
      </button>
    );
  }
  return (
    <>
      <div className="chat-row" data-id={message.id} data-me={me || undefined} data-first={first || undefined}>
        {!me && first ? <><span className="chat-face"><Person name={author.name || name} id={author.id} avatar={author.avatar} size={32} silent /></span><small className="chat-name">{name}</small></> : null}
        {bubble}
      </div>
      {day}
    </>
  );
}
