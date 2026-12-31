/** Shared by the tests of the conversation and of an evening: their own small build, the sign-in, a held finger. */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS, expect } from '../harness.mjs';
import { call, faults, screenName, sheet, show, signIn, top } from '../ekipa/lib.mjs';

export const view = process.env.TAPI_ROZMOWA_VIEW ?? join(ARTIFACTS, `rozmowa-${process.pid}.html`);
if (!process.env.TAPI_ROZMOWA_VIEW) {
  const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/rozmowa/page.tsx', `--out=${view}`], { encoding: 'utf8' });
  if (built.status) throw new Error(built.stderr);
}
/** A Wednesday, 14:00 in Kraków. */
export const phone = { view, now: '2027-01-13T13:00:00.000Z', boot: { start: 'recovered' } };

export const button = (at, name) => at.getByRole('button', { name, exact: true });
export const dialog = (h) => h.page.locator('[role=dialog]').last();
export const field = (h) => top(h).locator('.t-field textarea');
export const bubble = (h, text) => top(h).locator('.t-row', { hasText: text }).last().locator('.t-bubble');
/** Its name also says that holding it brings the effects. */
export const sendButton = (h) => top(h).getByRole('button', { name: /^Wyślij\. Przytrzymaj/ });
export const write = async (h, text) => {
  await field(h).fill(text);
  await h.tap(sendButton(h));
};
/** What the server has, the newest first. */
export const said = async (h, talkId) => (await call(h, 'talks.messages', { talkId })).value.items;
export const words = async (h, talkId) => (await said(h, talkId)).filter(({ content }) => content.type === 'text').map(({ content }) => content.text);
/** Holds a bubble until its reactions and deeds stand around it. */
export const holdBubble = async (h, target) => {
  await h.hold(target, 600);
  await expect(top(h).locator('.t-ring')).toBeVisible();
  await h.wait(350);
};
export const deed = (h, id) => h.tap(top(h).locator(`[data-deed=${id}]`));
/** A real, tiny JPEG. */
export const PHOTO = { status: 'photo', base64: '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAMABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCAACw//9k=', mime: 'image/jpeg', width: 16, height: 12 };
export { call, expect, faults, screenName, sheet, show, signIn, top };
