import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { afterMotion, glide, springAt } from './glide';
import { move } from './lift';
import { Spring, SPRINGS, type SpringName } from './spring';

/* A page with a clock that stands until the test moves it. */
let now = 0;
const real = performance.now.bind(performance);
const players: Player[] = [];
class Player {
  startTime: number | null = now;
  onfinish: (() => void) | null = null;
  gone = false;
  constructor(readonly frames: Keyframe[], readonly ms: number) {
    players.push(this);
  }
  get currentTime(): number {
    return now - (this.startTime ?? now);
  }
  cancel(): void {
    this.gone = true;
  }
}
const thing = (transform = '', opacity = '') => {
  let writes = 0;
  const style = new Proxy({ transform, opacity, willChange: '' } as Record<string, string>, { set: (own, key, value) => ((writes += 1), (own[key as string] = value), true) });
  const el = { style, isConnected: true, animate: (frames: Keyframe[], { duration }: { duration: number }) => new Player(frames, duration) };
  return { el: el as unknown as HTMLElement, style, writes: () => writes };
};
/** As much of it as is written here. */
class Matrix {
  [side: string]: number;
  constructor(css: string) {
    const [, e, f] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(css)!.map(Number);
    Object.assign(this, { a: 1, b: 0, c: 0, d: 1, e, f });
  }
}
const xOf = (frame: Keyframe): number => Number(/translate\((-?[\d.]+)px/.exec(String(frame.transform))![1]);

beforeEach(() => {
  now = 1000;
  players.length = 0;
  Object.assign(globalThis, { DOMMatrix: Matrix, document: { timeline: { get currentTime() { return now; } } } });
  performance.now = () => now;
});
afterEach(() => {
  // Whatever still plays has arrived.
  for (const player of players) player.onfinish?.();
  performance.now = real;
});

test('wzór sprężyny zgadza się z tą, którą prowadzi palec, dla każdego czucia', () => {
  for (const name of Object.keys(SPRINGS) as SpringName[]) {
    const spring = new Spring(0, SPRINGS[name]);
    spring.v = 900;
    spring.t = 300;
    for (let i = 1; i <= 800; i++) {
      // Much finer than in the app: what is compared is the formula, not the steps.
      for (let j = 0; j < 20; j++) spring.step(0.00005);
      const [off, v] = springAt(SPRINGS[name], -300, 900, i / 1000);
      assert.ok(Math.abs(300 + off - spring.p) < 0.2, `${name} po ${i} ms: ${300 + off} i ${spring.p}`);
      assert.ok(Math.abs(v - spring.v) < 6, `${name} po ${i} ms: prędkość ${v} i ${spring.v}`);
    }
  }
  // The two kinds that nothing uses today: critical and slow.
  for (const c of [20, 46]) {
    const [off, v] = springAt({ k: 100, c }, 50, -30, 0);
    assert.ok(Math.abs(off - 50) < 1e-9 && Math.abs(v + 30) < 1e-9);
    assert.ok(Math.abs(springAt({ k: 100, c }, 50, -30, 4)[0]) < 0.02);
  }
});

test('klatki: kilkanaście do kilkudziesięciu, prosta między nimi nie odstaje od krzywej, ostatnia to cel', () => {
  for (const name of Object.keys(SPRINGS) as SpringName[]) {
    const { el, style } = thing();
    glide(el, { from: { x: 390 }, to: { x: 0 }, feel: name });
    const { frames, ms } = players.at(-1)!;
    assert.ok(frames.length >= 10 && frames.length <= 72, `${name}: ${frames.length}`);
    assert.equal(xOf(frames[0]!), 390);
    assert.equal(xOf(frames.at(-1)!), 0);
    assert.deepEqual([frames[0]!.offset, frames.at(-1)!.offset], [0, 1]);
    for (let i = 1; i < frames.length; i++) {
      const [a, b] = [frames[i - 1]!, frames[i]!];
      assert.ok(Number(b.offset) > Number(a.offset));
      // Closer than two frames of the best phone: nobody is there to see what lies between.
      if ((Number(b.offset) - Number(a.offset)) * ms < 8.4) continue;
      const middle = ((Number(a.offset) + Number(b.offset)) / 2) * (ms / 1000);
      const miss = Math.abs((xOf(a) + xOf(b)) / 2 - springAt(SPRINGS[name], 390, 0, middle)[0]);
      assert.ok(miss < 0.6, `${name}, klatka ${i}: ${miss}`);
    }
    // The ordinary style is the goal from the very first moment, and holds nothing.
    assert.equal(style.transform, 'none');
  }
});

test('przerwany w połowie: bez skoku w miejscu i w prędkości, także dwa razy z rzędu', () => {
  const { el } = thing();
  const first = glide(el, { from: { x: 390, opacity: 0 }, to: { x: 0, opacity: 1 }, feel: 'page' });
  now += 120;
  const was = first.at();
  assert.ok(was.place.x > 50 && was.place.x < 350 && was.speed.x < -500);
  const back = glide(el, { to: { x: 390 }, feel: 'page' });
  assert.deepEqual(back.at(), was);
  assert.equal(xOf(players[1]!.frames[0]!), Number(was.place.x.toFixed(2)));
  assert.equal(players[1]!.startTime, now, 'the clock runs on from the moment that was read');
  assert.ok(players[0]!.gone);
  // What the new goal does not name goes on to where it was going.
  assert.equal(players[1]!.frames.at(-1)!.opacity, 1);
  now += 1;
  const soon = back.at();
  assert.ok(Math.abs(soon.place.x - (was.place.x + was.speed.x * 0.001)) < 0.1);
  const again = glide(el, { to: { x: 0 }, feel: 'pop' });
  assert.deepEqual([again.at().place.x, again.at().speed.x], [soon.place.x, soon.speed.x]);
});

test('palec łapie, prowadzi i puszcza z prędkością', async () => {
  const { el, style, writes } = thing();
  const go = glide(el, { from: { y: 800 }, to: { y: 0 }, feel: 'grow' });
  const written = writes();
  now += 90;
  go.at();
  now += 20;
  assert.equal(writes(), written, 'nothing is written on the way');
  const { place, speed } = go.stop();
  assert.ok(speed.y < -500);
  assert.equal(style.transform, `translate(0px, ${Number(place.y.toFixed(2))}px)`);
  assert.equal(await go.finished, false);
  // The finger writes by itself; the glide after it starts there without being told.
  const free = glide(el, { to: { y: 0 }, velocity: { y: 1400 } });
  assert.deepEqual([free.at().place.y, free.at().speed.y], [place.y, 1400]);
  free.jump();
  // Caught half transparent, moved by the finger, let go: it still comes up, without being told.
  const dim = glide(el, { from: { y: 800 }, to: { y: 0 }, opacity: [0, 1] });
  now += 90;
  assert.ok(dim.stop().place.opacity < 0.9);
  move(el, 'translate(0px, 300px)');
  glide(el, { to: { y: 0 } });
  const { frames } = players.at(-1)!;
  assert.ok(Number(frames[0]!.opacity) < 0.9);
  assert.equal(frames.at(-1)!.opacity, 1);
  // Painted almost unseen, it travels in its full colour.
  const next = thing('', '0.01');
  glide(next.el, { from: { x: 390, opacity: 1 }, to: { x: 0, opacity: 1 } });
  assert.equal(next.style.opacity, '1');
  assert.equal(players.at(-1)!.frames[0]!.opacity, undefined);
});

test('koniec: zwykły styl, żadnej animacji, obietnica spełniona także wtedy, gdy telefon milczy', async () => {
  const { el, style, writes } = thing('translate(0px, 40px)');
  const go = glide(el, { to: { y: 0, scale: 1.2 }, feel: 'pop' });
  const written = writes();
  const player = players[0]!;
  now += player.ms;
  player.onfinish!();
  assert.equal(await go.finished, true);
  assert.ok(player.gone);
  assert.equal(writes(), written);
  assert.equal(style.transform, 'translate(0px, 0px) scale(1.2, 1.2)');
  const idle = glide(el, { to: { scale: 1.2 } });
  assert.equal(players.length, 1, 'already there: nothing to play');
  assert.equal(await idle.finished, true);
  const hidden = glide(el, { to: { scale: 1 }, feel: { k: 4000, c: 130 } });
  assert.equal(await hidden.finished, true);
  const at = glide(el, { to: { x: 50 } });
  at.jump();
  assert.equal(await at.finished, true);
  assert.equal(style.transform, 'translate(50px, 0px)');
});

test('czekanie jest w klatkach, a ruch w procentach pisze własna funkcja', () => {
  const { el } = thing();
  glide(el, { from: { x: 100 }, to: { x: 0 }, delay: 80, draw: ({ x }) => `translateX(${x.toFixed(2)}%)` });
  const { frames, ms } = players[0]!;
  assert.deepEqual([frames[0]!.transform, frames[1]!.transform], ['translateX(100.00%)', 'translateX(100.00%)']);
  assert.ok(Math.abs(Number(frames[1]!.offset) * ms - 80) < 0.01);
});

test('ciężka praca czeka, aż wszystko stanie', async () => {
  const { el } = thing();
  const done: string[] = [];
  const go = glide(el, { from: { x: 90 }, to: { x: 0 } });
  afterMotion(() => done.push('wiersze'));
  afterMotion(() => done.push('mapa'));
  const off = afterMotion(() => done.push('nigdy'));
  off();
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.deepEqual(done, []);
  go.jump();
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.deepEqual(done, ['wiersze', 'mapa']);
});

test('po palcu, który pisał przez move(): warstwa zostaje do końca ruchu, a move() nie pamięta starego miejsca', async () => {
  const { el, style } = thing();
  move(el, 'translate(0px, 0px)');
  move(el, 'translate(30px, 0px)');
  assert.equal(style.willChange, 'transform');
  const go = glide(el, { to: { x: 200 }, velocity: { x: 300 } });
  assert.equal(go.at().place.x, 30);
  go.jump();
  assert.equal(style.willChange, '');
  move(el, 'translate(30px, 0px)');
  assert.equal(style.transform, 'translate(30px, 0px)');
});
