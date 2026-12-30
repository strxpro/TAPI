import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useSession } from '../../api';
import { makeLink } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, Eyebrow, Icon, Item, List, Person, Qr, say, SheetHead, TextButton, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { copyLink, halves, Refusal, sendLink, Trouble, useWords } from './parts';

export default function InviteSheet({ params }: SheetProps<'crew-invite'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const invite = useMutation('friends.invite', { reason: 'crew' });
  const asked = useRef(false);
  const [qr, setQr] = useState(false);
  const mine = params.kind === 'friend';
  const signedIn = Boolean(useSession()?.me?.termsAccepted);
  const friends = useQuery('friends.list', {}, { enabled: mine && signedIn });
  useEffect(() => {
    if (!mine || asked.current) return;
    asked.current = true;
    void invite.run({});
  }, [mine, invite]);

  const head = <SheetHead eyebrow={mine ? t('inviteKicker') : t('inviteCrew')} title={mine ? t('inviteTitle') : params.name} sub={t('inviteLead')} />;
  const code = mine ? invite.data?.code : params.code;
  if (!code) return <>{head}{invite.error ? <Trouble error={invite.error} height={380} onAgain={() => void invite.run({})} /> : <Wait blocks={[1.5, 0.7, 0.7, 0.7]} height={420} />}</>;
  const url = makeLink(params.kind, code);
  const text = mine ? t('inviteText') : t('inviteRoomText', { name: params.name });
  const since = friends.data?.slice(0, 3) ?? [];
  return (
    <>
      {head}
      <div className="cr-code k-rise">
        <div className="cr-code-top">
          <div><small>{t(mine ? 'yourCode' : 'roomCode')}</small><output key={code} className="k-quick" aria-label={code.split('').join(' ')}>{halves(code)}</output></div>
          <button type="button" data-press="" onClick={() => void copyLink(url, words.done.copied)}>{t('copyCode')}</button>
        </div>
        {qr ? <div className="cr-qr k-quick"><Qr value={url} size={208} label={t('qr')} /></div> : null}
        <div className="cr-code-foot">
          <button type="button" aria-expanded={qr} onClick={() => setQr(!qr)}><Icon name="qr" size={18} />{t(qr ? 'hideQr' : 'showQr')}</button>
          {mine && invite.data ? <span>{t('until', { date: f.date(invite.data.expiresAt, 'short') })}</span> : null}
        </div>
      </div>
      <Eyebrow>{t('how')}</Eyebrow>
      <ol className="cr-steps">
        <li><b>1</b><span><strong>{t('how1')}</strong>{t('how1t')}</span></li>
        <li><b>2</b><span><strong>{t('how2')}</strong>{t('how2t')}</span></li>
        <li><b>3</b><span><strong>{t(mine ? 'how3' : 'how3r')}</strong>{t(mine ? 'how3t' : 'how3rt')}</span></li>
      </ol>
      {since.length ? (
        <>
          <Eyebrow>{t('inCrew')}</Eyebrow>
          <List label={t('inCrew')}>
            {since.map((one) => <Item key={one.id} start={<Person name={one.name} id={one.id} avatar={one.avatar} size={36} silent />} sub={t('since', { date: f.date(one.since) })}>{one.name}</Item>)}
          </List>
        </>
      ) : null}
      {mine ? <div className="cr-renew"><TextButton disabled={invite.busy} onPress={async () => { const done = await invite.run({ renew: true }); if (done.ok) say(t('newLinkDone')); }}>{t('newLink')}</TextButton></div> : null}
      <Refusal error={invite.error} />
      <div className="cr-foot sheet-foot"><Button icon="share" onPress={() => void sendLink(text, url, words.done.copied)}>{t('sendLink')}</Button></div>
    </>
  );
}
