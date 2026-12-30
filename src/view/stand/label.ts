import { encodeQR } from 'qr';
import { LABEL_RATIO } from './ratio';
import type { StandLogo, StandPrint } from './types';

/** Width of the print in pixels; the QR comes out at about 18 px per module. */
export const PRINT_WIDTH = 1024;
export const PRINT_HEIGHT = Math.round(PRINT_WIDTH / LABEL_RATIO);

const PAPER = { black: '#0c0c0e', white: '#ececea' } as const;
const INK = { black: '#f6f6f4', white: '#121214' } as const;
/** Scanners want dark on light, whatever the stand and the accent look like. */
const QR_PAPER = '#ffffff';
const QR_INK = '#000000';

type Pen = CanvasRenderingContext2D;

/** Draws the label. Resolves once the fonts it needs are really there. */
export async function drawLabel(print: StandPrint): Promise<HTMLCanvasElement> {
  const text = `${print.venue}${print.hint}${print.caption}TAPI`;
  await Promise.allSettled([
    document.fonts.load(`700 100px ${print.displayFont}`, text),
    document.fonts.load(`600 40px ${print.textFont}`, text),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = PRINT_WIDTH;
  canvas.height = PRINT_HEIGHT;
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('2D canvas is not available');

  const W = PRINT_WIDTH;
  const H = PRINT_HEIGHT;
  const margin = 72;
  const band = 236;
  const ink = INK[print.color];

  pen.fillStyle = PAPER[print.color];
  pen.fillRect(0, 0, W, H);

  // The accent band: where the phone goes.
  pen.fillStyle = print.accent;
  pen.fillRect(0, H - band, W, band);
  const onAccent = readableOn(pen, W / 2, H - band / 2);

  // The code, as large as the label allows.
  const qr = 620;
  const qrTop = H - band - 64 - qr;
  drawQr(pen, print.payload, (W - qr) / 2, qrTop, qr);

  // The name in the space that is left above.
  pen.fillStyle = ink;
  drawName(pen, print.venue.trim(), print.displayFont, W / 2, 56, qrTop - 48, W - margin * 2);

  // The band: contactless sign and the invitation on the left, logo and caption on the right.
  pen.fillStyle = onAccent;
  pen.strokeStyle = onAccent;
  const middle = H - band / 2;
  drawWaves(pen, margin + 6, middle, 118);
  const right = W - margin;
  const logoWidth = drawLogo(pen, print, right, middle);
  const left = margin + 118;
  drawLines(pen, print.hint, print.textFont, left, middle, right - logoWidth - 48 - left);
  return canvas;
}

/** Black or white, whichever is easier to read on the colour that was just painted there. */
function readableOn(pen: Pen, x: number, y: number): string {
  const [r = 0, g = 0, b = 0] = pen.getImageData(x, y, 1, 1).data;
  const linear = [r, g, b].map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  const light = 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
  return light > 0.179 ? '#0b0b0c' : '#ffffff';
}

function drawQr(pen: Pen, payload: string, x: number, y: number, size: number) {
  if (!payload) return;
  // Four modules of silence on every side belong to the code. Whole pixels only: no soft edges.
  const modules = encodeQR(payload, 'raw', { ecc: 'medium', border: 4 });
  const cell = Math.floor(size / modules.length);
  const inner = cell * modules.length;
  pen.fillStyle = QR_PAPER;
  pen.beginPath();
  pen.roundRect(x, y, size, size, cell * 2.2);
  pen.fill();
  pen.fillStyle = QR_INK;
  const left = x + Math.round((size - inner) / 2);
  const top = y + Math.round((size - inner) / 2);
  modules.forEach((row, r) =>
    row.forEach((dark, c) => {
      if (dark) pen.fillRect(left + c * cell, top + r * cell, cell, cell);
    }),
  );
}

const SMALLEST_NAME = 40;

/** One line if it can be large, otherwise two or three. Only a single endless word can be cut, with an ellipsis. */
function drawName(pen: Pen, name: string, font: string, x: number, top: number, bottom: number, width: number) {
  if (!name) return;
  const face = (size: number) => `700 ${size}px ${font}`;
  const height = bottom - top;
  const fits = (lines: string[], size: number) => {
    pen.font = face(size);
    return lines.every((line) => pen.measureText(line).width <= width) && lines.length * size * 1.04 <= height;
  };
  const largest = (lines: string[]) => {
    for (let size = 148; size >= SMALLEST_NAME; size -= 4) if (fits(lines, size)) return size;
    return 0;
  };
  const words = name.split(/\s+/);
  const part = (from: number, to?: number) => words.slice(from, to).join(' ');
  const options = [[name]];
  for (let a = 1; a < words.length; a++) {
    options.push([part(0, a), part(a)]);
    for (let b = a + 1; b < words.length; b++) options.push([part(0, a), part(a, b), part(b)]);
  }
  const best = options
    .sort((a, b) => a.length - b.length)
    .map((lines) => ({ lines, size: largest(lines) }))
    // Another line has to be worth it; with the same number of lines the larger letters win.
    .reduce((a, b) => (b.size > a.size * (b.lines.length > a.lines.length ? 1.15 : 1) ? b : a));

  let { lines, size } = best;
  if (!size) {
    size = SMALLEST_NAME;
    pen.font = face(size);
    let cut = name;
    while (cut.length > 1 && pen.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
    lines = [`${cut.trimEnd()}…`];
  }
  pen.font = face(size);
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  const start = top + (height - lines.length * size * 1.04) / 2;
  lines.forEach((line, i) => pen.fillText(line, x, start + size * (0.86 + i * 1.04)));
}

/** The contactless sign: four arcs that open to the right. */
function drawWaves(pen: Pen, x: number, y: number, height: number) {
  pen.save();
  pen.lineWidth = height * 0.085;
  pen.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const radius = height * (0.16 + i * 0.2);
    pen.beginPath();
    pen.arc(x - height * 0.14, y, radius, -0.62, 0.62);
    pen.stroke();
  }
  pen.restore();
}

function drawLines(pen: Pen, text: string, font: string, x: number, y: number, width: number) {
  const words = text.trim().split(/\s+/);
  const wrap = (limit: number) => {
    const lines: string[] = [];
    for (const word of words) {
      const longer = `${lines.at(-1)} ${word}`;
      if (lines.length && pen.measureText(longer).width <= limit) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    return lines;
  };
  const wide = (lines: string[]) => Math.max(...lines.map((line) => pen.measureText(line).width));

  let size = 54;
  let lines: string[];
  do {
    size -= 2;
    pen.font = `600 ${size}px ${font}`;
    lines = wrap(width);
  } while (size > 26 && (lines.length > 2 || wide(lines) > width));
  // Lines of similar length: the narrowest column that still needs the same number of them.
  for (let limit = width; limit > width * 0.3; limit -= 12) {
    const tighter = wrap(limit);
    if (tighter.length > lines.length || wide(tighter) > limit) break;
    lines = tighter;
  }
  pen.textAlign = 'left';
  pen.textBaseline = 'middle';
  lines.forEach((line, i) => pen.fillText(line, x, y + (i - (lines.length - 1) / 2) * size * 1.18));
}

/** Logo and caption, right-aligned. Returns the width they take. */
function drawLogo(pen: Pen, print: StandPrint, right: number, y: number): number {
  const caption = print.caption.trim();
  let size = 32;
  pen.font = `600 ${size}px ${print.textFont}`;
  const wanted = pen.measureText(caption).width;
  if (wanted > 330) size = Math.max(20, Math.floor((size * 330) / wanted));
  pen.font = `600 ${size}px ${print.textFont}`;
  const captionWidth = caption ? pen.measureText(caption).width : 0;
  const shift = caption ? -size * 0.7 : 0;
  pen.textAlign = 'right';
  pen.textBaseline = 'middle';
  if (caption) pen.fillText(caption, right, y + 48);
  const logoWidth = print.logo
    ? drawMark(pen, print.logo, right, y + shift, 72)
    : drawWord(pen, print.displayFont, right, y + shift);
  return Math.max(captionWidth, logoWidth);
}

function drawWord(pen: Pen, font: string, right: number, y: number): number {
  pen.font = `700 78px ${font}`;
  pen.textAlign = 'right';
  pen.fillText('TAPI', right, y + 4);
  return pen.measureText('TAPI').width;
}

function drawMark(pen: Pen, logo: StandLogo, right: number, y: number, height: number): number {
  const [bx, by, bw, bh] = logo.box;
  const scale = height / bh;
  pen.save();
  pen.translate(right - bw * scale, y - height / 2);
  pen.scale(scale, scale);
  pen.translate(-bx, -by);
  const path = new Path2D(logo.d);
  if (logo.stroke) {
    pen.lineWidth = logo.stroke;
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    pen.stroke(path);
  } else pen.fill(path);
  pen.restore();
  return bw * scale;
}
