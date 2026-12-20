import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';

const [input, version, mode, ...extra] = process.argv.slice(2);
if (!input || !/^R[1-9]\d*$/i.test(version ?? '') || (mode && mode !== '--serve') || extra.length) {
  console.error('Usage: node annotate.mjs <index.html> R1 [--serve]');
  process.exit(2);
}
const dir = dirname(resolve(input));
const source = readFileSync(input);
const sha256 = createHash('sha256').update(source).digest('hex');
const template = readFileSync(new URL('../assets/review.html', import.meta.url), 'utf8');
const page = template.replace('VERSION_ID', version).replace('SOURCE_HASH', sha256)
  .replace('REVIEW_MODE', mode === '--serve' ? 'serve' : 'offline')
  .replace('PROTOTYPE_HTML', () => source.toString('utf8').replaceAll('&', '&amp;').replaceAll('"', '&quot;'));

function validItem(item) {
  const pair = a => Array.isArray(a) && a.length === 2 && a.every(Number.isFinite);
  const inView = p => pair(p) && p.every((v, i) => v >= 0 && v <= item.viewport[i]);
  return Number.isSafeInteger(item?.id) && item.id > 0 && ['point', 'box', 'arrow'].includes(item.tool)
    && pair(item.viewport) && item.viewport.every(n => n > 0) && pair(item.scroll)
    && Array.isArray(item.containers) && item.containers.every(c => typeof c?.target === 'string' && pair(c.scroll))
    && inView(item.from) && inView(item.to) && typeof item.target === 'string' && typeof item.scene === 'string'
    && typeof item.label === 'string' && typeof item.comment === 'string' && item.comment.trim() && item.comment.length <= 2000;
}

function serve() {
  const id = randomUUID();
  const route = `/${id}/`;
  const result = join(dir, `feedback-${version}-${id}.json`);
  let origin;
  const server = createServer((req, res) => {
    function reply(status, body = '', type = 'text/plain') {
      res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' });
      res.end(body);
    }
    if (`http://${req.headers.host}` !== origin) return reply(403);
    if (req.method === 'GET' && req.url === route) return reply(200, page, 'text/html');
    if (req.method !== 'POST' || req.url !== route + 'submit') return reply(404);
    if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return reply(403);
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        if (!res.headersSent) reply(413);
      } else chunks.push(chunk);
    });
    req.on('end', () => {
      if (res.headersSent) return;
      let data;
      try { data = JSON.parse(Buffer.concat(chunks).toString()); }
      catch { return reply(400); }
      const items = data?.items;
      if (data?.version !== version || data.sha256 !== sha256 || !Array.isArray(items) || !items.length
        || !items.every(validItem) || new Set(items.map(item => item.id)).size !== items.length) return reply(400);
      try {
        writeFileSync(result, JSON.stringify({ version, sha256, items }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
      } catch (error) {
        console.error(error.message);
        return reply(500);
      }
      reply(200, 'OK');
      console.log(`RESULT: ${result}`);
      server.close();
      server.closeIdleConnections?.();
    });
  });
  server.listen(0, '127.0.0.1', () => {
    origin = `http://127.0.0.1:${server.address().port}`;
    console.log(`URL: ${origin}${route}`);
  });
  setTimeout(() => {
    console.log('Review window expired. Export feedback from the open tab.');
    server.close();
    server.closeAllConnections();
  }, 30 * 60 * 1000).unref();
}

if (mode === '--serve') serve();
else {
  const output = join(dir, 'review.html');
  writeFileSync(output, page, { flag: 'wx' });
  console.log(`REVIEW: ${output}`);
}
