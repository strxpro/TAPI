import 'server-only';
import { headers } from 'next/headers';
import { makeLink, SITE, type LinkKind, type Locale } from '@tapi/api/contract';
import { APP_ID, siteUrl, stores, webApp } from './env';
import { localePath } from './i18n';

/**
 * Opens the installed app at the same thing. The plain https link would only reload this page: a phone hands
 * a link over to the app when it comes from somewhere else, not from the site itself.
 * Android can say what to do without the app, so there the button never leads nowhere.
 * Before the stores nobody has it installed: then the same thing opens in the app that runs in a browser.
 */
export async function openInApp(kind: LinkKind, code: string, locale: Locale): Promise<string> {
  const path = makeLink(kind, code).slice(SITE.length + 1);
  if (webApp) return `${webApp.replace(/\/+$/, '')}/#/${path}`;
  const agent = (await headers()).get('user-agent') ?? '';
  if (!/android/i.test(agent)) return `tapi://${path}`;
  const fallback = stores.google ?? `${siteUrl}${localePath(locale, '/pobierz')}`;
  return `intent://${path}#Intent;scheme=tapi;package=${APP_ID};S.browser_fallback_url=${encodeURIComponent(fallback)};end`;
}
