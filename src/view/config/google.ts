/**
 * The page in which Google draws its card (assets/google/, put there by tools/preview.mjs). The key of the card is locked to this
 * address in Google Cloud (docs/GOOGLE.md), and it is the only page the app may show in a frame: tools/build-view.mjs (`frame-src`)
 * and src/native/Shell.tsx let through nothing else. When the page moves, change it here and in Google Cloud.
 */
export const GOOGLE_HOST = 'https://tapi-pokaz.vercel.app';
export const GOOGLE_PAGE = `${GOOGLE_HOST}/google/index.html`;
