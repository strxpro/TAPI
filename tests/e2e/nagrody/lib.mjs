/** Shared by the tests of the surprise of the day and of the shop: the view, a person, a finger that scratches. */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS, expect } from '../harness.mjs';

export const view = process.env.TAPI_NAGRODY_VIEW ?? join(ARTIFACTS, `nagrody-${process.pid}.html`);
if (!process.env.TAPI_NAGRODY_VIEW) {
  const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/nagrody/page.tsx', `--out=${view}`], { encoding: 'utf8' });
  if (built.status) throw new Error(built.stderr);
}
export const phone = { view, now: '2027-01-13T13:00:00.000Z', boot: { start: 'recovered' } };
export const card = (h) => h.page.locator('.zd').last();
export const paint = (h) => card(h).locator('.zd-hand');
export const how = (h) => h.page.locator('.zd-how').last();

/** A finger over the paint, row after row, until it has gone. */
export async function scratch(h, rows = 9) {
  const box = await paint(h).boundingBox();
  for (let i = 0; i < rows && (await paint(h).count()); i++) {
    const [from, to] = i % 2 ? [0.88, 0.12] : [0.12, 0.88];
    await h.drag({ x: box.x + box.width * from, y: box.y + box.height * (0.16 + i * 0.075) }, [box.width * (to - from), 6], { ms: 220 });
  }
}
export const open = (h) => expect(paint(h)).toHaveCount(0);
/** The pixels that a canvas still holds on this page. */
export const pixels = (h) => h.page.evaluate(() => [...document.querySelectorAll('canvas')].reduce((sum, { width, height }) => sum + width * height, 0));
export { expect };
