import 'server-only';
import { SITE } from '@tapi/api/contract';
import { OPERATOR } from '@tapi/legal/operator';

const text = (name: string): string | null => process.env[name]?.trim() || null;

/** Where this site lives, for canonical addresses and link previews. The printed codes always say `SITE`. */
const vercel = text('VERCEL_PROJECT_PRODUCTION_URL') ?? text('VERCEL_URL');
export const siteUrl = (text('TAPI_SITE_URL') ?? (vercel ? `https://${vercel}` : SITE)).replace(/\/+$/, '');

const url = text('TAPI_SUPABASE_URL');
const key = text('TAPI_SUPABASE_KEY');
export const database = url && key ? { url: url.replace(/\/+$/, ''), key } : null;

/** Whoever runs TAPI, from the one file the owner fills in: src/view/legal/operator.ts. "" = not known yet. */
export const operator = OPERATOR;
export const contactEmail = OPERATOR.email.trim() || null;
export const reportsEmail = OPERATOR.reportsEmail.trim() || contactEmail;
export const operatorKnown = Boolean(OPERATOR.name.trim() && OPERATOR.address.trim() && contactEmail);

/** The same as in app.json. */
export const APP_ID = 'app.tapi.mobile';
const teamId = text('TAPI_APPLE_TEAM_ID');
export const appleTeamId = teamId && /^[A-Z0-9]{10}$/.test(teamId) ? teamId : null;
export const androidFingerprints = (text('TAPI_ANDROID_SHA256') ?? '')
  .split(',')
  .map((print) => print.trim().toUpperCase())
  .filter((print) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(print));

const appStoreId = text('TAPI_APP_STORE_ID');
export const stores = {
  appStoreId: appStoreId && /^\d+$/.test(appStoreId) ? appStoreId : null,
  apple: appStoreId && /^\d+$/.test(appStoreId) ? `https://apps.apple.com/app/id${appStoreId}` : null,
  google: text('TAPI_PLAY_PUBLISHED') ? `https://play.google.com/store/apps/details?id=${APP_ID}` : null,
};
export const inStores = Boolean(stores.apple || stores.google);

/** Search engines come in only when the venues are real and it is known who runs the site. */
export const indexable = Boolean(database && operatorKnown);

/** The app that runs in a browser: the public show, until there is a database. `NEXT_PUBLIC_APP_URL` names another one, and an empty one says there is none. */
const preview = (process.env.NEXT_PUBLIC_APP_URL ?? (database ? '' : 'https://tapi-pokaz.vercel.app')).trim();
export const appUrl = /^https?:\/\/[^\s]+$/.test(preview) ? preview : null;
/** Nothing to install yet: every „open” button leads to the app in the browser. */
export const webApp = inStores ? null : appUrl;
