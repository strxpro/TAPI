import { NextResponse, type NextRequest } from 'next/server';
import { indexable } from '@/lib/env';
import { isLocale, localePath, preferredLocale } from '@/lib/i18n';

/** Header with the language of the page, for the parts that get no route params (404, error). */
const LOCALE_HEADER = 'x-tapi-locale';
/** The same page without its language, for the language switch. */
const PATH_HEADER = 'x-tapi-path';

function policy(nonce: string): string {
  const dev = process.env.NODE_ENV === 'development';
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    // Attributes only: next/image sets one, photos carry their colour and focal point in another.
    `style-src-attr 'unsafe-inline'`,
    `img-src 'self' data:`,
    `font-src 'self'`,
    `connect-src 'self'`,
    `object-src 'none'`,
    `base-uri 'none'`,
    `form-action 'self'`,
    `frame-src 'none'`,
    `frame-ancestors 'none'`,
    ...(dev || process.env.TAPI_SITE_URL?.startsWith('http://') ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const [, first = '', ...others] = pathname.split('/');
  const rest = `/${others.join('/')}`;

  if (first === 'pl') {
    const url = request.nextUrl.clone();
    url.pathname = rest;
    return NextResponse.redirect(url, 308);
  }

  const prefixed = isLocale(first);
  let path = prefixed ? rest : pathname;
  let locale = prefixed ? first : 'pl';

  // Somebody arrives from outside at an address without a language: a scanned stand, a shared link.
  // Moving around the site never triggers this, so „Polski” in the menu works in an English browser.
  const arriving = !prefixed && (request.method === 'GET' || request.method === 'HEAD') && request.headers.get('sec-fetch-site') !== 'same-origin';
  if (arriving) {
    const wanted = preferredLocale(request.headers.get('accept-language'));
    if (wanted && wanted !== 'pl') {
      // Codes answer at once, every round trip counts at the table. Pages with a permanent address move there.
      if (/^\/[a-z]\//i.test(path) && !/^\/[vw]\//i.test(path)) locale = wanted;
      else {
        const url = request.nextUrl.clone();
        url.pathname = localePath(wanted, path);
        const response = NextResponse.redirect(url, 307);
        response.headers.set('Vary', 'Accept-Language, Sec-Fetch-Site');
        return response;
      }
    }
  }

  // A QR code printed in capitals is smaller: HTTPS://TAPI.APP/S/BR7K2XQM
  path = path.replace(/^\/([A-Z])\//, (_, letter: string) => `/${letter.toLowerCase()}/`);

  const nonce = btoa(crypto.randomUUID());
  const csp = policy(nonce);
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', csp);
  headers.set(LOCALE_HEADER, locale);
  headers.set(PATH_HEADER, path);

  const url = request.nextUrl.clone();
  url.pathname = path === '/' ? `/${locale}` : `/${locale}${path}`;
  const response = NextResponse.rewrite(url, { request: { headers } });
  response.headers.set('Content-Security-Policy', csp);
  // The pages say it too; this one also counts for machines that never read the HTML.
  if (!indexable) response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  response.headers.set('Vary', 'Accept-Language, Sec-Fetch-Site');
  return response;
}

export const config = {
  // Everything except files, pictures for previews and the addresses other machines ask for.
  matcher: ['/((?!_next/|og/|\\.well-known/|.*\\.(?:ico|png|jpg|svg|webp|avif|txt|xml|webmanifest)$).*)'],
};
