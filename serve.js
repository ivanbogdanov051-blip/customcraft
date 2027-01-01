// Tiny static server. No dependencies: `node serve.js [port]`
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const root = fileURLToPath(new URL('.', import.meta.url)), start = +process.argv[2] || 8080;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml' };

const server = http.createServer(async (q, s) => {
  try {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
    const f = normalize(join(root, p));
    if (!f.startsWith(root.endsWith(sep) ? root : root + sep)) { s.writeHead(403).end(); return; }
    const d = await readFile(f);
    s.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(d);
  } catch { s.writeHead(404).end('not found'); }
});
const listen = (port) => {
  server.once('error', (e) => { if (e.code === 'EADDRINUSE' && port < start + 20) listen(port + 1); else throw e; });
  server.listen(port, '127.0.0.1', () => {
    const url = `http://localhost:${port}/`; console.log(`CustomCraft is running at ${url}\nKeep this window open while you play. Ctrl+C stops it.`);
    if (process.argv.includes('--open')) exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`);
  });
};
listen(start);
