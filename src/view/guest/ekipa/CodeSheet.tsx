import { useState } from 'react';
import { data } from '../../api';
import { isApiError, parseLink, type InvitePreview } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Digits, Text } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { Gap, SheetTitle } from './parts';

/** One field for both kinds of invitation: a person does not know which one they were given. */
export default function CodeSheet({ close }: SheetProps<'crew-code'>) {
  const t = useT(copy);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);

  const open = async (typed: string) => {
    if (busy) return;
    setBusy(true);
    setWrong(null);
    const tries = await Promise.all((['room', 'friend'] as const).map(async (kind: InvitePreview['kind']) => ({ kind, answer: await data.ask('invites.preview', { kind, code: typed }) })));
    setBusy(false);
    // An invitation that ran out is still an invitation: its own screen says what now.
    const found = tries.find(({ answer }) => answer.ok) ?? tries.find(({ answer }) => !answer.ok && !isApiError(answer.error, 'not_found'));
    if (!found) return setWrong(t('codeWrong'));
    close();
    router.push('guest.invite', { kind: found.kind, code: typed });
  };
  const change = (next: string) => {
    const link = parseLink(next);
    setWrong(null);
    setCode(link ? link.code : next);
  };
  return (
    <>
      <SheetTitle>{t('haveCode')}</SheetTitle>
      <Gap>
        <Text kind="body" style={{ padding: '0 14px 6px' }}>{t('codeText')}</Text>
        <Digits label={t('code')} letters length={8} value={code} onChange={change} onDone={(typed) => void open(typed)} busy={busy} error={wrong} autoFocus />
      </Gap>
    </>
  );
}
