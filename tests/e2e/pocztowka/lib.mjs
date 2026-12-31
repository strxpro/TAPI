/** The view with the postcard in it, and the helpers of the crew over that view. */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ARTIFACTS } from '../harness.mjs';

if (!process.env.TAPI_EKIPA_VIEW) {
  const view = join(ARTIFACTS, `pocztowka-${process.pid}.html`);
  const built = spawnSync(process.execPath, ['tools/build-view.mjs', '--entry=tests/e2e/pocztowka/page.tsx', `--out=${view}`], { encoding: 'utf8' });
  if (built.status) throw new Error(built.stderr);
  process.env.TAPI_EKIPA_VIEW = view;
}
export const { call, expect, phone, screenName, show, signIn, top } = await import('../ekipa/lib.mjs');
