// Serves the built site from the same sub-folder as GitHub Pages, to catch links that only work at the root.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname, join, normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = fileURLToPath(new URL('target/site/', import.meta.url));
const BASE = '/temperature-machine/';
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain'};

createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
  if (path === '/') return response.writeHead(302, {location: BASE}).end();
  try {
    if (!path.startsWith(BASE)) throw new Error('outside the site');
    const file = join(ROOT, path.slice(BASE.length), path.endsWith('/') ? 'index.html' : '');
    const body = await readFile(file);
    response.writeHead(200, {'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store'}).end(body);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(4000, 'localhost', () => console.log(`http://localhost:4000${BASE}`));
