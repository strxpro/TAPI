/** Adding somebody: by the nick, by the QR on this phone, or by a link. The same sheet sends the link of one evening. */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useSession } from '../../api';
import { makeLink } from '../../api/contract';
import { cleanHandle, FRIENDS, isHandle } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Field, Person, Qr, say, SheetHead, TextButton, Wait } from '../../kit';
import { sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { copy } from './copy';
import { copyLink, halves, Refusal, sendLink, Trouble, useWords } from './parts';
import { Found } from './People';
import { words } from './words';
import './ekipa.css';

export default function InviteSheet({ params }: SheetProps<'crew-invite'>) {
  const t = useT(copy);
  const n = useT(words);
  const g = useWords();
  const invite = useMutation('friends.invite', { reason: 'crew' });
  const asked = useRef(false);
  const mine = params.kind === 'friend';
  const me = useSession()?.me;
  useEffect(() => {
    if (!mine || asked.current) return;
    asked.current = true;
    void invite.run({});
  }, [mine, invite]);

  const code = mine ? invite.data?.code : params.code;
  const url = code ? makeLink(params.kind, code) : '';
  const text = mine ? t('inviteText') : t('inviteRoomText', { name: params.name });
  return (
    <>
      <SheetHead title={mine ? n('addTitle') : params.name} />
      {mine ? <ByNick /> : null}
      {!code ? (invite.error ? <Trouble error={invite.error} height={300} onAgain={() => void invite.run({})} /> : <Wait blocks={[2]} height={300} />) : (
        <section className="zn-card k-rise" {...barwa(293)}>
          <div className="zn-card-qr"><Qr value={url} size={184} label={t('qr')} /></div>
          <div className="zn-card-who">
            <b>{mine ? (me?.name ?? '') : params.name}</b>
            {mine && me?.handle ? <span>@{me.handle}</span> : null}
            <button type="button" data-press="" aria-label={n('copyCodeOnly', { code: code.split('').join(' ') })} onClick={() => void copyLink(code, n('codeCopied'))}><output key={code}>{halves(code)}</output></button>
          </div>
        </section>
      )}
      {code ? (
        <>
          <p className="zn-note">{mine ? n('linkWorks', { days: FRIENDS.inviteDays, people: invite.data?.left ?? FRIENDS.inviteUses }) : n('linkRoom')}{mine ? <> {n('theyGet')}</> : null}</p>
          <div className="zn-two">
            <Button look="soft" onPress={() => void copyLink(url, g.done.copied)}>{n('copyLink')}</Button>
            <Button icon="share" onPress={() => void sendLink(text, url, g.done.copied)}>{t('sendLink')}</Button>
          </div>
        </>
      ) : null}
      {mine ? (
        <>
          <Sent />
          <div className="zn-two">
            <TextButton onPress={() => sheets.open('crew-code', {})}>{t('haveCode')}</TextButton>
            <TextButton disabled={invite.busy} onPress={async () => { const done = await invite.run({ renew: true }); if (done.ok) { feel('klocek'); say(t('newLinkDone')); } }}>{t('newLink')}</TextButton>
          </div>
          <Refusal error={code ? invite.error : null} />
          <ol className="zn-steps3" aria-label={n('steps')}>{(['step1', 'step2', 'step3'] as const).map((step, i) => <li key={step}><i aria-hidden="true">{i + 1}</i>{n(step)}</li>)}</ol>
        </>
      ) : null}
    </>
  );
}

/** A nick is found whole or not at all: nobody can be guessed letter by letter. */
function ByNick() {
  const t = useT(words);
  const [typed, setTyped] = useState('');
  const [asked, setAsked] = useState('');
  const handle = cleanHandle(typed);
  const found = useQuery('friends.find', { handle: asked }, { enabled: asked !== '' });
  const mine = asked !== '' && asked === handle;
  // Every nick is a question of its own, as soon as the last one was asked: nothing here waits for a button to come back.
  const look = () => {
    if (!isHandle(handle)) return feel('odmowa');
    feel('dotyk');
    if (mine) void found.refetch();
    else setAsked(handle);
  };
  return (
    <form className="zn-nick" onSubmit={(event) => { event.preventDefault(); look(); }}>
      <Field label={t('nick')} value={typed} onChange={setTyped} autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" maxLength={24}
        {...(typed.length > 2 && !isHandle(handle) && { error: t('nickShape') })} />
      {isHandle(handle) && (!mine || found.status === 'error') ? <Button icon="search" onPress={look}>{t('lookFor', { handle: `@${handle}` })}</Button> : null}
      {mine ? (found.status === 'loading' ? <Wait blocks={[0.7]} /> : found.status === 'error' ? <Refusal error={found.error} /> : found.data ? <Found one={found.data} /> : <p className="zn-none" role="status"><b>{t('noNick', { handle: `@${handle}` })}</b>{t('noNickText')}</p>) : null}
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
