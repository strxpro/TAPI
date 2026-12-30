/**
 * Shows the view in a browser, rebuilding it on every change.
 *
 *   npm run demo                → http://localhost:4321
 *   npm run demo -- --port=5000
 *   npm run demo -- --static      serve the file as it is, without building
 */
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const port = Number(args.find((a) => a.startsWith('--port='))?.slice(7) ?? 4321);

const server = createServer(async (req, res) => {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname;
  if (/\.\w+$/.test(path)) return res.writeHead(404).end();
  try {
    const html = await readFile(resolve(ROOT, 'assets/app.html'));
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(html);
  } catch {
    res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Widok jeszcze się nie złożył. Zajrzyj do terminala i odśwież stronę.');
  }
});

server.on('error', (error) => {
  const taken = 'code' in error && error.code === 'EADDRINUSE';
  console.error(taken ? `\n  Port ${port} jest zajęty. Spróbuj: npm run demo -- --port=${port + 1}\n` : error);
  process.exit(1);
});

server.listen(port, () => {
  const local = Object.values(networkInterfaces()).flat();
  const lan = local.find((a) => a && a.family === 'IPv4' && !a.internal)?.address;
  console.log(`\n  Na tym komputerze:  http://localhost:${port}`);
  if (lan) console.log(`  Na telefonie w tej samej sieci:  http://${lan}:${port}`);
  if (args.includes('--static')) return;
  const watcher = spawn(process.execPath, [resolve(ROOT, 'tools/build-view.mjs'), '--watch'], { stdio: 'inherit' });
  process.on('exit', () => watcher.kill());
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(0));
});
