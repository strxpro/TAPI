/**
 * The app as a web page that can be put on any static host, to look at it on a phone without Expo.
 *
 *   node tools/preview.mjs [folder]      builds the view and writes the folder (default: dist-pokaz)
 *
 * There is no phone shell around it, so the bridge answers from the browser: no vibration on an iPhone,
 * no push, no NFC. Added to the home screen it opens without the browser's bars.
 */
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const out = resolve(ROOT, process.argv[2] ?? 'dist-pokaz');

const built = spawnSync(process.execPath, [join(ROOT, 'tools/build-view.mjs'), '--check'], { stdio: 'inherit' });
if (built.status !== 0) process.exit(built.status ?? 1);

const HEAD = `<meta name="robots" content="noindex, nofollow">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="TAPI">
<link rel="apple-touch-icon" href="/ikona.png">
<link rel="icon" href="/favicon.png">
`;

const page = await readFile(join(ROOT, 'assets/app.html'), 'utf8');
if (!page.includes('<title>TAPI</title>')) throw new Error('nie znalazłem nagłówka widoku');

await mkdir(out, { recursive: true });
await writeFile(join(out, 'index.html'), page.replace('<title>TAPI</title>', () => `${HEAD}<title>TAPI</title>`));
await copyFile(join(ROOT, 'assets/icon.png'), join(out, 'ikona.png'));
await copyFile(join(ROOT, 'assets/favicon.png'), join(out, 'favicon.png'));
await writeFile(join(out, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
await writeFile(
  join(out, 'vercel.json'),
  JSON.stringify(
    {
      framework: null,
      buildCommand: null,
      installCommand: null,
      rewrites: [{ source: '/((?!ikona|favicon|robots).*)', destination: '/index.html' }],
      headers: [
        {
          source: '/(.*)',
          headers: [
            { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
            { key: 'X-Content-Type-Options', value: 'nosniff' },
            { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=()' },
          ],
        },
      ],
    },
    null,
    2,
  ),
);
console.log(`\n  Gotowe: ${out}`);
