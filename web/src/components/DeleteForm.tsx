'use client';

import type { Locale } from '@tapi/api/contract';
import { removeAccount } from '@/app/actions';
import type { pages } from '@/copy/pages';
import { day } from '@/lib/format';
import { typed, type DeleteState } from '@/lib/forms';
import { fill } from '@/lib/i18n';
import f from '@/styles/form.module.css';
import s from '@/styles/site.module.css';
import { Check, Field } from './Field';
import { useAnswer } from './useAnswer';
import { useFirstError } from './useFirstError';

type Copy = (typeof pages)[Locale]['remove'];
const START: DeleteState = { step: 'email', email: '', error: null };

export function DeleteForm({ locale, copy: t, timeZone }: { locale: Locale; copy: Copy; timeZone: string }) {
  const [state, action, pending] = useAnswer<DeleteState>(removeAccount, START, (before, form) => ({
    step: before.step === 'code' ? 'code' : 'email', email: typed(form, 'email'), error: 'offline',
  }));
  const { form, message } = useFirstError(state);
  if (state.step === 'deleted' || state.step === 'scheduled') {
    return (
      <div ref={message} tabIndex={-1} role="status" className={f.status}>
        <h2>{t[state.step].title}</h2>
        <p>{state.step === 'deleted' ? t.deleted.body : fill(t.scheduled.body, { date: day(state.dueAt, locale, timeZone) })}</p>
      </div>
    );
  }
  const { error, email } = state;
  const general = error === 'limit' || error === 'failed' || error === 'last_admin' || error === 'failedCode' || error === 'offline' ? t.errors[error] : null;
  const status = <div ref={message} tabIndex={-1} role="alert">{general && <p className={f.error}>{general}</p>}</div>;
  if (state.step === 'email') {
    return (
      <form key="email" ref={form} action={action} className={f.form} noValidate>
        <input type="hidden" name="locale" value={locale} />
        <Field name="email" label={t.email} error={error === 'email' ? t.errors.email : undefined}>
          {(wiring) => <input {...wiring} defaultValue={email} type="email" inputMode="email" autoComplete="email" required maxLength={254} />}
        </Field>
        <button className={s.button} type="submit" disabled={pending}>{t.send}</button>
        {status}
      </form>
    );
  }
  return (
    <form key="code" ref={form} action={action} className={f.form} noValidate>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="email" value={email} />
      <p>{fill(t.sent, { email })}</p>
      <Field name="code" label={t.code} error={error === 'code' ? t.errors.code : undefined}>
        {(wiring) => <input {...wiring} inputMode="numeric" autoComplete="one-time-code" required maxLength={9} autoFocus />}
      </Field>
      <Check name="confirm" label={t.confirm} error={error === 'confirm' ? t.errors.confirm : undefined} />
      <div className={s.row}>
        <button className={s.button} type="submit" name="step" value="code" disabled={pending}>{t.submit}</button>
        <button className={`${s.button} ${s.quiet}`} type="submit" name="step" value="restart" disabled={pending}>{t.again}</button>
      </div>
      {status}
    </form>
  );
}
