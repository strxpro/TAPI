/** The monkey of malpa/malpa.mjs for a moment in every world, each time in another language. A longer one: by hand, with any seed. */
import { check, expect } from './journeys/lib.mjs';
import { play } from './malpa/malpa.mjs';

for (const [world, locale, seed] of [['guest', 'pl', 1], ['biz', 'it', 2], ['admin', 'en', 3]]) {
  check(`małpa w świecie ${world}, język ${locale}: nic nie pęka, nie znika i nie ucieka z ekranu`, { world, locale, allowErrors: true, location: { latitude: 50.0514, longitude: 19.9449 } }, async (h) => {
    const { steps, found } = await play(h, { seed, world, ms: 25_000 });
    expect(steps.length).toBeGreaterThan(5);
    expect(found.map(({ what, place, sheet, where, detail, after }) => `${what}: ${place}${sheet ? ` / ${sheet}` : ''}, ${where} ${detail} (przedtem: ${after.join(' → ')})`)).toEqual([]);
  });
}
