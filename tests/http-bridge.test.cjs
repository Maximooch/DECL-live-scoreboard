'use strict';
const assert = require('node:assert/strict'),
  http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  { spawn } = require('node:child_process');
const { createApp } = require('../server.cjs'),
  { defaults } = require('../tournament.cjs');
async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'decl-http-')),
    app = createApp(dir, 18767),
    server = http.createServer(app.handler);
  await new Promise((resolve) => server.listen(18767, '127.0.0.1', resolve));
  fs.writeFileSync(
    path.join(dir, 'decl-stream-bridge.json'),
    JSON.stringify({ clientId: 'java-smoke', port: 18767 }),
  );
  const child = spawn(
    process.env.DECL_JAVA || 'java',
    ['-cp', process.env.DECL_TEST_CLASSPATH, 'dev.decl.stream.BridgeSmokeTest', dir],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let stdout = '',
    stderr = '';
  child.stdout.on('data', (x) => (stdout += x));
  child.stderr.on('data', (x) => (stderr += x));
  let started = false;
  const timer = setInterval(() => {
    if (!started && app.tournament.status().bridge?.online) {
      started = true;
      app.tournament.action({
        type: 'configure',
        config: {
          ...defaults,
          leftRoster: ['L1', 'L2', 'L3'],
          rightRoster: ['R1', 'R2', 'R3'],
          maps: ['Into the Jungle'],
          autoChat: false,
          autoMap: false,
        },
      });
      app.tournament.action({ type: 'start' });
    }
  }, 50);
  try {
    const code = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', resolve);
    });
    assert.equal(code, 0, stderr);
    assert.equal(app.getState().leftScore, 12);
    assert.equal(app.getState().rightScore, 3);
    assert.equal(app.tournament.status().match.history.length, 1);
    const journal = JSON.parse(fs.readFileSync(path.join(dir, 'decl-stream-journal.json'), 'utf8'));
    assert.equal(journal.events.length, 0);
    console.log(stdout.trim());
    console.log('PASS: real Java → HTTP → Node → persisted 12–3 totals.');
  } finally {
    clearInterval(timer);
    await new Promise((resolve) => server.close(resolve));
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
