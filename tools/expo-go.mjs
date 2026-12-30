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
/* The first thing a person sees on the way to the app: the same paper, green and letters as inside. */
const letters = async (family, file, weight, range) =>
  `@font-face{font-family:'${family}';font-weight:${weight};unicode-range:${range};src:url(data:font/woff2;base64,${(await readFile(join(ROOT, 'src/view/theme/fonts', `${file}.woff2`))).toString('base64')}) format('woff2')}`;
const LATIN = 'U+0-FF,U+2000-206F';
const EXTENDED = 'U+100-17F';
const fonts = (await Promise.all([
  letters('Archivo', 'archivo-latin', '400 800', LATIN), letters('Archivo', 'archivo-latin-ext', '400 800', EXTENDED),
  letters('Jakarta', 'jakarta-latin', '200 800', LATIN), letters('Jakarta', 'jakarta-latin-ext', '200 800', EXTENDED),
])).join('');
await writeFile(join(out, 'index.html'), `<!doctype html>
<html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex">
<meta name="theme-color" content="#F4F2ED" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#14161A" media="(prefers-color-scheme: dark)">
<title>TAPI na telefonie</title><link rel="icon" href="/ikona.png">
<style>
${fonts}
:root{color-scheme:light dark;--paper:light-dark(#F4F2ED,#14161A);--ink:light-dark(#16181C,#EDECE8);--sub:light-dark(#63666C,#A3A6AC);--surf:light-dark(#fff,#1D2025);--hair:light-dark(#DEDCD6,#33363C);--soft:light-dark(#DFE3DC,#1F322E);--acct:light-dark(#1F5A46,#57C39F)}
*{box-sizing:border-box}
body{margin:0;min-height:100svh;display:flex;flex-direction:column;padding:max(28px,env(safe-area-inset-top)) 20px max(24px,env(safe-area-inset-bottom));max-width:460px;margin-inline:auto;font:500 16px/1.5 Jakarta,system-ui,sans-serif;background:var(--paper);color:var(--ink)}
img{width:72px;border-radius:18px;display:block}
h1{font:460 44px/1.02 Archivo,sans-serif;letter-spacing:-.035em;margin:26px 0 30px}
ol{list-style:none;margin:0;padding:0;display:grid;gap:12px}
li{display:grid;grid-template-columns:32px 1fr;gap:4px 14px;padding:20px;border-radius:20px;background:var(--surf);border:1px solid var(--hair)}
i{grid-row:span 2;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font:600 14px/1 Jakarta,sans-serif;background:var(--soft);color:var(--acct)}
b{font-weight:600;font-size:17px;line-height:1.35;padding-top:4px}li span{color:var(--sub);font-size:15px}
a{color:inherit;text-decoration:none;-webkit-tap-highlight-color:transparent;transition:transform .2s}a:active{transform:scale(.97)}
li a{grid-column:2;justify-self:start;margin-top:10px;min-height:44px;display:flex;align-items:center;padding:0 18px;border-radius:14px;background:var(--soft);color:var(--acct);font-weight:600;font-size:15px}
.go{margin-top:auto;min-height:60px;display:flex;align-items:center;justify-content:center;gap:10px;border-radius:18px;background:#1F5A46;color:#FBFAF7;font-weight:600;font-size:17px;box-shadow:0 16px 30px -18px rgb(31 90 70/.8)}
.or{align-self:center;min-height:48px;display:flex;align-items:center;margin-top:6px;color:var(--sub);font-size:15px;text-decoration:underline;text-underline-offset:4px}
.air{height:28px}
</style>
<img src="/ikona.png" alt=""><h1>TAPI na telefonie</h1>
<ol>
<li><i>1</i><b>Zainstaluj Expo Go</b><span>Darmowa aplikacja, w której TAPI się otwiera.</span><a href="https://apps.apple.com/app/expo-go/id982107779">Expo Go w App Store</a></li>
<li><i>2</i><b>Wróć tu i naciśnij zielony przycisk</b><span>Telefon zapyta, czy otworzyć Expo Go. Naciśnij „Otwórz”.</span></li>
</ol>
<div class="air"></div>
<a class="go" href="exps://${site.host}/ios">Otwórz TAPI na iPhonie</a>
<a class="or" href="exps://${site.host}/android">Mam Androida</a>
</html>`);
console.log(`\n  Gotowe: ${out}\n  Na telefonie: exps://${site.host}/ios albo /android`);
