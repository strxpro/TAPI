/** Shared steps of „Ja”, „Ustawienia” and „Powiadomienia”: a sample person with a finished account. */
import { expect } from '../harness.mjs';

export const button = (h, name) => h.page.getByRole('button', { name }).last();
export const toggle = (h, name) => h.page.getByRole('switch', { name }).last();
export const screen = (h, name) => expect(h.page.locator(`[data-screen="${name}"]`)).toBeVisible();
export const back = async (h, to) => {
  await h.emit('back', {});
  await screen(h, to);
};

export async function goToMe(h) {
  await h.page.waitForSelector('.demo-mark');
  await h.tap(h.page.locator('nav').getByRole('button').nth(3));
  await screen(h, 'guest.me');
}

/** `role`: 0 = the owner and admin, 1 = a guest with an empty account. */
export async function become(h, role, name = 'Marta Lis') {
  await goToMe(h);
  await h.tap('.demo-mark');
  const demo = h.page.getByRole('dialog').last();
  await h.tap(demo.getByRole('button').nth(role));
  await h.tap(button(h, 'Dokończ'));
  const terms = h.page.getByRole('dialog').last();
  await terms.locator('input').first().fill(name);
  await h.tap(terms.getByRole('checkbox').nth(0));
  await h.tap(terms.getByRole('checkbox').nth(1));
  await h.tap(terms.getByRole('button', { name: 'Wchodzę' }));
  await expect(button(h, /^Twoje punkty/)).toBeVisible();
}

export async function open(h, ...path) {
  for (const name of path) await h.tap(button(h, name));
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
