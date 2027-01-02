/**
 * Draws a face out of its recipe: flat, thick papers laid one on another, the light from the upper left. Pure text, no
 * document needed. `layersOf` for the big portrait, whose papers move one by one, `svgOf` for one light picture.
 */
import { INK, mix, tones, WHITE } from '../../theme/colour';
import { read, type Part, type Recipe } from './recipe';

/** The sheet: the proportions of the pin. */
export const WIDE = 120;
export const TALL = 126;
/** From the bottom to the top. */
export const LAYERS = ['ground', 'back', 'body', 'head', 'beard', 'nose', 'mouth', 'eyes', 'brows', 'glasses', 'hair', 'hat', 'earrings'] as const;
export type Layer = (typeof LAYERS)[number];

/* ───────────────────────────────────────────────────────────── the papers ── */

/** Skins from the lightest to the deepest; the neighbours differ in warmth too. */
export const SKINS = ['#FFE4D6', '#FFD5B8', '#F9C4A0', '#F2BE86', '#E5A274', '#D99558', '#C47C4E', '#A9653C', '#8F4F30', '#764029', '#5E3222', '#4A281E'] as const;
/** The first ten grow by themselves. */
export const HAIRS = ['#2A2030', '#46291F', '#6E3F26', '#9A5730', '#C98A45', '#EDBE62', '#F8E3B0', '#DE6A30', '#A7A3B0', '#F1EEF5', '#FF74A8', '#4C78FF', '#9B6BF2', '#25BFD0', '#E8383A', '#FF9A3D'] as const;
const paper = (hue: number) => tones(hue).full;
/** White that still is a paper: a sheet of it does not vanish from a white screen. */
const MILK = mix(WHITE, paper(293), 0.16);
/** What is worn, on the back and on the head. */
export const CLOTHS = [INK, MILK, paper(5), paper(37), paper(92), paper(354), paper(325), paper(293), paper(262), paper(232), paper(203), paper(62)] as const;
/** What stands behind: a hue, so the whole screen can wear it too. */
export const GROUND_HUES = [92, 62, 37, 5, 354, 325, 293, 262, 232, 203] as const;
/** The last one is the night: deep enough for the lights, light enough for black hair to be seen on it. */
export const GROUNDS = [...GROUND_HUES.map(paper), tones(232).glow, mix(INK, paper(293), 0.3)] as const;

const GOLD = '#FFC93C';
/** Gold that has to be seen on a yellow sheet too. */
const RING = '#F08C00';
const RED = '#F0433A';
const STRAW = '#F6CF6B';

/* ─────────────────────────────────────────────────────────────── scissors ── */

const at = (n: number) => String(Math.round(n * 10) / 10);
const cut = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
const line = (d: string, colour: string, width: number, more = '') => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
const dot = (x: number, y: number, r: number, fill: string) => `<circle cx="${at(x)}" cy="${at(y)}" r="${r}" fill="${fill}"/>`;
const egg = (x: number, y: number, rx: number, ry: number, fill: string, more = '') => `<ellipse cx="${at(x)}" cy="${at(y)}" rx="${rx}" ry="${ry}" fill="${fill}"${more}/>`;
const box = (x: number, y: number, w: number, h: number, r: number, fill: string, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${more}/>`;
/** The same on the other side of the face. */
const pair = (drawn: string) => `${drawn}<g transform="matrix(-1 0 0 1 120 0)">${drawn}</g>`;
/** Only what lies under this line: hair under a hat. A sheet in a sheet cuts without a name that two faces on one page could share. */
const under = (y: number, drawn: string) => `<svg y="${y}" width="${WIDE}" height="${TALL - y}" viewBox="0 ${y} ${WIDE} ${TALL - y}">${drawn}</svg>`;

/* ─────────────────────────────────────────────────────────────── the head ── */

/** Half of the width, how low the cheek keeps it, how wide and how low the chin is. */
const HEADS = [[27, 24, 15, 88], [29.5, 26, 21, 86], [27.5, 33, 25, 87], [28.5, 15, 7, 91], [25, 31, 16, 94], [31, 30, 26, 85]] as const;
function headPath(shape: number, in_ = 0): string {
  const [half, low, chin, end] = HEADS[shape]!;
  const [l, r, b] = [60 - half + in_, 60 + half - in_, end - in_];
  return `M${l} 52C${l} 35 ${60 - half * 0.6} 25 60 25C${60 + half * 0.6} 25 ${r} 35 ${r} 52C${r} ${52 + low} ${60 + chin} ${b} 60 ${b}C${60 - chin} ${b} ${l} ${52 + low} ${l} 52Z`;
}
/** The mouth follows the chin. */
const mouthAt = (shape: number) => 75.5 + (HEADS[shape]![3] - 88) * 0.45;

interface Ink {
  skin: string;
  /** The same skin out of the light. */
  shade: string;
  blush: string;
  /** Lips and lines that have to be seen on any skin. */
  lip: string;
  hair: string;
  /** Strands. */
  dark: string;
  /** Hair behind the head. */
  behind: string;
  cloth: string;
  fold: string;
  hat: string;
  hatFold: string;
}
const foldOf = (colour: string) => (colour === INK ? mix(INK, WHITE, 0.22) : mix(colour, INK, colour === MILK ? 0.14 : 0.2));
function inks(recipe: Recipe): Ink {
  const skin = SKINS[recipe.skin]!;
  const hair = HAIRS[recipe.hairColour]!;
  const deep = recipe.skin > 7;
  const cloth = CLOTHS[recipe.wearColour]!;
  const hat = CLOTHS[recipe.hatColour]!;
  return {
    skin, hair, cloth, hat,
    shade: mix(skin, deep ? '#1E0B10' : '#A8323C', deep ? 0.44 : 0.24),
    blush: mix(skin, '#FF4D5E', deep ? 0.3 : 0.36),
    lip: deep ? mix(skin, '#FF8E86', 0.5) : INK,
    behind: mix(hair, recipe.hairColour ? '#3A1030' : '#000000', 0.3),
    dark: recipe.hairColour ? mix(hair, '#3A1030', 0.24) : mix(hair, WHITE, 0.2),
    fold: foldOf(cloth),
    hatFold: foldOf(hat),
  };
}

/* ─────────────────────────────────────────────────────────────── the hair ── */

const CAP = 'M31 56C28 33 42 20 60 20C78 20 92 33 89 56H86.2C86.6 48 85.4 43 82 40C74 35 46 35 38 40C34.6 43 33.4 48 33.8 56Z';
const PULLED = 'M31 56C28 32 42 19 60 19C78 19 92 32 89 57L86.4 56C85 45 77 35 60 34C43 35 35 45 33.6 56Z';
const PARTED = 'M31 58C27 31 41 18 60 18C79 18 93 31 89 58L86.6 57C86 47 75 38 60 27C45 38 34 47 33.4 57Z';
const CURLS = [[35, 46, 8], [33, 35, 9], [41, 24, 10], [53, 17, 10], [67, 17, 10], [79, 24, 10], [87, 35, 9], [85, 46, 8], [47, 32, 8], [59, 29, 9], [72, 32, 8.5]] as const;
const curls = (c: Ink) => CURLS.map(([x, y, r]) => dot(x, y, r, c.hair)).join('') + line('M38 27q5-5 9 0M55 20q5-5 9 0M73 26q5-5 9 1M34 40q3-4 7-1M79 40q4-3 7 1', c.dark, 2.4);

interface Hair { back?(c: Ink): string; front(c: Ink): string; /** Worn instead of hair: takes the colour of the hat, and a hat lies on it. */ cloth?: true; /** Lies over the ears. */ over?: true; /** Closes what is between the chin and the scarf. */ collar?(c: Ink): string }
const HAIR: readonly Hair[] = [
  // Nothing at all, and the light on it.
  { front: () => line('M44 35q5-5 11-6', WHITE, 3.4, ' opacity=".55"') },
  { front: (c) => cut(CAP, c.hair, ' opacity=".86"') },
  { front: (c) => cut('M31 57C25 34 34 15 59 14C85 13 97 32 89 57L86.5 56C86.5 50 86 46 84 43C72 45 55 41 47 31C46 40 40 45 36 46C34 49 33.5 53 33.5 56Z', c.hair) + line('M49 29C58 37 72 40 82 39', c.dark, 2.6) },
  { front: (c) => cut('M32 56C30 46 31 40 34 35C27 22 38 9 55 12C64 4 88 7 91 23C95 34 92 46 88 56H86.4C86.6 49 85.6 43 82 40C73 35 57 39 45 35C39 39 35 46 33.6 56Z', c.hair) + line('M43 30C47 20 60 17 72 19M58 30C64 26 73 25 81 28', c.dark, 2.8) },
  { front: (c) => cut('M60 27C57 41 46 47 36 50C34.6 55 34.4 60 33 66C24 52 25 17 60 15C95 17 96 52 87 66C85.6 60 85.6 55 84 50C74 47 63 41 60 27Z', c.hair) + line('M54 22C50 32 44 38 37 41M66 22C70 32 76 38 83 41', c.dark, 2.6) },
  { front: (c) => cut('M29 62C23 31 38 13 60 13C82 13 97 31 91 62C88 60 86.6 56 86 50L77 51L75 46L66 51L60 46L52 51L46 46L42 51L34 50C33.4 56 32 60 29 62Z', c.hair) },
  { front: curls },
  { back: (c) => dot(60, 45, 42, c.hair) + line('M28 30q4-5 8-3M84 26q5 0 7 5M24 52q-2 5 1 9M96 50q3 4 1 9M52 11q5-3 10-1', c.dark, 2.6), front: (c) => cut('M32 56C30 42 42 34 60 34C78 34 90 42 88 56C95 38 88 18 60 17C32 18 25 38 32 56Z', c.hair), over: true },
  { back: (c) => cut('M26 56C20 24 40 13 60 13C80 13 100 24 94 56L97 104C86 112 34 112 23 104Z', c.behind), front: (c) => cut('M61 24C57 39 45 45 36 51C34 64 34 78 36 94L23 100C22 72 22 15 60 14C98 15 98 72 97 100L84 94C86 78 86 64 84 51C76 45 65 39 61 24Z', c.hair), over: true },
  { back: (c) => cut('M60 12C36 11 22 27 26 46C18 54 27 62 20 73C14 84 26 90 20 102C34 114 86 114 100 102C94 90 106 84 100 73C93 62 102 54 94 46C98 27 84 11 60 12Z', c.behind), front: (c) => cut('M45 26C53 41 74 44 86 52C88 62 84 70 90 80C86 88 94 92 90 100C102 96 104 88 99 78C96 70 102 60 95 50C97 26 84 13 62 13C34 13 22 28 25 48C18 58 26 66 21 78C16 88 20 96 30 100C26 92 34 88 30 80C36 70 32 62 35 50C41 45 46 37 45 26Z', c.hair), over: true },
  { back: (c) => cut('M25 58C20 24 41 12 60 12C79 12 100 24 95 58C98 72 97 82 92 92L28 92C23 82 22 72 25 58Z', c.behind), front: (c) => cut('M26 92C20 62 22 13 60 13C98 13 100 62 94 92C90 94 86 93 84 91C88 76 88 62 87 50C73 45 47 45 33 50C32 62 32 76 36 91C34 93 30 94 26 92Z', c.hair) + line('M46 24L44 42M60 21V41M74 24L76 42', c.dark, 2.4), over: true },
  { front: (c) => cut('M31 56C30 46 32 38 38 32L48 29C41 38 36 46 31 56Z', c.hair, ' opacity=".5"') + cut('M42 24C56 9 95 11 97 45C99 66 96 80 87 90C90 74 89 60 86 52C75 48 56 43 46 33C39 36 36 30 42 24Z', c.hair) + line('M54 27C66 26 84 32 90 48', c.dark, 2.8) },
  { front: (c) => dot(60, 11, 12.5, c.hair) + line('M53 8q6-6 13 0', c.dark, 2.6) + cut(PULLED, c.hair) + box(50, 17, 20, 5.5, 2.7, RED) },
  { back: (c) => cut('M74 24C92 2 116 20 109 46C105 64 112 78 98 92C101 74 90 68 91 50Z', c.hair) + line('M98 26C102 40 98 56 101 72', c.dark, 2.8), front: (c) => cut(PULLED, c.hair) + line('M79 19L90 28', RED, 6) },
  { back: (c) => dot(31, 20, 13, c.hair) + dot(89, 20, 13, c.hair) + line('M25 18q5-7 11-3M84 15q6-4 11 3', c.dark, 2.8), front: (c) => cut(PARTED, c.hair) },
  { front: (c) => cut(PARTED, c.hair) + pair([66, 76, 86, 96].map((y, i) => egg(27 - i * 0.6, y, 7.6 - i * 0.5, 6.4, i % 2 ? c.dark : c.hair)).join('') + box(20, 101, 10, 4.5, 2.2, RED) + cut('M21 104H29L31 114C27 117 22 117 18 114Z', c.hair)), over: true },
  { front: (c) => cut(CAP, c.dark) + line('M39 42C34 34 38 27 42 25M48 37C44 30 46 24 50 21M60 36V19M72 37C76 30 74 24 70 21M81 42C86 34 82 27 78 25', c.hair, 5.4) },
  { back: (c) => line('M28 42L22 98M38 40L34 104M82 40L86 104M92 42L98 98', c.behind, 8.5), front: (c) => cut(PARTED, c.hair) + line('M54 22C40 30 30 44 29 88M48 20C34 26 24 40 20 84M66 22C80 30 90 44 91 88M72 20C86 26 96 40 100 84', c.hair, 7.5) + pair(box(16.5, 78, 7.5, 4.5, 2, GOLD)), over: true },
  { front: (c) => cut(CAP, c.hair, ' opacity=".34"') + cut('M49 41L44 29L47 24L42 14L50 13L49 3L58 7L65 0L68 8L76 5L74 14L80 17L74 26L76 31L71 41C66 35 54 35 49 41Z', c.hair) },
  { back: (c) => cut('M29 50C28 78 27 92 17 106C34 112 46 106 47 94H73C74 106 86 112 103 106C93 92 92 78 91 50Z', c.behind), front: (c) => cut('M30 58C24 32 38 14 60 14C82 14 96 32 90 58L86.6 57C86.6 53 86.6 50 86 47L78 42L74 47L66 41L60 46L53 41L47 47L42 42L34 47C33.4 50 33.4 53 33.4 57Z', c.hair) },
  { front: (c) => cut('M31 57L25 43L32 38L25 25L39 25L37 10L51 17L60 3L69 17L83 10L81 25L95 25L88 38L95 43L89 57L86.4 56C86 47 84 43 80 40L72 35L66 42L60 34L54 42L48 35L40 40C36 43 34 47 33.6 56Z', c.hair) },
  { front: (c) => cut('M29 66C22 42 30 14 61 13C92 13 98 42 91 64C88 58 86.6 51 84 45C74 47 59 43 52 33C51 45 41 52 35 53C33 58 32 62 29 66Z', c.hair) + line('M55 25C62 35 74 38 84 38M44 24C43 33 39 39 34 43', c.dark, 2.6) },
  { collar: (c) => box(40, 70, 40, 34, 8, c.hatFold), front: (c) => cut('M60 9C26 9 17 38 23 66C25 76 20 86 8 98V126H112V98C100 86 95 76 97 66C103 38 94 9 60 9ZM60 33C76 33 84.5 43 84.5 57C84.5 73 76 87.6 60 87.6C44 87.6 35.5 73 35.5 57C35.5 43 44 33 60 33Z', c.hat, ' fill-rule="evenodd"') + line('M29 74C34 96 62 104 92 92M24 92C40 110 72 114 98 104M37 24C45 17 58 16 66 18', c.hatFold, 3), cloth: true, over: true },
  { front: (c) => cut('M29 50C20 24 38 5 60 5C82 5 100 24 91 50C82 39 72 36 60 36C48 36 38 39 29 50Z', c.hat) + line('M32 42C40 22 62 12 86 18M31 34C44 14 64 8 78 10M90 42C82 26 68 20 54 20', c.hatFold, 3) + dot(60, 31, 4, GOLD), cloth: true },
  { front: (c) => pair(cut('M33 66C25 56 27 43 34 37C36 46 35 56 33 66Z', c.hair)) + line('M52 27q2-9 9-10M59 26q3-7 10-7M66 27q3-5 8-4', c.hair, 2.6) },
  { back: (c) => cut('M26 56C20 24 40 13 60 13C80 13 100 24 94 56L97 104C86 112 34 112 23 104Z', c.behind), front: (c) => cut('M36 94L23 100C22 72 22 14 60 14C98 14 98 72 97 100L84 94C88 78 88 64 87 50L76 52L72 47L62 52L54 47L47 52L33 50C32 64 32 78 36 94Z', c.hair), over: true },
];
export const isCloth = (hair: number): boolean => HAIR[hair]?.cloth === true;

/* ──────────────────────────────────────────────────────────── on the head ── */

/** `line`: hair above it is under the hat. */
const HATS: readonly ({ line: number; draw(c: Ink): string } | null)[] = [
  null,
  { line: 41, draw: (c) => cut('M29 44C26 21 41 9 60 9C79 9 94 21 91 44Z', c.hat) + dot(60, 9.5, 3, c.hatFold) + line('M60 12V32', c.hatFold, 2.4) + cut('M28 43C44 35 82 34 104 44C113 49 110 55 103 53C82 46 50 46 30 49C26 48 26 45 28 43Z', c.hatFold) },
  { line: 43, draw: (c) => cut('M29 46C24 20 41 6 60 6C79 6 96 20 91 46Z', c.hat) + box(26, 34, 68, 14, 7, c.hatFold) },
  { line: 40, draw: (c) => cut('M37 36C36 16 44 11 60 11C76 11 84 16 83 36Z', c.hat) + cut('M17 55C25 41 31 33 39 31H81C89 33 95 41 103 55C82 41 38 41 17 55Z', c.hatFold) },
  { line: 40, draw: (c) => cut('M36 40C35 22 41 7 50 10C56 13 64 13 70 10C79 7 85 22 84 40Z', c.hat) + cut('M36 31C50 34 70 34 84 31V40H36Z', c.hat === INK ? RED : INK) + cut('M11 42C30 34 90 34 109 42C102 51 82 47 60 47C38 47 18 51 11 42Z', c.hat) },
  { line: 40, draw: (c) => cut('M38 40V16C38 12 82 12 82 16V40Z', STRAW) + cut('M38 29C52 32 68 32 82 29V40H38Z', c.hat) + egg(60, 42, 50, 7, STRAW) + line('M24 42q36 6 72 0', mix(STRAW, INK, 0.2), 2.2) },
  { line: 35, draw: (c) => cut('M25 41C11 21 39 3 67 7C97 10 108 30 94 41C77 33 44 33 25 41Z', c.hat) + line('M64 8L67 1', c.hat, 3.6) + line('M84 17C92 21 94 27 93 32', c.hatFold, 2.8) },
  { line: 0, draw: (c) => line('M28 58C24 12 96 12 92 58', c.hat === MILK ? c.hatFold : c.hat, 7) + pair(box(20, 48, 14, 25, 7, c.hat) + box(30, 51, 5.5, 19, 2.7, c.hatFold)) },
  { line: 39, draw: (c) => cut('M30 47C27 25 42 13 60 13C78 13 93 25 90 47C74 37 46 37 30 47Z', c.hat) + cut('M88 40L106 34L101 45L110 53L89 48Z', c.hatFold) + [[44, 29], [58, 22], [72, 27], [52, 34], [67, 34], [82, 36], [38, 38]].map(([x, y]) => dot(x!, y!, 1.9, c.hatFold)).join('') },
  { line: 30, draw: () => cut('M33 39L28 9L44 21L60 3L76 21L92 9L87 39C70 33 50 33 33 39Z', GOLD) + cut('M33 39L31.8 32C50 26 70 26 88.2 32L87 39C70 33 50 33 33 39Z', RING) + dot(60, 20, 3.6, RED) + dot(43, 25.6, 2.7, paper(232)) + dot(77, 25.6, 2.7, paper(232)) },
  // The hat of the mountains around Skoczów.
  { line: 40, draw: (c) => line('M80 30C88 20 92 10 90 1', c.hat === INK ? WHITE : c.hat, 5) + cut('M37 40C36 18 46 11 60 11C74 11 84 18 83 40Z', INK) + box(36, 30, 48, 9, 2, RED) + [42, 51, 60, 69, 78].map((x) => dot(x, 34.5, 2.7, WHITE)).join('') + cut('M15 42C34 35 86 35 105 42C98 50 80 47 60 47C40 47 22 50 15 42Z', INK) },
  { line: 43, draw: (c) => dot(60, 5, 8.5, c.hatFold) + cut('M29 46C24 21 41 9 60 9C79 9 96 21 91 46Z', c.hat) + line('M35 29L42 22L49 29L56 22L63 29L70 22L77 29L84 22', c.hatFold, 3.4) + box(26, 34, 68, 14, 7, c.hatFold) },
];

/* ───────────────────────────────────────────────────────────── on the face ── */

const LEFT = 47.5;
const RIGHT = 72.5;
const EYE: number = 58;
const white = (x: number, ry = 7.4) => egg(x, EYE, 6.4, ry, WHITE);
const look = (x: number, y = EYE, r = 4.5) => dot(x, y, r, INK) + dot(x - 1.5, y - 1.7, 1.35, WHITE);
const lid = (c: Ink, x: number, y: number) => cut(`M${x - 7.4} ${y}V48H${x + 7.4}V${y}Z`, c.skin) + line(`M${x - 6.6} ${y}H${x + 6.6}`, INK, 2.8);
const closed = (c: Ink, x: number, up: boolean) => line(`M${x - 6} ${up ? 60 : 57}q6 ${up ? -7 : 6} 12 0`, c.lip, 3.4);
/** Lines around the eyes are ink also on a deep skin: the white of the eye carries them. */
const EYES: readonly ((c: Ink) => string)[] = [
  () => white(LEFT) + white(RIGHT) + look(LEFT + 0.6) + look(RIGHT - 0.6),
  () => white(LEFT) + white(RIGHT) + look(LEFT + 2.1, 59) + look(RIGHT + 2.1, 59),
  (c) => white(LEFT) + white(RIGHT) + look(LEFT, 60) + look(RIGHT, 60) + lid(c, LEFT, 56.4) + lid(c, RIGHT, 56.4),
  (c) => closed(c, LEFT, true) + closed(c, RIGHT, true),
  (c) => white(LEFT) + look(LEFT + 0.6) + closed(c, RIGHT, true),
  () => white(LEFT) + white(RIGHT) + look(LEFT + 0.4) + look(RIGHT - 0.4) + line('M41.4 54.5C43 50 52 49.6 53.8 54', INK, 2.8) + line('M78.6 54.5C77 50 68 49.6 66.2 54', INK, 2.8) + line('M41.6 53L37.6 50.4M43.4 51L40.6 47.4M78.4 53L82.4 50.4M76.6 51L79.4 47.4', INK, 2.2),
  () => dot(LEFT, EYE, 6, WHITE) + dot(RIGHT, EYE, 6, WHITE) + dot(LEFT, EYE, 4.9, INK) + dot(RIGHT, EYE, 4.9, INK),
  () => pair(cut('M39.4 59C43 52.4 51.6 52 55.4 59.4C51.6 64.2 43.2 64.2 39.4 59Z', WHITE) + line('M39.2 59C43 52 51.6 51.6 55.6 59.2', INK, 2.6)) + dot(LEFT + 0.6, EYE, 3.9, INK) + dot(RIGHT - 0.6, EYE, 3.9, INK),
  (c) => closed(c, LEFT, false) + closed(c, RIGHT, false) + line('M42.4 61L40.4 64M77.6 61L79.6 64', c.lip, 2.2),
  () => dot(LEFT, EYE, 8.4, WHITE) + dot(RIGHT, EYE, 8.4, WHITE) + dot(LEFT, EYE, 3.1, INK) + dot(RIGHT, EYE, 3.1, INK),
  () => white(LEFT, 6.4) + white(RIGHT, 6.4) + look(LEFT + 0.4) + look(RIGHT - 0.4) + pair(cut('M40.2 57C42.6 50.6 51.4 50 54.6 55.4C50.4 53.4 45 53.6 41.6 57.2L35.6 53.2Z', INK)),
  () => white(LEFT) + white(RIGHT) + look(LEFT, 55.4) + look(RIGHT, 55.4),
];

const brow = (d: string, c: Ink, w = 4) => pair(line(d, browInk(c), w));
/** Brows are never paler than can be seen, and never lost on a deep skin. */
const browInk = (c: Ink) => mix(c.hair, INK, 0.34);
const BROWS: readonly ((c: Ink) => string)[] = [
  () => '',
  (c) => brow('M41 46.6L53 46', c, 4.4),
  (c) => brow('M40.4 47.4C43 42.6 50 42.2 54 45.8', c),
  (c) => brow('M41 43.6L54 48', c, 4.4),
  (c) => brow('M40.6 48L53.4 43', c, 4),
  (c) => brow('M40.6 46.4C44 42.8 50 42.6 53.6 45', c, 2.2),
  (c) => pair(cut('M38.6 48.6C38 43 46 39.6 54.6 43.4C56.4 46 55 49 52.6 49.2C47.6 46.8 43 47.4 38.6 48.6Z', browInk(c))),
  (c) => line('M40.6 47.4L53 46.8', browInk(c), 4.2) + line('M66.4 44.4C70 39 77 39 80.4 43.6', browInk(c), 4.2),
  (c) => line('M41 47.4C44 43.4 50 43 54 46', browInk(c), 4) + line('M66 46C67.6 44.6 69.4 43.9 71.2 43.8M76.6 44.8L79 47.4', browInk(c), 4),
];

const NOSES: readonly ((c: Ink) => string)[] = [
  // Our pin, standing on its head.
  (c) => cut('M60 58.6C62.4 62 65 63.8 65 67.2A5 5 0 0 1 55 67.2C55 63.8 57.6 62 60 58.6Z', c.shade),
  (c) => cut('M61 57.4L67 69.4C64.6 71.6 58.6 71.8 55.6 70.2Z', c.shade),
  (c) => dot(60, 67, 4.3, c.shade),
  (c) => egg(60, 67.6, 8.2, 4.5, c.shade),
  (c) => line('M62 55.6L64.8 67.4C64 70 59.6 70.2 57.4 69', c.shade, 3.6),
  (c) => cut('M59.4 54.6C66 56.4 68.4 65 67 70.6C63.6 72.6 58.6 71.6 57 69.6C60 66 60 60 59.4 54.6Z', c.shade),
  (c) => line('M55.6 66.4q4.4 5 8.8 0', c.shade, 3.6),
  (c) => egg(60, 67, 6.4, 4.2, c.shade) + `<circle cx="64.6" cy="70.4" r="2.9" fill="none" stroke="${GOLD}" stroke-width="1.9"/>`,
];

const TONGUE = '#FF7A85';
const MOUTH_IN = '#5A1226';
/** Drawn around 75.5. */
const MOUTHS: readonly ((c: Ink) => string)[] = [
  (c) => line('M50 74.4C53.4 80 66.6 80 70 74.4', c.lip, 3.8),
  () => cut('M48.6 72.6H71.4C71.4 88 48.6 88 48.6 72.6Z', MOUTH_IN) + cut('M50 72.6H70L69 76.6H51Z', WHITE) + cut('M53.4 81.6C56 78.8 64 78.8 66.6 81.6C64.8 84.6 55.2 84.6 53.4 81.6Z', TONGUE),
  (c) => cut('M48 73.4C55 76 65 76 72 73.4C72 84 48 84 48 73.4Z', WHITE) + line('M48 73.4C55 76 65 76 72 73.4C72 84 48 84 48 73.4Z', c.lip, 2.8) + line('M56 75.6V80.6M64 75.6V80.6', c.lip, 1.8),
  (c) => line('M52.6 77.4C58 79.4 65 78.4 69.4 73', c.lip, 3.8),
  (c) => line('M52.6 76.6H67.4', c.lip, 3.8),
  () => cut('M49.6 75.6C53 70.6 57.6 70.4 60 72.6C62.4 70.4 67 70.6 70.4 75.6C66 82.6 54 82.6 49.6 75.6Z', '#E0405A') + line('M51.4 75.6C56 77.2 64 77.2 68.6 75.6', '#8E1B36', 2),
  (c) => cut('M56.6 77.4H67.4V81.6A5.4 5.4 0 0 1 56.6 81.6Z', TONGUE) + line('M50 74C53.4 79 66.6 79 70 74', c.lip, 3.8),
  () => egg(60, 77, 4.6, 5.4, MOUTH_IN),
  (c) => cut('M48.6 72.6H71.4C71.4 86 48.6 86 48.6 72.6Z', MOUTH_IN) + cut('M52 72.6H58.4V77.4H52.6ZM61.6 72.6H68L67.4 77.4H61.6Z', WHITE) + line('M48.6 72.6H71.4', c.lip, 2.4),
  () => cut('M55 73.6C57 71 59 71.4 60 73C61 71.4 63 71 65 73.6C64.6 77.4 62.4 80 60 81C57.6 80 55.4 77.4 55 73.6Z', '#E0405A'),
  () => cut('M45.6 71.6C54 75 66 75 74.4 71.6C73 90 47 90 45.6 71.6Z', MOUTH_IN) + cut('M47.4 72.4C55 75.4 65 75.4 72.6 72.4L71.4 77.2C64 79.6 56 79.6 48.6 77.2Z', WHITE),
  (c) => line('M52.4 78.6C55 74.2 65 74.2 67.6 78.6', c.lip, 3.8),
];

/** The mouth has to stay open: the beard is cut around it. */
const JAW = 'M31 58C30 78 40 97 60 97C80 97 90 78 89 58C86 66 82 69 76 68.6C66 67 54 67 44 68.6C38 69 34 66 31 58ZM50 74.4C53 71 67 71 70 74.4C70.6 81 66 85 60 85C54 85 49.4 81 50 74.4Z';
const TACHE = 'M60 69.4C56 66.4 48.6 67.4 45 74C50 75.6 56 75 60 72.6C64 75 70 75.6 75 74C71.4 67.4 64 66.4 60 69.4Z';
/** `over`: lies on the lip, not under it. */
const BEARDS: readonly { under?(c: Ink): string; over?(c: Ink): string }[] = [
  {},
  { under: (c) => cut(JAW, c.hair, ' fill-rule="evenodd" opacity=".26"') },
  { over: (c) => cut(TACHE, c.hair) },
  { over: (c) => cut('M60 69.4C55 66 47 68 43.4 73C40 75.6 36.6 73.6 37.6 69.6C32 75 38.4 81.4 46 78.6C52 76.8 57 75.4 60 72.6C63 75.4 68 76.8 74 78.6C81.6 81.4 88 75 82.4 69.6C83.4 73.6 80 75.6 76.6 73C73 68 65 66 60 69.4Z', c.hair) },
  { under: (c) => cut('M52 82C55 84.6 65 84.6 68 82C70.6 91 66 100 60 100C54 100 49.4 91 52 82Z', c.hair) },
  { under: (c) => cut(JAW, c.hair, ' fill-rule="evenodd"') },
  { under: (c) => cut('M30 56C29 76 34 92 42 102C48 113 54 117 60 117C66 117 72 113 78 102C86 92 91 76 90 56C87 65 82 69 76 68.6C66 67 54 67 44 68.6C38 69 33 65 30 56ZM50 74.4C53 71 67 71 70 74.4C70.6 81 66 85 60 85C54 85 49.4 81 50 74.4Z', c.hair, ' fill-rule="evenodd"') + line('M52 92L54 106M60 93V110M68 92L66 106', c.dark, 2.6) },
  { under: (c) => cut('M55.6 83C58 84.4 62 84.4 64.4 83L62.6 91H57.4Z', c.hair), over: (c) => cut(TACHE, c.hair) },
  { under: (c) => pair(cut('M31 52C31 66 34 76 41 84C43 78 42 70 38.6 64C37 60 36.6 56 36.6 52Z', c.hair)) },
];

const FRECKLES = [[40.6, 66.4], [45, 68.8], [49.4, 66], [43.4, 72.6]] as const;
const freckles = (c: Ink) => pair(FRECKLES.map(([x, y]) => dot(x, y, 1.35, c.shade)).join(''));
const blush = (c: Ink) => pair(egg(41.6, 69, 6, 4.4, c.blush));
const MARKS: readonly ((c: Ink) => string)[] = [
  () => '', freckles, blush,
  (c) => blush(c) + freckles(c),
  () => dot(74, 71.4, 1.8, INK),
  () => `<g transform="rotate(-14 60 65)">${box(50.6, 61.4, 18.8, 7.6, 3.8, '#FFF1DC')}${box(56.4, 61.4, 7.2, 7.6, 0, '#F3C9A4')}</g>`,
  (c) => line('M44 67.6C41.4 71 41.6 75 43 78M76 67.6C78.6 71 78.4 75 77 78M49 38.6C55 36.6 65 36.6 71 38.6M38.4 61.4L34.8 63.4M81.6 61.4L85.2 63.4', c.shade, 2.2),
];

const frame = (d: string, w = 3.4) => line(d, INK, w);
const arms = frame('M36.4 55L30.4 53M83.6 55L89.6 53', 3.2);
const GLASSES: readonly (() => string)[] = [
  () => '',
  () => `<circle cx="${LEFT}" cy="${EYE}" r="10.6" fill="#fff" fill-opacity=".22" stroke="${INK}" stroke-width="3"/><circle cx="${RIGHT}" cy="${EYE}" r="10.6" fill="#fff" fill-opacity=".22" stroke="${INK}" stroke-width="3"/>` + frame('M57.6 56q2.4-2 4.8 0', 3) + arms,
  () => pair(box(36, 49, 22, 17, 5, WHITE, ` fill-opacity=".2" stroke="${INK}" stroke-width="4.4"`)) + frame('M57 54H63', 4) + arms,
  () => pair(cut('M34.6 50.4H58.4C59 60 56 67.4 47.6 67.4C39.6 67.4 35.6 62 34.6 50.4Z', INK) + line('M40.4 56L44 53.6', WHITE, 2.4)) + frame('M56 52H64', 4) + arms,
  () => pair(cut('M36.4 51.6C42 49.4 53 49.4 57.6 51.6C58.4 62 54 68.6 48.4 68.6C41 68.6 36.6 61 36.4 51.6Z', '#FF9A3D', ` fill-opacity=".88" stroke="${INK}" stroke-width="2.4"`)) + frame('M56 51.4H64M57.4 55.6H62.6', 2.2) + arms,
  () => pair(cut('M32.8 47.4C40 50 50 48.6 57.4 51.4C58.4 60.6 54.4 66 47.4 66C39.6 66 35.6 60 32.8 47.4Z', WHITE, ` fill-opacity=".24" stroke="${RED}" stroke-width="3.8" stroke-linejoin="round"`)) + line('M57 54H63', RED, 3.6),
  () => pair(cut('M47.5 68.6C41 64 36.6 60.4 36.6 55.4C36.6 49.6 44.4 48.4 47.5 53.6C50.6 48.4 58.4 49.6 58.4 55.4C58.4 60.4 54 64 47.5 68.6Z', RED) + line('M40.6 55.4L42.6 53.4', WHITE, 2.2)) + line('M57.6 54.6H62.4', RED, 3) + arms,
  () => box(33.6, 49.6, 52.8, 16.6, 8.3, INK) + line('M42 58L46 54M49 59.4L55 53.4', paper(232), 2.6) + line('M70 59.4L74 55.4', paper(325), 2.6) + arms,
];

/** They hang from the lobe, whatever the hair does, so a choice is always seen. */
const EARRINGS: readonly ((x: number) => string)[] = [
  () => '',
  (x) => dot(x, 69.4, 2.7, RING),
  (x) => `<circle cx="${x}" cy="74.6" r="5.6" fill="none" stroke="${RING}" stroke-width="2.6"/>`,
  (x) => dot(x, 69, 1.9, RING) + cut(`M${x} 70.6L${x + 3.9} 78A4.1 4.1 0 1 1 ${x - 3.9} 78Z`, RED),
  (x) => dot(x, 69.6, 2.2, WHITE) + dot(x, 75, 3.5, WHITE),
  (x) => line(`M${x} 69V77`, RING, 2.2) + cut(`M${x} 74.6L${x + 1.9} 78.8L${x + 6.2} 79.2L${x + 3} 82.2L${x + 3.9} 86.6L${x} 84.2L${x - 3.9} 86.6L${x - 3} 82.2L${x - 6.2} 79.2L${x - 1.9} 78.8Z`, RING),
];

/* ────────────────────────────────────────────────────────────── what is worn ── */

const CHEST = 'M5 126C7 110 19 103 37 99.6C42 98.6 46 97.4 48 95H72C74 97.4 78 98.6 83 99.6C101 103 113 110 115 126Z';
const neck = (c: Ink, low = 104) => cut(`M48.4 76H71.6V95C70 ${low} 50 ${low} 48.4 95Z`, c.skin) + cut('M48.4 82C53 92 67 92 71.6 82V90C67 97.4 53 97.4 48.4 90Z', c.shade);
const WEAR: readonly ((c: Ink) => string)[] = [
  (c) => cut(CHEST, c.cloth) + neck(c) + line('M47.4 95.6C50 106.4 70 106.4 72.6 95.6', c.fold, 3.2),
  // A hood, its strings and the pocket that nobody sees.
  (c) => cut('M33 104C30 92 40 84 48 84H72C80 84 90 92 87 104Z', c.fold) + cut(CHEST, c.cloth) + neck(c, 102) + cut('M46 92C42 97 40 100 41 104C50 112 70 112 79 104C80 100 78 97 74 92C74 103 46 103 46 92Z', c.cloth) + line('M51 106V117M69 106V115', c.fold === c.cloth ? INK : c.fold, 2.8),
  (c) => cut(CHEST, c.cloth) + neck(c, 108) + line('M60 108V126', c.fold, 2.6) + cut('M47 92L60 108L48.6 114L39.6 98.6Z', c.cloth) + cut('M73 92L60 108L71.4 114L80.4 98.6Z', c.cloth) + line('M47.4 93L60 108L72.6 93M39.6 98.6L48.6 114L60 108L71.4 114L80.4 98.6', c.fold, 2.4) + dot(64.4, 117, 1.5, c.fold),
  (c) => cut(CHEST, c.cloth) + neck(c) + cut('M46.4 88C52 92.4 68 92.4 73.6 88L75.4 102C68 107 52 107 44.6 102Z', c.cloth) + line('M45.6 96C52 100.6 68 100.6 74.4 96', c.fold, 2.6),
  (c) => cut(CHEST, c.cloth) + neck(c, 96) + cut('M46.4 93L60 117L73.6 93C74 97 80 98 80 98L60 126L40 98C42 98 46 97 46.4 93Z', c.fold) + cut('M48.4 94L60 114L71.6 94C68 102 52 102 48.4 94Z', c.skin),
  (c) => cut(CHEST, MILK) + line('M12 113C40 106 80 106 108 113M8 122C40 115 80 115 112 122M36 102.6C44 108 76 108 84 102.6', c.cloth === MILK ? paper(232) : c.cloth, 4) + neck(c) + line('M47.4 95.6C50 106.4 70 106.4 72.6 95.6', c.cloth === MILK ? paper(232) : c.cloth, 3),
  (c) => cut(CHEST, c.cloth) + cut('M46 96L60 126H60L74 96Z', c.cloth === MILK ? INK : MILK) + neck(c) + cut('M46.6 93.4L60 126L38 126L33 108L42 109L36.6 99.6Z', c.fold) + cut('M73.4 93.4L60 126L82 126L87 108L78 109L83.4 99.6Z', c.fold),
  (c) => cut(CHEST, c.cloth === MILK ? paper(354) : MILK) + neck(c) + cut('M38 126V112C46 115 74 115 82 112V126Z', c.cloth) + line('M36 100L42 114M84 100L78 114', c.cloth, 6.4) + dot(43, 115, 2.5, GOLD) + dot(77, 115, 2.5, GOLD),
  (c) => cut(CHEST, c.skin) + neck(c, 99) + cut('M30 126L36 101L42.6 99.4C45 110 75 110 77.4 99.4L84 101L90 126Z', c.cloth),
  (c) => cut(CHEST, c.cloth) + neck(c, 99) + cut('M45 89C51 95 57 97.4 60 100C63 97.4 69 95 75 89L79 99C72 104 64 107 60 109C56 107 48 104 41 99Z', c.fold) + line('M60 101V126', MILK, 2.6) + line('M16 110L36 103M104 110L84 103', MILK, 2.8),
  (c) => cut(CHEST, MILK) + neck(c) + cut('M30 126L34 101L45 98.6L53 126ZM90 126L86 101L75 98.6L67 126Z', c.cloth === MILK ? RED : c.cloth) + [[47, 99], [51, 103.4], [56.6, 106], [63.4, 106], [69, 103.4], [73, 99]].map(([x, y]) => dot(x!, y!, 3.3, RED)).join(''),
  (c) => cut(CHEST, mix(c.cloth === INK ? paper(232) : c.cloth, INK, 0.3)) + neck(c) + cut('M41 90C48 97 72 97 79 90C84 94 84 103 79 106C68 111 52 111 41 106C36 103 36 94 41 90Z', c.cloth) + cut('M66 104L80 102L84 126H70Z', c.cloth) + line('M43 99C52 104 68 104 77 99M72 117L82 115', c.fold, 2.8),
];

/* ─────────────────────────────────────────────────────────────── together ── */

/** Every paper by its name. */
export function layersOf(recipe: Recipe): Record<Layer, string> {
  const c = inks(recipe);
  const [half] = HEADS[recipe.shape]!;
  const hair = HAIR[recipe.hair]!;
  const hat = HATS[recipe.hat]!;
  const beard = BEARDS[recipe.beard]!;
  // Hair and hats are cut for the usual head and give a little for the others.
  const give = half / 27;
  const fit = (drawn: string) => (drawn && give !== 1 ? `<g transform="translate(${at(60 - 60 * give)} 0) scale(${Math.round(give * 1000) / 1000} 1)">${drawn}</g>` : drawn);
  const hidden = (drawn: string) => (hat?.line && drawn ? under(hat.line, drawn) : drawn);
  const low = at(mouthAt(recipe.shape) - 75.5);
  const moved = (drawn: string) => (drawn && low !== '0' ? `<g transform="translate(0 ${low})">${drawn}</g>` : drawn);
  const ear = egg(60 - half + 0.6, 61, 6.4, 7.8, c.skin) + line(`M${at(60 - half - 2.4)} 58.6q3.6 1.4 2.4 5`, c.shade, 2);
  return {
    ground: `<rect width="${WIDE}" height="${TALL}" fill="${GROUNDS[recipe.ground]}"/>`,
    back: fit(hidden(hair.back?.(c) ?? '')),
    body: WEAR[recipe.wear]!(c) + (hair.collar?.(c) ?? ''),
    // The cheek away from the light is one shade deeper: the same head once more, a little to the left and narrower.
    head: `${pair(ear)}${cut(headPath(recipe.shape), c.shade)}<g transform="translate(-2.4 -1.2) scale(.985)">${cut(headPath(recipe.shape, 0.6), c.skin)}</g>${MARKS[recipe.marks]!(c)}`,
    beard: fit(moved(beard.under?.(c) ?? '')),
    nose: NOSES[recipe.nose]!(c),
    mouth: moved(MOUTHS[recipe.mouth]!(c) + (beard.over?.(c) ?? '')),
    eyes: EYES[recipe.eyes]!(c),
    brows: BROWS[recipe.brows]!(c),
    glasses: GLASSES[recipe.glasses]!(),
    hair: fit(hidden(hair.front(c))),
    hat: fit(hat?.draw(c) ?? ''),
    earrings: recipe.earrings && !(hair.cloth && hair.over) ? EARRINGS[recipe.earrings]!(60 - half - 1) + EARRINGS[recipe.earrings]!(60 + half + 1) : '',
  };
}

/** Which paper to touch when a part has changed. */
export const LAYER_OF: Record<Part, Layer> = {
  skin: 'head', shape: 'head', hair: 'hair', hairColour: 'hair', eyes: 'eyes', brows: 'brows', nose: 'nose', mouth: 'mouth', beard: 'beard', marks: 'head', glasses: 'glasses', hat: 'hat', hatColour: 'hat', earrings: 'earrings', wear: 'body', wearColour: 'body', ground: 'ground',
};

/** One picture, for everywhere a photograph could stand. */
export function svgOf(word: string): string {
  const layers = layersOf(read(word));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDE} ${TALL}" width="${WIDE}" height="${TALL}">${LAYERS.map((name) => layers[name]).join('')}</svg>`;
}

/** The same as an address for `<img src>`. It lives as long as the app: a face is two or three kilobytes. */
export const addressOfFace = (word: string): string => URL.createObjectURL(new Blob([svgOf(word)], { type: 'image/svg+xml' }));

/* ──────────────────────────────────────────────────── a piece of the face, big ── */

/** Where to look from so that one part fills a square. */
const CLOSE: Record<Part, string> = {
  skin: '16 14 88 88', shape: '16 14 88 88', marks: '30 38 60 60', hair: '5 -1 110 110', hairColour: '5 -1 110 110', eyes: '31 33 58 58', brows: '33 24 54 54', nose: '37 41 46 46', mouth: '35 52 50 50', beard: '20 36 80 80',
  glasses: '26 27 68 68', hat: '4 -6 112 112', hatColour: '4 -6 112 112', earrings: '14 20 92 92', wear: '14 40 92 92', wearColour: '14 40 92 92', ground: '0 2 120 120',
};
/** Papers that only get in the way of it. */
const ASIDE: Partial<Record<Part, readonly Layer[]>> = {
  skin: ['body', 'glasses', 'hat', 'earrings'], shape: ['body', 'glasses', 'hat', 'beard', 'earrings'], marks: ['back', 'body', 'glasses', 'beard', 'earrings'], hair: ['hat', 'glasses', 'earrings'], hairColour: ['hat', 'glasses', 'earrings'],
  eyes: ['back', 'body', 'glasses', 'hat', 'earrings'], brows: ['back', 'body', 'glasses', 'hat', 'earrings'], nose: ['back', 'body', 'glasses', 'beard', 'earrings'], mouth: ['back', 'body', 'earrings'], beard: ['back', 'body', 'earrings'], glasses: ['back', 'body', 'hat', 'earrings'],
  hat: ['earrings'], hatColour: ['earrings'], wear: ['earrings'], wearColour: ['earrings'],
};
/** The face with this kind of the part, seen from close up, without its ground. */
export function closeUp(recipe: Recipe, part: Part, kind = recipe[part]): string {
  const layers = layersOf({ ...recipe, ...(ASIDE[part]?.includes('hat') && { hat: 0 }), [part]: kind });
  const aside = ASIDE[part] ?? [];
  const drawn = LAYERS.filter((name) => (part === 'ground' || name !== 'ground') && !aside.includes(name)).map((name) => layers[name]).join('');
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${CLOSE[part]}" width="100" height="100">${drawn}</svg>`)}`;
}
