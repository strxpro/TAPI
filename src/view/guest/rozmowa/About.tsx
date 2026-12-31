/** Everything about one conversation, in one place: who is in it, how it looks, how loud it is and the way out. */
import { useState, type ReactNode } from 'react';
import type { Id, Talk } from '../../api/contract';
import { data, isApiError, useMutation, useQuery, useTalk, type ApiError } from '../../api';
import { asApiError } from '../../api/client';
import { TEXT } from '../../config/business';
import { getPhoto, open } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { Button, Empty, feel, Field, Icon, say, SwitchRow, Wait, type IconName } from '../../kit';
import { router, sheets } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { copy } from './copy';
import { Glyph } from './glyphs';
import { showIn } from './jump';
import { Colours, Signs } from './Looks';
import { hueOf, makeLinkOf, Odmowa, serverNow, Trouble, Twarz, useShare, ZnakRozmowy } from './parts';
import './talk.css';

type Change = ReturnType<typeof useTalk>['change'];

export default function About({ params: { talkId }, entryKey, active }: ScreenProps<'guest.talk-about'>) {
  const t = useT(copy);
  const { talk, status, error, retry, change } = useTalk(talkId, { active });
  useLight(entryKey, talk ? hueOf(talk.theme) : null);
  return (
    <div className="t-room" {...(talk && barwa(hueOf(talk.theme)))}>
      <section className="k-screen t-page">
        <div className="t-page-view" data-scroller="">
          <header className="t-head"><button type="button" className="t-circle" data-press="" aria-label={t('back')} onClick={() => { feel('dotyk'); void router.back(); }}><Icon name="back" size={21} weight={2.5} /></button></header>
          {talk ? <Inside talk={talk} change={change} /> : status === 'loading' ? <Wait blocks={[1.6, 0.6, 1]} /> : isApiError(error, 'not_found') ? <Empty icon="chat" title={t('gone')} next={{ name: t('toCrew'), onPress: () => router.select('guest.crew') }}>{t('goneText')}</Empty> : <Trouble error={error} onAgain={retry} />}
        </div>
      </section>
    </div>
  );
}

function Inside({ talk, change }: { talk: Talk; change: Change }) {
  const t = useT(copy);
  const f = useFormat();
  const share = useShare();
  const [error, setError] = useState<{ at: string; error: ApiError } | null>(null);
  const [open_, setOpen] = useState<'mute' | 'look' | null>(null);
  const pair = talk.kind === 'pair';
  /** Which part said no: the words stand under it. */
  const ask = (at: string, done: Promise<{ ok: boolean; error?: ApiError | null }>) => void done.then((result) => {
    setError(result.ok || !result.error ? null : { at, error: result.error });
    if (!result.ok && result.error) feel('odmowa');
  });
  const no = (at: string): ReactNode => (error?.at === at ? <Odmowa error={error.error} /> : null);
  const prefs = (at: string, args: Omit<Parameters<typeof change<'talks.setPrefs'>>[1], 'talkId'>) => ask(at, change('talks.setPrefs', args as never));
  const search = async () => {
    const found = await sheets.ask('talk-search', { talkId: talk.id });
    if (!found) return;
    showIn(talk.id, found.messageId);
    void router.back();
  };
  const tools: { id: string; name: string; sign: ReactNode; on?: boolean; run(): void }[] = [
    { id: 'search', name: t('search'), sign: <Icon name="search" size={24} weight={2.2} />, run: () => void search() },
    { id: 'gallery', name: t('gallery'), sign: <Icon name="image" size={24} weight={2.1} />, run: () => router.push('guest.talk-photos', { talkId: talk.id }) },
    { id: 'mute', name: t(talk.muted ? 'ring' : 'mute'), sign: talk.muted ? <Glyph name="quiet" size={24} /> : <Icon name="bell" size={24} weight={2.1} />, on: Boolean(talk.muted), run: () => (talk.muted ? prefs('mute', { mute: null }) : setOpen(open_ === 'mute' ? null : 'mute')) },
    ...(talk.code ? [{ id: 'invite', name: t('call'), sign: <Icon name="share" size={24} weight={2.1} />, run: () => void share(t(talk.kind === 'crew' ? 'inviteText' : 'inviteEvening', { name: talk.name }), makeLinkOf(talk)) }] : []),
  ];
  const muted = talk.muted ? (talk.muted.until ? t('mutedUntil', { when: f.moment(talk.muted.until, { now: serverNow() }) }) : t('mutedAlways')) : null;
  return (
    <>
      <div className="t-about"><ZnakRozmowy talk={talk} size={128} /><h1 data-long={talk.name.length > 13 || undefined}>{talk.name}</h1>{talk.evening ? <p>{f.moment(talk.evening.startsAt, { now: serverNow() })}</p> : null}{muted ? <p><Glyph name="quiet" size={15} /> {muted}</p> : null}</div>
      <div className="t-tools">
        {tools.map(({ id, name, sign, on, run }) => <button key={id} type="button" data-press="" data-tool={id} aria-pressed={on} onClick={() => { feel('dotyk'); run(); }}>{sign}<b>{name}</b></button>)}
      </div>
      {open_ === 'mute' && !talk.muted ? <div className="t-quick" role="group" aria-label={t('mute')}>{(['hour', 'morning', 'always'] as const).map((mute) => <button key={mute} type="button" data-press="" onClick={() => { feel('stempel'); setOpen(null); prefs('mute', { mute }); }}>{t(mute === 'hour' ? 'muteHour' : mute === 'morning' ? 'muteMorning' : 'muteAlways')}</button>)}</div> : null}
      {no('mute')}
      {pair ? null : <People talk={talk} />}
      {talk.can.edit || pair ? <Look talk={talk} change={(at, method, args) => ask(at, change(method, args as never))} no={no} /> : null}
      <section className="t-card">
        <h2 className="t-h">{t('sound')}</h2>
        {pair ? null : <SwitchRow sub={t('mentionsSub')} value={talk.mentionsRing} onChange={(mentionsRing) => prefs('ring', { mentionsRing })}>{t('mentions')}</SwitchRow>}
        <SwitchRow sub={t('receiptsSub')} value={talk.receipts} onChange={(receipts) => prefs('ring', { receipts })}>{t('receipts')}</SwitchRow>
        <SwitchRow value={talk.pinned} onChange={(pinned) => prefs('ring', { pinned })}>{t('pinTalk')}</SwitchRow>
        {error?.at === 'ring' && isApiError(error.error, 'limit') ? <p className="t-refusal" role="alert">{t('pinnedFull')}</p> : no('ring')}
        <Night />
      </section>
      <Leave talk={talk} />
    </>
  );
}

/* ─────────────────────────────────────────────────────────────── the people ── */

function People({ talk }: { talk: Talk }) {
  const t = useT(copy);
  const [shown, setShown] = useState<Id | null>(null);
  const [sure, setSure] = useState<'out' | 'link' | null>(null);
  const out = useMutation('talks.removePerson', { onSuccess: () => { feel('cofnij'); setShown(null); setSure(null); } });
  const renew = useMutation('talks.renewCode', { onSuccess: () => { feel('zgoda'); say(t('newLinkDone')); setSure(null); } });
  const pair = useMutation('talks.openPair');
  const friends = useQuery('friends.list');
  const one = talk.people.find(({ id }) => id === shown);
  const owner = talk.people.some(({ me, owner: own }) => me && own);
  return (
    <section className="t-card">
      <h2 className="t-h">{t('people')}</h2>
      <div className="t-heads" role="group">
        {talk.people.map((person) => (
          <button key={person.id} type="button" data-press="" aria-expanded={shown === person.id} disabled={person.me} {...barwa({ id: person.id })} onClick={() => { feel('dotyk'); setSure(null); setShown(shown === person.id ? null : person.id); }}>
            <span><Twarz who={person} size={54} rim /></span><b>{person.me ? t('you') : person.name.split(' ')[0]}</b>{person.owner ? <small>{t('owner')}</small> : null}
          </button>
        ))}
        {talk.can.add && talk.kind === 'crew' ? <button type="button" data-press="" data-add="" onClick={() => { feel('dotyk'); sheets.open('talk-people', { talkId: talk.id }); }}><span><i><Icon name="plus" size={24} weight={2.4} /></i></span><b>{t('add')}</b></button> : null}
      </div>
      {one ? (
        sure === 'out' ? <Sure title={t('takeOutAsk', { name: one.name })} yes={t('takeOut')} busy={out.busy} error={out.error} onYes={() => void out.run({ talkId: talk.id, personId: one.id })} onNo={() => setSure(null)} /> : (
          <div className="t-quick" data-wrap="" role="group" aria-label={one.name}>
            {friends.data?.some(({ id }) => id === one.id) ? <button type="button" data-press="" disabled={pair.busy} onClick={() => { feel('dotyk'); void pair.run({ personId: one.id }).then((done) => { if (done.ok) router.push('guest.talk', { talkId: done.value.id }); }); }}><Icon name="chat" size={18} />{t('writeTo')}</button> : null}
            <button type="button" data-press="" onClick={() => { feel('dotyk'); sheets.open('crew-person', { personId: one.id }); }}><Icon name="user" size={18} />{one.name}</button>
            {talk.can.removePeople ? <button type="button" data-press="" onClick={() => { feel('opor'); setSure('out'); }}><Icon name="out" size={18} />{t('takeOut')}</button> : null}
          </div>
        )
      ) : null}
      {talk.kind === 'crew' && owner && talk.code ? (
        sure === 'link' ? <Sure title={t('newLinkAsk')} yes={t('newLink')} busy={renew.busy} error={renew.error} onYes={() => void renew.run({ talkId: talk.id })} onNo={() => setSure(null)} />
          : <button type="button" className="t-morebtn" data-press="" onClick={() => { feel('dotyk'); setSure('link'); }}>{t('newLink')}</button>
      ) : null}
    </section>
  );
}

function Sure({ title, text, yes, busy, error, onYes, onNo }: { title: string; text?: string; yes: string; busy: boolean; error: ApiError | null; onYes(): void; onNo(): void }) {
  const t = useT(copy);
  return <div className="t-sure" role="alertdialog" aria-label={title}><h2>{title}</h2>{text ? <p>{text}</p> : null}<div className="t-pairbtn"><Button look="soft" size="small" onPress={onNo}>{t('cancel')}</Button><Button size="small" busy={busy} onPress={onYes}>{yes}</Button></div><Odmowa error={error} /></div>;
}

/* ─────────────────────────────────────────────────────────── how it looks ── */

function Look({ talk, change, no }: { talk: Talk; change(at: string, method: 'talks.update', args: { name?: string; picture?: null | Awaited<ReturnType<typeof data.engine.media.upload>>; sign?: Talk['sign']; theme?: Talk['theme'] }): void; no(at: string): ReactNode }) {
  const t = useT(copy);
  const [name, setName] = useState(talk.name);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<ApiError | null>(null);
  const pair = talk.kind === 'pair';
  const rename = () => {
    const next = name.trim();
    if (next && next !== talk.name) change('look', 'talks.update', { name: next });
    else setName(talk.name);
  };
  const picture = async () => {
    if (busy) return;
    setBusy(true);
    setBad(null);
    try {
      const shot = await getPhoto({ from: 'library' });
      if (shot.status === 'denied') say(t('libraryOff'), { action: t('settings'), undo: () => void open.settings() });
      if (shot.status === 'photo') change('look', 'talks.update', { picture: await data.engine.media.upload(shot.file, 'talk_picture') });
    } catch (error) {
      setBad(asApiError(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="t-card">
      <h2 className="t-h">{t('look')}</h2>
      {pair ? null : <Field label={t('name')} value={name} maxLength={TEXT.roomName} onChange={setName} onBlur={rename} enterKeyHint="done" onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />}
      <Colours value={talk.theme} onChange={(theme) => change('look', 'talks.update', { theme })} />
      {pair ? null : (
        <>
          {talk.picture ? null : <Signs value={talk.sign} onChange={(sign) => change('look', 'talks.update', { sign })} />}
          <div className="t-quick" data-wrap="">
            <button type="button" data-press="" aria-busy={busy} onClick={() => { feel('dotyk'); void picture(); }}><Icon name="image" size={18} />{t('newPic')}</button>
            {talk.picture ? <button type="button" data-press="" onClick={() => { feel('cofnij'); change('look', 'talks.update', { picture: null }); }}><Icon name="close" size={18} />{t('noPic')}</button> : null}
          </div>
        </>
      )}
      <Odmowa error={bad} />{no('look')}
    </section>
  );
}

/* ─────────────────────────────────────────────────────── the quiet at night ── */

const HOURS = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, '0')}:00`);
/** Of the person, not of this conversation: it says so by its name, and it is the same switch wherever it stands. */
function Night() {
  const t = useT(copy);
  const f = useFormat();
  const night = useQuery('talks.night');
  const set = useMutation('talks.setNight', { optimistic: (change, args) => change('talks.night', (now) => ({ ...now, ...args })) });
  if (!night.data) return null;
  const { on, from, to } = night.data;
  const step = (key: 'from' | 'to', by: number) => {
    const at = (HOURS.indexOf(`${night.data[key].slice(0, 2)}:00`) + by + 24) % 24;
    if (HOURS[at] === night.data[key === 'from' ? 'to' : 'from']) return void feel('opor');
    feel('przeskok');
    void set.run({ [key]: HOURS[at] });
  };
  const Hour = ({ of, name, at }: { of: 'from' | 'to'; name: string; at: string }) => (
    <span className="t-hour"><small>{name}</small><button type="button" data-press="" aria-label={`${name}: ${t('sooner')}`} onClick={() => step(of, -1)}><Icon name={'minus' satisfies IconName} size={18} weight={2.5} /></button><b>{f.time(at)}</b><button type="button" data-press="" aria-label={`${name}: ${t('later')}`} onClick={() => step(of, 1)}><Icon name="plus" size={18} weight={2.5} /></button></span>
  );
  return (
    <>
      <SwitchRow sub={t('nightSub')} value={on} onChange={(next) => void set.run({ on: next })}>{t('night')}</SwitchRow>
      {on ? <div className="t-night"><Hour of="from" name={t('nightFrom')} at={from} /><Hour of="to" name={t('nightTo')} at={to} /></div> : null}
      <Odmowa error={set.error} />
    </>
  );
}

/* ───────────────────────────────────────────────────────────────── the way out ── */

function Leave({ talk }: { talk: Talk }) {
  const t = useT(copy);
  const [sure, setSure] = useState(false);
  const pair = talk.kind === 'pair';
  const leave = useMutation('talks.leave', { onSuccess: () => {
    feel('cofnij');
    router.select('guest.crew');
    router.pop(router.nav.stacks['guest.crew'].length - 1);
  } });
  return sure ? (
    <Sure title={t(pair ? 'leavePairAsk' : 'leaveAsk')} {...(talk.kind !== 'evening' && { text: t(pair ? 'leavePairText' : 'leaveCrew') })} yes={t(pair ? 'clearYes' : 'leaveYes')} busy={leave.busy} error={leave.error} onYes={() => void leave.run({ talkId: talk.id })} onNo={() => setSure(false)} />
  ) : (
    <button type="button" className="t-leave" data-press="" onClick={() => { feel('opor'); setSure(true); }}><Icon name="out" size={20} weight={2.2} />{t(pair ? 'leavePair' : talk.kind === 'evening' ? 'leaveEvening' : 'leave')}</button>
  );
}
