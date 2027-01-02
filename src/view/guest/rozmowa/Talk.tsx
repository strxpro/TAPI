/** One conversation. The same screen for two friends, for a crew and for an evening; an evening has two more parts: where to, and the photos. */
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Id, Talk as TalkData, TalkMention, TalkMessage, TalkPhoto } from '../../api/contract';
import { canForward, isApiError, requireSession, useProblem, useTalk, wordsOf, type ApiError, type LocalDraft, type SendMore, type TalkEvent, type TalkItem } from '../../api';
import { ROOM, TALK } from '../../config/business';
import { notify } from '../../feel/bridge';
import { tOf, useFormat, useT } from '../../i18n/core';
import { Empty, feel, Icon, Pasek, say, Wait } from '../../kit';
import { router, sheets } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { coming, forgetTold, moveTold } from '../ekipa/told';
import { ActsContext, stage, type Acts } from './acts';
import { Composer, type ComposerHandle } from './Composer';
import { copy } from './copy';
import { playEffect } from './effects';
import { Glyph } from './glyphs';
import type { AddStep } from './index';
import { onShow } from './jump';
import { List, type Held, type ListHandle } from './List';
import { mineHue } from './look';
import { copyIt, firstName, hueOf, serverNow, makeLinkOf, Trouble, Twarz, Twarze, useMyId, useShare, ZnakRozmowy } from './parts';
import { Ring, type Deed } from './Ring';
import { Viewer } from './Viewer';
import './talk.css';

export default function Talk({ params: { talkId, at }, active, entryKey }: ScreenProps<'guest.talk'>) {
  return <Conversation key={talkId} talkId={talkId} active={active} entryKey={entryKey} {...(at && { at })} />;
}

export type Part = 'where' | 'chat' | 'photos';
const Where = lazy(() => import('../pokoj/Where'));
const Album = lazy(() => import('../pokoj/Album'));

export interface ConversationProps {
  talkId: Id;
  active: boolean;
  entryKey: string;
  /** Opens at this message. */
  at?: Id;
  /** An evening decides by itself when nothing is said: new messages first, then the place, afterwards the photos. */
  part?: Part;
}

export function Conversation({ talkId, active, entryKey, at, part: first }: ConversationProps) {
  const t = useT(copy);
  const heard = useRef<(event: TalkEvent) => void>(() => {});
  const line = useTalk(talkId, { active, onEvent: (event) => heard.current(event) });
  const { status, error, talk, retry } = line;
  useLight(entryKey, talk ? hueOf(talk.theme) : null);
  const back = <button type="button" className="t-circle" data-press="" aria-label={t('back')} onClick={() => { feel('dotyk'); void router.back(); }}><Icon name="back" size={21} weight={2.5} /></button>;
  if (!talk) {
    return (
      <div className="t-room">
        <section className="k-screen t-screen">
          <header className="t-head">{back}</header>
          <div className="t-alone">
            {status === 'loading' ? <Wait blocks={[0.4, 0.7, 0.4, 1.2, 0.4]} /> : isApiError(error, 'not_found') ? <Empty icon="chat" title={t('gone')} next={{ name: t('toCrew'), onPress: () => router.select('guest.crew') }}>{t('goneText')}</Empty> : <Trouble error={error} onAgain={retry} />}
          </div>
        </section>
      </div>
    );
  }
  return <Room talk={talk} line={line} heard={heard} active={active} entryKey={entryKey} back={back} at={at} first={first} />;
}

function Room({ talk, line, heard, active, entryKey, back, at, first }: { talk: TalkData; line: ReturnType<typeof useTalk>; heard: { current: (event: TalkEvent) => void }; active: boolean; entryKey: string; back: ReactNode; at: Id | undefined; first: Part | undefined }) {
  const t = useT(copy);
  const f = useFormat();
  const me = useMyId();
  const talkId = talk.id;
  const { items, doing, send, react, edit, remove, vote, closePoll, setEta, change, resend, discard, seen, recording, find, loadOlder } = line;
  const room = useRef<HTMLElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const list = useRef<ListHandle>(null);
  const composer = useRef<ComposerHandle>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const [reply, setReply] = useState<TalkMessage | null>(null);
  const [edited, setEdited] = useState<TalkMessage | null>(null);
  const [shown, setShown] = useState<Id | null>(null);
  const evening = talk.evening;
  const over = Boolean(evening && Date.parse(evening.revealAt) <= serverNow());
  const [part, setPart] = useState<Part>(() => (!evening ? 'chat' : first ?? (at || talk.unread ? 'chat' : over ? 'photos' : 'where')));
  const pair = talk.kind === 'pair';
  const mine = mineHue(me, talk.theme);
  const calls = useRef({ talk, items });
  calls.current = { talk, items };

  // What the lock screen has kept about this conversation is read now.
  useEffect(() => {
    if (active) notify.clear(talkId);
  }, [active, talkId]);

  heard.current = (event) => {
    switch (event.type) {
      case 'came':
        return void feel('przyszlo');
      case 'sent':
        return void feel(event.message.content.type === 'sticker' ? 'naklejka' : 'poszlo');
      case 'failed':
        return void feel('odmowa');
      case 'effect':
        if (sky.current) playEffect(event.effect, sky.current);
        return;
      case 'reaction':
        return void feel('reakcja');
      case 'draw':
        feel('losowanie');
        return stage.play(event.message.id);
      case 'pollClosed':
        return void feel('stempel');
      case 'arrived':
        feel('zgoda');
        return stage.play(event.message.id);
      default:
        return void feel('cofnij');
    }
  };

  /** A change that did not go through says why, on the spot. */
  const refused = useRef<(error: ApiError | null) => void>(() => {});
  const [trouble, setTrouble] = useState<ApiError | null>(null);
  refused.current = setTrouble;
  const settle = useCallback((done: Promise<{ ok: boolean; error?: ApiError | null }>) => void done.then((result) => { if (!result.ok && result.error) refused.current(result.error); }), []);

  const post = useCallback((draft: LocalDraft, more?: SendMore) => void requireSession(async () => { send(draft, more); }, 'crew'), [send]);
  const jump = useCallback((messageId: Id) => {
    const here = calls.current.items.find(({ message }) => message.id === messageId);
    if (here) return void list.current?.show(here.key);
    void find(messageId).then((key) => {
      if (key) requestAnimationFrame(() => requestAnimationFrame(() => list.current?.show(key)));
      else say(t('gone'));
    });
  }, [find, t]);
  const show = useCallback((messageId: Id) => {
    setPart('chat');
    requestAnimationFrame(() => jump(messageId));
  }, [jump]);
  useEffect(() => onShow(talkId, show), [talkId, show]);
  const opened = useRef(false);
  useEffect(() => {
    if (!at || opened.current) return;
    opened.current = true;
    jump(at);
  }, [at, jump]);

  // The server says who is in it again and again. Only a real change may draw every message anew.
  const crowd = talk.people.map(({ id, name, avatar }) => [id, name, JSON.stringify(avatar)].join()).join();
  const people = useMemo(() => new Map(talk.people.map((one) => [one.id, one])), [crowd]);
  /** Also an hour that was promised on a card outside. */
  const take = useCallback((id: Id) => remove(id).then((done) => { if (done.ok) forgetTold(id); return done; }), [remove]);
  const acts = useMemo<Acts>(() => ({
    talkId, pair, crew: talk.kind === 'crew', me, mine, canWrite: talk.can.write, people, jump, look: setShown,
    vote: (id, optionIds) => settle(vote(id, optionIds)), closePoll: (id) => settle(closePoll(id)), moveEta: (id, arriveAt) => settle(setEta(id, arriveAt).then((done) => { if (done.ok) moveTold(id, arriveAt); return done; })),
    never: (id) => { post({ type: 'text', text: tOf(coming)('neverText') }); settle(take(id)); },
    who: ({ id }) => sheets.open('talk-who', { talkId, messageId: id }), again: resend, drop: (key) => void discard(key), send: post,
  }), [talkId, pair, talk.kind, me, mine, talk.can.write, people, jump, vote, closePoll, setEta, take, resend, discard, post, settle]);

  const answer = useCallback((item: TalkItem) => {
    setEdited(null);
    setReply(item.message);
    composer.current?.focus();
  }, []);
  const heart = useCallback((item: TalkItem) => {
    const mineNow = item.message.reactions.find((one) => one.me)?.key;
    feel('reakcja');
    settle(react(item.message.id, mineNow === 'heart' ? null : 'heart'));
  }, [react, settle]);
  const hold = useCallback((next: Held) => {
    if (next.item.state === 'waiting' || next.item.message.content.type === 'info') return;
    setHeld(next);
  }, []);
  const add = async (step?: AddStep) => {
    const draft = await sheets.ask('talk-add', { talkId, ...(step && { step }) });
    if (draft) {
      post(draft, reply ? { replyTo: reply } as SendMore : undefined);
      setReply(null);
      list.current?.toEnd();
    }
  };

  const deedsFor = ({ message, state }: TalkItem): Deed[] => {
    const { content, id, me: own } = message;
    if (state === 'failed') return [];
    const text = content.type === 'text' ? content.text : content.type === 'photo' ? content.text : null;
    const gone = content.type === 'removed';
    const icon = (name: Parameters<typeof Icon>[0]['name']) => <Icon name={name} size={23} weight={2.1} />;
    const young = serverNow() - Date.parse(message.at) < TALK.editMin * 60_000;
    return [
      ...(talk.can.write && !gone ? [{ id: 'reply', name: t('reply'), sign: <Glyph name="reply" size={23} />, run: () => answer({ message } as TalkItem) }] : []),
      ...(text ? [{ id: 'copy', name: t('copy'), sign: <Glyph name="copy" size={23} />, run: () => void copyIt(text, t('copied')) }] : []),
      ...(canForward(message) ? [{ id: 'forward', name: t('forward'), sign: <Glyph name="forward" size={23} />, run: () => sheets.open('talk-to', { what: 'forward', id, from: talkId }) }] : []),
      ...(talk.can.write && !gone ? [{ id: 'pin', name: t(talk.pin?.id === id ? 'unpin' : 'pin'), sign: <Glyph name="thumbtack" size={23} />, run: () => settle(change('talks.pin', { messageId: talk.pin?.id === id ? null : id })) }] : []),
      ...(own && !gone && (content.type === 'text' || content.type === 'photo') && young ? [{ id: 'edit', name: t('edit'), sign: icon('edit'), run: () => { setReply(null); setEdited(message); } }] : []),
      { id: 'more', name: t('more'), sign: icon('info'), run: () => sheets.open('talk-who', { talkId, messageId: id }) },
      ...(own && !gone ? [{ id: 'remove', name: t('remove'), sure: t('removeSure'), sign: icon('trash'), run: () => settle(take(id)) }] : []),
    ];
  };

  /* ─── how high the lower part is: the list ends over it ─── */
  const foot = useRef<HTMLElement>(null);
  const head = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [low, high, host] = [foot.current, head.current, room.current];
    if (!host) return;
    const measure = () => {
      if (low) host.style.setProperty('--foot', `${low.offsetHeight}px`);
      if (high) host.style.setProperty('--top', `${high.offsetHeight}px`);
    };
    measure();
    const watch = new ResizeObserver(measure);
    if (low) watch.observe(low);
    if (high) watch.observe(high);
    return () => watch.disconnect();
  }, [part]);

  const photos = useMemo<TalkPhoto[]>(() => (shown ? items.flatMap(({ message: { id, no, at: when, author, me: own, content }, state }) => (content.type === 'photo' && state === 'sent' ? [{ messageId: id, no, at: when, author, me: own, photo: content.photo, text: content.text }] : [])) : []), [shown, items]);
  const names = doing.map(({ person }) => firstName(person.name));
  const busy = !doing.length ? null : doing.every(({ what }) => what === 'recording') && names[0] && doing.length === 1 ? t('recordingNow', { name: names[0] }) : doing.length === 1 ? t('typing', { name: names[0] ?? '' }) : doing.length === 2 ? t('typingTwo', { name: names[0] ?? '', other: names[1] ?? '' }) : t('typingMany', { count: doing.length });
  const others = talk.people.filter((one) => !one.me);
  const about = () => {
    feel('dotyk');
    router.push('guest.talk-about', { talkId });
  };
  const last = items.at(-1)?.message;
  const when = evening ? (over ? f.date(evening.startsAt) : f.daysAway(evening.startsAt, { now: serverNow() }) > 6 ? `${f.date(evening.startsAt, 'short')}, ${f.time(evening.startsAt)}` : f.moment(evening.startsAt, { now: serverNow() })) : null;
  const sub = busy ?? when ?? (pair ? null : t('joinText', { count: talk.members }).replace(/^.*?(\d+.*)$/, '$1'));
  const empty = !items.some(({ message }) => message.content.type !== 'info');
  const tail = useMemo(() => (doing.length ? <Doing who={doing.map(({ person }) => person)} said={busy ?? ''} pair={pair} /> : null), [doing, busy, pair]);
  const headOf = useMemo(() => <Start talk={talk} empty={empty} onAdd={(step) => void add(step)} onSend={post} />, [talk, empty, post]);
  const pinned = talk.pin;

  return (
    <ActsContext value={acts}>
      <div className="t-room" {...barwa(hueOf(talk.theme))}>
        <section ref={room} className="k-screen t-screen" data-kind={talk.kind} data-part={part} data-held={held ? '' : undefined} aria-label={talk.name}>
          <div className="t-lift">
            {part === 'chat' ? (
              <List
                ref={list} items={items} active={active} hasOlder={line.hasOlder} loadingOlder={line.loadingOlder} olderError={line.olderError} onOlder={loadOlder} onSeen={seen}
                onHold={hold} onReply={answer} onHeart={heart} canWrite={talk.can.write} head={headOf} tail={tail}
              />
            ) : (
              <div className="t-part" key={part}><Suspense fallback={<Wait blocks={[1, 1]} />}>{part === 'where' ? <Where roomId={talkId} active={active} /> : <Album roomId={talkId} entryKey={entryKey} active={active} />}</Suspense></div>
            )}
            {part === 'chat' ? (
              <footer ref={foot} className="t-foot">
                {trouble ? <Refused error={trouble} onClose={() => setTrouble(null)} /> : null}
                {talk.can.write ? (
                  <Composer ref={composer} talk={talk} reply={reply} edit={edited} answerable={Boolean(last && !last.me && last.content.type !== 'info')} onPlain={() => { setReply(null); setEdited(null); }}
                    onSend={(draft, more) => {
                      post(draft, { ...more, ...(reply && { replyTo: reply }) } as SendMore);
                      setReply(null);
                      list.current?.toEnd();
                    }}
                    onEdit={(message, text, mentions: TalkMention[]) => { setEdited(null); settle(edit(message.id, text, mentions)); }}
                    onAdd={(step) => void add(step)} onRecording={recording}
                  />
                ) : <p className="t-closed">{t(talk.closed === 'not_friends' ? 'notFriends' : 'cannotWrite')}</p>}
              </footer>
            ) : null}
          </div>
          <div ref={head} className="t-top-bar">
            <header className="t-head">
              {back}
              <button type="button" className="t-title" data-press="" aria-label={t('about', { name: talk.name })} onClick={about}>
                <strong data-long={talk.name.length > 13 || undefined}>{talk.name}</strong>
                {sub ? <small aria-live="polite" data-busy={busy ? '' : undefined}>{busy || pair ? null : <Twarze people={others} size={20} max={3} />}<span>{sub}</span>{talk.muted ? <Glyph name="quiet" size={14} /> : null}</small> : null}
              </button>
              <button type="button" className="t-mark" data-press="" tabIndex={-1} aria-hidden="true" onClick={about}><ZnakRozmowy talk={talk} size={42} /></button>
            </header>
            {evening ? <Pasek label={talk.name} value={part} onChange={setPart} height={46} options={[{ id: 'where', name: t('where'), icon: 'pin' }, { id: 'chat', name: t('chat'), icon: 'chat', ...(talk.unread && part !== 'chat' ? { note: t('newDown', { count: talk.unread }) } : {}) }, { id: 'photos', name: t('photos'), icon: 'camera' }]} /> : null}
            {pinned && part === 'chat' ? (
              <button type="button" className="t-pinned" data-press="" onClick={() => { feel('dotyk'); jump(pinned.id); }}>
                <Glyph name="thumbtack" size={18} /><span><b>{pinned.me ? t('you') : firstName(pinned.author.name || t('someone'))}</b><span>{wordsOf(pinned.content, f.locale) ?? t('photo')}</span></span>
              </button>
            ) : null}
          </div>
          <div ref={sky} className="t-sky" aria-hidden="true" />
          {held && room.current ? (
            <Ring held={held} room={room.current} mine={held.item.message.reactions.find((one) => one.me)?.key ?? null} deeds={held.item.state === 'failed' ? [{ id: 'again', name: t('again'), sign: <Icon name="refresh" size={23} />, run: () => resend(held.item.key) }, { id: 'drop', name: t('drop'), sign: <Icon name="trash" size={23} />, run: () => discard(held.item.key) }] : deedsFor(held.item)}
              onReact={held.item.state === 'sent' && talk.can.write && held.item.message.content.type !== 'removed' ? (key) => settle(react(held.item.message.id, key)) : null} onClose={() => setHeld(null)} />
          ) : null}
          {shown && photos.length ? <Viewer entryKey={entryKey} photos={photos} start={shown} onClose={() => setShown(null)} /> : null}
        </section>
      </div>
    </ActsContext>
  );
}

/** Why the last touch did nothing. It goes away by itself. */
function Refused({ error, onClose }: { error: ApiError; onClose(): void }) {
  const t = useT(copy);
  const problem = useProblem(error, serverNow());
  useEffect(() => {
    feel('odmowa');
    const timer = setTimeout(onClose, 5200);
    return () => clearTimeout(timer);
  }, [error]);
  return problem ? <p className="t-refused" role="alert"><span><b>{problem.title}</b> {problem.body}</span><button type="button" data-press="" aria-label={t('close')} onClick={onClose}><Icon name="close" size={16} weight={2.5} /></button></p> : null;
}

/** Somebody is writing: a line that waves, like a hand that writes. No blinking dots. */
function Doing({ who, said, pair }: { who: readonly { id: Id; name: string; avatar: TalkMessage['author']['avatar'] }[]; said: string; pair: boolean }) {
  return (
    <li className="t-row t-doing" role="status" aria-label={said}>
      <div className="t-line">
        {pair ? null : <span className="t-face">{who[0] ? <Twarz who={who[0]} size={30} /> : null}</span>}
        <span className="t-bubble" {...barwa({ id: who[0]?.id ?? '' })}><svg width="46" height="14" viewBox="0 0 46 14" aria-hidden="true"><g><path d="M-23 7q5.75-9 11.5 0t11.5 0 11.5 0 11.5 0 11.5 0 11.5 0" /></g></svg></span>
      </div>
    </li>
  );
}

/** Above the first message: what this is, and while it is empty also how to begin. */
function Start({ talk, empty, onAdd, onSend }: { talk: TalkData; empty: boolean; onAdd(step: AddStep): void; onSend(draft: LocalDraft): void }) {
  const t = useT(copy);
  const f = useFormat();
  const share = useShare();
  return (
    <div className="t-start" data-kind={talk.kind} data-empty={empty || undefined}>
      <ZnakRozmowy talk={talk} size={empty ? 104 : 72} />
      <strong>{empty ? talk.name : t('start')}</strong>
      {empty ? <p>{t(talk.kind === 'pair' ? 'startPair' : talk.kind === 'crew' ? 'startCrew' : 'startEvening')}</p> : null}
      {empty && talk.can.write ? (
        <span>
          <button type="button" data-press="" data-main="" onClick={() => onSend({ type: 'sticker', key: 'hello' })}>{t('wave')}</button>
          {talk.code && talk.kind !== 'pair' ? <button type="button" data-press="" onClick={() => { feel('dotyk'); void share(t(talk.kind === 'crew' ? 'inviteText' : 'inviteEvening', { name: talk.name }), makeLinkOf(talk)); }}>{t('invite')}</button> : <button type="button" data-press="" onClick={() => { feel('dotyk'); onAdd('place'); }}>{t('sendPlace')}</button>}
        </span>
      ) : null}
      <small>{talk.evening ? t('keepEvening', { date: f.date(new Date(Date.parse(talk.evening.revealAt) + ROOM.keepDays * 86_400_000).toISOString()) }) : t('keepDays')}</small>
    </div>
  );
}
