import { useEffect, useRef, useState } from 'react';
import { parseLink } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Digits, SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { CODE_LENGTH, whereTo } from './code';
import { copy } from './copy';
import { Gap } from './parts';

/** The code alone: for somebody without an account, and from the „+” of the conversations. */
export default function CodeSheet({ close }: SheetProps<'crew-code'>) {
  const t = useT(copy);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const field = useRef<HTMLDivElement>(null);
  // Not `autoFocus`: a sheet that is already loaded takes the focus for itself right after the field got it.
  useEffect(() => field.current?.querySelector('input')?.focus({ preventScroll: true }), []);

  const open = async (typed: string) => {
    if (busy) return;
    setBusy(true);
    setWrong(null);
    const go = await whereTo(typed);
    setBusy(false);
    if (!go) return setWrong(t('codeWrong'));
    close();
    go();
  };
  const change = (next: string) => {
    setWrong(null);
    setCode(parseLink(next)?.code ?? next);
  };
  return (
    <>
      <SheetHead title={t('haveCode')} sub={t('codeText')} onClose={() => close()} />
      <Gap>
        <div ref={field}><Digits label={t('code')} letters length={CODE_LENGTH} value={code} onChange={change} onDone={(typed) => void open(typed)} busy={busy} error={wrong} /></div>
      </Gap>
    </>
  );
}
