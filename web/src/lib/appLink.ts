import 'server-only';
import { headers } from 'next/headers';
import { makeLink, SITE, type LinkKind, type Locale } from '@tapi/api/contract';
import { APP_ID, siteUrl, stores, webApp } from './env';
import { localePath } from './i18n';

/** Where one gets the app, or reads that it is not in the stores yet. */
export const getApp = (locale: Locale): string => localePath(locale, '/pobierz');

/**
 * Opens the installed app at the same thing. The plain https link would only reload this page: a phone hands
 * a link over to the app when it comes from somewhere else, not from the site itself.
 * Android can say what to do without the app. An iPhone and a computer cannot: `tapi://` does nothing there when
 * the app is missing. So an iPhone gets it only once there is something to install, and a computer never.
 * Everyone else goes to `getApp()`, where the page says what is true today.
 * Before the stores nobody has it installed: then the same thing opens in the app that runs in a browser.
 */
export async function openInApp(kind: LinkKind, code: string, locale: Locale): Promise<string> {
  const path = makeLink(kind, code).slice(SITE.length + 1);
  if (webApp) return `${webApp.replace(/\/+$/, '')}/#/${path}`;
  const agent = (await headers()).get('user-agent') ?? '';
  if (/android/i.test(agent)) {
    const fallback = stores.google ?? `${siteUrl}${getApp(locale)}`;
    return `intent://${path}#Intent;scheme=tapi;package=${APP_ID};S.browser_fallback_url=${encodeURIComponent(fallback)};end`;
  }
  return stores.apple && /iphone|ipad|ipod/i.test(agent) ? `tapi://${path}` : getApp(locale);
}
