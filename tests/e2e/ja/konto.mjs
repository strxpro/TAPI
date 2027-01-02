/** Shared steps of „Profil”, „Ustawienia” and „Powiadomienia”: a sample person with a finished account. */
import { expect } from '../harness.mjs';

export const button = (h, name) => h.page.getByRole('button', { name }).last();
export const toggle = (h, name) => h.page.getByRole('switch', { name }).last();
/** The panel „Profil”: one page with tiles and rows, and the rooms they grow into. */
export const panel = (h) => h.page.locator('.pan');
const ROOMS = { Punkty: 'level', Nagrody: 'rewards', Zapisane: 'saved', 'Kupony i stoliki': 'coupons', Album: 'album', Nowości: 'news', Ustawienia: 'settings' };
export const rooms = Object.values(ROOMS);
export const board = (h) => panel(h).locator('.ty');
export const room = (h) => panel(h).locator('.ty-room');
/** Back on the page of the profile. */
export async function home(h) {
  if (await room(h).count()) await h.tap(room(h).locator('> header button'));
  await expect(room(h)).toHaveCount(0);
}
/** Into a room by its Polish name, or by its id in another language. */
export async function go(h, name) {
  const id = ROOMS[name] ?? name;
  await home(h);
  const door = board(h).locator(`button[data-room=${id}], button:has([data-room=${id}])`).first();
  // The page scrolls: a person brings the row out from under the bottom bar as well.
  await door.evaluate((one) => one.scrollIntoView({ block: 'center' }));
  await h.tap(door);
  await expect(board(h)).toHaveAttribute('data-open', id);
  await expect.poll(() => room(h).evaluate((one) => one.style.clipPath)).toBe('');
}
/** The one way in for somebody without an account. */
export const signIn = (h) => panel(h).locator('.k-button').filter({ hasText: /^Załóż konto$/ });
/** Unfolds a row of „Więcej” in „Zapisane”. */
export async function drawer(h, name) {
  const one = room(h).locator('.me-fold > button').filter({ hasText: name });
  await one.evaluate((row) => row.scrollIntoView({ block: 'center' }));
  await h.tap(one);
  await expect(one).toHaveAttribute('aria-expanded', 'true');
}
export const screen = (h, name) => expect(h.page.locator(`[data-screen="${name}"]`)).toBeVisible();
export const back = async (h, to) => {
  await h.emit('back', {});
  await (to ? screen(h, to) : expect(panel(h)).toBeVisible());
};

export async function goToMe(h) {
  await h.page.waitForSelector('.demo-mark');
  await h.tap(h.page.locator('nav').getByRole('button').nth(4));
  await expect(panel(h)).toBeVisible();
}

/** `role`: 0 = the owner and admin, 1 = a guest with an empty account. Both have already said yes to the terms. */
export async function become(h, role) {
  await h.page.waitForSelector('.demo-mark');
  await h.tap('.demo-mark');
  await h.tap(h.page.getByRole('dialog').last().getByRole('button', { name: role ? /^Kuba/ : /^Ola/ }));
  await h.wait(900);
  await goToMe(h);
  await expect(panel(h).getByRole('heading', { level: 2 }).first()).toBeVisible();
}

/** Taps one after another, each brought to the middle first: a person scrolls it out from under the bottom bar as well. */
export async function open(h, ...path) {
  for (const name of path) {
    await button(h, name).evaluate((one) => one.scrollIntoView({ block: 'center' }), undefined, { timeout: 8000 });
    await h.tap(button(h, name));
  }
}

export const faults = (h, broken) => h.page.evaluate((next) => void (globalThis.__tapiFaults = next), broken);

/** What the server decided about the signed-in guest while the app was closed. */
export async function decide(h, change, matter) {
  await expect.poll(() => h.memory.storage['demo.state'] ?? '').toContain('gosc@tapi.app');
  const state = JSON.parse(h.memory.storage['demo.state']);
  const find = (node) => {
    if (!node || typeof node !== 'object') return undefined;
    if (node.email === 'gosc@tapi.app') return node;
    for (const value of Object.values(node)) {
      const found = find(value);
      if (found) return found;
    }
  };
  const me = find(state);
  Object.assign(me, change);
  if (matter) {
    const tables = Object.values(state).find((node) => node && typeof node === 'object' && 'people' in node) ?? state;
    (tables.queue ??= {})['q-test'] = { id: 'q-test', refId: me.id, ...matter };
  }
  h.memory.storage['demo.state'] = JSON.stringify(state);
  await h.restart('cold');
  await goToMe(h);
}
