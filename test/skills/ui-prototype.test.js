import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../../skills/ui-prototype/scripts/annotate.mjs', import.meta.url));

test('receive only feedback for this preview, keep the prototype and earlier batches intact', { timeout: 8000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'prototype-notes-'));
  const input = join(dir, 'index.html');
  const html = '<button>Retry</button>';
  writeFileSync(input, html);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const hash = createHash('sha256').update(html).digest('hex');
  const note = { id: 1, tool: 'point', from: [12, 9], to: [12, 9], viewport: [800, 600], scroll: [0, 0], containers: [{target: '#list', scroll: [0, 140]}],
    scene: 'List', target: 'button', label: 'Retry', comment: 'Leave more space' };
  const paths = [];
  for (let i = 0; i < 2; i++) {
    const child = spawn(process.execPath, [cli, input, 'R2', '--serve'], { stdio: ['ignore', 'pipe', 'inherit'], timeout: 5000 });
    const closed = once(child, 'close');
    const lines = createInterface({ input: child.stdout });
    const output = [];
    lines.on('line', line => output.push(line));
    try {
      for await (const line of lines) {
        if (!line.startsWith('URL: ')) continue;
        const url = new URL(line.slice(5));
        assert.equal((await fetch(url)).status, 200);
        const send = (items, sha256 = hash, origin = url.origin) => fetch(new URL('submit', url), {
          method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
          body: JSON.stringify({ version: 'R2', sha256, items }),
        });
        assert.equal((await send([note], hash, 'https://example.org')).status, 403);
        assert.equal((await send([note], 'stale')).status, 400);
        assert.equal((await send([])).status, 400);
        assert.equal((await send([{ ...note, from: [-1, 1] }])).status, 400);
        assert.equal((await send([note])).status, 200);
      }
      assert.equal((await closed)[0], 0);
      const path = output.find(line => line.startsWith('RESULT: ')).slice(8);
      const record = JSON.parse(readFileSync(path));
      assert.equal(record.sha256, hash);
      assert.deepEqual(record.items, [note]);
      paths.push(path);
    } finally {
      if (child.exitCode === null) child.kill();
      await closed;
    }
  }
  assert.notEqual(paths[0], paths[1]);
  assert.equal(readFileSync(input, 'utf8'), html);
});
