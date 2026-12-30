/** The two faces of the app lie in the document, so this takes a few milliseconds. Await it before the first render. */
export const fontReady: Promise<void> = Promise.all(
  ["500 20px Archivo", "700 20px Archivo", "500 16px 'Plus Jakarta Sans'", "700 16px 'Plus Jakarta Sans'"].map((font) => document.fonts.load(font, 'aą')),
).then(
  () => undefined,
  () => undefined,
);

/** Over this many characters a name does not stand beside another one in a line. */
export const LONG = 12;
