export type StandColor = 'black' | 'white';
/** `matte` = moulded plastic, `gloss` = polished acrylic. */
export type StandFinish = 'matte' | 'gloss';
export type StandLang = 'pl' | 'en' | 'it';

/** A one-colour mark printed at the bottom of the label. */
export interface StandLogo {
  /** SVG path data. */
  d: string;
  /** viewBox: x, y, width, height. */
  box: readonly [number, number, number, number];
  /** Draw the path as a line of this width instead of filling it. */
  stroke?: number;
}

/** Everything that is printed on the label. */
export interface StandPrint {
  venue: string;
  /** The exact text of the QR code: `makeLink('stand', code)`. */
  payload: string;
  color: StandColor;
  /** Any CSS colour. */
  accent: string;
  /** The line under the logo (`StandDesign.caption`). */
  caption: string;
  /** The invitation beside the contactless sign. */
  hint: string;
  logo?: StandLogo;
  /** CSS font families. */
  displayFont: string;
  textFont: string;
}
