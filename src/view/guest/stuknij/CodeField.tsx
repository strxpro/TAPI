/** Eight characters under the QR code. The eighth one asks; a wrong code stays to be corrected. */
import { useState, type ClipboardEvent } from 'react';
import { useAsk, useProblem } from '../../api';
import { cleanCode, isApiError, parseLink } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Button, Digits, feel } from '../../kit';
import { copy } from './copy';

export const LENGTH = 8;

interface Props {
  onFound(code: string): void;
  /** How many characters stand there: the ring of dots on the screen fills with them. */
  onCount?(count: number): void;
  onBusy?(busy: boolean): void;
  autoFocus?: boolean;
  /** Its own button under the fields, for a sheet. Otherwise a button comes only when something went wrong. */
  button?: boolean;
}

export function CodeField({ onFound, onCount, onBusy, autoFocus = false, button = false }: Props) {
  const t = useT(copy);
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState<unknown>(null);
  const look = useAsk('tap.preview');
  const problem = useProblem(wrong);

  const check = async (typed: string) => {
    if (typed.length < LENGTH || look.busy) return;
    setWrong(null);
    onBusy?.(true);
    const found = await look.run({ code: typed });
    onBusy?.(false);
    // Closed, switched off, too soon: the next screen says it, next to the venue.
    if (found.ok || !found.error || (!isApiError(found.error, 'not_found') && !isApiError(found.error, 'offline') && !isApiError(found.error, 'server'))) {
      setCode('');
      onCount?.(0);
      return onFound(typed);
    }
    feel('odmowa');
    setWrong(found.error);
  };
  const change = (next: string) => {
    setWrong(null);
    setCode(next);
    onCount?.(next.length);
  };
  /** A whole address copied from somewhere, not only the characters. */
  const paste = (event: ClipboardEvent) => {
    const link = parseLink(event.clipboardData.getData('text'));
    if (link?.kind !== 'stand') return;
    event.preventDefault();
    change(cleanCode(link.code).slice(0, LENGTH));
    void check(link.code);
  };
  const unknown = isApiError(wrong, 'not_found');
  return (
    <div className="sk-field" onPasteCapture={paste}>
      <Digits letters length={LENGTH} label={t('codeLabel')} value={code} onChange={change} onDone={(full) => void check(full)} busy={look.busy} autoFocus={autoFocus} error={wrong ? (unknown ? t('unknown') : problem?.body) : undefined} />
      {button || (wrong && !unknown) ? (
        <Button busy={look.busy} disabled={code.length < LENGTH} onPress={() => void check(code)}>{code.length < LENGTH ? t('codeShort', { count: LENGTH - code.length }) : wrong && !unknown ? t('retry') : t('check')}</Button>
      ) : null}
    </div>
  );
}
