/**
 * Writes the sounds from src/bridge/synth.ts as files for the phone:
 *   node assets/sounds/make.mjs
 */
import { rm, writeFile, glob } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const HERE = dirname(fileURLToPath(import.meta.url));
const { outputFiles } = await esbuild.build({
  stdin: { contents: `export * from './synth'; export { SOUNDS } from './pattern';`, resolveDir: join(HERE, '../../src/bridge'), loader: 'ts' },
  bundle: true,
  write: false,
  format: 'esm',
});
const { SOUNDS, render, toWav } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);

for await (const old of glob('*.wav', { cwd: HERE })) await rm(join(HERE, old));
for (const name of SOUNDS) {
  const wav = toWav(render(name));
  await writeFile(join(HERE, `${name}.wav`), wav);
  console.log(`${name.padEnd(8)} ${String(Math.round(wav.length / 1024)).padStart(4)} kB`);
}
