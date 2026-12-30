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
await writeFile(join(out, 'index.html'), `<!doctype html>
<html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>TAPI w Expo Go</title>
<style>
:root{color-scheme:light dark}
body{margin:0;min-height:100dvh;display:grid;align-content:center;gap:12px;padding:20px;box-sizing:border-box;max-width:460px;margin-inline:auto;font:700 18px/1.4 system-ui,sans-serif;background:light-dark(#fff,#0c0d0f);color:light-dark(#111214,#f4f5f7)}
img{width:96px;border-radius:22px}h1{font-size:44px;line-height:1;margin:8px 0;letter-spacing:-.03em}p{margin:0;font-weight:500}
a{display:block;padding:24px;border-radius:28px;text-align:center;text-decoration:none;font-size:26px;letter-spacing:-.02em}
.go{background:#ff4a1f;color:#1d0500}.more{background:light-dark(#e6e9ed,#1e2025);color:inherit;font-size:18px}
</style>
<img src="/ikona.png" alt=""><h1>TAPI na telefonie</h1>
<p>1. Zainstaluj darmową aplikację Expo Go.</p><a class="more" href="https://apps.apple.com/app/expo-go/id982107779">Expo Go w App Store</a>
<p>2. Wróć tu i otwórz TAPI.</p><a class="go" href="exps://${site.host}/ios">Otwórz na iPhonie</a>
<a class="more" href="exps://${site.host}/android">Otwórz na Androidzie</a>
</html>`);
console.log(`\n  Gotowe: ${out}\n  Na telefonie: exps://${site.host}/ios albo /android`);
