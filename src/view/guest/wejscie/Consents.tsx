/**
 * The last step for a new person, and the only one when the terms have changed: the name, the age, the terms.
 * Nothing is ticked in advance. Offers are asked about apart, and saying no costs nothing.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { isApiError, useMutation, useProblem } from '../../api';
import type { Session } from '../../api/contract';
import { Button, feel, Field, Icon, SheetHead, SwitchRow, Text, TextButton } from '../../kit';
import { TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { CONSENTS, DOC_NAMES, type DocId } from '../../legal';
import { copy } from './copy';
import { Doc } from './Doc';

function Check({ checked, onChange, children }: { checked: boolean; onChange(value: boolean): void; children: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} className="w-check" onClick={() => { feel(checked ? 'cofnij' : 'zatrzask'); onChange(!checked); }}>
      <i>{checked ? <Icon name="check" size={14} weight={3.2} /> : null}</i><span>{children}</span>
    </button>
  );
}

export function Consents({ session, onDone, intro }: { session: Session; onDone(): void; intro?: ReactNode }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const me = session.me;
  const known = Boolean(me?.name);
  const [name, setName] = useState(me?.name ?? '');
  const [age, setAge] = useState(false);
  const [terms, setTerms] = useState(false);
  const [offers, setOffers] = useState(me?.offersConsent ?? false);
  const [doc, setDoc] = useState<DocId | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const accept = useMutation('profile.acceptTerms');
  const problem = useProblem(accept.error);
  const changed = isApiError(accept.error, 'conflict');
  const most = TEXT.personName;

  const send = async () => {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (!clean || clean.length > most) return setNameError(t('nameWrong', { max: most }));
    const done = await accept.run({ version: session.terms.guest, ...(!known && { name: clean }), age16: true, offersConsent: offers, locale });
    if (!done.ok) {
      if (isApiError(done.error, 'conflict')) setTerms(false);
      return;
    }
    feel('zgoda');
    onDone();
  };

  // A step inside an open sheet: the frame has already put the cursor once, in the first step.
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true }), []);

  if (doc) return <Doc id={doc} onBack={() => setDoc(null)} />;
  const labelOf = (id: 'terms' | 'age' | 'offers') => {
    const { label, doc: link } = CONSENTS[id];
    return f.pick(label).replace('{doc}', link ? f.pick(DOC_NAMES[link]) : '');
  };
  return (
    <form ref={form} className="w" noValidate onSubmit={(event) => { event.preventDefault(); if (age && terms) void send(); }}>
      {intro ?? <SheetHead title={t('hello')} />}
      {known ? null : (
        <Field label={t('name')} value={name} onChange={(value) => { setName(value); setNameError(null); }} autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" maxLength={most}
          error={nameError ?? problem?.fields.name} hint={t('nameHint')} data-autofocus="" />
      )}
      <div className="w-checks">
        <Check checked={age} onChange={setAge}>{labelOf('age')}</Check>
        <div className="w-pair">
          <Check checked={terms} onChange={setTerms}>{labelOf('terms')}</Check>
          <TextButton label={`${t('read')}: ${f.pick(DOC_NAMES.terms)}`} onPress={() => setDoc('terms')}>{t('read')}</TextButton>
        </div>
      </div>
      <SwitchRow value={offers} onChange={setOffers} sub={<>{CONSENTS.offers.detail ? f.pick(CONSENTS.offers.detail) : ''} {t('optional')}</>}>{labelOf('offers')}</SwitchRow>
      {problem && !problem.fields.name ? <p className="w-wrong" role="alert">{changed ? t('changed') : `${problem.title}. ${problem.body}`}</p> : null}
      <Text align="middle" kind="small"><TextButton onPress={() => setDoc('privacy')}>{t('privacy')}</TextButton></Text>
      <div className="sheet-foot"><Button onPress={() => void send()} busy={accept.busy} disabled={!age || !terms}>{known ? t('accept') : t('enter')}</Button></div>
    </form>
  );
}
