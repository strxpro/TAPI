/** Small pins of the logo thrown out of one point. They fall and are gone; with less motion nothing flies. */
import { PIN, pinPath } from '../../../kit';
import { calm } from '../../../motion';
import { paint } from '../../../theme';

const NS = 'http://www.w3.org/2000/svg';
const FRAMES = 14;
const FALL = 1500;
export interface BurstOptions {
  count?: number;
  /** px/s */
  power?: number;
  hues?: readonly number[];
  size?: number;
  ms?: number;
  /** Where to: degrees from straight up, and how wide the fan is. */
  way?: number;
  fan?: number;
}
export function burst(host: HTMLElement | null, x: number, y: number, { count = 14, power = 720, hues = [92], size = 26, ms = 1100, way = 0, fan = 150 }: BurstOptions = {}): void {
  if (!host || calm()) return;
  for (let i = 0; i < count; i++) {
    const w = size * (0.6 + Math.random() * 0.9);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 100 ${100 * PIN}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('ws-bit');
    svg.style.width = `${w}px`;
    svg.style.height = `${w * PIN}px`;
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', pinPath(100));
    svg.append(path);
    const span = document.createElement('i');
    span.className = 'ws-bit-hue';
    paint(span, hues[i % hues.length] ?? 92);
    span.append(svg);
    const angle = ((way + (Math.random() - 0.5) * fan) * Math.PI) / 180;
    const speed = power * (0.45 + Math.random() * 0.65);
    const [vx, vy] = [Math.sin(angle) * speed, -Math.cos(angle) * speed];
    const spin = (Math.random() - 0.5) * 900;
    const keys: Keyframe[] = [];
    for (let k = 0; k <= FRAMES; k++) {
      const t = (k / FRAMES) * (ms / 1000);
      const shrink = k > FRAMES - 4 ? (FRAMES - k) / 4 : 1;
      keys.push({ transform: `translate(${(x - w / 2 + vx * t).toFixed(1)}px,${(y - w / 2 + vy * t + (FALL * t * t) / 2).toFixed(1)}px) rotate(${(spin * t).toFixed(0)}deg) scale(${shrink.toFixed(2)})` });
    }
    host.append(span);
    svg.animate(keys, { duration: ms * (0.85 + Math.random() * 0.3), easing: 'linear', fill: 'both' }).onfinish = () => span.remove();
  }
}
