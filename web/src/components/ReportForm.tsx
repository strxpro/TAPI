'use client';

import type { Locale, ReportTarget } from '@tapi/api/contract';
import { sendReport } from '@/app/actions';
import type { pages } from '@/copy/pages';
import { NO_REPORT, typed, type ReportState } from '@/lib/forms';
import { fill } from '@/lib/i18n';
import f from '@/styles/form.module.css';
import s from '@/styles/site.module.css';
import { Check, Field } from './Field';
import { useAnswer } from './useAnswer';
import { useFirstError } from './useFirstError';

type Copy = (typeof pages)[Locale]['contact']['report'];
interface Props {
  copy: Copy;
  /** Known when the visitor came from „Zgłoś” at that very thing. */
  about: { target: ReportTarget; id: string; name: string } | null;
  reasons: { id: string; name: string }[];
  example: string;
  maxMessage: number;
  /** One per opened page: sending twice makes one report. */
  onceKey: string;
}

export function ReportForm({ copy: t, about, reasons, example, maxMessage, onceKey }: Props) {
  const [state, action, pending] = useAnswer<ReportState>(sendReport, NO_REPORT, (_, form) => ({
    ...NO_REPORT,
    values: { link: typed(form, 'link'), reason: typed(form, 'reason'), message: typed(form, 'message'), email: typed(form, 'email'), honest: form.has('honest') },
    failure: 'offline',
  }));
  const { form, message } = useFirstError(state);
  const { values, errors, failure, sentTo } = state;
  if (sentTo) {
    return (
      <div ref={message} tabIndex={-1} role="status" className={f.status}>
        <h3>{t.done.title}</h3>
        <p>{fill(t.done.body, { email: sentTo })}</p>
      </div>
    );
  }
  return (
    <form ref={form} action={action} className={f.form} noValidate>
      <input type="hidden" name="onceKey" value={onceKey} />
      {about ? (
        <>
          <input type="hidden" name="target" value={about.target} />
          <input type="hidden" name="targetId" value={about.id} />
          <p>{fill(t.about, { what: about.name })}</p>
        </>
      ) : (
        <Field name="link" label={t.link} help={fill(t.linkHelp, { example })} error={errors.link && t.errors[errors.link]}>
          {(wiring) => <input {...wiring} defaultValue={values.link} required inputMode="url" autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={300} />}
        </Field>
      )}
      <Field name="reason" label={t.reason} error={errors.reason && t.errors.reason}>
        {(wiring) => (
          // React puts a form back to its first values after an answer, a select needs a push to follow.
          <select {...wiring} key={values.reason} defaultValue={values.reason} required>
            <option value="" disabled>{t.choose}</option>
            {reasons.map((reason) => <option key={reason.id} value={reason.id}>{reason.name}</option>)}
          </select>
        )}
      </Field>
      <Field name="message" label={t.message} help={t.messageHelp} error={errors.message && fill(t.errors[errors.message], { max: maxMessage })}>
        {(wiring) => <textarea {...wiring} defaultValue={values.message} required maxLength={maxMessage} />}
      </Field>
      <Field name="email" label={t.email} error={errors.email && t.errors.email}>
        {(wiring) => <input {...wiring} defaultValue={values.email} type="email" inputMode="email" autoComplete="email" required maxLength={254} />}
      </Field>
      <Check name="honest" label={t.honest} checked={values.honest} error={errors.honest && t.errors.honest} />
      <button className={s.button} type="submit" disabled={pending}>{t.submit}</button>
      <div ref={message} tabIndex={-1} role="alert">{failure && <p className={f.error}>{t.errors[failure]}</p>}</div>
    </form>
  );
}
