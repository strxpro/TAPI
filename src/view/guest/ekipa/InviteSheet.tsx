/** Adding somebody: the QR on this phone, a link, or their nick or code in one field. The same sheet sends the link of one evening. */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '../../api';
import { makeLink } from '../../api/contract';
import { cleanHandle, FRIENDS, isHandle } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Field, Person, Qr, say, SheetHead, TextButton, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { codeIn, whereTo } from './code';
import { copy } from './copy';
import { copyLink, halves, Refusal, sendLink, Trouble, useWords } from './parts';
import { HUE } from './part';
import { Nick } from './People';
import { words } from './words';
import './ekipa.css';

export default function InviteSheet({ params, close }: SheetProps<'crew-invite'>) {
  const t = useT(copy);
  const n = useT(words);
  const g = useWords();
  const invite = useMutation('friends.invite', { reason: 'crew' });
  const asked = useRef(false);
  const mine = params.kind === 'friend';
  useEffect(() => {
    if (!mine || asked.current) return;
    asked.current = true;
    void invite.run({});
  }, [mine, invite]);

  const code = mine ? invite.data?.code : params.code;
  const url = code ? makeLink(params.kind, code) : '';
  const text = mine ? t('inviteText') : t('inviteRoomText', { name: params.name });
  return (
    <div className="zn-invites">
      <SheetHead title={mine ? n('addTitle') : params.name} />
      {!code ? (invite.error ? <Trouble error={invite.error} height={300} onAgain={() => void invite.run({})} /> : <Wait blocks={[2, 0.6]} height={300} />) : (
        <>
          <section className="zn-card k-rise" {...barwa(HUE)}>
            <div className="zn-card-qr"><Qr value={url} size={184} label={t('qr')} /></div>
            <div className="zn-card-who">
              <b>{n('showCode')}</b>
              <button type="button" data-press="" aria-label={n('copyCodeOnly', { code: code.split('').join(' ') })} onClick={() => void copyLink(code, n('codeCopied'))}><output key={code}>{halves(code)}</output></button>
            </div>
          </section>
          <div className="zn-send">
            <Button icon="share" onPress={() => void sendLink(text, url, g.done.copied)}>{t('sendLink')}</Button>
            <Button look="soft" onPress={() => void copyLink(url, g.done.copied)}>{n('copyLink')}</Button>
          </div>
        </>
      )}
      {mine ? <ByNick onLeave={close} /> : null}
      {mine ? <Sent /> : null}
      {code ? (
        <footer className="zn-note">
          <p>{mine ? `${n('linkWorks', { days: FRIENDS.inviteDays, people: invite.data?.left ?? FRIENDS.inviteUses })} ${n('theyGet')}` : n('linkRoom')}</p>
          {mine ? <TextButton disabled={invite.busy} onPress={async () => { const done = await invite.run({ renew: true }); if (done.ok) { feel('klocek'); say(t('newLinkDone')); } }}>{t('newLink')}</TextButton> : null}
          <Refusal error={mine ? invite.error : null} />
        </footer>
      ) : null}
    </div>
  );
}

/** One field for whatever they gave me. A nick is found whole or not at all: nobody can be guessed letter by letter. */
function ByNick({ onLeave }: { onLeave(): void }) {
  const t = useT(words);
  const [typed, setTyped] = useState('');
  const [asked, setAsked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [none, setNone] = useState(false);
  const code = codeIn(typed);
  const handle = cleanHandle(typed);
  const nick = isHandle(handle);
  const look = async () => {
    if (busy) return;
    if (!code && !nick) return feel('odmowa');
    feel('dotyk');
    setNone(false);
    // Eight signs may be a code or a nick: the code is asked for first.
    if (code) {
      setBusy(true);
      const go = await whereTo(code);
      setBusy(false);
      if (go) { onLeave(); return go(); }
      if (!nick) { feel('odmowa'); return setNone(true); }
    }
    setAsked(handle);
  };
  return (
    <form className="zn-nick" onSubmit={(event) => { event.preventDefault(); void look(); }}>
      <Field label={t('nickOrCode')} value={typed} onChange={(next) => { setTyped(next); setNone(false); }} autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" maxLength={80}
        {...(none ? { error: t('noCode') } : typed.length > 2 && !code && !nick && { error: t('nickShape') })} />
      {(code || nick) && asked !== handle ? <Button icon="search" busy={busy} onPress={() => void look()}>{nick ? t('lookFor', { handle: `@${handle}` }) : t('openCode')}</Button> : null}
      {nick && asked === handle ? <Nick handle={handle} /> : null}
    </form>
  );
}

/** My requests that wait. A refused one waits like any other. */
function Sent() {
  const t = useT(words);
  const f = useFormat();
  const mine = useQuery('friends.asks').data?.mine ?? [];
  const cancel = useMutation('friends.cancelAsk', { onSuccess: () => feel('cofnij') });
  if (!mine.length) return null;
  return (
    <section className="zn-sheetpart">
      <h2>{t('sentAsks')}</h2>
      <ul>{mine.map(({ id, person, handle, at }) => <li key={id}><Person name={person.name} id={person.id} avatar={person.avatar} size={42} silent /><span><b>{person.name}</b><small>{handle ? `@${handle}, ` : ''}{f.date(at, 'short')}</small></span><TextButton disabled={cancel.busy} label={t('takeBackFrom', { name: person.name })} onPress={() => void cancel.run({ askId: id })}>{t('takeBack')}</TextButton></li>)}</ul>
      <Refusal error={cancel.error} />
    </section>
  );
}
