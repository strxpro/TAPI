/** What the eye would notice in the great movements of the app: the whole app, watched while it moves. */
import { check, expect, top } from './journeys/lib.mjs';

check('DESIGN-02 powrót z wizytówki: klocki miasta wracają na miejsce, żaden nie znika w locie', { world: 'guest' }, async (h) => {
  await h.wait(1500);
  const city = h.page.locator('[data-screen="guest.city"]');
  const block = city.locator('[data-morph^=venue-]').nth(1);
  await h.tap(block);
  await h.wait(1300);
  const seen = h.page.evaluate(() => new Promise((done) => {
    const lost = new Set();
    const from = performance.now();
    const look = () => {
      for (const skin of document.querySelectorAll('[data-screen="guest.city"] [data-morph^=venue-] > .k-skin')) {
        if (skin.style.visibility === 'hidden') lost.add(skin.parentElement.dataset.morph);
      }
      if (performance.now() - from < 900) requestAnimationFrame(look);
      else done([...lost]);
    };
    look();
  }));
  await top(h).locator('.k-x').first().click();
  expect(await seen).toEqual([]);
});
