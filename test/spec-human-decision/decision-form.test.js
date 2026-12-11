'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const script = path.resolve(__dirname, '../../skills/spec-human-decision/scripts/decision-form.mjs');

const requirementsForm = () => ({
  schemaVersion: 1,
  template: 'requirements',
  round: 1,
  title: 'Export',
  documents: [{ type: 'PRD', path: 'docs/prd.md', version: 'v1' }],
  items: [
    { id: 'FR-01', title: 'Filter', source: '§1', what: 'Filter orders', why: 'Find a month' },
    { id: 'FR-02', title: 'Export', source: '§2', what: 'Download </script><b>csv</b>', why: 'Reconcile', dependsOn: ['FR-01'] },
  ],
});

const planForm = () => ({
  schemaVersion: 1,
  template: 'dev-plan',
  round: 1,
  title: 'Plan',
  documents: [{ type: 'Dev-plan', path: 'docs/plan.md', version: 'v1' }],
  items: [
    { id: 'AD-1', kind: 'decision', title: 'Where', source: '§2', choice: 'Queue', why: 'Timeouts',
      alternatives: [{ name: 'Sync', tradeoff: 'Simple' }], affects: ['F-1'] },
    { id: 'F-1', kind: 'feature', title: 'Export', source: 'M1', what: 'CSV', how: 'Worker' },
  ],
});

const replyForm = () => ({
  schemaVersion: 1,
  template: 'crd-reply',
  round: 2,
  title: 'CR-EXPORT reply',
  documents: [{ type: 'CRD', path: 'docs/cr/CR-EXPORT.md', version: 'v2 RESP-02' }],
  consensus: [{ id: 'GC-1', text: 'Exports only contain the current tenant', source: 'user 2026-12-11' }],
  items: [
    { id: 'GC-2', kind: 'consensus', title: 'Retention', source: 'R-01 note', statement: 'Files are kept 7 days', affects: ['R-01'],
      revision: { reason: 'modify', before: 'Files are kept', after: 'Files are kept 7 days' } },
    { id: 'R-01', title: 'Bulk export', source: 'R-01', request: 'Export all orders', stance: 'Partly accept: monthly batches',
      why: 'Unbounded export times out', codeAction: 'Needs change', alternatives: [{ name: 'Their original', tradeoff: 'One call' }],
      revision: { reason: 'consensus', before: 'Files kept', after: 'Files kept 7 days', cause: 'GC-2' } },
  ],
});

function workspace(t, form) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spec-human-decision-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const formPath = path.join(dir, 'form.json');
  fs.writeFileSync(formPath, JSON.stringify(form));
  return { formPath, resultPath: path.join(dir, 'result.json') };
}

function start(t, form, paths = workspace(t, form)) {
  const { formPath, resultPath } = paths;
  const child = spawn(process.execPath, [script, formPath, resultPath, '--no-open'], { stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => child.kill());
  const exited = new Promise(resolve => child.on('exit', code => resolve(code)));
  const url = new Promise((resolve, reject) => {
    let out = '';
    child.stdout.on('data', chunk => {
      out += chunk;
      const match = out.match(/FORM URL: (\S+)/);
      if (match) resolve(match[1]);
    });
    child.on('exit', code => reject(new Error(`exited ${code}`)));
  });
  return { url, exited, resultPath, paths, child };
}

function request(url, method = 'GET', body) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { method, headers: { 'content-type': 'application/json' } }, res => {
      let text = '';
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, text }));
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

// The page carries the form version; a submission must send it back.
async function submitter(url) {
  const version = (await request(url)).text.match(/id="form-data" data-version="([0-9a-f]+)"/)[1];
  return body => request(`${url}submit`, 'POST', { version, ...body });
}

function runInvalid(t, form) {
  const { formPath, resultPath } = workspace(t, form);
  return new Promise(resolve => {
    const child = spawn(process.execPath, [script, formPath, resultPath, '--no-open']);
    let err = '';
    child.stderr.on('data', chunk => { err += chunk; });
    child.on('exit', code => resolve({ code, err }));
  });
}

for (const [name, form] of [['requirements', requirementsForm], ['crd-reply', replyForm], ['dev-plan', planForm]]) {
  test(`${name} form serves the page with the data embedded safely`, async t => {
    const { url } = start(t, form());
    const page = await request(await url);
    assert.equal(page.status, 200);
    const embedded = page.text.match(/<script type="application\/json" id="form-data" data-version="[0-9a-f]+">([\s\S]*?)<\/script>/);
    assert.ok(embedded, 'data block present');
    assert.deepEqual(JSON.parse(embedded[1]), form());
    assert.ok(!page.text.includes('__FORM_DATA__') && !page.text.includes('/*__FORM_CORE__*/') && !page.text.includes('/*__FORM_CSS__*/'));
  });
}

test('restarting with the same command reuses the address, so browser drafts survive', async t => {
  const first = start(t, requirementsForm());
  const address = await first.url;
  const draftedOn = await submitter(address);
  first.child.kill();
  await first.exited;
  const second = start(t, requirementsForm(), first.paths);
  assert.equal(await second.url, address);
  const ok = await draftedOn({ items: [{ id: 'FR-01', decision: 'confirm' }, { id: 'FR-02', decision: null }] });
  assert.equal(ok.status, 200);
  assert.equal(await second.exited, 0);
});

test('a page from a different form version cannot submit into the restarted service', async t => {
  const first = start(t, requirementsForm());
  const address = await first.url;
  const stalePage = await submitter(address);
  first.child.kill();
  await first.exited;

  const next = requirementsForm();
  next.consensus = [{ id: 'GC-1', text: 'Exports only contain the current tenant' }];
  fs.writeFileSync(first.paths.formPath, JSON.stringify(next));
  const second = start(t, next, first.paths);
  assert.equal(await second.url, address);
  const stale = await stalePage({ items: [{ id: 'FR-01', decision: 'confirm' }, { id: 'FR-02', decision: 'confirm' }] });
  assert.equal(stale.status, 409);
  assert.equal(fs.existsSync(second.resultPath), false);

  const current = await submitter(address);
  const ok = await current({ items: [{ id: 'FR-01', decision: 'confirm' }, { id: 'FR-02', decision: null }] });
  assert.equal(ok.status, 200);
  assert.equal(await second.exited, 0);
});

test('submission is validated, written once, and stops the server', async t => {
  const { url, exited, resultPath } = start(t, requirementsForm());
  const submit = await submitter(await url);

  const missingNote = await submit({ items: [{ id: 'FR-01', decision: 'modify' }, { id: 'FR-02', decision: null }] });
  assert.equal(missingNote.status, 400);
  assert.match(missingNote.text, /FR-01/);
  const missingItem = await submit({ items: [{ id: 'FR-01', decision: 'confirm' }] });
  assert.equal(missingItem.status, 400);
  assert.match(missingItem.text, /FR-02/);
  assert.equal(fs.existsSync(resultPath), false);

  const ok = await submit({ items: [
    { id: 'FR-01', decision: 'modify', note: 'Add store filter' },
    { id: 'FR-02', decision: null },
  ] });
  assert.equal(ok.status, 200);
  assert.equal(await exited, 0);
  const result = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
  assert.equal(result.form.title, 'Export');
  assert.deepEqual(result.items, [{ id: 'FR-01', decision: 'modify', note: 'Add store filter' }, { id: 'FR-02', decision: null }]);
});

test('an architecture decision can be modified by choosing a listed alternative only', async t => {
  const { url, exited, resultPath } = start(t, planForm());
  const submit = await submitter(await url);
  const unknown = await submit({ items: [{ id: 'AD-1', decision: 'modify', alternative: 'Cron' }, { id: 'F-1', decision: 'confirm' }] });
  assert.equal(unknown.status, 400);
  const ok = await submit({ items: [{ id: 'AD-1', decision: 'modify', alternative: 'Sync' }, { id: 'F-1', decision: 'confirm' }] });
  assert.equal(ok.status, 200);
  assert.equal(await exited, 0);
  assert.equal(JSON.parse(fs.readFileSync(resultPath, 'utf8')).items[0].alternative, 'Sync');
});

test('a reply can switch to a listed option and new consensus entries are recorded', async t => {
  const { url, exited, resultPath } = start(t, replyForm());
  const submit = await submitter(await url);
  const blank = await submit({ items: [{ id: 'GC-2', decision: 'confirm' }, { id: 'R-01', decision: 'confirm' }], consensus: [{ text: ' ' }] });
  assert.equal(blank.status, 400);
  assert.match(blank.text, /consensus/);
  const ok = await submit({
    items: [{ id: 'GC-2', decision: 'confirm' }, { id: 'R-01', decision: 'modify', alternative: 'Their original' }],
    consensus: [{ text: '  Revise GC-1: admins may export all tenants  ' }],
  });
  assert.equal(ok.status, 200);
  assert.equal(await exited, 0);
  const result = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
  assert.equal(result.items[1].alternative, 'Their original');
  assert.deepEqual(result.consensus, [{ text: 'Revise GC-1: admins may export all tenants' }]);
});

test('a consensus-only form records the new entry, and a candidate may revise an active entry under its ID', async t => {
  const onlyConsensus = { ...requirementsForm(), round: 2, consensus: [{ id: 'GC-1', text: 'Exports are monthly' }], items: [] };
  const { url, exited, resultPath } = start(t, onlyConsensus);
  const ok = await (await submitter(await url))({ items: [], consensus: [{ text: 'Exports only contain the current tenant' }] });
  assert.equal(ok.status, 200);
  assert.equal(await exited, 0);
  const result = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
  assert.deepEqual(result.items, []);
  assert.deepEqual(result.consensus, [{ text: 'Exports only contain the current tenant' }]);

  const revising = { ...onlyConsensus, items: [{ id: 'GC-1', kind: 'consensus', title: 'Quarterly exports', source: 'GC-1', statement: 'Exports are quarterly',
    revision: { reason: 'modify', before: 'monthly', after: 'quarterly', note: 'Make it quarterly' } }] };
  const served = start(t, revising);
  assert.equal((await request(await served.url)).status, 200);
});

test('invalid form data is rejected before serving', async t => {
  const dangling = requirementsForm();
  dangling.items[1].dependsOn = ['FR-09'];
  dangling.items.push({ ...dangling.items[0] });
  const { code, err } = await runInvalid(t, dangling);
  assert.equal(code, 2);
  assert.match(err, /FR-09/);
  assert.match(err, /重复/);

  const plan = planForm();
  delete plan.items[1].how;
  plan.items[0].revision = { reason: 'modify', before: 'a', after: 'b' };
  const second = await runInvalid(t, plan);
  assert.equal(second.code, 2);
  assert.match(second.err, /how/);
  assert.match(second.err, /revision/);

  const reply = replyForm();
  delete reply.items[0].statement;
  delete reply.items[1].stance;
  reply.consensus.push({ id: 'R-01', text: 'Clashes with an item ID' });
  reply.items[1].alternatives = [{ tradeoff: 'Needs a queue' }, null];
  const third = await runInvalid(t, reply);
  assert.equal(third.code, 2);
  assert.match(third.err, /statement/);
  assert.match(third.err, /stance/);
  assert.match(third.err, /consensus\[1\]\.id/);
  assert.match(third.err, /alternatives\[0\] 缺少 name/);
  assert.match(third.err, /alternatives\[1\] 缺少 name/);

  const fourth = await runInvalid(t, { ...requirementsForm(), template: 'constructor' });
  assert.equal(fourth.code, 2);
  assert.match(fourth.err, /template/);

  // The page builds its dependency graph from both fields on every item, whatever the template.
  const trimmed = replyForm();
  trimmed.items[1].affects = ['R-02'];
  const fifth = await runInvalid(t, trimmed);
  assert.equal(fifth.code, 2);
  assert.match(fifth.err, /items\[1\]\.affects 引用了不存在的条目：R-02/);
});
