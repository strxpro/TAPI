/**
 * TAPI Sans: Mona Sans (OFL, fonts/OFL.txt) cut down by fonts/cut.py. One file, two names. "TAPI Head" is the same
 * letters, never lighter than 760: a headline is heavy whatever weight an older screen asks for.
 */
import file from './fonts/tapi-sans.woff2';

const faces = ([['TAPI Sans', '200 900'], ['TAPI Head', '760 900']] as const).map(([family, weight]) => {
  const face = new FontFace(family, `url(${file}) format('woff2')`, { weight, stretch: '75% 125%', display: 'block' });
  document.fonts.add(face);
  return face;
});

/** The letters lie in the document, so this takes a few milliseconds. Wait for it before anything is measured. */
export const fontReady: Promise<void> = Promise.all(faces.map((face) => face.load())).then(
  () => undefined,
  () => undefined,
);
