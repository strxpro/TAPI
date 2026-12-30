import 'server-only';
import { isApiError, type Iso, type Locale } from '@tapi/api/contract';
import { database } from '@/lib/env';
import { rpc } from './rpc';

/*
 * Deleting an account without the app, as Google Play asks. Sign-in lives for one request: no cookie,
 * no session in the browser.
 */

const auth = async (path: string, body: object, token?: string): Promise<{ status: number; body: unknown }> => {
  if (!database) throw new Error('no database');
  const response = await fetch(`${database.url}/auth/v1/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: database.key, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store',
  });
  return { status: response.status, body: await response.json().catch(() => null) };
};

/** `sent` also when there is no such account: this page must not tell who uses TAPI. */
export async function sendCode(email: string, locale: Locale): Promise<'sent' | 'limit' | 'failed'> {
  if (!database) return 'failed';
  try {
    const { status } = await auth('otp', { email, create_user: false, data: { locale } });
    if (status === 429) return 'limit';
    return status < 500 && status !== 401 && status !== 403 && status !== 404 ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

type Deleted = { status: 'deleted' } | { status: 'scheduled'; dueAt: Iso };
export async function deleteAccount(email: string, code: string): Promise<Deleted | 'code' | 'limit' | 'last_admin' | 'failed'> {
  if (!database) return 'failed';
  try {
    const { status, body } = await auth('verify', { type: 'email', email, token: code });
    if (status === 429) return 'limit';
    if (status >= 500) return 'failed';
    const token = typeof body === 'object' && body !== null && 'access_token' in body && typeof body.access_token === 'string' ? body.access_token : null;
    if (!token) return 'code';
    const result = await rpc('account.delete', { confirm: true }, { token });
    // The account waits, so the session of this request has to end by itself.
    if (result.status === 'scheduled') await auth('logout?scope=local', {}, token).catch(() => null);
    return result;
  } catch (error) {
    return isApiError(error, 'conflict') ? 'last_admin' : 'failed';
  }
}
