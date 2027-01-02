/**
 * All that a new account needs, on one page: the name, the age, the terms. When the terms have changed, only the terms.
 */
import { useEffect, useRef, useState } from 'react';
import { suggestedName } from '../../api';
import type { Session } from '../../api/contract';
import { Button, SheetHead } from '../../kit';
import { useT } from '../../i18n/core';
import type { DocId } from '../../legal';
import { copy } from './copy';
import { Doc } from './Doc';
import { cleanName, NAME_MOST, useTicks } from './entry';
import { Live } from './Live';
import { steps } from './start/copy';

export function Consents({ session, onDone }: { session: Session; onDone(name?: string): void }) {
  const t = useT(copy);
  const s = useT(steps);
  /** As it was when the page opened: the name comes with the yes, and the page must not change under the finger. */
  const [known] = useState(() => Boolean(session.me?.name));
  const [name, setName] = useState(() => session.me?.name || suggestedName());
  const [wrong, setWrong] = useState<string | null>(null);
  const [doc, setDoc] = useState<DocId | null>(null);
  const ticks = useTicks(session, setDoc);
  const send = async () => {
    const clean = cleanName(name);
    if (!clean || clean.length > NAME_MOST) return setWrong(t('nameWrong', { max: NAME_MOST }));
    if (await ticks.send(known ? null : clean)) onDone(known ? undefined : clean);
  };
  // A step inside an open sheet: the frame has already put the cursor once, in the first step.
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true }), []);
  return (
    <>
      {doc ? <Doc id={doc} onBack={() => setDoc(null)} /> : null}
      {/* It stays: what was ticked and typed is there after reading. */}
      <form ref={form} className="we" hidden={doc !== null} noValidate onSubmit={(event) => { event.preventDefault(); void send(); }}>
        {known ? <SheetHead title={t('newTerms')} sub={t('newTermsText')} /> : <SheetHead title={s('nameAsk')} />}
        {known ? null : (
          <Live label={t('name')} sample={s('nameSample')} value={name} onChange={(value) => { setName(value); setWrong(null); }} autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" maxLength={NAME_MOST}
            error={wrong ?? ticks.nameError} hint={t('nameHint')} room="clamp(54px, 12vh, 96px)" most={84} focus={suggestedName() ? undefined : 'sheet'} />
        )}
        {ticks.fields}
        <div className="sheet-foot"><Button onPress={() => void send()} busy={ticks.busy}>{known ? t('accept') : t('enter')}</Button></div>
      </form>
    </>
  );
}
