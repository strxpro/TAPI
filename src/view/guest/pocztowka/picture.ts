/** The card as a picture that leaves the app: the same plan, the same things, only finer. */
import { HEAD, BODY, pictureOf } from '../../biz/silnik/pen';
import { pinPath, PIN } from '../../kit/okno/shape';
import { TRACK } from '../../kit/okno/fit';
import type { Mini } from '../../map/mini';
import type { Trail } from '../../map/trail';
import { INK, tones, WHITE } from '../../theme/colour';
import type { Art } from './art';
import { DEPTH, faceOf, paperOf, RIM, sealHue, sealPath, wallPath } from './look';
import { UNDER, type Plan } from './plan';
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

/** px of a story and of the card in it. */
export const STORY = { w: 1080, h: 1920, turn: -2.5, alone: { card: 800, top: 322 }, said: { card: 600, top: 300 } } as const;
/**
 * The card on a table of another colour. A narrow phone cuts the sides of a story and its buttons lie over the foot, so the card keeps
 * clear of both. `said`: the story will write a sentence over the foot, and letters do not lie on the card.
 */
export async function printStory(printed: Printed, said: boolean): Promise<Blob> {
  const { plan, day } = printed;
  const place = said ? STORY.said : STORY.alone;
  const card = draw(printed, place.card / plan.w);
  const table = tones(sealHue(faceOf(day)), 'light');
  const canvas = document.createElement('canvas');
  canvas.width = STORY.w;
  canvas.height = STORY.h;
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('no 2d canvas');
  pen.fillStyle = table.full;
  pen.fillRect(0, 0, STORY.w, STORY.h);
  // One big pin under the card, half out of the picture.
  pen.fillStyle = table.glow;
  pen.fill(new Path2D(pinPath(1320, 1320 * PIN, -120, 250)));
  const [w, h, corner] = [card.width, card.height, card.width * 0.065];
  pen.translate(STORY.w / 2, place.top + h / 2);
  pen.rotate((STORY.turn * Math.PI) / 180);
  pen.translate(-w / 2, -h / 2);
  const edge = new Path2D();
  edge.roundRect(0, 0, w, h, corner);
  pen.save();
  Object.assign(pen, { shadowColor: `${INK}59`, shadowBlur: 70, shadowOffsetY: 34, fillStyle: paperOf(faceOf(day)).full });
  pen.fill(edge);
  pen.restore();
  pen.clip(edge);
  pen.drawImage(card, 0, 0);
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

  /* the things */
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
    const [left, top, corner] = [tag.x - tag.w / 2, tag.y - tag.h / 2, tag.h * 0.36];
    pen.save();
    Object.assign(pen, { shadowColor: `${INK}40`, shadowBlur: tag.h * 0.3 * ratio, shadowOffsetY: tag.h * 0.1 * ratio, fillStyle: WHITE });
    pen.beginPath();
    pen.roundRect(left, top, tag.w, tag.h, corner);
    pen.fill();
    pen.restore();
    const sign = tag.h - tag.font * 0.44;
    arts[index]!.sign(pen, left + tag.font * 0.22, top + tag.font * 0.22, sign);
    say(tag.text, left + sign + tag.font * 0.62, tag.y + tag.font * 0.35, tag.font, { color: INK, weight: 820 });
  }

  /* the corners */
  const { count, points } = plan;
  const small = w * 0.042;
  say(words.count, count.x, count.y - (words.fresh ? 2.35 : 1.15) * small, count.font, { weight: 900 });
  say(words.places, count.x, count.y - (words.fresh ? 1.2 : 0) * small, small, { weight: 740, font: BODY, track: -0.01 });
  if (words.fresh) say(words.fresh, count.x, count.y, small, { weight: 740, font: BODY, track: -0.01 });
  pen.save();
  pen.translate(points.x, points.y);
  pen.rotate((-10 * Math.PI) / 180);
  pen.fillStyle = price.full;
  pen.translate(-points.d / 2, -points.d / 2);
  pen.fill(new Path2D(sealPath(points.d)));
  pen.translate(points.d / 2, points.d / 2);
  say(words.points, 0, points.d * 0.09, points.d * sealFont(words.points), { weight: 900, color: price.onfull, align: 'center' });
  say(words.unit, 0, points.d * 0.27, points.d * 0.16, { weight: 760, font: BODY, color: price.onfull, align: 'center', track: -0.01 });
  pen.restore();
  return canvas;
}
/** Letters of the points, in widths of the seal: a longer number has smaller ones. */
export const sealFont = (points: string): number => Math.min(0.36, 1.32 / Math.max(3, points.length));
