/**
 * Writes the app's sounds:
 *   node assets/sounds/make.mjs               the computed ones (src/bridge/synth.ts) as .wav for the phone
 *   node assets/sounds/make.mjs --recorded    also cuts the recordings again (needs ffmpeg):
 *                                             .wav for the phone, src/view/feel/recorded.ts for the browser
 */
import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const HERE = dirname(fileURLToPath(import.meta.url));
const { outputFiles } = await esbuild.build({
  stdin: { contents: `export * from './synth'; export { SOUNDS } from './pattern'; export { RECORDED } from './recorded';`, resolveDir: join(HERE, '../../src/bridge'), loader: 'ts' },
  bundle: true,
  write: false,
  format: 'esm',
});
const { SOUNDS, RECORDED, RATE, render, toWav } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
const say = (name, bytes) => console.log(`${name.padEnd(8)} ${String(Math.round(bytes.length / 1024)).padStart(4)} kB`);

for (const name of SOUNDS) {
  if (RECORDED.includes(name)) continue;
  const wav = toWav(render(name));
  await writeFile(join(HERE, `${name}.wav`), wav);
  say(name, wav);
}

/** Seconds: where the sound starts in the recording and how long it lasts. `loud`: how strong its loudest 50 ms may be. */
const CUTS = {
  ice: { from: 0.236, length: 0.62, loud: 0.075 },
  crack: { from: 0, length: 0.22, loud: 0.05 },
  stamp: { from: 0.212, length: 0.24, loud: 0.1 },
  coin: { from: 0.004, length: 0.42, loud: 0.065 },
  success: { from: 0, length: 1.05, loud: 0.09 },
  error: { from: 0, length: 0.5, loud: 0.085 },
  swoosh: { from: 0.02, length: 0.44, loud: 0.034 },
};
const PEAK = 0.35;

const ffmpeg = (args, input) => {
  const { stdout, stderr, status } = spawnSync('ffmpeg', ['-v', 'error', ...args, '-'], { input, maxBuffer: 1 << 26 });
  if (status !== 0) throw new Error(String(stderr));
  return stdout;
};

if (process.argv.includes('--recorded')) {
  const pages = [];
  for (const name of RECORDED) {
    const { from, length, loud } = CUTS[name];
    const raw = ffmpeg(['-i', join(HERE, `recorded/${name}.mp3`), '-ac', '1', '-ar', String(RATE), '-f', 'f32le']);
    const all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
    const cut = all.slice(Math.round(from * RATE), Math.round((from + length) * RATE));
    const mean = cut.reduce((sum, v) => sum + v, 0) / cut.length;
    const window = Math.round(0.05 * RATE);
    let strongest = 0;
    let peak = 0;
    for (let i = 0; i < cut.length; i++) peak = Math.max(peak, Math.abs((cut[i] -= mean)));
    for (let at = 0; at + window <= cut.length; at += window / 5) {
      strongest = Math.max(strongest, Math.sqrt(cut.subarray(at, at + window).reduce((sum, v) => sum + v * v, 0) / window));
    }
    const gain = Math.min(loud / strongest, PEAK / peak);
    // Two milliseconds in, the last quarter out: a cut that nobody hears.
    const out = cut.length * 0.25;
    for (let i = 0; i < cut.length; i++) cut[i] *= gain * Math.min(1, i / (0.002 * RATE)) * Math.min(1, (cut.length - 1 - i) / out) ** 1.5;
    const wav = toWav(cut);
    await writeFile(join(HERE, `${name}.wav`), wav);
    const mp3 = ffmpeg(['-i', '-', '-b:a', '64k', '-write_xing', '0', '-map_metadata', '-1', '-f', 'mp3'], wav);
    pages.push(`  ${name}: '${mp3.toString('base64')}',`);
    say(name, wav);
  }
  await writeFile(
    join(HERE, '../../src/view/feel/recorded.ts'),
    `/** Written by \`node assets/sounds/make.mjs --recorded\`. The recordings for the browser, mp3 as text. */
import type { RecordedName } from '../../bridge/recorded';

export const RECORDINGS: Record<RecordedName, string> = {\n${pages.join('\n')}\n};\n`,
  );
}
