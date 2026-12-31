/**
 * The signs of the sample places, one square drawing (96 × 96, to the edges) for each, readable at 24 px. Everything
 * that matters keeps to a circle of 80 in the middle, so the plate may have any corner. `light` and `dark` are the same
 * drawing in other colours, where the plate would sink into the ground. Real places send a picture of their own.
 */
import type { Photo } from '../../api/contract';
import { registerSigns } from './znak';

type Paints = readonly [plate: string, a: string, b: string, c?: string];
interface Drawn {
  light: Paints;
  dark?: Paints;
  d(paint: { p: string; a: string; b: string; c: string }): string;
}

const SIGNS: Record<string, Drawn> = {
  /* a burger that sticks its tongue out */
  mlask: { light: ['#5B0F24', '#FFC247', '#FF6680'], dark: ['#FFD9B8', '#C4361F', '#FF6680'],
    d: ({ p, a, b }) => `<path fill="${a}" d="M12 46C12 26 28 16 48 16s36 10 36 30c0 2-1 3-3 3H15c-2 0-3-1-3-3zM15 66h66c2 0 3 1 3 3 0 7-5 12-12 12H24c-7 0-12-5-12-12 0-2 1-3 3-3z"/><path fill="${b}" d="M10 57c0-3 2-5 5-5h66a5 5 0 0 1 0 10h-9v13a11 11 0 0 1-22 0V62H15c-3 0-5-2-5-5z"/><path stroke="${p}" stroke-width="3" stroke-linecap="round" d="M61 64v9M34 30l4-3M50 26h5M65 34l3 3"/>` },
  /* the dot over the Ż is on fire */
  zarko: { light: ['#211A17', '#FFF0D6', '#FF6A2B', '#FFC93C'], dark: ['#FFC93C', '#211A17', '#E5391A', '#FFF0D6'],
    d: ({ a, b, c }) => `<path fill="${a}" d="M23 41c17-3 34-3 51-1 2 0 3 2 2 4L47 70c10-1 19-1 27 0 2 0 3 2 3 4l-1 6c0 2-2 3-4 3-16-2-32-2-48 0-2 0-4-2-4-4v-4c0-2 1-3 2-4l28-18c-9 0-18 0-26 2-2 0-4-1-4-3l-1-5c0-1 2-3 4-2z"/><path fill="${b}" d="M50 6c1 8 12 12 12 21 0 7-6 11-13 11s-13-4-13-11c0-5 3-7 4-11 2 1 3 3 4 5 4-4 6-9 6-15z"/><path fill="${c}" d="M50 23c1 4 5 5 5 9 0 3-3 5-6 5s-6-2-6-5c0-4 5-5 7-9z"/>` },
  /* a scoop with a cone for a hat, up to no good */
  galgan: { light: ['#2A48D4', '#FFF1DE', '#FF9E3D', '#FF5C8A'], dark: ['#FFB0D2', '#FFF8EE', '#EE7A1B', '#D92662'],
    d: ({ p, a, b, c }) => `<path fill="${b}" d="M57 7 31 38l41 9z"/><path stroke="${p}" stroke-width="2.5" d="m49 17 19 13M40 27l25 16M62 24 41 40M67 38 57 44"/><path fill="${a}" d="M24 40c12-8 40-3 50 7 6 2 7 9 3 12 1 16-10 27-27 27S20 75 21 58c-6-5-3-14 3-18z"/><path fill="${c}" d="M48 70h14v5a7 7 0 0 1-14 0z"/><path fill="none" stroke="#22204A" stroke-width="4.5" stroke-linecap="round" d="M36 69c9 3 19 2 28-5M58 54c3-3 7-3 9 0"/><circle cx="40" cy="55" r="4.5" fill="#22204A"/>` },
  /* a record with a crack that runs like lightning */
  trzask: { light: ['#FF5638', '#1B1412', '#FFE9CF'],
    d: ({ p, a, b }) => `<circle cx="48" cy="48" r="38" fill="${a}"/><g fill="none" stroke="${b}" stroke-width="1.5" opacity=".4"><circle cx="48" cy="48" r="31"/><circle cx="48" cy="48" r="24"/></g><circle cx="48" cy="48" r="15" fill="${b}"/><path fill="${p}" d="M61 4 36 46l13 2-14 45 27-50-14-2L74 9z"/>` },
  /* a mug that came out crooked, still wet with glaze */
  ulep: { light: ['#B9492A', '#FFEBD2', '#3E6BE0'],
    d: ({ a, b }) => `<path fill="none" stroke="${a}" stroke-width="8" d="M68 38c13-4 19 5 15 15-3 9-11 13-20 12"/><path fill="${a}" d="M15 27c18 4 36 3 55-3 3 15 3 31-3 46-1 5-4 8-9 9-10 2-20 2-29 0-5-1-8-4-9-8-4-15-6-29-5-44z"/><path fill="${b}" d="M15 27c18 4 36 3 55-3l1 13c-3 4-6 4-8 1-3-4-8-3-9 2v11c0 7-9 7-9 0V41c-1-5-7-5-9 0-2 7-9 6-10 0-2-4-7-3-11 0z"/>` },
  /* the head of a hydrangea from the aunt's courtyard */
  hortensja: { light: ['#DDD0FF', '#4B3BC4', '#8C74FF', '#17734C'],
    d: ({ a, b, c }) => `<path fill="${c}" d="M45 66C37 58 20 57 8 67c10 12 27 14 37 7v14h6V74c10 7 27 5 37-7-12-10-29-9-37-1z"/><g fill="none" stroke-width="12.5" stroke-linecap="round"><path stroke="${b}" d="m26 34 8 8m0-8-8 8M53 18l8 8m0-8-8 8M53 50l8 8m0-8-8 8"/><path stroke="${a}" d="m35 18 8 8m0-8-8 8M62 34l8 8m0-8-8 8M35 50l8 8m0-8-8 8M44 34l8 8m0-8-8 8"/><path stroke="#FFF" stroke-width="5" d="M48 38h0M39 22h0M66 38h0M39 54h0M57 22h0M30 38h0M57 54h0"/></g>` },
  /* the sun comes up over the rim of the cup */
  zorzyk: { light: ['#3A2A8F', '#FFF1DE', '#FF8552'], dark: ['#FFBE94', '#3A2A8F', '#E5391A'],
    d: ({ a, b }) => `<path fill="${b}" d="M27 46a19 19 0 0 1 38 0z"/><path fill="none" stroke="${b}" stroke-width="6" stroke-linecap="round" d="M46 19v-7M27 27l-5-5M65 27l5-5"/><path fill="none" stroke="${a}" stroke-width="6.5" d="M68 55h5a8 8 0 0 1 0 16h-8"/><path fill="${a}" d="M18 51h56v4a28 28 0 0 1-56 0zM26 86c0-2 1-3 3-3h34c2 0 3 1 3 3z"/>` },
  /* a candle one carries to the table */
  knotek: { light: ['#3C1131', '#FFE3C2', '#FFB02E'], dark: ['#FFE3C2', '#5A1547', '#F07A13'],
    d: ({ a, b }) => `<path fill="${b}" d="M45 9c6 7 10 12 10 17a10 10 0 0 1-20 0c0-5 5-9 10-17z"/><g fill="none" stroke="${a}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M45 28v11M34 72V43c0-3 1-4 4-4h14c3 0 4 1 4 4v29M43 40v11a4 4 0 0 0 8 0V40M17 71h56c0 8-6 13-14 13H31c-8 0-14-5-14-13z"/><circle cx="77" cy="66" r="7"/></g>` },
  /* noodles go up in the shape of an S */
  siorb: { light: ['#FFD23C', '#1B2A5E', '#E5391A'],
    d: ({ p, a, b }) => `<g fill="none"><path stroke="${b}" stroke-width="18" d="M52 60c0-17-18-12-18-25 0-17 22-20 33-9"/><path stroke="${p}" stroke-width="2.5" d="M55 60c0-19-18-14-18-25 0-13 18-16 28-7M49 60c0-15-18-10-18-25 0-21 26-24 38-11"/></g><path fill="${a}" d="M11 55h74c0 14-8 23-19 28v5H30v-5c-11-5-19-14-19-28z"/><path stroke="${p}" stroke-width="3.5" stroke-linecap="round" d="M23 64c3 6 7 9 12 11"/>` },
  /* a whale whose tail is an open book */
  wieloryb: { light: ['#FFC3AC', '#15436F', '#FFFDF7', '#E03A3A'],
    d: ({ p, a, b, c }) => `<path fill="${a}" d="M8 60c0-18 14-27 30-25 19 2 20 16 29 14 4-1 5-6 5-10l8 1c1 24-13 43-41 43C20 83 8 75 8 60z"/><path fill="${c}" d="M76 46 54 38V18l23 8 11-9v20z"/><path fill="${b}" d="m76 41-18-6V20l18 6 9-7v16z"/><path stroke="${a}" stroke-width="2.5" d="M76 25v17"/><path fill="none" stroke="${p}" stroke-width="3" stroke-linecap="round" d="M9 66c10 3 19 2 26-3M42 50h6"/><circle cx="33" cy="52" r="8" fill="${b}"/><circle cx="31" cy="53" r="3.5" fill="${a}"/>` },
  /* a loaf with the K the baker cuts before the oven */
  kromus: { light: ['#1D5B3E', '#EBA34A', '#FFF3DC'], dark: ['#FFE0A8', '#B4611B', '#FFF3DC'],
    d: ({ a, b }) => `<path fill="${a}" d="M48 11c24 0 38 15 38 36 0 23-15 38-39 38S10 70 10 48c0-22 15-37 38-37z"/><path fill="${b}" d="M32 22c6 15 7 34 2 52-7-17-8-35-2-52zM70 24c-7 14-17 22-32 26 5-14 16-23 32-26zM43 49c15 2 25 10 30 23-14-1-25-9-30-23z"/>` },
  /* the name jumps out of the speaker */
  lomot: { light: ['#D4FF3F', '#15120F', '#15120F'], d: ({ a }) => `<path fill="${a}" transform="rotate(-7 48 48)" d="M23.3 36.9q12-.1 19.8-.4q-.5 2.1-.6 4q-.1 2-.1 4.8H13.1q.3-5.5 .3-12.2l-3.4 1.1V24.8l3.4-1.1q0-4.2-.3-8.5H23.3V20.7l11.9-3.7V26.4l-11.9 3.7zM47.1 30q0-7.4 4.4-11.5q4.5-4.2 14-4.2q9.6 0 14 4.2q4.5 4.1 4.5 11.5q0 7.5-4.5 11.6q-4.4 4.1-14 4.1q-9.5 0-14-4.2q-4.4-4.1-4.4-11.5zM74.2 30q0-3.7-2-5.4q-2.1-1.8-6.7-1.8q-4.5 0-6.5 1.8q-2.1 1.7-2.1 5.4q0 3.7 2.1 5.5q2 1.7 6.5 1.7q4.6 0 6.7-1.7q2-1.8 2-5.5zM33.9 60l2 19.3H29.1l-.5-13.8l-2.6 13.8H19l-2.7-13.7l-.4 13.7H9l2.1-19.3H20.1l2.3 12.6l2.1-12.6zM38.2 69.5q0-4.7 2.8-7.4q2.9-2.7 9-2.7q6.2 0 9 2.7q2.9 2.7 2.9 7.4q0 4.8-2.9 7.4q-2.8 2.7-9 2.7q-6.1 0-9-2.7q-2.8-2.6-2.8-7.4zM55.6 69.5q0-2.4-1.3-3.5q-1.3-1.1-4.3-1.1q-2.9 0-4.2 1.1q-1.3 1.1-1.3 3.5q0 2.4 1.3 3.5q1.3 1.1 4.2 1.1q3 0 4.3-1.1q1.3-1.1 1.3-3.5zM87 65.6q-4.2-.2-8.1-.2V79.3H72.2V65.4q-3.9 0-8 .2V60H87z"/>` },
  /* three fish make the face of the cat */
  ryby: { light: ['#0E6A62', '#FFF0DA', '#FF6A45'], dark: ['#FFB79C', '#123F3B', '#FF6A45'],
    d: ({ a, b }) => `<path fill="${a}" d="M17 14c0-3 3-4 5-2l15 12h22l15-12c2-2 5-1 5 2v36c0 20-12 33-31 33S17 70 17 50z"/><path fill="${b}" d="M43 47c-4 6-11 6-15 2l-5 4V41l5 4c4-4 11-4 15 2zM53 47c4 6 11 6 15 2l5 4V41l-5 4c-4-4-11-4-15 2zM60 67c-5 7-15 7-20 2l-6 5V60l6 5c5-5 15-5 20 2z"/><path stroke="${a}" stroke-width="4" stroke-linecap="round" d="M37 46h0M59 46h0M53 66h0"/>` },
  /* a button sewn on with an N */
  nici: { light: ['#E22F5C', '#FFF2DC', '#1C3F94'],
    d: ({ p, a, b }) => `<circle cx="45" cy="50" r="35" fill="${a}"/><circle cx="45" cy="50" r="27" fill="none" stroke="${p}" stroke-width="3"/><path stroke="${p}" stroke-width="11" stroke-linecap="round" d="M36 40h0M54 40h0M36 60h0M54 60h0"/><path fill="none" stroke="${b}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" d="M36 60V40l18 20V40c4-14 14-24 32-31"/>` },
  /* ── Bologna ── */
  /* a slice with its tip on fire */
  bruciapelo: { light: ['#0E5638', '#FFD05E', '#FF5A2E', '#DF8A35'], dark: ['#FFE6BC', '#F7A81B', '#E2371B', '#A8541B'],
    d: ({ p, a, b, c }) => `<path fill="${b}" d="M50 6c2 9 14 15 14 28 0 9-7 15-16 15s-16-6-16-15c0-6 4-9 5-14 3 1 4 4 5 6 5-5 8-12 8-20z"/><path fill="${a}" d="M44 33c1-3 7-3 8 0l22 41H22z"/><path fill="${c}" d="M18 71c20-6 40-6 60 0 5 1 7 5 5 9s-5 6-9 5c-17-4-35-4-52 0-4 1-7-1-9-5s0-8 5-9z"/><g fill="${b}"><circle cx="50" cy="49" r="4.5"/><circle cx="41" cy="61" r="5"/><circle cx="58" cy="62" r="5"/></g>` },
  /* a candle with a nose: going by feel */
  lume: { light: ['#8A1A33', '#FFE8CD', '#FFB62E'], dark: ['#FFD3BF', '#8A1A33', '#E5571A'],
    d: ({ p, a, b }) => `<path fill="${b}" d="M43 5c6 8 11 12 11 18a11 11 0 0 1-22 0c0-6 5-10 11-18z"/><path fill="${a}" d="M30 38c0-3 2-5 5-5h16c4 0 6 2 6 6v5c9 2 19 8 19 14 0 5-6 7-12 6l-7-1v18h11c0 6-4 9-9 9H27c-5 0-9-3-9-9h12z"/><path fill="none" stroke="${p}" stroke-width="4" stroke-linecap="round" d="M38 49c3 3 7 3 10 0M43 70c4 3 9 2 11-2"/>` },
  /* the steam still snores */
  sveglio: { light: ['#B4DFF7', '#1C3557', '#F2542D'],
    d: ({ a, b }) => `<path fill="none" stroke="${b}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" d="M29 25h12L29 39h12M50 9h17L50 29h17"/><path fill="none" stroke="${a}" stroke-width="7" d="M70 57h5a8 8 0 0 1 0 17h-8"/><path fill="${a}" d="M16 50h58c1 13-4 24-13 30h12c1 0 2 1 2 3 0 3-2 4-5 4H20c-3 0-5-1-5-4 0-2 1-3 2-3h12c-9-6-14-17-13-30z"/>` },
  /* the portico goes on to both sides, the lamp is lit */
  ondina: { light: ['#B8381F', '#FFE3BC', '#FFB81F', '#1D6149'], dark: ['#E8623C', '#FFEBCF', '#A32C18', '#1D4B3B'],
    d: ({ a, b, c }) => `<path fill="${a}" d="M33 84V54a15 15 0 0 1 30 0v30zM-9 84V54a15 15 0 0 1 30 0v30zM75 84V54a15 15 0 0 1 30 0v30zM0 89h96v7H0z"/><path stroke="${b}" stroke-width="3" d="M48 38v15"/><circle cx="48" cy="60" r="7" fill="${b}"/><path fill="${c}" d="M37 9h22v20H37zM1 9h16v20H1zM79 9h16v20H79z"/><path stroke="${a}" stroke-width="2.5" d="M48 9v20M6 9v20M90 9v20M31 31h34M-5 31h28M73 31h28"/>` },
  /* an S that melts faster than one can lick */
  sbrodolo: { light: ['#C9EC8E', '#6A2A18', '#FFF6E4'],
    d: ({ a, b }) => `<g fill="none" stroke-linecap="round"><path stroke="${a}" stroke-width="19" d="M67 26C57 14 31 15 30 31c-1 17 37 10 37 28 0 15-27 17-38 5"/><path stroke="${a}" stroke-width="9" d="M35 68v12M49 70v17M63 64v9"/><path stroke="${b}" stroke-width="4.5" d="M31 25c4-5 10-6 16-6"/></g>` },
  /* a croissant for a moon: the oven is on before dawn */
  buonora: { light: ['#1A2453', '#F5A93F', '#FFF1D2'], dark: ['#FFD978', '#A85514', '#FFF8E6'],
    d: ({ p, a, b }) => `<path fill="${a}" d="M58 9C27 9 9 28 11 52c2 22 19 35 41 33 15-1 27-9 33-22 1-3-2-5-5-4-19 7-36-1-37-16-1-13 8-21 18-26 5-3 3-8-3-8z"/><path fill="none" stroke="${p}" stroke-width="4" stroke-linecap="round" d="M41 12c-2 6-1 12 4 17M18 29c4 6 12 10 22 10M12 57c9 2 21 0 30-7M29 80c7-3 14-11 17-21M58 85c1-7 0-14-4-21"/><path fill="${b}" d="m72 22 4 10 11 1-9 7 3 11-9-6-9 6 3-11-9-7 11-1z"/>` },
  /* a crash, as comics draw it */
  fracasso: { light: ['#25104A', '#FFE23D', '#25104A'], dark: ['#FF5E93', '#FFE23D', '#25104A'],
    d: ({ a, b }) => `<path fill="${a}" d="m44 4 9 16 17-10-1 18 21-1-12 16 14 11-18 5 7 19-19-6-4 20-14-14-15 14-1-20-21 3 12-16L3 48l18-7-9-19 20 5z"/><path fill="${b}" d="m35 27 29-5 2 11-17 3 1 7 14-2 1 10-14 3 3 17-12 2z"/>` },
  /* a record, and the rustle that comes off it */
  fruscio: { light: ['#F3E7C6', '#1B2620', '#FF6B35'],
    d: ({ p, a, b }) => `<circle cx="36" cy="60" r="46" fill="${a}"/><g fill="none" stroke="${p}" stroke-width="2" opacity=".5"><circle cx="36" cy="60" r="37"/><circle cx="36" cy="60" r="29"/></g><circle cx="36" cy="60" r="18" fill="${b}"/><circle cx="36" cy="60" r="4" fill="${p}"/><path fill="none" stroke="${b}" stroke-width="6" stroke-linecap="round" d="M61 15c6 3 11 8 14 14M69 5c8 4 15 11 19 19"/>` },
  /* the bookmark went for a walk */
  segnalibro: { light: ['#FFE9C4', '#D8293C', '#1F2A44'],
    d: ({ p, a, b }) => `<path fill="${a}" d="M34 9h26c3 0 4 1 4 4l1 41 14 20c1 3-1 5-4 4L52 66 31 83c-3 2-5 0-5-3l4-67c0-3 1-4 4-4z"/><g fill="none" stroke="${b}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M27 82v5h10M76 76l5 5 6-6"/></g><g fill="${p}"><circle cx="42" cy="28" r="6"/><circle cx="56" cy="28" r="6"/></g><path fill="none" stroke="${b}" stroke-width="5" stroke-linecap="round" d="M44 28h0M58 28h0"/><path fill="none" stroke="${p}" stroke-width="3" stroke-linecap="round" d="M45 42c3 3 7 3 10 0"/>` },
  /* the last row, elbow to elbow */
  gomiti: { light: ['#FFD75A', '#C71C3C', '#2B1433'],
    d: ({ p, a, b }) => `<path fill="${a}" d="M0 0h96v22c-7 10-17 10-24 2-6 10-18 10-24 0-6 10-18 10-24 0-7 8-17 8-24-2z"/><path fill="${b}" d="M0 96V81c2-10 10-14 19-14 7 0 12 2 15 6 3-4 8-6 14-6s11 2 14 6c3-4 8-6 15-6 9 0 17 4 19 14v15z"/><g fill="${b}"><circle cx="19" cy="53" r="11"/><circle cx="48" cy="50" r="11"/><circle cx="77" cy="53" r="11"/></g><path fill="none" stroke="${p}" stroke-width="3" stroke-linecap="round" d="M34 74v16M62 74v16"/>` },
};

// The paints are variables of the element, so the drawing follows the look around it without being made again.
const PAINT = { p: 'var(--znak-p)', a: 'var(--znak-a)', b: 'var(--znak-b)', c: 'var(--znak-c)' };
registerSigns(
  Object.fromEntries(
    Object.entries(SIGNS).map(([key, { light, dark = light, d }]) => {
      const pair = (i: 0 | 1 | 2 | 3) => `var(--l, ${light[i] ?? light[2]}) var(--d, ${dark[i] ?? dark[2]})`;
      return [key, { plate: light[0], inside: `<path fill="var(--znak-p)" d="M0 0h96v96H0z"/>${d(PAINT)}`, paints: { '--znak-p': pair(0), '--znak-a': pair(1), '--znak-b': pair(2), '--znak-c': pair(3) } }];
    }),
  ),
);

/** The logo of a sample place, for the data of the demo: `logo: sampleLogo('mlask')`. */
export function sampleLogo(key: string): Photo | null {
  const sign = SIGNS[key];
  return sign ? { id: `logo-${key}`, ref: `sample/logo-${key}`, width: 96, height: 96, color: sign.light[0], focal: { x: 0.5, y: 0.5 } } : null;
}
export const SAMPLE_LOGOS: readonly string[] = Object.keys(SIGNS);
