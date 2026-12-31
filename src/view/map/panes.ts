/** Windows for the sides of the blocks: one small picture for each colour of a house, laid over its walls again and again. */
import { mix } from '../theme/tokens';
import type { Blocks } from './colors';
import { sideOf } from './style';

/** Px of the picture for one of the map, windows in a row and in a column, px of one. */
const RATIO = 2;
const MANY = 4;
const STEP = 9;

export function paneImage(blocks: Blocks, house: string, seed: number): ImageData {
  const size = STEP * MANY * RATIO;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  const wall = blocks.lit ? sideOf(blocks, house, 0.5) : mix(house, '#ffffff', 0.12);
  pen.fillStyle = wall;
  pen.fillRect(0, 0, size, size);
  for (let i = 0; i < MANY * MANY; i++) {
    const luck = Math.abs(Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453) % 1;
    const [x, y] = [(i % MANY) * STEP * RATIO, Math.floor(i / MANY) * STEP * RATIO];
    // At night somebody is at home behind three windows of five.
    pen.fillStyle = blocks.lit ? (luck < 0.6 ? blocks.panes : mix(wall, '#000000', 0.24)) : mix(blocks.panes, house, luck * 0.25);
    pen.fillRect(x + 2.6 * RATIO, y + 2 * RATIO, 3.8 * RATIO, 5 * RATIO);
  }
  return pen.getImageData(0, 0, size, size);
}
