/** Coming in, the same in the sheet and on the whole screen: e-mail, six figures, and for a new person two ticks. */
import { useState, type ReactNode } from 'react';
import { isApiError, useCountdown, useMutation, useProblem, useProviders, useQuery, useSignIn } from '../../api';
import type { Session } from '../../api/contract';
import { Button, feel, Icon, say, SwitchRow, TextButton } from '../../kit';
import { TEXT } from '../../config/business';
import { calm } from '../../motion';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { CONSENTS, DOC_NAMES, type DocId } from '../../legal';
import { Code } from './Code';
import { copy } from './copy';
import { Live } from './Live';

/** Only what is surely not an address; the rest is decided by the letter that arrives. */
const looksRight = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email);
export const cleanName = (name: string): string => name.trim().replace(/\s+/g, ' ');

export function useEntry() {
  const t = useT(copy);
  const locale = useLocale();
  const entry = useSignIn(locale);
  const ways = useProviders(locale);
  const session = useQuery('session.get');
  const problem = useProblem(entry.error);
  const [email, setEmail] = useState(entry.email);
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState<string | null>(null);
  /** The code is being checked, or it was right and one is just seeing that: nobody is shown in yet. */
  const [held, setHeld] = useState<'asks' | 'right' | null>(null);
  const left = useCountdown(entry.resendAt);
  const said = problem ? `${problem.title}. ${problem.body}` : null;
  return {
    entry, ways, session, email, code, setCode, left,
    me: held ? null : session.data?.me ?? null,
    right: held === 'right',
    type(value: string) {
      setEmail(value.replace(/\s/g, ''));
      setWrong(null);
    },
    async send(): Promise<boolean> {
      const clean = email.trim().toLowerCase();
      if (!looksRight(clean)) {
        feel('odmowa');
        setWrong(t('emailWrong'));
        return false;
      }
      setWrong(null);
      setCode('');
      const went = await entry.send(clean);
      if (went) feel('poszlo');
      return went;
    },
    async again() {
      setCode('');
      if (await entry.send()) say(t('resent'), { at: 'top' });
    },
    async verify(digits: string): Promise<boolean> {
      setHeld('asks');
      if (await entry.verify(digits)) {
        feel('zatrzask');
        setHeld('right');
        // Long enough to see the sixth figure and that it fits.
        await new Promise((resolve) => setTimeout(resolve, calm() ? 160 : 420));
        setHeld(null);
        return true;
      }
      setHeld(null);
      setCode('');
      return false;
    },
    mailError: wrong ?? (entry.step === 'email' && entry.error ? problem?.fields.email ?? said : null) ?? undefined,
    codeError: (!entry.error || code ? null : isApiError(entry.error, 'expired') ? t('codeOld') : isApiError(entry.error, 'invalid') ? t('codeWrong') : said) ?? undefined,
  };
}
export type Entry = ReturnType<typeof useEntry>;

export function MailField({ by, sample, room, most, focus }: { by: Entry; sample: string; room?: string; most?: number; focus?: 'sheet' | 'now' | undefined }) {
  const t = useT(copy);
  return (
    <Live label={t('email')} mail sample={sample} value={by.email} onChange={by.type} error={by.mailError} focus={focus} {...(room && { room })} {...(most && { most })}
      type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="send" />
  );
}

/** The six tiles, the code of the demo, a new code. */
export function CodeFields({ by, onIn }: { by: Entry; onIn(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const { entry, code, left } = by;
  const verify = async (digits: string) => void ((await by.verify(digits)) && onIn());
  return (
    <>
      <Code label={t('codeLabel')} value={code} onChange={by.setCode} onDone={(digits) => void verify(digits)} busy={entry.busy === 'verify' || by.right} right={by.right || by.me !== null} error={by.codeError} />
      {entry.shownCode ? (
        <button type="button" className="we-shown" data-press="" onClick={() => { const shown = entry.shownCode; if (!shown || entry.busy) return; feel('dotyk'); by.setCode(shown); void verify(shown); }}>
          <span>{t('demoCode', { code: entry.shownCode.replace(/(\d{3})(\d{3})/, '$1\u00a0$2') })}</span><b>{t('demoUse')}</b>
        </button>
      ) : null}
      <Button look="soft" size="small" onPress={() => void by.again()} busy={entry.busy === 'send'} disabled={left > 0}>{left > 0 ? t('resendIn', { time: f.countdown(left) }) : t('resend')}</Button>
    </>
  );
}
export function SentTo({ by, onChange }: { by: Entry; onChange?: () => void }) {
  const t = useT(copy);
  return <>{t('sentTo', { email: by.entry.email })} <TextButton onPress={() => { by.setCode(''); by.entry.change(); onChange?.(); }}>{t('change')}</TextButton></>;
}

function Tick({ checked, onChange, children }: { checked: boolean; onChange(value: boolean): void; children: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} className="we-tick" data-press="" onClick={() => { feel(checked ? 'cofnij' : 'zatrzask'); onChange(!checked); }}>
      <i>{checked ? <Icon name="check" size={24} weight={3.4} /> : null}</i><span>{children}</span>
    </button>
  );
}

/** The age, the terms, and apart from them the offers. Nothing is ticked in advance; saying no to offers costs nothing. */
export function useTicks(session: Session | undefined, onDoc: (id: DocId) => void) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const [age, setAge] = useState(false);
  const [terms, setTerms] = useState(false);
  const [offers, setOffers] = useState(session?.me?.offersConsent ?? false);
  const accept = useMutation('profile.acceptTerms');
  const problem = useProblem(accept.error);
  const labelOf = (id: 'terms' | 'age' | 'offers') => {
    const { label, doc } = CONSENTS[id];
    return f.pick(label).replace('{doc}', doc ? f.pick(DOC_NAMES[doc]) : '');
  };
  const fields: ReactNode = (
    <>
      <div className="we-ticks">
        <Tick checked={age} onChange={setAge}>{labelOf('age')}</Tick>
        <div className="we-pair">
          <Tick checked={terms} onChange={setTerms}>{labelOf('terms')}</Tick>
          <TextButton label={`${t('read')}: ${f.pick(DOC_NAMES.terms)}`} onPress={() => onDoc('terms')}>{t('read')}</TextButton>
        </div>
      </div>
      <SwitchRow value={offers} onChange={setOffers} sub={<>{CONSENTS.offers.detail ? f.pick(CONSENTS.offers.detail) : ''} {t('optional')}</>}>{labelOf('offers')}</SwitchRow>
      {problem && !problem.fields.name ? <p className="we-note" role="alert">{isApiError(accept.error, 'conflict') ? t('changed') : `${problem.title}. ${problem.body}`}</p> : null}
      <p className="we-small"><TextButton onPress={() => onDoc('privacy')}>{t('privacy')}</TextButton></p>
    </>
  );
  return {
    fields, ready: age && terms, busy: accept.busy, nameError: problem?.fields.name,
    /** `name`: only for somebody who has none yet. */
    async send(name: string | null): Promise<boolean> {
      if (!session || !age || !terms) return false;
      const done = await accept.run({ version: session.terms.guest, ...(name && { name }), age16: true, offersConsent: offers, locale });
      if (!done.ok && isApiError(done.error, 'conflict')) setTerms(false);
      if (done.ok) feel('zgoda');
      return done.ok;
    },
  };
}
export const NAME_MOST = TEXT.personName;
