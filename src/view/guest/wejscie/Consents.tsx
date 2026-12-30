/**
 * The last step for a new person, and the only one when the terms have changed: the name, the age, the terms.
 * Nothing is ticked in advance. Offers are asked about apart, and saying no costs nothing.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { isApiError, useMutation, useProblem } from '../../api';
import type { Session } from '../../api/contract';
import { Block, Button, feel, Field, Line, Text, TextButton, Toggle, Word } from '../../kit';
import { TEXT } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { CONSENTS, DOC_NAMES, type DocId } from '../../legal';
import { copy } from './copy';
import { Doc } from './Doc';

function Check({ checked, onChange, children, grow = 1 }: { checked: boolean; onChange(value: boolean): void; children: string; grow?: number }) {
  return (
    <Block role="checkbox" checked={checked} tone={checked ? 'active' : 'block'} grow={grow} pad="12px 16px" radius={28} label={children}
      onPress={() => { feel(checked ? 'cofnij' : 'zatrzask'); onChange(!checked); }}>
      <Text as="div" kind="small" className="w-check"><i /><span>{children}</span></Text>
    </Block>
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
      {intro ?? <div className="w-head"><Word heading={2} height={72} valign="middle">{t('hello')}</Word></div>}
      {known ? null : (
        <Field label={t('name')} value={name} onChange={(value) => { setName(value); setNameError(null); }} autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" maxLength={most}
          error={nameError ?? problem?.fields.name} hint={t('nameHint')} data-autofocus="" />
      )}
      <Line height={68}><Check checked={age} onChange={setAge}>{labelOf('age')}</Check></Line>
      <Line height={68}>
        <Check checked={terms} onChange={setTerms} grow={2.7}>{labelOf('terms')}</Check>
        <Block tone="block" pad="12px 10px" radius={28} label={`${t('read')}: ${f.pick(DOC_NAMES.terms)}`} onPress={() => setDoc('terms')}><Text align="middle" kind="small" className="k-mid">{t('read')}</Text></Block>
      </Line>
      <div className="w-line" style={{ paddingTop: 14 }}>
        <Text kind="small">{labelOf('offers')}</Text>
        <Text kind="note" style={{ marginTop: 4 }}>{CONSENTS.offers.detail ? f.pick(CONSENTS.offers.detail) : ''} {t('optional')}</Text>
      </div>
      <Toggle label={t('offersLabel')} value={offers} onChange={setOffers} on={[t('offersOn'), t('offersNo')]} off={[t('offersYes'), t('offersOff')]} height={64} />
      {problem && !problem.fields.name ? <Text kind="small" className="w-line" as="div"><span role="alert">{changed ? t('changed') : `${problem.title}. ${problem.body}`}</span></Text> : null}
      <div className="w-go"><Button onPress={() => void send()} busy={accept.busy} disabled={!age || !terms}>{known ? t('accept') : t('enter')}</Button></div>
      <Text align="middle" kind="small"><TextButton onPress={() => setDoc('privacy')}>{t('privacy')}</TextButton></Text>
    </form>
  );
}
