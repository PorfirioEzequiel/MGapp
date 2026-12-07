const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const express = require('express');
const { mount } = require('./defensa-voto-local-server.cjs');

const PREFIX = '/api/local/defensa-voto';
const PDF_NAME = 'AEC2024_CM082_4188_B1.pdf';
const PDF_BODY = Buffer.from('%PDF-1.4\nSynthetic test fixture; no real records.\n%%EOF\n');

async function fixture(t, beforeMount) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'defensa-local-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const directory = path.join(root, 'data');
  const actasDirectory = path.join(root, 'actas');
  await fs.mkdir(directory);
  await fs.mkdir(actasDirectory);
  const manifest = { actasDirectory, actas: { '4188-B': PDF_NAME } };
  const history = { proceso: 2024, registros: [{ casillaId: '4188-B', nombre: 'Persona de prueba' }] };
  await fs.writeFile(path.join(directory, 'historico.json'), JSON.stringify(history));
  await fs.writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest));
  await fs.writeFile(path.join(actasDirectory, PDF_NAME), PDF_BODY);

  const app = express();
  app.use((req, res, next) => {
    res.set('Access-Control-Allow-Origin', '*');
    next();
  });
  if (beforeMount) beforeMount(app);
  const previousEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  try {
    assert.equal(mount(app, { directory }), true);
  } finally {
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
  const server = http.createServer(app);
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  function request(route, { method = 'GET', headers = {} } = {}) {
    return new Promise((resolve, reject) => {
      const req = http.request({ hostname: '127.0.0.1', port, path: PREFIX + route, method, headers }, res => {
        const parts = [];
        res.on('data', part => parts.push(part));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
        res.on('error', reject);
      });
      req.on('error', reject);
      req.end();
    });
  }
  return { root, directory, actasDirectory, manifest, history, request, origin: `http://127.0.0.1:${port}` };
}

function assertPrivate(response) {
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.equal(response.headers['access-control-allow-origin'], undefined);
  assert.equal(response.headers['cross-origin-resource-policy'], 'same-origin');
  assert.equal(response.headers['x-content-type-options'], 'nosniff');
}

function assertSafeError(response, root) {
  assertPrivate(response);
  assert.match(response.headers['content-type'], /application\/json/);
  const payload = JSON.parse(response.body);
  assert.equal(typeof payload.error, 'string');
  assert.equal(typeof payload.code, 'string');
  assert.ok(!response.body.toString().includes(root));
  assert.ok(!response.body.toString().includes('Error:'));
}

test('mount and CRA hook register nothing outside development', () => {
  const previousEnv = process.env.NODE_ENV;
  const setupProxy = require('../src/setupProxy');
  let calls = 0;
  const app = { use() { calls += 1; } };
  try {
    for (const env of ['production', 'test', undefined]) {
      if (env === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = env;
      assert.equal(mount(app), false);
      setupProxy(app);
    }
    assert.equal(calls, 0);
    process.env.NODE_ENV = 'development';
    setupProxy(app);
    assert.equal(calls, 1);
  } finally {
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
});

test('history and manifest-selected PDF work with GET and HEAD without caching', async t => {
  const f = await fixture(t);
  const history = await f.request('/historico', { headers: { Origin: f.origin, 'Sec-Fetch-Site': 'same-origin' } });
  assert.equal(history.status, 200);
  assert.deepEqual(JSON.parse(history.body), f.history);
  assertPrivate(history);
  const pdf = await f.request('/actas/4188-B');
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers['content-type'], 'application/pdf');
  assert.equal(pdf.headers['content-disposition'], `inline; filename="${PDF_NAME}"`);
  assert.deepEqual(pdf.body, PDF_BODY);
  assertPrivate(pdf);
  for (const route of ['/historico', '/actas/4188-B']) {
    const head = await f.request(route, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.body.length, 0);
    assertPrivate(head);
  }
});

test('non-loopback hosts, foreign origins, cross-site requests and foreign referrers are denied', async t => {
  const f = await fixture(t);
  const disallowedHeaders = [
    { Host: 'example.com' }, { Host: 'localhost.example.com' }, { Host: '127.0.0.1.example.com' },
    { Host: 'localhost:99999' }, { Host: 'localhost@evil.example' },
    { Origin: 'https://evil.example' }, { Origin: 'null' }, { Origin: 'http://127.0.0.1:1' },
    { Origin: f.origin + '/path' }, { Origin: f.origin.replace('://', '://user@') },
    { 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Site': 'same-site' },
    { Referer: 'https://evil.example/page' },
  ];
  for (const headers of disallowedHeaders) {
    const result = await f.request('/historico', { headers });
    assert.equal(result.status, 403, JSON.stringify(headers));
    assertSafeError(result, f.root);
  }
  for (const Host of ['localhost:3000', '[::1]:3000']) {
    assert.equal((await f.request('/historico', { headers: { Host } })).status, 200);
  }
});

test('remote socket is rejected even with localhost and spoofed forwarding headers', async t => {
  const f = await fixture(t, app => app.use((req, res, next) => {
    Object.defineProperty(req.socket, 'remoteAddress', { value: '192.168.1.5' });
    next();
  }));
  const result = await f.request('/historico', { headers: { Host: 'localhost:3000', 'X-Forwarded-For': '127.0.0.1', 'X-Forwarded-Host': 'localhost:3000' } });
  assert.equal(result.status, 403);
  assertSafeError(result, f.root);
});

test('only GET and HEAD are accepted', async t => {
  const f = await fixture(t);
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    const result = await f.request('/historico', { method });
    assert.equal(result.status, 405);
    assert.equal(result.headers.allow, 'GET, HEAD');
    assertSafeError(result, f.root);
  }
});

test('malformed IDs and arbitrary paths never become filesystem paths', async t => {
  const f = await fixture(t);
  for (const id of ['4188-B1', '../historico.json', '%2e%2e%2fhistorico.json', '4188-B%00', '4188-B/extra', '__proto__', '%E0%A4%A']) {
    const result = await f.request('/actas/' + id);
    assert.equal(result.status, 400, id);
    assertSafeError(result, f.root);
  }
  const missing = await f.request('/actas/4188-C1');
  assert.equal(missing.status, 404);
  assertSafeError(missing, f.root);
  const arbitrary = await f.request('/manifest.json');
  assert.equal(arbitrary.status, 404);
  assertSafeError(arbitrary, f.root);
  assert.deepEqual(JSON.parse((await f.request('/historico?file=/etc/passwd')).body), f.history);
});

test('invalid and missing JSON produce useful errors without paths', async t => {
  const f = await fixture(t);
  await fs.writeFile(path.join(f.directory, 'historico.json'), '{ malformed');
  const invalid = await f.request('/historico');
  assert.equal(invalid.status, 422);
  assertSafeError(invalid, f.root);
  await fs.unlink(path.join(f.directory, 'historico.json'));
  const missing = await f.request('/historico');
  assert.equal(missing.status, 404);
  assertSafeError(missing, f.root);
});

test('manifest disallows traversal, arbitrary files, cross-casilla mappings and invalid directories', async t => {
  const f = await fixture(t);
  const manifests = [
    { ...f.manifest, actas: { '4188-B': '../outside.pdf' } },
    { ...f.manifest, actas: { '4188-B': '/etc/passwd' } },
    { ...f.manifest, actas: { '4188-B': 'other.pdf' } },
    { ...f.manifest, actas: { '4188-B': 'AEC2024_CM082_4189_B1.pdf' } },
    { ...f.manifest, actasDirectory: '../actas' },
    { ...f.manifest, actas: [] }, null,
  ];
  for (const manifest of manifests) {
    await fs.writeFile(path.join(f.directory, 'manifest.json'), JSON.stringify(manifest));
    const result = await f.request('/actas/4188-B');
    assert.equal(result.status, 422);
    assertSafeError(result, f.root);
  }
});

test('missing PDFs and symlinks escaping the configured directory are not served', async t => {
  const f = await fixture(t);
  await fs.unlink(path.join(f.actasDirectory, PDF_NAME));
  const missing = await f.request('/actas/4188-B');
  assert.equal(missing.status, 404);
  assertSafeError(missing, f.root);
  const sibling = f.actasDirectory + '-outside';
  await fs.mkdir(sibling);
  const outside = path.join(sibling, PDF_NAME);
  await fs.writeFile(outside, PDF_BODY);
  await fs.symlink(outside, path.join(f.actasDirectory, PDF_NAME));
  const linked = await f.request('/actas/4188-B');
  assert.equal(linked.status, 404);
  assertSafeError(linked, f.root);
  await fs.unlink(path.join(f.directory, 'historico.json'));
  await fs.symlink(outside, path.join(f.directory, 'historico.json'));
  const linkedHistory = await f.request('/historico');
  assert.equal(linkedHistory.status, 422);
  assertSafeError(linkedHistory, f.root);
});
