/**
 * Four blocks fall and are the word "tapi", the ball lands as the dot of its last letter. Then the blocks become
 * the first blocks of the screen underneath and the ball drops into the bottom bar. Data loads behind it all the
 * time; a touch skips to the end. Drawn once per cold start.
 */
import { useEffect, useLayoutEffect, useRef } from 'react';
import { app } from '../feel/bridge';
import { feel } from '../feel/feel';
import type { Box } from '../motion/body';
import { calm, clamp, lerp, onDraw, smooth, Spring, SPRINGS, type Feel } from '../motion/spring';
import type { Tone } from '../theme/tokens';
import { boxOf, skinOf } from './morph';

const LETTERS: readonly { letter: string; tone: Tone; delay: number }[] = [
  { letter: 't', tone: 'pink', delay: 150 },
  { letter: 'a', tone: 'amber', delay: 210 },
  { letter: 'p', tone: 'indigo', delay: 0 },
  { letter: 'ı', tone: 'block', delay: 60 },
];
const DOT_FALLS = 330;
/** The mark has been read; from here the blocks need about half a second. */
const GOES = 880;
const GAP = 6;
const BALL = 96;
const FALL: Feel = { k: 190, c: 26 };
const LAND: Feel = { k: 520, c: 15 };
const TURN: Feel = { k: 200, c: 24 };
const DROP: Feel = { k: 190, c: 17 };

interface Calls {
  /** The blocks leave the mark: the bottom bar may come up. */
  onGo: () => void;
  onEnd: () => void;
}
interface Props extends Calls {
  /** The screen underneath is there: the blocks have something to become. */
  ready: boolean;
}

export function Intro({ onGo, onEnd, ready }: Props) {
  const room = useRef<HTMLDivElement>(null);
  const calls = useRef<Calls>({ onGo, onEnd });
  calls.current = { onGo, onEnd };
  const there = useRef(ready);
  const waiting = useRef<(() => void) | null>(null);
  useEffect(() => {
    there.current = ready;
    if (ready) waiting.current?.();
  }, [ready]);

  useLayoutEffect(() => {
    const host = room.current;
    if (!host) return;
    let over = false;
    let clean = () => {};
    const start = () => {
      if (!over) clean = play(host, calls.current, (then) => {
        if (there.current) return true;
        waiting.current = then;
        return false;
      });
    };
    // The letters are the picture: a moment for the font, never longer.
    void Promise.race([document.fonts.load('850 40px Anybody', 'tapı'), new Promise((done) => setTimeout(done, 250))]).then(start, start);
    return () => {
      over = true;
      clean();
    };
  }, []);
  return (
    <div ref={room} className="intro" role="img" aria-label="TAPI">
      <div className="intro-ground" />
    </div>
  );
}

function play(host: HTMLElement, { onGo, onEnd }: Calls, mayGo: (then: () => void) => boolean): () => void {
  const frame = host.getBoundingClientRect();
  const { width: W, height: H } = frame;
  const cw = (W - 3 * GAP) / 2;
  const ch = (H - 3 * GAP) / 2;
  const ground = host.firstElementChild as HTMLElement;
  const quiet = calm();
  const timers: ReturnType<typeof setTimeout>[] = [];
  const later = (ms: number, run: () => void) => void timers.push(setTimeout(run, ms));

  const blocks = LETTERS.map(({ letter, tone, delay }, i) => {
    const place: Box = { x: GAP + (i % 2) * (cw + GAP), y: GAP + (i > 1 ? ch + GAP : 0), w: cw, h: ch };
    const element = document.createElement('div');
    element.className = 'intro-block';
    element.dataset.tone = tone;
    Object.assign(element.style, { width: `${cw}px`, height: `${ch}px`, borderRadius: '44px' });
    const text = document.createElement('b');
    text.textContent = letter;
    Object.assign(text.style, { position: 'absolute', fontSize: '100px', lineHeight: '1', fontWeight: '850', fontStretch: letter === 'ı' ? '110%' : '72%' });
    element.append(text);
    host.append(element);
    // The bottom of every letter but "p" stands on one line, 14 % from the edge.
    const size = Math.min((cw * 0.72) / (text.offsetWidth / 100), (ch * 0.74) / 0.72);
    const low = letter === 'p' ? 0.98 : 0.79;
    Object.assign(text.style, { fontSize: `${size}px`, left: '0', width: '100%', textAlign: 'center', top: `${ch * 0.86 - size * low}px` });
    const y = new Spring(quiet ? 0 : -H * 1.1 - (i > 1 ? 0 : 40), FALL);
    const squash = new Spring(1, LAND);
    if (!quiet) later(delay, () => void y.to(0, 1400));
    return { element, text, place, y, squash, hit: quiet, goal: null as Box | null };
  });
  const last = (blocks[3] as (typeof blocks)[number]).place;
  const spot = { x: last.x + cw / 2, y: last.y + ch * 0.17 };
  const dot = document.createElement('div');
  dot.className = 'intro-dot';
  dot.dataset.tone = 'action';
  host.append(dot);
  const ball = { x: new Spring(spot.x, DROP), y: new Spring(quiet ? spot.y : -BALL, SPRINGS.release), s: new Spring(0.78, LAND) };
  if (!quiet) later(DOT_FALLS, () => void ball.y.tune({ k: 200, c: 16 }).to(spot.y, 900));

  const turn = new Spring(0, TURN);
  let gone = false;
  let ended = false;
  let landing: { x: number; y: number } | null = null;

  const end = () => {
    if (ended) return;
    ended = true;
    onEnd();
  };
  const go = () => {
    if (gone) return end();
    if (!mayGo(go)) return;
    gone = true;
    if (quiet) {
      host.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).finished.then(end, () => {});
      onGo();
      return;
    }
    const screen = host.parentElement?.querySelector<HTMLElement>('.layer:not([data-away])');
    const found = [...(screen?.querySelectorAll<HTMLElement>('[data-morph], .k-block, .stand-in-big') ?? [])]
      .filter((element) => !element.parentElement?.closest('[data-morph], .k-block'))
      .map((element) => ({ box: boxOf(element, frame), colour: getComputedStyle(skinOf(element)).backgroundColor }))
      .filter(({ box }) => box.w > 40 && box.h > 40 && box.y < H && box.y + box.h > 0);
    // The pink one becomes the pink one; the rest take what is left, from the top.
    for (const same of [true, false]) {
      for (const block of blocks) {
        if (block.goal) continue;
        const at = found.findIndex(({ colour }) => !same || colour === getComputedStyle(block.element).backgroundColor);
        block.goal = found.splice(at < 0 ? found.length : at, 1)[0]?.box ?? null;
      }
    }
    blocks.forEach((block) => {
      block.y.to(0);
      // Without a partner on the screen a block gives up its room to the others.
      block.goal ??= { x: block.place.x, y: H - GAP, w: cw, h: 1 };
    });
    onGo();
    const button = host.parentElement?.querySelector<HTMLElement>('.nav .dot');
    if (button) {
      // The bar is on its way up, so its own transform does not count.
      const nav = button.closest<HTMLElement>('.nav');
      const box = button.getBoundingClientRect();
      const lift = new DOMMatrixReadOnly(nav ? getComputedStyle(nav).transform : 'none').m42;
      landing = { x: box.left - frame.left + box.width / 2, y: box.top - frame.top - lift + box.height / 2 };
    }
    ball.x.to(landing?.x ?? spot.x);
    ball.y.tune(DROP).to(landing?.y ?? H + BALL);
    ball.s.tune(DROP).to(1);
    turn.to(1);
    feel('rozped');
  };

  const paint = () => {
    const q = clamp(turn.p, 0, 1);
    for (const block of blocks) {
      if (!gone && !block.hit && block.y.t === 0 && block.y.p > -8) {
        block.hit = true;
        block.squash.kick(-2.2);
        feel('klocek');
      }
      if (!gone && block.y.p > 0) block.y.set(0);
      const { place, goal } = block;
      const from: Box = { ...place, y: place.y + block.y.p };
      const at = goal ? { x: lerp(from.x, goal.x, turn.p), y: lerp(from.y, goal.y, turn.p), w: Math.max(1, lerp(from.w, goal.w, turn.p)), h: Math.max(1, lerp(from.h, goal.h, turn.p)) } : from;
      const flat = block.squash.p;
      block.element.style.transform = `translate(${at.x}px,${at.y + at.h * (1 - flat)}px) scale(${at.w / cw},${(at.h / ch) * flat})`;
      block.element.style.opacity = String(1 - smooth(q, 0.55, 0.95));
      block.text.style.opacity = String(1 - smooth(q, 0.1, 0.45));
    }
    ground.style.opacity = String(1 - smooth(q, 0.15, 0.5));
    if (!gone && ball.y.p > spot.y && ball.y.v > 0) {
      ball.y.p = spot.y;
      ball.y.v *= -0.3;
    }
    dot.style.transform = `translate(${ball.x.p - BALL / 2}px,${ball.y.p - BALL / 2}px) scale(${ball.s.p})`;
    if (gone && !quiet && turn.p > 0.985 && (landing === null || Math.abs(ball.y.p - landing.y) < 3)) end();
  };
  paint();
  const stop = onDraw(paint);
  host.addEventListener('pointerdown', go);
  later(quiet ? 500 : GOES, go);
  // The splash of the phone may go: the first picture is here.
  requestAnimationFrame(() => app.ready());
  return () => {
    stop();
    timers.forEach(clearTimeout);
    host.removeEventListener('pointerdown', go);
    for (const { element, y, squash } of blocks) {
      element.remove();
      y.stop();
      squash.stop();
    }
    dot.remove();
    for (const spring of [turn, ball.x, ball.y, ball.s]) spring.stop();
  };
}
