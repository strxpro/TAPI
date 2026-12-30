import { encodeQR } from 'qr';
import { fontReady } from '../../kit';

/** A6 at 300 dots per inch: the size of a card by the till. Always black on white, printers and cameras like it. */
const W = 1240;
const H = 1748;
const EDGE = 100;
const FONT = 'Archivo, sans-serif';

/** The code as a picture to print: the name of the venue, the QR, the 8 characters to type by hand. */
export async function printOf({ venue, link, code, hint }: { venue: string; link: string; code: string; hint: string }): Promise<Blob> {
  await fontReady;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const at = canvas.getContext('2d');
  if (!at) throw new Error('no 2d canvas');
  at.fillStyle = 'white';
  at.fillRect(0, 0, W, H);
  at.fillStyle = 'black';
  at.textAlign = 'center';
  at.textBaseline = 'alphabetic';

  const write = (text: string, y: number, most: number) => {
    at.font = `600 100px ${FONT}`;
    const size = Math.min(most, (100 * (W - 2 * EDGE)) / Math.max(1, at.measureText(text).width));
    at.font = `600 ${size}px ${FONT}`;
    at.fillText(text, W / 2, y);
  };
  write(venue, 280, 210);

  const rows = encodeQR(link, 'raw', { ecc: 'medium', border: 4 });
  const cell = Math.floor((W - EDGE) / rows.length);
  const side = cell * rows.length;
  const left = Math.round((W - side) / 2);
  const top = 330;
  rows.forEach((row, y) => row.forEach((dark, x) => dark && at.fillRect(left + x * cell, top + y * cell, cell, cell)));

  write(code, 1580, 150);
  write(hint, 1680, 58);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('empty picture'))), 'image/png'));
}
