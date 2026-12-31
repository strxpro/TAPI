/** The card as a picture that leaves the app: the same plan, the same things, only finer. */
import { HEAD, BODY, lay, pictureOf } from '../../biz/silnik/pen';
import { pinPath, PIN } from '../../kit/okno/shape';
import { TRACK } from '../../kit/okno/fit';
import type { Mini } from '../../map/mini';
import type { Trail } from '../../map/trail';
import { INK, tones, WHITE } from '../../theme/colour';
import type { Art } from './art';
import { DEPTH, faceOf, paperOf, RIM, sealHue, sealPath, wallPath } from './look';
import { LEAST, TAG_LINE, UNDER, type Plan } from './plan';
import type { Day } from './day';
import { paintTown } from './town';

export interface Words {
  date: string;
  count: string;
  places: string;
  fresh: string | null;
  points: string;
  unit: string;
}
export interface Printed {
  day: Day;
  plan: Plan;
  arts: readonly Art[];
  mini: Mini | null;
  trail: Trail;
  words: Words;
}

/** The whole card. `ratio`: px of the picture in one of the plan. */
export const printCard = (printed: Printed, ratio: number): Promise<Blob> => pictureOf(draw(printed, ratio));

/** Where things may lie on a sheet, px of the picture. */
interface Table {
  w: number;
  h: number;
  /** The card and the letter keep between these two. */
  top: number;
  low: number;
  /** Width of the card at most, and of the letter. */
  card: number;
  letter: number;
}
/** A narrow phone cuts the sides of a story, and whose it is and the answer to it lie over its head and its foot. */
export const STORY: Table = { w: 1080, h: 1920, top: 346, low: 1350, card: 716, letter: 856 };
/** Both sides of the card in one picture, for wherever people send pictures. */
const PAIR: Table = { w: 1080, h: 1620, top: 70, low: 1550, card: 900, letter: 960 };
const TURN = { card: -2.5, letter: 1.4 } as const;
/** Letters of the sentence, px of the picture: on the narrowest phone the small ones are still those of a paragraph. */
const SAID = { most: 88, least: 48, leading: 1.4, side: 48, above: 34, below: 40, under: 46 } as const;

/** The card on a table of another colour; under it, on paper of its own, the sentence from the back: letters never lie on the card. */
export const printStory = (printed: Printed, sentence: string): Promise<Blob> => onTable(printed, sentence, STORY);
/** The card alone is the picture; with a sentence both sides of it are. */
export const printBoth = (printed: Printed, sentence: string): Promise<Blob> => (sentence ? onTable(printed, sentence, PAIR) : printCard(printed, 1080 / printed.plan.w));

async function onTable(printed: Printed, sentence: string, room: Table): Promise<Blob> {
  const { plan, day } = printed;
  const paint = paperOf(faceOf(day));
  const table = tones(sealHue(faceOf(day)), 'light');
  const canvas = document.createElement('canvas');
  canvas.width = room.w;
  canvas.height = room.h;
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('no 2d canvas');
  const tall = plan.h / plan.w;
  const high = room.low - room.top;

  /* first the words, then as big a card as they leave room for */
  // A word without an end goes on in the next line.
  const text = sentence.replace(/\S{24}(?=\S)/gu, '$& ');
  const said = { width: room.letter - 2 * SAID.side, weight: 700, font: BODY, leading: SAID.leading };
  const heightOf = (lines: number, px: number) => lines * px * SAID.leading + SAID.above + SAID.below;
  let words = lay(pen, text, { ...said, size: SAID.least, lines: 9 });
  for (let px = SAID.most; px > SAID.least; px -= 4) {
    const one = lay(pen, text, { ...said, size: px, lines: 9 });
    if (one.px < px || (high - heightOf(one.rows.length, one.px)) / tall < room.card * 0.8) continue;
    words = one;
    break;
  }
  const letter = sentence ? heightOf(words.rows.length, words.px) : 0;
  const wide = Math.min(room.card, (high - letter) / tall);
  const card = draw(printed, wide / plan.w);
  const [w, h, corner] = [card.width, card.height, card.width * 0.065];
  const top = room.top + Math.max(0, high - letter - h) / 2;

  pen.fillStyle = table.full;
  pen.fillRect(0, 0, room.w, room.h);
  // One big pin under the card, half out of the picture.
  pen.fillStyle = table.glow;
  pen.fill(new Path2D(pinPath(1320, 1320 * PIN, -120, room.h * 0.13)));
  const lie = (width: number, height: number, y: number, turn: number, color: string, inside: () => void): void => {
    const edge = new Path2D();
    edge.roundRect(0, 0, width, height, corner);
    pen.save();
    pen.translate(room.w / 2, y + height / 2);
    pen.rotate((turn * Math.PI) / 180);
    pen.translate(-width / 2, -height / 2);
    pen.save();
    Object.assign(pen, { shadowColor: `${INK}59`, shadowBlur: 70, shadowOffsetY: 34, fillStyle: color });
    pen.fill(edge);
    pen.restore();
    pen.clip(edge);
    inside();
    pen.restore();
  };
  if (sentence) lie(room.letter, letter + SAID.under, top + h - SAID.under, TURN.letter, paint.mist, () => {
    const row = words.px * SAID.leading;
    const first = SAID.under + SAID.above;
    pen.fillStyle = paint.glow;
    for (let i = 1; i <= words.rows.length; i++) pen.fillRect(SAID.side, first + i * row - 4, room.letter - 2 * SAID.side, 4);
    Object.assign(pen, { font: `700 ${words.px}px ${BODY}`, fillStyle: INK, textAlign: 'left', textBaseline: 'alphabetic' });
    if ('letterSpacing' in pen) pen.letterSpacing = `${-0.015 * words.px}px`;
    words.rows.forEach((line, i) => pen.fillText(line, SAID.side, first + (i + 1) * row - words.px * 0.36));
  });
  lie(w, h, top, TURN.card, paint.full, () => pen.drawImage(card, 0, 0));
  card.width = card.height = 0;
  return pictureOf(canvas);
}

function draw({ day, plan, arts, mini, trail, words }: Printed, ratio: number): HTMLCanvasElement {
  const { w, h, pin, pad } = plan;
  const face = faceOf(day);
  const paint = paperOf(face);
  const price = tones(sealHue(face), 'light');
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('no 2d canvas');
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.fillStyle = paint.full;
  pen.fillRect(0, 0, w, h);
  const say = (text: string, x: number, y: number, size: number, { weight = 800, font = HEAD, color = paint.onfull, align = 'left' as CanvasTextAlign, track = TRACK } = {}) => {
    Object.assign(pen, { font: `${weight} ${size}px ${font}`, fillStyle: color, textAlign: align, textBaseline: 'alphabetic' });
    if ('letterSpacing' in pen) pen.letterSpacing = `${track * size}px`;
    pen.fillText(text, x, y);
  };

  /** The white strip under letters. */
  const slip = ({ x, y, w: width, h: height, font }: { x: number; y: number; w: number; h: number; font: number }) => {
    pen.save();
    Object.assign(pen, { shadowColor: `${INK}40`, shadowBlur: font * 0.55 * ratio, shadowOffsetY: font * 0.18 * ratio, fillStyle: WHITE });
    pen.beginPath();
    pen.roundRect(x - width / 2, y - height / 2, width, height, font * TAG_CORNER);
    pen.fill();
    pen.restore();
  };

  /* the head */
  say(words.date, plan.date.x, plan.date.y + plan.date.font * 0.86, plan.date.font, { weight: 720, font: BODY, track: -0.01 });
  const mark = plan.date.font * 1.05;
  pen.font = `900 ${mark}px ${HEAD}`;
  if ('letterSpacing' in pen) pen.letterSpacing = `${-0.03 * mark}px`;
  const wide = pen.measureText('TAPI').width;
  say('TAPI', w - pad - wide, plan.date.y + plan.date.font * 0.88, mark, { weight: 900 });
  const drop = mark * 0.72;
  pen.fill(new Path2D(pinPath(drop, drop * PIN, w - pad - wide - drop * 1.3, plan.date.y + plan.date.font * 0.5 - (drop * PIN) / 2)));
  plan.name.lines.forEach((line, i) => say(line, plan.name.x, plan.name.y + plan.name.size * (0.78 + i * 0.94), plan.name.size, { weight: 900 }));

  /* the town under the ice */
  const town = document.createElement('canvas');
  paintTown(town, mini, plan, { ratio, trail, broken: true });
  const shape = new Path2D(pinPath(pin.w, pin.h));
  pen.save();
  pen.translate(pin.x, pin.y);
  pen.save();
  pen.clip(shape);
  pen.drawImage(town, -UNDER, -UNDER, plan.view.width, plan.view.height);
  town.width = town.height = 0;
  pen.fillStyle = `${paint.deep}66`;
  pen.fill(new Path2D(wallPath(pin, w * DEPTH.x, w * DEPTH.y)), 'evenodd');
  pen.restore();
  pen.strokeStyle = WHITE;
  pen.lineWidth = w * RIM;
  pen.stroke(shape);
  pen.restore();

  /* the corners */
  const { count, points, rest } = plan;
  say(words.count, count.x, count.y, count.font, { weight: 900, track: -0.04 });
  notesOf(words).forEach((note, i) => say(note, count.x, count.notes[i]!, count.small, { weight: 740, font: BODY, track: -0.01 }));
  /* from a thing that stepped aside to its place */
  pen.lineCap = 'round';
  for (const { away, foot, x, y, size } of plan.things) {
    if (!away) continue;
    pen.strokeStyle = WHITE;
    pen.lineWidth = w * 0.009;
    pen.beginPath();
    pen.moveTo(foot.x, foot.y);
    pen.lineTo(x, y + size * 0.3);
    pen.stroke();
    pen.fillStyle = WHITE;
    pen.beginPath();
    pen.arc(foot.x, foot.y, w * 0.013, 0, 7);
    pen.fill();
  }
  pen.save();
  pen.translate(points.x, points.y);
  pen.rotate((-10 * Math.PI) / 180);
  pen.fillStyle = price.full;
  pen.translate(-points.d / 2, -points.d / 2);
  pen.fill(new Path2D(sealPath(points.d)));
  pen.translate(points.d / 2, points.d / 2);
  say(words.points, 0, points.d * 0.09, points.d * sealFont(words.points), { weight: 900, color: price.onfull, align: 'center' });
  say(words.unit, 0, points.d * 0.27, unitFont(points.d), { weight: 760, font: BODY, color: price.onfull, align: 'center', track: -0.01 });
  pen.restore();
  if (rest) {
    slip(rest);
    say(rest.text, rest.x, rest.y + rest.font * 0.35, rest.font, { color: INK, weight: 820, align: 'center' });
  }

  /* the things, over everything that lies on the paper */
  for (const { index, x, y, size, turn } of plan.things) {
    const sticker = arts[index]!.thing(size, ratio);
    pen.save();
    pen.translate(x, y);
    pen.rotate((turn * Math.PI) / 180);
    pen.drawImage(sticker, -sticker.width / ratio / 2, -sticker.height / ratio / 2, sticker.width / ratio, sticker.height / ratio);
    pen.restore();
    sticker.width = sticker.height = 0;
  }
  for (const { index, tag } of plan.things) {
    const left = tag.x - tag.w / 2 + tag.font * 0.22;
    slip(tag);
    arts[index]!.sign(pen, left, tag.y - tag.sign / 2, tag.sign);
    tag.lines.forEach((line, i) => say(line, left + tag.sign + tag.font * 0.4, tag.y + tag.font * (0.35 + (i - (tag.lines.length - 1) / 2) * TAG_LINE), tag.font, { color: INK, weight: 820 }));
  }
  return canvas;
}
/** Corners of a strip with a name, in sizes of its letters. */
export const TAG_CORNER = 0.66;
/** Letters of the unit under the points, px. */
export const unitFont = (seal: number): number => Math.max(LEAST, seal * 0.165);
/** What stands under the number. */
export const notesOf = ({ places, fresh }: Pick<Words, 'places' | 'fresh'>): string[] => (fresh ? [places, fresh] : [places]);
/** Letters of the points, in widths of the seal: a longer number has smaller ones. */
export const sealFont = (points: string): number => Math.min(0.36, 1.32 / Math.max(3, points.length));
