/**
 * TAPI Sans: Mona Sans (OFL, fonts/OFL.txt) cut by fonts/cut.py into four files, one for every weight, all of one width.
 * Text is 560, a label 700, a button and a name on a field 800, a headline 900. Each file also answers for the weights
 * around its own, so an older screen that asks for 600 gets text and not something bolder by surprise. "TAPI Head" is the
 * same letters, never lighter than 800. Nothing in the app stretches letters: a long name gets smaller or another line
 * (kit/okno/fit.ts).
 */
import text from './fonts/tapi-sans-560.woff2';
import label from './fonts/tapi-sans-700.woff2';
import button from './fonts/tapi-sans-800.woff2';
import head from './fonts/tapi-sans-900.woff2';

const faces = (
  [
    ['TAPI Sans', '1 630', text],
    ['TAPI Sans', '631 750', label],
    ['TAPI Sans', '751 850', button],
    ['TAPI Sans', '851 1000', head],
    ['TAPI Head', '1 850', button],
    ['TAPI Head', '851 1000', head],
  ] as const
).map(([family, weight, file]) => {
  const face = new FontFace(family, `url(${file}) format('woff2')`, { weight, display: 'block' });
  document.fonts.add(face);
  return face;
});

/** The letters lie in the document, so this takes a few milliseconds. Wait for it before anything is measured. */
export const fontReady: Promise<void> = Promise.all(faces.map((face) => face.load())).then(
  () => undefined,
  () => undefined,
);
