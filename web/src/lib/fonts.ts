import localFont from 'next/font/local';

/**
 * The files of the app (TAPI Sans, OFL), so the site and the app always speak with the same voice. The weights each
 * file answers for are those of src/view/theme/fonts.ts; the head is never lighter than 800.
 */
const text = localFont({
  src: [
    { path: '../../../src/view/theme/fonts/tapi-sans-560.woff2', weight: '1 630' },
    { path: '../../../src/view/theme/fonts/tapi-sans-700.woff2', weight: '631 750' },
    { path: '../../../src/view/theme/fonts/tapi-sans-800.woff2', weight: '751 1000' },
  ],
  variable: '--tapi', display: 'block', adjustFontFallback: false,
});
const head = localFont({
  src: [{ path: '../../../src/view/theme/fonts/tapi-sans-800.woff2', weight: '1 1000' }],
  variable: '--tapi-head', display: 'block', adjustFontFallback: false,
});
export const fonts = [text, head].map((font) => font.variable).join(' ');
