'use server';

import { isApiError, type ReportReason, type ReportTarget } from '@tapi/api/contract';
import { REPORT_REASONS, TEXT } from '@tapi/config/business';
import { data, orNull, venueBy } from '@/lib/data';
import { deleteAccount, sendCode } from '@/lib/data/account';
import { rpc } from '@/lib/data/rpc';
import { contactEmail, siteUrl } from '@/lib/env';
import { isLocale, LOCALES } from '@/lib/i18n';
import type { DeleteState, LeadState, ReportState } from '@/lib/forms';

const field = (form: FormData, name: string): string => {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim() : '';
};
const isEmail = (value: string): boolean => value.length <= 254 && /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(value);

/** Nothing is sent and nothing is stored: the visitor gets a letter to send from their own mailbox. */
export async function prepareLead(_: LeadState, form: FormData): Promise<LeadState> {
  const values = { venue: field(form, 'venue'), person: field(form, 'person'), phone: field(form, 'phone'), message: field(form, 'message') };
  const errors: LeadState['errors'] = {};
  if (!values.venue) errors.venue = 'required';
  if (!values.message) errors.message = 'required';
  if (values.venue.length > 120) errors.venue = 'too_long';
  if (values.person.length > 80) errors.person = 'too_long';
  if (values.phone.length > 40) errors.phone = 'too_long';
  // Mail programs cut very long links.
  if (values.message.length > 1_200) errors.message = 'too_long';
  const letter = [values.message, [values.person, values.venue, values.phone].filter(Boolean).join('\n')].filter(Boolean).join('\n\n');
  return { values, errors, letter: Object.keys(errors).length || !contactEmail ? null : letter };
}

const TARGETS: readonly ReportTarget[] = ['venue', 'offer', 'event', 'review'];
const isTarget = (value: string): value is ReportTarget => (TARGETS as readonly string[]).includes(value);
const isReason = (value: string): value is ReportReason => Object.hasOwn(REPORT_REASONS, value);

/** "https://tapi.app/en/v/kawiarnia" → the venue. Also without https:// and from a preview of the site. */
async function targetOf(link: string): Promise<{ target: ReportTarget; targetId: string } | 'link' | 'gone'> {
  let path: string;
  try {
    const url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
    if (![new URL(siteUrl).hostname, 'tapi.app', 'www.tapi.app'].includes(url.hostname)) return 'link';
    path = decodeURIComponent(url.pathname);
  } catch {
    return 'link';
  }
  const match = new RegExp(`^(?:/(?:${LOCALES.join('|')}))?/([vw])/([^/]+)/?$`, 'i').exec(path);
  if (!match?.[2]) return 'link';
  if (match[1]?.toLowerCase() === 'w') {
    const event = await orNull(data.read('events.get', { eventId: match[2] }));
    return event ? { target: 'event', targetId: event.id } : 'gone';
  }
  const venue = await venueBy(match[2]);
  return venue ? { target: 'venue', targetId: venue.id } : 'gone';
}

export async function sendReport(_: ReportState, form: FormData): Promise<ReportState> {
  const values = {
    link: field(form, 'link'), reason: field(form, 'reason'), message: field(form, 'message'),
    email: field(form, 'email'), honest: form.get('honest') === 'on',
  };
  const errors: ReportState['errors'] = {};
  if (!isReason(values.reason)) errors.reason = 'reason';
  if (!values.message) errors.message = 'message';
  if (values.message.length > TEXT.report) errors.message = 'message_long';
  if (!isEmail(values.email)) errors.email = 'email';
  if (!values.honest) errors.honest = 'honest';

  const answer = (failure: ReportState['failure'] = null): ReportState => ({ values, errors, failure, sentTo: null });
  try {
    const kind = field(form, 'target');
    const id = field(form, 'targetId');
    const about = isTarget(kind) && id ? { target: kind, targetId: id } : await targetOf(values.link);
    if (typeof about === 'string') errors.link = about;
    if (typeof about === 'string' || !isReason(values.reason) || Object.keys(errors).length) return answer();
    if (data.mode === 'demo') return answer('failed');
    const onceKey = field(form, 'onceKey');
    await rpc(
      'reports.create',
      { ...about, reason: values.reason, message: values.message, email: values.email },
      { onceKey: /^[0-9a-f-]{36}$/i.test(onceKey) ? onceKey : undefined },
    );
    return { values, errors, failure: null, sentTo: values.email };
  } catch (error) {
    if (isApiError(error, 'not_found')) {
      errors.link = 'gone';
      return answer(field(form, 'targetId') ? 'gone' : null);
    }
    if (isApiError(error, 'invalid') && 'email' in error.details.fields) {
      errors.email = 'email';
      return answer();
    }
    return answer(isApiError(error, 'limit') ? 'limit' : 'failed');
  }
}

/** Two steps on one page, without a session: the code proves who asks, the account goes in the same request. */
export async function removeAccount(before: DeleteState, form: FormData): Promise<DeleteState> {
  const email = field(form, 'email').toLowerCase();
  const typed = field(form, 'locale');
  const locale = isLocale(typed) ? typed : 'pl';
  if (field(form, 'step') === 'restart') return { step: 'email', email: '', error: null };

  if (field(form, 'step') !== 'code') {
    if (!isEmail(email)) return { step: 'email', email, error: 'email' };
    const sent = await sendCode(email, locale);
    return sent === 'sent' ? { step: 'code', email, error: null } : { step: 'email', email, error: sent === 'limit' ? 'limit' : 'failedCode' };
  }

  if (before.step !== 'code' && !isEmail(email)) return { step: 'email', email, error: 'email' };
  const code = field(form, 'code').replace(/\D/g, '');
  if (code.length !== 6) return { step: 'code', email, error: 'code' };
  if (form.get('confirm') !== 'on') return { step: 'code', email, error: 'confirm' };
  const result = await deleteAccount(email, code);
  if (typeof result === 'string') return { step: 'code', email, error: result };
  return result.status === 'deleted' ? { step: 'deleted' } : { step: 'scheduled', dueAt: result.dueAt };
}
