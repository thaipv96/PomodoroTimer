import http from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const requestedRoot = path.resolve(projectRoot, process.argv[2] || '.');
const port = Number(process.env.PORT || process.argv[3] || 4173);
const mime = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8', '.webmanifest':'application/manifest+json; charset=utf-8',
  '.svg':'image/svg+xml', '.png':'image/png', '.ico':'image/x-icon'
};

const server = http.createServer((request, response) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, `http://${request.headers.host}`).pathname); }
  catch { response.writeHead(400).end('Bad request'); return; }
  const relative = pathname.replace(/^\/+/, '');
  let file = path.resolve(requestedRoot, relative || 'index.html');
  if (file !== requestedRoot && !file.startsWith(requestedRoot + path.sep)) { response.writeHead(403).end('Forbidden'); return; }
  try {
    if (statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!statSync(file).isFile()) throw new Error('Not a file');
  } catch { response.writeHead(404, {'Content-Type':'text/plain; charset=utf-8'}).end('Not found'); return; }
  response.writeHead(200, {'Content-Type':mime[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options':'nosniff', 'Cache-Control':'no-cache'});
  createReadStream(file).pipe(response);
});
server.listen(port, '0.0.0.0', () => console.log(`Pomodoro running at http://localhost:${port}`));
