import { useState } from 'react';
import { data } from '../../api';
import { isApiError, parseLink, type InvitePreview } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Digits, SheetHead } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { Gap } from './parts';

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
    // The third kind, a standing crew, answers from the conversations.
    const crew = tries.some(({ answer }) => answer.ok) ? null : await data.ask('talks.preview', { code: typed });
    setBusy(false);
    if (crew?.ok) {
      close();
      return router.push('guest.talk-join', { code: typed });
    }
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
      <SheetHead title={t('haveCode')} sub={t('codeText')} />
      <Gap>
        <Digits label={t('code')} letters length={8} value={code} onChange={change} onDone={(typed) => void open(typed)} busy={busy} error={wrong} autoFocus />
      </Gap>
    </>
  );
}
