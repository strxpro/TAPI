import localFont from 'next/font/local';

/** The two files of the app (OFL), so the site and the app always speak with the same voice. */
const latin = localFont({
  src: '../../../src/view/theme/fonts/anybody-latin.woff2', variable: '--anybody', weight: '100 900', display: 'block',
  declarations: [{ prop: 'font-stretch', value: '50% 150%' }], adjustFontFallback: false, preload: true,
});
const extended = localFont({
  src: '../../../src/view/theme/fonts/anybody-latin-ext.woff2', variable: '--anybody-ext', weight: '100 900', display: 'block',
  declarations: [{ prop: 'font-stretch', value: '50% 150%' }], adjustFontFallback: false, preload: true,
});
export const fonts = `${latin.variable} ${extended.variable}`;
