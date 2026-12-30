import localFont from 'next/font/local';

/** The files of the app (OFL), so the site and the app always speak with the same voice. */
const archivo = localFont({
  src: '../../../src/view/theme/fonts/archivo-latin.woff2', variable: '--archivo', weight: '400 800', display: 'block', adjustFontFallback: false,
});
const archivoExt = localFont({
  src: '../../../src/view/theme/fonts/archivo-latin-ext.woff2', variable: '--archivo-ext', weight: '400 800', display: 'block', adjustFontFallback: false,
});
const jakarta = localFont({
  src: '../../../src/view/theme/fonts/jakarta-latin.woff2', variable: '--jakarta', weight: '200 800', display: 'block', adjustFontFallback: false,
});
const jakartaExt = localFont({
  src: '../../../src/view/theme/fonts/jakarta-latin-ext.woff2', variable: '--jakarta-ext', weight: '200 800', display: 'block', adjustFontFallback: false,
});
export const fonts = [archivo, archivoExt, jakarta, jakartaExt].map((font) => font.variable).join(' ');
