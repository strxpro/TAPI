/** A message sent with an effect plays once over the whole screen. Pieces are made for it and thrown away; only transform and opacity move. */
import type { TalkEffect } from '../../api/contract';
import { feel, pinPath, type FeelName } from '../../kit';
import { calm } from '../../motion';
import { paint } from '../../theme';

const HUES = [92, 355, 232, 156, 293, 37] as const;
const FEELS: Record<TalkEffect, FeelName> = { loud: 'glosno', whisper: 'mgla', confetti: 'konfetti', hearts: 'reakcja', rain: 'rozped' };
const HEART = 'M12 20.5S3.5 15.5 3.5 9.3A4.7 4.7 0 0112 6.6a4.7 4.7 0 018.5 2.7c0 6.2-8.5 11.2-8.5 11.2z';
const pick = <T,>(from: readonly T[], i: number): T => from[i % from.length] as T;
/** The same shower every time: a picture, not a lottery. */
const spread = (i: number, step: number): number => ((i * step) % 100) / 100;

export function playEffect(effect: TalkEffect, layer: HTMLElement): void {
  feel(FEELS[effect]);
  if (effect === 'whisper') return;
  if (calm()) {
    const wash = piece(layer, effect === 'hearts' ? 355 : effect === 'rain' ? 232 : 92, 't-wash');
    return over(wash, [{ opacity: 0 }, { opacity: 0.5, offset: 0.3 }, { opacity: 0 }], 900);
  }
  const { offsetWidth: w, offsetHeight: h } = layer;
  if (effect === 'confetti') {
    for (let i = 0; i < 36; i += 1) {
      const size = 9 + spread(i, 37) * 11;
      const one = piece(layer, pick(HUES, i), 't-bit');
      one.style.cssText += `width:${size}px;height:${size * (i % 3 ? 1.05 : 0.5)}px;${i % 3 === 0 ? 'border-radius:3px' : i % 3 === 1 ? `clip-path:path('${pinPath(size)}')` : 'border-radius:50%'}`;
      const side = i % 2 ? 1 : -1;
      const from = side > 0 ? -20 : w + 20;
      const to = w / 2 + (spread(i, 61) - 0.5) * w * 1.1;
      const top = h * (0.08 + spread(i, 29) * 0.4);
      const turn = side * (180 + spread(i, 43) * 540);
      over(one, [
        { transform: `translate(${from}px, ${h * 0.78}px) rotate(0)`, easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)' },
        { transform: `translate(${to}px, ${top}px) rotate(${turn * 0.6}deg)`, offset: 0.36, easing: 'cubic-bezier(0.5, 0, 0.8, 0.6)' },
        { transform: `translate(${to + side * 40}px, ${h + 40}px) rotate(${turn}deg)` },
      ], 1500 + spread(i, 17) * 900, (i % 6) * 24);
    }
  } else if (effect === 'hearts') {
    for (let i = 0; i < 16; i += 1) {
      const size = 24 + spread(i, 41) * 40;
      const one = piece(layer, i % 3 ? 355 : 325, 't-bit');
      one.style.cssText += `width:24px;height:24px;clip-path:path('${HEART}')`;
      const x = 12 + spread(i, 53) * (w - 60);
      const sway = (i % 2 ? 1 : -1) * (14 + spread(i, 23) * 26);
      const scale = size / 24;
      over(one, [
        { transform: `translate(${x}px, ${h * 0.92}px) scale(${scale * 0.3})`, opacity: 1, easing: 'ease-out' },
        { transform: `translate(${x + sway}px, ${h * 0.55}px) scale(${scale}) rotate(${sway / 2}deg)`, opacity: 1, offset: 0.5, easing: 'ease-in-out' },
        { transform: `translate(${x - sway}px, ${h * (0.05 + spread(i, 31) * 0.2)}px) scale(${scale * 0.9}) rotate(${-sway / 2}deg)`, opacity: 0 },
      ], 1900 + spread(i, 19) * 700, i * 70);
    }
  } else if (effect === 'rain') {
    for (let i = 0; i < 34; i += 1) {
      const long = 34 + spread(i, 47) * 46;
      const one = piece(layer, 232, 't-bit');
      one.style.cssText += `width:3px;height:${long}px;border-radius:3px`;
      const x = spread(i, 37) * (w + 80);
      over(one, [{ transform: `translate(${x}px, ${-long - 20}px) rotate(9deg)`, opacity: 0.9 }, { transform: `translate(${x - h * 0.16}px, ${h + 20}px) rotate(9deg)`, opacity: 0.9 }], 620 + spread(i, 13) * 340, spread(i, 71) * 900);
    }
  } else {
    // Loud: three waves run out from the end of the conversation, and everything jumps once.
    for (let i = 0; i < 3; i += 1) {
      const one = piece(layer, 92, 't-ripple');
      over(one, [{ transform: `translate(${w / 2 - 60}px, ${h * 0.62}px) scale(0.2)`, opacity: 0.85 }, { transform: `translate(${w / 2 - 60}px, ${h * 0.62}px) scale(${8 + i})`, opacity: 0 }], 900, i * 130);
    }
    const room = layer.parentElement?.querySelector<HTMLElement>('.t-lift');
    room?.animate([0, -9, 8, -6, 4, 0].map((x) => ({ translate: `${x}px ${Math.abs(x) / 3}px` })), { duration: 420, easing: 'ease-out' });
  }
}

function piece(layer: HTMLElement, hue: number, className: string): HTMLElement {
  const el = document.createElement('i');
  el.className = className;
  paint(el, hue);
  layer.append(el);
  return el;
}
function over(el: HTMLElement, frames: Keyframe[], duration: number, delay = 0): void {
  const run = el.animate(frames, { duration, delay, fill: 'both', easing: 'linear' });
  run.onfinish = run.oncancel = () => el.remove();
}
