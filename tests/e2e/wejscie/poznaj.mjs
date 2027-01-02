/** What comes right after a new account: a few questions with one touch for an answer, and hello. */
import { expect } from '../harness.mjs';

/** The page on top; the one it has just covered is still under it for a moment. */
export const page = (h) => h.page.locator('.ws-paint:not([inert]):not(:has(.ws-paint))').last();
export const meets = async (h, ask) => {
  await expect(page(h).getByRole('heading', { name: ask, exact: true })).toBeVisible({ timeout: 8000 });
  await h.wait(900);
};
export const on = (h, name) => page(h).getByRole('button', { name });
/** From the greeting the year is asked before the account is made; from a sheet only the age is ticked there, and the year comes last. */
export const ASKS = ['Co lubisz?', 'Skąd o nas wiesz?', 'Z kim najczęściej wychodzisz?', 'Gdzie mieszkasz?'];
export const ALL = [...ASKS, 'Z którego jesteś roku?'];
export const HELLO = (who) => `Siemka, ${who}! Miło, że jesteś`;
/** Past all of them, into the city. */
export async function skipMeeting(h, who = 'Ala', asks = ALL) {
  for (const ask of asks) {
    await meets(h, ask);
    await h.tap(on(h, 'Pomiń'));
  }
  await meets(h, HELLO(who));
  await h.tap(on(h, 'Do miasta'));
  await expect(h.page.locator('.ws')).toHaveCount(0, { timeout: 8000 });
  await expect(h.page.locator('.layer[data-screen="guest.city"]:not([data-away])')).toBeVisible();
  await expect(h.page.locator('.sheet-room')).toHaveCount(0);
  await h.wait(700);
}
