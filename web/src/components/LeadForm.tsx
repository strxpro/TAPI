'use client';

import { useActionState } from 'react';
import type { Locale } from '@tapi/api/contract';
import { prepareLead } from '@/app/actions';
import type { venues } from '@/copy/venues';
import { NO_LEAD } from '@/lib/forms';
import { fill } from '@/lib/i18n';
import f from '@/styles/form.module.css';
import s from '@/styles/site.module.css';
import { Field } from './Field';
import { useFirstError } from './useFirstError';

type Copy = (typeof venues)[Locale]['form'];

export function LeadForm({ copy: t, email }: { locale: Locale; copy: Copy; email: string }) {
  const [state, action, pending] = useActionState(prepareLead, NO_LEAD);
  const { form, message } = useFirstError(state);
  const { values, errors, letter } = state;
  const wrong = (reason: 'required' | 'too_long' | undefined) => reason && t.errors[reason];
  const mail = `mailto:${email}?subject=${encodeURIComponent(fill(t.subject, { venue: values.venue }))}&body=${encodeURIComponent((letter ?? '').replace(/\n/g, '\r\n'))}`;
  return (
    <>
      <form ref={form} action={action} className={f.form} noValidate>
        <Field name="venue" label={t.venue} error={wrong(errors.venue)}>
          {(wiring) => <input {...wiring} defaultValue={values.venue} required autoComplete="organization" maxLength={120} />}
        </Field>
        <Field name="person" label={t.person} error={wrong(errors.person)}>
          {(wiring) => <input {...wiring} defaultValue={values.person} autoComplete="given-name" maxLength={80} />}
        </Field>
        <Field name="phone" label={t.phone} error={wrong(errors.phone)}>
          {(wiring) => <input {...wiring} defaultValue={values.phone} type="tel" autoComplete="tel" maxLength={40} />}
        </Field>
        <Field name="message" label={t.message} error={wrong(errors.message)}>
          {(wiring) => <textarea {...wiring} defaultValue={values.message} required maxLength={1_200} />}
        </Field>
        <button className={s.button} type="submit" disabled={pending}>{t.submit}</button>
      </form>
      <div ref={message} tabIndex={-1} role="status">
        {letter && (
          <div className={`${f.status} ${s.prose}`}>
            <p><strong>{t.ready}</strong> {fill(t.readyBody, { email })}</p>
            <pre className={f.letter}>{letter}</pre>
            <p><a className={s.button} href={mail}>{t.open}</a></p>
          </div>
        )}
      </div>
    </>
  );
}
