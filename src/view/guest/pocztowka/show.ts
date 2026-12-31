/** The order in which the card puts itself together: ice cracks from place to place, a hole opens, the thing of that place drops in. */
import { feel } from '../../feel/feel';
import { clamp, onTick } from '../../motion';
import { mix } from '../../theme';
import type { Splinters } from './splinters';
import { COLORS, type Thaw } from './town';
import type { Plan } from './plan';

/** ms: the pin and the paper have their own entrance in CSS, the ice waits for it. */
const FIRST = 620;
const STEPS = { all: 1_500, least: 250, most: 430 } as const;
const PAINTS = [[COLORS.fog, COLORS.crack], [mix(COLORS.fog, COLORS.crack, 0.45), COLORS.crack], [mix(COLORS.fog, COLORS.iceSide, 0.35), COLORS.crack]] as const;

export interface Players {
  thaw: Thaw;
  air: Splinters;
  plan: Plan;
  stops: number;
  /** The thing and the name of stop `k` fall into place. */
  drop(k: number): void;
  /** How many places are in already. */
  count(places: number): void;
  /** The round price comes down: the last thing that happens. */
  seal(): void;
  over(): void;
}

/** Returns the way to have everything at once. */
export function play({ thaw, air, plan, stops, drop, count, seal, over }: Players): () => void {
  const step = clamp(STEPS.all / stops, STEPS.least, STEPS.most);
  const cues: { at: number; run(): void }[] = [];
  const legs: { k: number; from: number; to: number; done: number }[] = [];
  let at = FIRST;
  for (let k = 0; k < stops; k++) {
    if (k) {
      cues.push({ at, run: () => feel('rysa') });
      legs.push({ k, from: at, to: at + step * 0.7, done: 0 });
      at += step * 0.7;
    }
    cues.push({
      at,
      run() {
        const plates = thaw.open(k);
        const thing = plan.things.find(({ index }) => index === k);
        const foot = thing?.foot ?? { x: plan.pin.x + plan.pin.w / 2, y: plan.pin.y + plan.pin.h / 2 };
        air.throw(plates, foot, { paints: PAINTS, force: plan.w / 360 });
        feel('lod', 0.55 + 0.45 / stops);
        drop(k);
        count(k + 1);
      },
    });
    cues.push({ at: at + 150, run: () => feel('klocek') });
    at += step * 0.55;
  }
  cues.push({ at: at + 190, run: seal }, { at: at + 330, run: () => feel('stempel') });
  const end = at + 520;
  cues.sort((a, b) => a.at - b.at);
  let time = 0;
  let next = 0;
  let live = true;
  const off = onTick((dt) => {
    time += dt * 1000;
    for (const leg of legs) {
      if (time < leg.from || leg.done >= 1) continue;
      const part = clamp((time - leg.from) / (leg.to - leg.from), 0, 1);
      thaw.crack(leg.k, leg.done, part);
      leg.done = part;
    }
    thaw.walk(clamp((time - FIRST) / Math.max(1, at - FIRST), 0, 1));
    while (next < cues.length && cues[next]!.at <= time) cues[next++]!.run();
    if (time < end) return true;
    live = false;
    thaw.finish();
    over();
    return false;
  });
  return () => {
    if (!live) return;
    live = false;
    off();
    thaw.finish();
    for (let k = 0; k < stops; k++) drop(k);
    count(stops);
    seal();
    feel('klocek');
    over();
  };
}
