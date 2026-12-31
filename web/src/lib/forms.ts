/* What the forms and their server actions tell each other. No imports: this goes to the browser too. */

type LeadField = 'venue' | 'person' | 'phone' | 'message';
export interface LeadState {
  values: Record<LeadField, string>;
  errors: Partial<Record<LeadField, 'required' | 'too_long'>>;
  /** Ready to send, not sent. */
  letter: string | null;
  /** The connection broke before an answer came. */
  offline?: true;
}
export const NO_LEAD: LeadState = { values: { venue: '', person: '', phone: '', message: '' }, errors: {}, letter: null };

export type ReportField = 'link' | 'reason' | 'message' | 'email' | 'honest';
export interface ReportState {
  values: { link: string; reason: string; message: string; email: string; honest: boolean };
  errors: { link?: 'link' | 'gone'; reason?: 'reason'; message?: 'message' | 'message_long'; email?: 'email'; honest?: 'honest' };
  failure: 'limit' | 'failed' | 'gone' | 'offline' | null;
  /** Only after the database confirmed it. */
  sentTo: string | null;
}
export const NO_REPORT: ReportState = { values: { link: '', reason: '', message: '', email: '', honest: false }, errors: {}, failure: null, sentTo: null };

/** What a field holds, for a form that has to put it back by itself. */
export const typed = (form: FormData, name: string): string => {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
};

export type DeleteError = 'email' | 'code' | 'confirm' | 'limit' | 'last_admin' | 'failed' | 'failedCode' | 'offline';
export type DeleteState =
  | { step: 'email' | 'code'; email: string; error: DeleteError | null }
  | { step: 'deleted' }
  | { step: 'scheduled'; dueAt: string };
