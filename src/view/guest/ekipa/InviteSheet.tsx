import { useEffect, useRef } from 'react';
import { useMutation } from '../../api';
import { makeLink } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Line, Qr, say, Stack, Text, Wait, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { copyLink, halves, Refusal, sendLink, SheetTitle, Trouble, useWords } from './parts';

export default function InviteSheet({ params }: SheetProps<'crew-invite'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const invite = useMutation('friends.invite', { reason: 'crew' });
  const asked = useRef(false);
  const mine = params.kind === 'friend';
  useEffect(() => {
    if (!mine || asked.current) return;
    asked.current = true;
    void invite.run({});
  }, [mine, invite]);

  const code = mine ? invite.data?.code : params.code;
  if (!code) {
    return (
      <>
        <SheetTitle>{t('inviteCrew')}</SheetTitle>
        {invite.error ? <Trouble error={invite.error} height={380} onAgain={() => void invite.run({})} /> : <Stack height={420}><Wait blocks={[2.6, 0.8, 0.7]} /></Stack>}
      </>
    );
  }
  const url = makeLink(params.kind, code);
  const text = mine ? t('inviteText') : t('inviteRoomText', { name: params.name });
  return (
    <>
      <SheetTitle>{mine ? t('inviteCrew') : params.name}</SheetTitle>
      <Stack>
        <Block tone="lime" grow={0} pad="20px 20px 14px">
          <div style={{ display: 'grid', placeItems: 'center' }}><Qr value={url} size={228} label={t('qr')} /></div>
          <Word height={64} align="middle" valign="middle" label={code.split('').join(' ')} style={{ marginTop: 10 }}>{halves(code)}</Word>
          {mine && invite.data ? <Text kind="note" align="middle" style={{ marginTop: 4 }}>{t('until', { date: f.date(invite.data.expiresAt) })}</Text> : null}
        </Block>
        <Block tone="active" height={104} pad="16px 22px" onPress={() => void sendLink(text, url, words.done.copied)}><Word align="middle" valign="middle">{t('sendLink')}</Word></Block>
        <Line height={64}>
          <Button tone="block" size="small" grow={1} onPress={() => void copyLink(url, words.done.copied)}>{t('copyCode')}</Button>
          {mine ? <Button tone="block" size="small" grow={1} busy={invite.busy} onPress={async () => { const done = await invite.run({ renew: true }); if (done.ok) say(t('newLinkDone')); }}>{t('newLink')}</Button> : null}
        </Line>
        {invite.error ? <Refusal error={invite.error} /> : null}
      </Stack>
    </>
  );
}
