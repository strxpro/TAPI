/** Coming in, the same in the sheet and on the whole screen: e-mail, six figures, and for a new person two ticks. */
import { useRef, useState, type ReactNode } from 'react';
import { data, isApiError, useCountdown, useMutation, useProblem, useProviders, useQuery, useSignIn } from '../../api';
import type { Session } from '../../api/contract';
import { Button, feel, Field, Icon, say, shake, SwitchRow, TextButton } from '../../kit';
import { LIMITS, oldEnough, TEXT } from '../../config/business';
import { calm } from '../../motion';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { CONSENTS, DOC_NAMES, type DocId } from '../../legal';
import { Code } from './Code';
import { copy } from './copy';

/** Only what is surely not an address; the rest is decided by the letter that arrives. */
const looksRight = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email);
/** By the clock of the server: on a phone somebody may have set any year. */
export const thisYear = (): number => new Date(data.serverNow()).getFullYear();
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

export function MailField({ by, focus }: { by: Entry; focus?: 'sheet' | undefined }) {
  const t = useT(copy);
  return (
    <Field look="word" label={t('email')} value={by.email} onChange={by.type} error={by.mailError} data-autofocus={focus === 'sheet' ? '' : undefined}
      // A field of the type "email" keeps its caret for itself. The keyboard comes from `inputMode`, the filling in from `autoComplete`.
      type="text" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="send" />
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

function Tick({ id, checked, onChange, missed, children }: { id: Tickable; checked: boolean; onChange(value: boolean): void; missed: boolean; children: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-invalid={missed || undefined} aria-describedby={missed ? 'we-missed' : undefined} className="we-tick" data-tick={id} data-press="" onClick={() => { feel(checked ? 'cofnij' : 'zatrzask'); onChange(!checked); }}>
      <i>{checked ? <Icon name="check" size={24} weight={3.4} /> : null}</i><span>{children}</span>
    </button>
  );
}
type Tickable = 'age' | 'terms';

/**
 * The age, the terms, and apart from them the offers. Nothing is ticked in advance; saying no to offers costs nothing.
 * `born`: the year has been said already, so the age is asked only in the one year of life in which the year does not settle it.
 */
export function useTicks(session: Session | undefined, onDoc: (id: DocId) => void, born?: number | null) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const [age, setAge] = useState(false);
  const [terms, setTerms] = useState(false);
  const [offers, setOffers] = useState(session?.me?.offersConsent ?? false);
  /** The button was pressed without this one: it says so itself. */
  const [missed, setMissed] = useState<Tickable | null>(null);
  const [how, setHow] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const accept = useMutation('profile.acceptTerms');
  const aged = !born || oldEnough(born, thisYear(), LIMITS.minAge) === 'ask';
  const problem = useProblem(accept.error);
  const labelOf = (id: 'terms' | 'age' | 'offers') => {
    const { label, doc } = CONSENTS[id];
    return f.pick(label).replace('{doc}', doc ? f.pick(DOC_NAMES[doc]) : '');
  };
  const fields: ReactNode = (
    <>
      <div ref={box} className="we-ticks">
        {aged ? <Tick id="age" checked={age} missed={missed === 'age'} onChange={(on) => { setAge(on); setMissed(null); }}>{labelOf('age')}</Tick> : null}
        {missed === 'age' ? <p id="we-missed" className="we-note" role="alert">{t('ageMissed', { age: LIMITS.minAge })}</p> : null}
        <div className="we-pair">
          <Tick id="terms" checked={terms} missed={missed === 'terms'} onChange={(on) => { setTerms(on); setMissed(null); }}>{labelOf('terms')}</Tick>
          <TextButton label={`${t('read')}: ${f.pick(DOC_NAMES.terms)}`} onPress={() => onDoc('terms')}>{t('read')}</TextButton>
        </div>
        {missed === 'terms' ? <p id="we-missed" className="we-note" role="alert">{t('termsMissed')}</p> : null}
      </div>
      <SwitchRow value={offers} onChange={setOffers} sub={t('offersShort', { count: LIMITS.broadcastsPerWeek })}>{labelOf('offers')}</SwitchRow>
      {problem && !problem.fields.name ? <p className="we-note" role="alert">{isApiError(accept.error, 'conflict') ? t('changed') : `${problem.title}. ${problem.body}`}</p> : null}
      <p className="we-small we-more">
        {how ? null : <TextButton onPress={() => setHow(true)}>{t('offersHow')}</TextButton>}
        <TextButton onPress={() => onDoc('privacy')}>{t('privacy')}</TextButton>
      </p>
      {how && CONSENTS.offers.detail ? <p className="we-small k-rise">{f.pick(CONSENTS.offers.detail)}</p> : null}
    </>
  );
  return {
    fields, busy: accept.busy, nameError: problem?.fields.name,
    /** `name`: only for somebody who has none yet. */
    async send(name: string | null): Promise<boolean> {
      const lacks: Tickable | null = aged && !age ? 'age' : !terms ? 'terms' : null;
      if (lacks) {
        feel('odmowa');
        setMissed(lacks);
        const row = box.current?.querySelector<HTMLElement>(`[data-tick=${lacks}]`) ?? null;
        row?.scrollIntoView({ block: 'nearest' });
        shake(row);
        return false;
      }
      if (!session) return false;
      const done = await accept.run({ version: session.terms.guest, ...(name && { name }), ...(born && { birthYear: born }), ...(aged && { age16: true as const }), offersConsent: offers, locale });
      if (!done.ok && isApiError(done.error, 'conflict')) setTerms(false);
      if (!done.ok) return false;
      // What is sent next must not be held at the door: for the gate the terms are still missing until the session has been read again.
      data.set('session.get', {}, done.value);
      feel('zgoda');
      return true;
    },
  };
}
export const NAME_MOST = TEXT.personName;
