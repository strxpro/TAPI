/**
 * „Sprawdź płynność”: the phone goes through the tabs by itself, the same way a finger does, and what it did is measured.
 * Nothing is guessed. The scanner is left out, because it would ask for the camera; its own times come from the phone.
 */
import { app } from '../feel/bridge';
import type { Probe } from '../../bridge/protocol';
import { smoothnessLine, watchSmoothness, type Smoothness } from '../motion';
import { router } from './app';
import { TABS, type Tab } from './routes';
import './trial.css';

export interface Trial {
  seen: Smoothness;
  /** One line for the people who make TAPI. */
  line: string;
}

const CAMERA: ReadonlySet<Tab> = new Set<Tab>(['guest.tap', 'biz.redeem']);
const ROUNDS = 2;
const FIRST_MS = 700;
const STANDS_MS = 450;
const SCROLL_MS = 620;
const SCROLL_PX = 1100;
const NO_MOVE_MS = 260;
const GIVES_UP = 4_000;

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const touch = (type: string): PointerEvent => new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, pointerId: 77, pointerType: 'touch' });

function scroll(box: Element, to: number): Promise<void> {
  const from = box.scrollTop;
  const began = performance.now();
  return new Promise((done) => {
    const step = (): void => {
      const k = Math.min(1, (performance.now() - began) / SCROLL_MS);
      box.scrollTop = from + (to - from) * (1 - (1 - k) ** 3);
      if (k < 1) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  });
}

/** From the finger to the next picture, and until the new tab stands in its place. What else still moves on it is not waiting. */
function stands(began: number): Promise<{ answer: number; whole: number } | null> {
  return new Promise((done) => {
    let answer = 0;
    let went = false;
    const look = (): void => {
      const now = performance.now() - began;
      answer ||= now;
      const goes = document.querySelector('.layer:is([data-comes], [data-goes], [data-flies]), .sheet-lift[data-moves]') !== null;
      went ||= goes;
      if (now > GIVES_UP) done(null);
      // With less motion nothing goes anywhere: it is there at once.
      else if (went ? !goes : now > NO_MOVE_MS) done({ answer, whole: went ? now : answer });
      else requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}

/** What the phone says about itself, ready to print; what it does not say is left out. */
function about(told: Probe | null): string[] {
  const scan = told?.scans[0];
  return [
    scan ? `skaner ${Math.round(scan.screenMs)}${scan.pictureMs === null ? '' : `/${Math.round(scan.pictureMs)}`} ms` : null,
    told?.startMs ? `start ${Math.round(told.startMs)} ms` : null,
    told?.scriptMb ? `skrypt ${Math.round(told.scriptMb)} MB` : null,
    told?.model ?? null,
    told?.system ?? null,
  ].filter((part): part is string => part !== null);
}

/** `null`: somebody touched the glass and wanted it to stop. */
export async function trial(words: string): Promise<Trial | null> {
  const frame = document.querySelector('.frame');
  if (!frame) return null;
  const glass = document.createElement('div');
  glass.className = 'trial';
  glass.setAttribute('role', 'status');
  const note = document.createElement('p');
  note.textContent = words;
  glass.append(note);
  let over = false;
  glass.addEventListener('pointerdown', () => (over = true));
  frame.append(glass);
  const { world, tab: home } = router;
  const tabs = TABS[world] as readonly Tab[];
  const at = tabs.indexOf(home);
  const way = [...tabs.slice(at + 1), ...tabs.slice(0, at + 1)].filter((tab) => !CAMERA.has(tab));
  await wait(FIRST_MS);
  const watch = watchSmoothness();
  const times: { answer: number; whole: number }[] = [];
  try {
    for (const tab of Array.from({ length: ROUNDS }, () => way).flat()) {
      const button = frame.querySelector<HTMLElement>(`nav [data-tab="${tab}"]`);
      if (over || !button) break;
      const began = performance.now();
      for (const type of ['pointerdown', 'pointerup']) button.dispatchEvent(touch(type));
      button.click();
      const time = await stands(began);
      if (time) times.push(time);
      await wait(STANDS_MS);
      const box = [...frame.querySelectorAll('.layer:not([data-away]) .k-view, [data-sheet] .ty')].find(({ scrollHeight, clientHeight }) => scrollHeight > clientHeight + 80);
      if (over || !box) continue;
      const top = box.scrollTop;
      await scroll(box, top + SCROLL_PX);
      await scroll(box, top);
    }
  } finally {
    glass.remove();
  }
  const wholes = times.map(({ whole }) => whole).sort((a, b) => a - b);
  const seen: Smoothness = {
    ...watch.stop(),
    tabs: wholes.length ? { count: wholes.length, answer: Math.round(Math.max(...times.map(({ answer }) => answer))), whole: Math.round(wholes[Math.floor(wholes.length / 2)] ?? 0), worst: Math.round(wholes.at(-1) ?? 0) } : null,
  };
  return over ? null : { seen, line: smoothnessLine(seen, about(await app.probe().catch(() => null))) };
}
