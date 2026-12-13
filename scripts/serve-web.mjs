import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const PORT = Number.parseInt(process.env.PORT ?? '4173', 10);
const MAX_ICS_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 10_000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
};

function isPrivateOrBlockedHost(hostname) {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === '::1' || h === '::' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

async function handleApiIcs(req, res, parsedUrl) {
  if (req.method !== 'GET') {
    res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Méthode non autorisée.' }));
    return;
  }

  const target = parsedUrl.searchParams.get('url');
  if (!target || target.length > 2048) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Paramètre url invalide.' }));
    return;
  }

  let parsedTarget;
  try {
    parsedTarget = new URL(target);
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'URL invalide.' }));
    return;
  }

  if (parsedTarget.protocol !== 'https:' || isPrivateOrBlockedHost(parsedTarget.hostname)) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'URL non autorisée.' }));
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const upstream = await fetch(parsedTarget.toString(), {
      headers: { Accept: 'text/calendar, text/plain;q=0.9' },
      signal: controller.signal,
    });

    if (!upstream.ok) {
      res.writeHead(upstream.status === 429 || upstream.status >= 500 ? upstream.status : 502, {
        'Content-Type': 'application/json; charset=utf-8',
      });
      res.end(JSON.stringify({ error: `Upstream HTTP ${upstream.status}` }));
      return;
    }

    const text = await upstream.text();
    if (text.length > MAX_ICS_BYTES || !text.includes('BEGIN:VCALENDAR')) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Réponse iCalendar invalide.' }));
      return;
    }

    res.writeHead(200, {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Cache-Control': 'public, max-age=180',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(text);
  } catch {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Impossible de contacter le serveur calendrier.' }));
  } finally {
    clearTimeout(timer);
  }
}

function serveStaticFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
  const cacheControl =
    ext === '.html' || filePath.endsWith('sw.js')
      ? 'no-cache'
      : 'public, max-age=3600';
  res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': cacheControl });
  fs.createReadStream(filePath).pipe(res);
}

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('[serve-web] dist/index.html not found. Run `npm run build:web` first.');
  process.exit(1);
}

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url ?? '/', `http://localhost:${PORT}`);

  if (parsedUrl.pathname === '/api/ics') {
    void handleApiIcs(req, res, parsedUrl);
    return;
  }

  let relPath = decodeURIComponent(parsedUrl.pathname).replace(/^\/+/, '');
  if (!relPath) relPath = 'index.html';

  const resolved = path.resolve(distDir, relPath);
  if (!resolved.startsWith(distDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
    serveStaticFile(res, resolved);
    return;
  }

  serveStaticFile(res, path.join(distDir, 'index.html'));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[serve-web] BetterEDT Web + /api/ics proxy running at http://localhost:${PORT}`);
});
