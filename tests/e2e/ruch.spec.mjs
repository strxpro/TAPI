/** What the eye would notice in the great movements of the app: the whole app, watched while it moves. */
import { check, expect, top } from './journeys/lib.mjs';

check('DESIGN-02 powrót z wizytówki: klocki miasta wracają na miejsce, żaden nie znika w locie', { world: 'guest' }, async (h) => {
  await h.wait(1500);
  const city = h.page.locator('[data-screen="guest.city"]');
  // The one in the middle: a touch of its neighbour only brings that one here.
  const block = city.locator('.od-frame > button:not([aria-hidden])');
  // The places on the wheel of the day wait out of sight until it comes on the screen: only what stood there can get lost.
  const stood = await city.locator('[data-morph^=venue-]').evaluateAll((all) => all.map((row) => row.dataset.stood = row.style.visibility !== 'hidden' ? 'yes' : 'no'));
  expect(stood.filter((one) => one === 'yes').length).toBeGreaterThan(5);
  await h.tap(block);
  await h.wait(1300);
  // Rows of the city are their own skin; the one that flies home is drawn by its copy.
  const flying = await block.getAttribute('data-morph');
  const seen = h.page.evaluate((home) => new Promise((done) => {
    const lost = new Set();
    const from = performance.now();
    const look = () => {
      for (const row of document.querySelectorAll('[data-screen="guest.city"] [data-morph^=venue-]')) {
        if (row.dataset.stood === 'yes' && row.style.visibility === 'hidden' && row.dataset.morph !== home) lost.add(row.dataset.morph);
      }
      if (performance.now() - from < 900) requestAnimationFrame(look);
      else done([...lost]);
    };
    look();
  }), flying);
  await h.tap(top(h).getByRole('button', { name: 'Wróć' }));
  expect(await seen).toEqual([]);
});
