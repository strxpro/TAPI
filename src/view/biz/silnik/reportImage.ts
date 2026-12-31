/** The page of `reportOf()`, drawn. */
import type { Locale, VenueRef } from '../../api/contract';
import { format, tOf } from '../../i18n/core';
import { hueFor, INK, tones, WHITE } from '../../theme';
import { copy } from './copy';
import { HEAD, pictureOf, sheet, write } from './pen';
import type { Report } from './report';

/** The proportions of A4 and A5 are the same. This many dots are 300 per inch on A5, 210 on A4. */
export const PAGE = { width: 1748, height: 2480 } as const;
const EDGE = 130;

/** `sharePdf(await pdfOf(await reportImage(report, venue, locale), 'A5'), report.file)`. Black on white: people print it. */
export async function reportImage(report: Report, venue: Pick<VenueRef, 'id' | 'name' | 'kind' | 'hue'>, locale: Locale): Promise<Blob> {
  const [t, f] = [tOf(copy, locale), format(locale)];
  const paint = tones(hueFor(venue));
  const { canvas, pen } = await sheet(PAGE.width, PAGE.height, WHITE);
  const width = PAGE.width - 2 * EDGE;
  const left = EDGE;
  const right = EDGE + width;
  const quiet = paint.sub;

  write(pen, `${report.title}, ${report.month}`, { x: left, y: EDGE, width, size: 46, weight: 600, color: quiet });
  let y = write(pen, report.venue, { x: left, y: EDGE + 72, width, size: 150, lines: 2, height: 250, font: HEAD, weight: 850, color: INK }) + 50;

  // The one big number, and the days that made it.
  write(pen, report.big.value, { x: left, y, width: 620, size: 260, font: HEAD, weight: 850, color: INK });
  write(pen, report.big.label, { x: left, y: y + 262, width: 620, size: 48, color: quiet });
  if (report.big.change) write(pen, report.big.change, { x: left, y: y + 326, width: 620, size: 64, weight: 800, color: INK });
  const chart = { x: left + 700, y: y + 20, w: right - left - 700, h: 340 };
  const most = Math.max(1, ...report.bars.map(({ taps }) => taps));
  const step = chart.w / Math.max(1, report.bars.length);
  report.bars.forEach(({ taps }, i) => {
    const h = taps ? Math.max(10, (taps / most) * chart.h) : 4;
    pen.fillStyle = taps ? paint.full : paint.hair;
    pen.beginPath();
    pen.roundRect(chart.x + i * step + step * 0.14, chart.y + chart.h - h, step * 0.72, h, Math.min(8, h / 2));
    pen.fill();
  });
  const [first, last] = [report.bars[0], report.bars.at(-1)];
  if (first && last) {
    write(pen, f.date(first.from, 'short'), { x: chart.x, y: chart.y + chart.h + 14, width: chart.w / 2, size: 34, color: quiet });
    write(pen, f.date(last.to, 'short'), { x: chart.x + chart.w / 2, y: chart.y + chart.h + 14, width: chart.w / 2, size: 34, color: quiet, align: 'right' });
  }
  y += 470;
  if (report.peak) y = write(pen, report.peak, { x: left, y, width, size: 42, weight: 600, color: INK }) + 30;

  // Three in a row, a hairline over each.
  const gap = 44;
  const column = (width - 2 * gap) / 3;
  const row = 186;
  report.cells.forEach(({ label, value, change }, i) => {
    const x = left + (i % 3) * (column + gap);
    const top = y + Math.floor(i / 3) * row;
    pen.fillStyle = paint.hair;
    pen.fillRect(x, top, column, 3);
    write(pen, label, { x, y: top + 22, width: column, size: 36, color: quiet });
    write(pen, value, { x, y: top + 74, width: column * 0.62, size: 84, font: HEAD, weight: 850, color: INK });
    if (change) write(pen, change, { x: x + column * 0.62, y: top + 96, width: column * 0.38, size: 44, weight: 700, color: INK, align: 'right' });
  });
  y += Math.ceil(report.cells.length / 3) * row + 24;

  if (report.offers.length) {
    y = write(pen, t('offers'), { x: left, y, width, size: 42, weight: 700, color: INK }) + 8;
    for (const { title, used } of report.offers) {
      write(pen, f.number(used), { x: right - 200, y, width: 200, size: 42, weight: 700, color: INK, align: 'right' });
      y = write(pen, title, { x: left, y, width: width - 240, size: 42, color: INK }) + 6;
    }
    y += 24;
  }
  if (report.estimate) {
    const box = 178;
    pen.fillStyle = paint.pale;
    pen.beginPath();
    pen.roundRect(left, y, width, box, 34);
    pen.fill();
    write(pen, report.estimate.total, { x: left + 44, y: y + 26, width: width - 88, size: 62, font: HEAD, weight: 850, color: INK });
    write(pen, report.estimate.assumption, { x: left + 44, y: y + 100, width: width - 88, size: 34, color: INK });
  }

  let low = PAGE.height - EDGE - report.notes.length * 46;
  for (const note of report.notes) {
    write(pen, note, { x: left, y: low, width: width - 260, size: 32, color: quiet });
    low += 46;
  }
  write(pen, 'TAPI', { x: right - 240, y: PAGE.height - EDGE - 74, width: 240, size: 74, font: HEAD, weight: 850, color: INK, align: 'right' });
  return pictureOf(canvas);
}
