/**
 * The app for Expo Go from any static host: no computer left running, no Expo account.
 *
 *   node tools/expo-go.mjs https://adres.vercel.app [folder]     (default folder: dist-expo-go)
 *
 * Expo Go asks the address for a manifest (the Expo Updates protocol) and gets files from `expo export`.
 * A bundle from somebody's own server has to be plain JavaScript, hence --no-bytecode.
 * On the phone: exps://adres.vercel.app/ios (or /android)
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const site = new URL(process.argv[2] ?? '');
const out = resolve(ROOT, process.argv[3] ?? 'dist-expo-go');
const PLATFORMS = ['ios', 'android'];
const TYPES = { html: 'text/html', wav: 'audio/wav', png: 'image/png', glb: 'model/gltf-binary', ttf: 'font/ttf', json: 'application/json' };

function run(args) {
  const done = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', env: { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1', EXPO_OFFLINE: '1' } });
  if (done.status !== 0) throw new Error(done.stderr || done.stdout);
  return done.stdout;
}
const expo = join(ROOT, 'node_modules/expo/bin/cli');

run([join(ROOT, 'tools/build-view.mjs'), '--check']);
await rm(out, { recursive: true, force: true });
run([expo, 'export', ...PLATFORMS.flatMap((p) => ['-p', p]), '--no-bytecode', '--output-dir', out]);

const config = JSON.parse(run([expo, 'config', '--type', 'public', '--json']));
const { fileMetadata } = JSON.parse(await readFile(join(out, 'metadata.json'), 'utf8'));
const at = (path) => new URL(path, site).href;

async function asset(path, ext) {
  const data = await readFile(join(out, path));
  return {
    hash: createHash('sha256').update(data).digest('base64url'),
    key: createHash('md5').update(data).digest('hex'),
    contentType: TYPES[ext] ?? 'application/octet-stream',
    fileExtension: `.${ext}`,
    url: at(path),
  };
}

await cp(join(ROOT, 'assets/icon.png'), join(out, 'ikona.png'));
for (const platform of PLATFORMS) {
  const { bundle, assets } = fileMetadata[platform];
  if (extname(bundle) !== '.js') throw new Error(`${basename(bundle)}: Expo Go nie przyjmie kodu bajtowego z obcego serwera`);
  const files = await Promise.all(assets.map(({ path, ext }) => asset(path, ext)));
  const { fileExtension: _, ...launchAsset } = { ...(await asset(bundle, 'js')), contentType: 'application/javascript' };
  const digest = createHash('sha256').update(JSON.stringify([launchAsset.hash, files.map(({ hash }) => hash)])).digest('hex');
  const manifest = {
    // The same content has the same id, so Expo Go does not download it twice.
    id: [digest.slice(0, 8), digest.slice(8, 12), `4${digest.slice(13, 16)}`, `8${digest.slice(17, 20)}`, digest.slice(20, 32)].join('-'),
    createdAt: new Date().toISOString(),
    runtimeVersion: `exposdk:${config.sdkVersion}`,
    launchAsset,
    assets: files,
    metadata: {},
    extra: {
      expoClient: { ...config, iconUrl: at('ikona.png'), hostUri: site.host },
      expoGo: {},
      scopeKey: `@anonymous/${config.slug}-${site.host}`,
    },
  };
  await writeFile(join(out, `${platform}.json`), JSON.stringify(manifest));
}

const wants = (value) => [{ type: 'header', key: 'expo-platform', value }];
const MANIFEST_HEADERS = {
  'expo-protocol-version': '0',
  'expo-sfv-version': '0',
  'content-type': 'application/expo+json',
  'cache-control': 'private, max-age=0',
};
await writeFile(
  join(out, 'vercel.json'),
  JSON.stringify({
    framework: null,
    buildCommand: null,
    installCommand: null,
    // "/" is the manifest for Expo Go, which says what phone it is on, and a page for everybody else.
    routes: [
      { src: '/(.*)', headers: { 'x-robots-tag': 'noindex, nofollow' }, continue: true },
      ...PLATFORMS.flatMap((p) => [{ src: `^/${p}$` }, { src: '^/$', has: wants(p) }].map((route) => ({ ...route, dest: `/${p}.json`, headers: MANIFEST_HEADERS }))),
      { handle: 'filesystem' },
    ],
  }, null, 2),
);
/* The first thing a person sees on the way to the app: its yellow, its letters, its ball. */
const letters = async (weight) =>
  `@font-face{font-family:TAPI;font-weight:${weight};src:url(data:font/woff2;base64,${(await readFile(join(ROOT, 'src/view/theme/fonts', `tapi-sans-${weight}.woff2`))).toString('base64')}) format('woff2')}`;
const fonts = (await Promise.all([560, 800, 900].map(letters))).join('');
const { WORD } = await import('../src/view/shell/word.ts');
const { t, a, p, i } = WORD.parts;
await writeFile(join(out, 'index.html'), `<!doctype html>
<html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex">
<meta name="theme-color" content="#FFD11D"><title>TAPI na telefonie</title><link rel="icon" href="/ikona.png">
<style>
${fonts}
*{box-sizing:border-box}
body{margin:0;min-height:100svh;display:flex;flex-direction:column;padding:max(28px,env(safe-area-inset-top)) 20px max(20px,env(safe-area-inset-bottom));max-width:480px;margin-inline:auto;font:560 17px/1.4 TAPI,system-ui,sans-serif;color:#10241F}
html{background:#FFD11D}
svg{display:block;width:112px;overflow:visible;fill:#10241F}
h1{font-size:clamp(76px,25vw,116px);line-height:.92;font-weight:900;letter-spacing:-.04em;margin:18px 0 20px -.04em}
ol{list-style:none;margin:0;padding:0;display:grid;gap:10px}
li{padding:20px;border-radius:30px}
li:nth-child(1){background:#FF9CC9}li:nth-child(2){background:#5CC3F8}
b{display:block;font-weight:900;font-size:25px;line-height:1.05;letter-spacing:-.02em}
li span{display:block;margin-top:6px}
a{color:inherit;text-decoration:none;-webkit-tap-highlight-color:transparent;transition:transform .16s cubic-bezier(.2,.8,.2,1)}a:active{transform:scale(.96)}
li a{display:inline-flex;align-items:center;margin-top:14px;min-height:50px;padding:0 20px;border-radius:18px;background:#fff;font-weight:800}
.go{margin-top:16px;min-height:72px;display:flex;align-items:center;justify-content:center;border-radius:28px;background:#10241F;color:#fff;font-weight:900;font-size:22px;letter-spacing:-.01em}
.or{align-self:center;min-height:52px;display:flex;align-items:center;font-weight:800}
@media (prefers-reduced-motion:no-preference){.dot{transform-box:fill-box;transform-origin:50% 100%;animation:land .62s cubic-bezier(.4,0,.9,.5) both,give .5s .62s ease-out both}}
@keyframes land{from{translate:-150px -190px}}
@keyframes give{0%{scale:1 1}25%{scale:1.16 .8}60%{scale:.95 1.07}to{scale:1 1}}
</style>
<svg viewBox="${WORD.box.x} ${WORD.box.y} ${WORD.box.w} ${WORD.box.h}" role="img" aria-label="TAPI" fill-rule="evenodd">${[t, a, p, i].map((d) => `<path d="${d}"/>`).join('')}<path class="dot" d="${WORD.pin}"/></svg>
<h1>Wejdź</h1>
<ol>
<li><b>Zainstaluj Expo Go</b><span>Darmowa aplikacja, w której TAPI się otwiera.</span><a href="https://apps.apple.com/app/expo-go/id982107779">Expo Go w App Store</a></li>
<li><b>Wróć tu i naciśnij ciemny przycisk</b><span>Telefon zapyta, czy otworzyć Expo Go. Naciśnij „Otwórz”.</span></li>
</ol>
<a class="go" href="exps://${site.host}/ios">Otwórz na iPhonie</a>
<a class="or" href="exps://${site.host}/android">Mam Androida</a>
</html>`);
console.log(`\n  Gotowe: ${out}\n  Na telefonie: exps://${site.host}/ios albo /android`);
