import { useEffect, useRef, type CSSProperties } from 'react';
import type { RoomCard, RoomMessage } from '../../api/contract';
import { useMutation, usePages, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, Item, List, Person, type Press, pressOf, TextButton, toneFor, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import { copy as roomCopy } from '../pokoj/copy';
import { openTalk, outbox, useOutbox } from '../pokoj/outbox';
import '../pokoj/pokoj.css';
import { copy } from './copy';
import { newEvening } from './evening';
import { Call, cap, firstName, serverNow, useWords } from './parts';

/** The newest lines of an evening. Reading them here counts as reading, so nothing unread is left out. */
const LINES = 3;
const MOST = 12;

const overIn = (room: RoomCard) => Date.parse(room.revealAt) <= serverNow();
const go = (room: RoomCard, press?: Press) => {
  openTalk(room.id);
  router.push('guest.room', { roomId: room.id }, press);
};

export function Talks({ rooms, evening, active }: { rooms: readonly RoomCard[]; evening: RoomCard | undefined; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const others = rooms.filter((room) => room.id !== evening?.id);
  return (
    <>
      {evening ? <Talk key={evening.id} room={evening} active={active} /> : <Call title={t('noTalk')} text={t('noTalkText')}><Button onPress={() => void newEvening()}>{t('newEvening')}</Button></Call>}
      {others.length ? (
        <List title={t('other')}>
          {others.map((room) => (
            <Item
              key={room.id} arrow start={<span className="cr-square" data-tone={toneFor(room.id)}><Icon name={overIn(room) ? 'image' : 'chat'} size={18} /></span>}
              sub={overIn(room) ? `${cap(f.date(room.startsAt, 'short'))}, ${t('photosReady').toLocaleLowerCase()}` : cap(f.moment(room.startsAt, { now: serverNow() }))}
              {...(room.unread > 0 && { end: <b className="cr-badge" aria-label={t('unread', { count: room.unread })}>{room.unread}</b> })}
              onPress={(press) => (overIn(room) ? router.push('guest.room', { roomId: room.id }, press) : go(room, press))}
            >{room.name}</Item>
          ))}
        </List>
      ) : null}
      <div className="cr-two">
        <Button look="quiet" onPress={() => sheets.open('crew-code', {})}>{t('haveCode')}</Button>
        {evening ? <Button look="quiet" onPress={() => void newEvening()}>{t('newEvening')}</Button> : null}
      </div>
    </>
  );
}

function Talk({ room, active }: { room: RoomCard; active: boolean }) {
  const t = useT(copy);
  const r = useT(roomCopy);
  const f = useFormat();
  const words = useWords();
  const talk = usePages('rooms.messages', { roomId: room.id }, { ...(active ? {} : { pollMs: false }) });
  const { list: pending, draft } = useOutbox(room.id);
  const send = useMutation('rooms.send', { reason: 'crew' });
  const unread = useRef(room.unread);
  const said = (talk.data?.items ?? []).filter(({ content }) => content.type !== 'info' && content.type !== 'removed');
  const waiting = pending.filter(({ id }) => id === null || !said.some((one) => one.id === id));
  const shown = said.slice(0, Math.min(MOST, Math.max(LINES, unread.current))).reverse();
  const items = talk.data?.items;
  // Read here is read everywhere: the number on the tab goes at once, not with the next look at the list.
  const { refetch } = useQuery('rooms.mine');
  const read = items !== undefined && room.unread > 0;
  useEffect(() => {
    if (read) void refetch();
  }, [read, refetch]);
  useEffect(() => outbox.settle(room.id, new Set(items?.map(({ id }) => id))), [room.id, items]);
  const say = (text: string) => {
    feel('dotyk');
    const kept = draft;
    outbox.send(room.id, text, serverNow(), async (line) => {
      const done = await send.run({ roomId: room.id, content: { type: 'text', text: line } });
      if (!done.ok) feel('odmowa');
      return done.ok ? { ok: true, id: done.value.id } : { ok: false };
    });
    outbox.write(room.id, kept);
  };
  return (
    <section className="cr-talk" aria-label={room.name}>
      <div className="cr-talk-head">
        <div><h2>{room.name}</h2><p>{cap(f.moment(room.startsAt, { now: serverNow() }))}</p></div>
        <TextButton onPress={() => go(room)}>{t('openIt')}</TextButton>
      </div>
      {talk.status === 'loading' ? <Wait blocks={[0.6, 0.6]} /> : null}
      {talk.status === 'error' ? <p className="cr-note">{t('talkFailed')} <TextButton onPress={() => void talk.refetch()}>{words.buttons.retry}</TextButton></p> : null}
      {talk.data && !shown.length && !waiting.length ? <p className="cr-note">{words.empty.chat.body}</p> : null}
      <div className="cr-lines">
        {shown.map((one, i) => <Bubble key={one.id} one={one} before={shown[i - 1]} onPress={(press) => go(room, press)} />)}
        {waiting.map((one) => <div key={one.key} className="chat-row" data-me="" data-state={one.state}><button type="button" className="chat-bubble" onClick={() => go(room)}>{one.text}</button><span className="chat-state">{r(one.state === 'failed' ? 'failed' : 'sending')}</span></div>)}
      </div>
      {talk.data ? <div className="chat-quick" data-in="">{(['quick1', 'quick2'] as const).map((id) => <button key={id} type="button" data-press="" onClick={() => say(r(id))}>{r(id)}</button>)}</div> : null}
      <button type="button" className="cr-write" data-press="" onClick={(event) => go(room, pressOf(event, event.currentTarget))}><span>{draft || t('write')}</span><i><Icon name="arrow" size={20} weight={2.2} /></i></button>
    </section>
  );
}

function Bubble({ one, before, onPress }: { one: RoomMessage; before: RoomMessage | undefined; onPress(press: Press): void }) {
  const r = useT(roomCopy);
  const f = useFormat();
  const { author, me, content, at } = one;
  const day = f.day(at, { now: serverNow() });
  const first = !before || before.author.id !== author.id;
  const text = content.type === 'text' ? content.text : content.type === 'venue' ? content.venue.name : content.type === 'plan' ? content.plan.name : '';
  return (
    <>
      {!before || f.day(before.at, { now: serverNow() }) !== day ? <div className="chat-info">{cap(day)}, {f.time(at)}</div> : null}
      <div className="chat-row k-rise" data-me={me || undefined} data-first={first || undefined} style={{ '--turn': 1 } as CSSProperties}>
        {!me && first ? <><span className="chat-face"><Person name={author.name || r('someone')} id={author.id} avatar={author.avatar} size={32} silent /></span><small className="chat-name">{author.name ? firstName(author.name) : r('someone')}</small></> : null}
        <button type="button" className="chat-bubble" data-press="" onClick={(event) => onPress(pressOf(event, event.currentTarget))}>{text}</button>
      </div>
    </>
  );
}
