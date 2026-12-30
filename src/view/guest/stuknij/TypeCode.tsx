import { useState, type ClipboardEvent } from 'react';
import { useAsk, useProblem } from '../../api';
import { cleanCode, isApiError, parseLink } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Button, Digits, feel, Text, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';

const LENGTH = 8;

export default function TypeCode({ close }: SheetProps<'type-code'>) {
  const t = useT(copy);
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState<unknown>(null);
  const look = useAsk('tap.preview');
  const problem = useProblem(wrong);

  const check = async (typed: string) => {
    if (typed.length < LENGTH || look.busy) return;
    setWrong(null);
    const found = await look.run({ code: typed });
    // Closed, switched off, too soon: the next screen says it, next to the venue.
    if (found.ok || !found.error || (!isApiError(found.error, 'not_found') && !isApiError(found.error, 'offline') && !isApiError(found.error, 'server'))) {
      return close({ code: typed });
    }
    feel('odmowa');
    setWrong(found.error);
  };
  const change = (next: string) => {
    setWrong(null);
    setCode(next);
  };
  /** A whole address copied from somewhere, not only the characters. */
  const paste = (event: ClipboardEvent) => {
    const link = parseLink(event.clipboardData.getData('text'));
    if (link?.kind !== 'stand') return;
    event.preventDefault();
    change(cleanCode(link.code).slice(0, LENGTH));
    void check(link.code);
  };

  return (
    <div className="tap-type" onPasteCapture={paste}>
      <Word heading={2} height={96} style={{ margin: '4px 74px 18px 12px' }}>{t('codeTitle')}</Word>
      <Digits letters length={LENGTH} label={t('codeLabel')} value={code} onChange={change} onDone={(full) => void check(full)} busy={look.busy} autoFocus
        error={wrong ? (isApiError(wrong, 'not_found') ? t('unknown') : problem?.body) : undefined} />
      {wrong ? null : <Text kind="note" className="tap-hint">{t('codeWhere')}</Text>}
      <Button tone="action" busy={look.busy} disabled={code.length < LENGTH} onPress={() => void check(code)}>{t('check')}</Button>
    </div>
  );
}
