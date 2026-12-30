/** Paper, night or like the phone, and the accent: the new look opens as a circle under the finger. */
import { useSyncExternalStore } from 'react';
import { app, boot, on, type Theme } from '../../feel/bridge';
import { calm, SPRINGS, type Feel } from '../../motion/spring';
import { accent, chooseAccent } from '../../shell/accent';
import type { Point } from '../../shell/router';
import { setLook, type Accent } from '../../theme';
import './look.css';

let chosen: Theme = boot.theme;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useChosenLook = (): Theme => useSyncExternalStore(subscribe, () => chosen);

/** The phone answers what "like the phone" means today. When nothing changes it says nothing. */
const phoneAnswers = () =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      stop();
      resolve();
    };
    const stop = on('scheme', done);
    const timer = setTimeout(done, 160);
  });

/** The way of a spring as key frames: a picture of the page can only be moved by the browser. */
function springFrames({ k, c }: Feel): { at: number[]; ms: number } {
  const at: number[] = [];
  let p = 0;
  let v = 0;
  let frame = 0;
  for (; frame < 90 && (Math.abs(1 - p) > 0.002 || Math.abs(v) > 0.05); frame++) {
    at.push(p);
    for (let i = 0; i < 4; i++) {
      v += (k * (1 - p) - c * v) / 240;
      p += v / 240;
    }
  }
  return { at: [...at, 1], ms: (frame / 60) * 1000 };
}

export function chooseLook(next: Theme, point: Point): void {
  if (next === chosen) return;
  chosen = next;
  const change = async () => {
    listeners.forEach((listener) => listener());
    const answer = next === 'system' ? phoneAnswers() : null;
    app.setTheme(next);
    if (next !== 'system') setLook(next);
    await answer;
  };
  openFrom(point, change);
}

export function wearAccentFrom(next: Accent, point: Point): void {
  if (next !== accent()) openFrom(point, () => chooseAccent(next));
}

function openFrom(point: Point, change: () => void | Promise<void>): void {
  if (calm() || !document.startViewTransition) return void change();
  const root = document.documentElement;
  root.dataset.turning = '';
  const turn = document.startViewTransition(change);
  void turn.ready.then(
    () => {
      const { innerWidth: w, innerHeight: h } = window;
      const reach = Math.hypot(Math.max(point.x, w - point.x), Math.max(point.y, h - point.y));
      const { at, ms } = springFrames(SPRINGS.flood);
      root.animate({ clipPath: at.map((p) => `circle(${(p * reach).toFixed(1)}px at ${point.x}px ${point.y}px)`) }, { duration: ms, pseudoElement: '::view-transition-new(root)' });
    },
    // The browser skipped the picture; the look has changed all the same.
    () => {},
  );
  // While the circle grows the page is a picture that no finger can hit: an impatient tap ends the show
  // and lands on what lies under it.
  const hurry = () => turn.skipTransition();
  const land = (event: MouseEvent) => {
    if (event.target === root) document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-press], button')?.click();
  };
  document.addEventListener('pointerdown', hurry, true);
  document.addEventListener('click', land, true);
  void turn.finished.finally(() => {
    delete root.dataset.turning;
    document.removeEventListener('pointerdown', hurry, true);
    // The click of the tap that ended it comes after the end.
    setTimeout(() => document.removeEventListener('click', land, true), 400);
  });
}
