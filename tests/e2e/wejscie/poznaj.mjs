/** What comes right after a new account: two questions and hello. */
import { expect } from '../harness.mjs';

/** The page on top; the one it has just covered is still under it for a moment. */
export const page = (h) => h.page.locator('.ws-paint:not([inert]):not(:has(.ws-paint))');
export const meets = async (h, ask) => {
  await expect(page(h).getByRole('heading', { name: ask, exact: true })).toBeVisible({ timeout: 8000 });
  await h.wait(900);
};
export const on = (h, name) => page(h).getByRole('button', { name });
/** Past both questions, into the city. */
export async function skipMeeting(h, who = 'Ala') {
  for (const ask of ['Co lubisz?', 'Skąd o nas wiesz?']) {
    await meets(h, ask);
    await h.tap(on(h, 'Pomiń'));
  }
  await meets(h, `Cześć, ${who}!`);
  await h.tap(on(h, 'Do miasta'));
  await expect(h.page.locator('.ws')).toHaveCount(0, { timeout: 8000 });
  await expect(h.page.locator('.layer[data-screen="guest.city"]:not([data-away])')).toBeVisible();
  await expect(h.page.locator('.sheet-room')).toHaveCount(0);
  await h.wait(700);
}
