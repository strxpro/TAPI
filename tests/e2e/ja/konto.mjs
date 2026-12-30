/** Shared steps of „Profil”, „Ustawienia” and „Powiadomienia”: a sample person with a finished account. */
import { expect } from '../harness.mjs';

export const button = (h, name) => h.page.getByRole('button', { name }).last();
export const toggle = (h, name) => h.page.getByRole('switch', { name }).last();
/** One of the four parts of „Profil”. */
export const part = (h, name) => h.page.locator('[data-screen="guest.me"] .me-tabs').getByRole('radio', { name });
export const go = (h, name) => h.tap(part(h, name));
export const screen = (h, name) => expect(h.page.locator(`[data-screen="${name}"]`)).toBeVisible();
export const back = async (h, to) => {
  await h.emit('back', {});
  await screen(h, to);
};

export async function goToMe(h) {
  await h.page.waitForSelector('.demo-mark');
  await h.tap(h.page.locator('nav').getByRole('button').nth(4));
  await screen(h, 'guest.me');
}

/** `role`: 0 = the owner and admin, 1 = a guest with an empty account. Both have already said yes to the terms. */
export async function become(h, role) {
  await goToMe(h);
  await h.tap('.demo-mark');
  await h.tap(h.page.getByRole('dialog').last().getByRole('button', { name: role ? /^Kuba/ : /^Ola/ }));
  await expect(part(h, 'Konto')).toBeVisible();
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
