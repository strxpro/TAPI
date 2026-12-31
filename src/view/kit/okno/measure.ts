/**
 * How wide the letters are. Each sign is measured once in the life of the app, all in one go, so a grid of forty
 * names costs one look at the layout, not forty.
 */
import { fontReady } from '../../theme';
import { fit, TRACK, type FitOptions, type Line, type Widths } from './fit';

const SIGNS = 'AĄBCĆDEĘFGHIJKLŁMNŃOÓPQRSŚTUVWXYZŹŻaąbcćdeęfghijklłmnńoópqrsśtuvwxyzźżàèéìîòùÀÈÉÌÒÙ0123456789 .,:;!?&+-–—/()„”\'’"%·';
const known = new Map<string, Widths>();
const WEIGHT = 850;
let probe: HTMLElement | null = null;
let real = false;

function learn(signs: readonly string[]): void {
  if (!probe) {
    probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = `position:fixed;left:0;top:0;visibility:hidden;contain:strict;width:0;height:0;white-space:pre;font:${WEIGHT} 100px/1 var(--font-head)`;
  }
  const spans = signs.map((sign) => [75, 100, 125].map((stretch) => `<span style="position:absolute;font-stretch:${stretch}%">${sign.replace('&', '&amp;').replace('<', '&lt;')}</span>`).join(''));
  probe.innerHTML = spans.join('');
  document.body.append(probe);
  const wide = [...probe.children].map((span) => span.getBoundingClientRect().width / 100);
  probe.remove();
  signs.forEach((sign, i) => known.set(sign, [wide[i * 3]!, wide[i * 3 + 1]!, wide[i * 3 + 2]!]));
}
/** True once the widths are those of our own letters. */
export const lettersReady = (): boolean => real;
export const whenLetters: Promise<void> = fontReady.then(() => {
  known.clear();
  real = true;
});

/** Width of a text written in letters of 1 px, tracking included. */
export function widthOf(text: string): Widths {
  if (!known.size) learn([...SIGNS]);
  const signs = [...text.replaceAll('\u00a0', ' ')];
  const strange = [...new Set(signs)].filter((sign) => !known.has(sign));
  if (strange.length) learn(strange);
  const sum: [number, number, number] = [0, 0, 0];
  for (const sign of signs) known.get(sign)!.forEach((w, i) => (sum[i]! += w + TRACK));
  return sum.map((w) => Math.max(0.01, w - TRACK)) as unknown as Widths;
}

/** `fit` with the real letters. */
export const fitName = (text: string, width: number, options: FitOptions): Line[] => fit(text, width, options, widthOf);
