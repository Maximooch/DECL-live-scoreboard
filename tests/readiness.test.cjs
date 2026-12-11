'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { createApp } = require('../server.cjs');
const { createTournament, defaults, configure, score } = require('../tournament.cjs');
const leftRoster = ['L1', 'L2', 'L3'],
  rightRoster = ['R1', 'R2', 'R3'];
const order = [...leftRoster, ...rightRoster],
  config = { ...defaults, leftRoster, rightRoster };
for (const [roster, points] of [
  [order, [5, 4, 3, 2, 1, 0]],
  [
    ['L1', 'L2', 'L3', 'L4', 'R1', 'R2', 'R3', 'R4'],
    [8, 6, 5, 4, 3, 2, 1, 0],
  ],
]) {
  const half = roster.length / 2;
  assert.deepEqual(
    score(roster, { leftRoster: roster.slice(0, half), rightRoster: roster.slice(half) }).players.map(
      (p) => p.points,
    ),
    points,
  );
}
for (const mapCount of [0, -1, 1.5, 29, '10']) assert.throws(() => configure({ ...config, mapCount }));
assert.throws(() => configure({ ...config, mapCount: 2, maps: ['A'] }));
let serial = 0;
function host(t, options) {
  const act = (type, extra = {}) => t.action({ type, ...extra });
  const match = () => t.status().match;
  function event(type, extra = {}) {
    const m = match();
    return {
      id: String(++serial),
      type,
      matchId: m.id,
      generation: m.generation,
      round: m.round,
      ...extra,
    };
  }
  const send = (...events) =>
    t.bridge({ clientId: 'host', connectionId: 'local', connected: true, events });
  send();
  act('configure', { config: { ...config, ...options } });
  act('start');
  return { act, match, event, send };
}
for (const shuffle of ['match', 'round', 'ordered'])
  for (const mapCount of [1, 10, 12, 28, null]) {
    let state = { leftName: 'Left', rightName: 'Right', revision: 0 };
    const t = createTournament({
      load: () => null,
      save: () => {},
      getState: () => state,
      setState: (v) => (state = v),
    });
    const { act, match, event, send } = host(t, { mapCount, shuffle });
    const limit = mapCount ?? 28;
    for (let round = 1; round <= limit; round++) {
      assert.equal(match().round, round);
      assert.equal(match().active, true);
      const map = match().currentMap;
      if (shuffle === 'ordered') assert.equal(map, config.maps[round - 1]);
      send(
        event('started'),
        event('mapLoaded', { map }),
        event('finished', { order, hasSidebar: true }),
      );
    }
    assert.equal(match().active, false);
    assert.equal(match().phase, 'complete');
    assert.equal(
      match().commands.some((c) => c.type === 'map'),
      false,
    );
    assert.equal(new Set(match().history.map((x) => x.map)).size, limit);
    assert.equal(state.leftScore, 12 * limit);
    assert.equal(state.rightScore, 3 * limit);
  }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'decl-readiness-'));
const app = createApp(dir);
const { act, match, event, send } = host(app.tournament, {
  maps: ['Frost Run', 'Sandstorm', 'Skylands'],
  shuffle: 'ordered',
});
send(event('started'), event('mapLoaded', { map: 'Sandstorm' }));
assert.equal(match().phase, 'review');
assert.throws(() => act('retryMap'));
act('discard');
send(event('started'), event('finished', { map: 'Sandstorm', order, hasSidebar: true }));
assert.equal(match().phase, 'review');
assert.deepEqual(match().commands, []);
assert.equal(app.getState().leftScore, 0);
act('replay');
assert.equal(match().currentMap, 'Frost Run');
send(event('started'), event('finished', { order, hasSidebar: true }));
assert.equal(match().phase, 'review');
act('replay');
send(event('started'));
send(event('finished', { map: 'Frost Run', order, hasSidebar: true, incompletePodium: true }));
assert.equal(match().phase, 'review');
act('replay');
send(event('started'));
const late = event('finished', { order, hasSidebar: true, map: 'Frost Run' });
act('manual');
assert.throws(() => act('review', { order: order.slice(1) }));
act('review', { order });
send(late);
assert.equal(match().history.length, 1);
assert.equal(match().history[0].manual, true);
const expected = match();
act('skip', { expected });
assert.throws(() => act('skip', { expected }));
assert.equal(match().history[1].skipped, true);
assert.equal(app.getState().leftScore, 12);
act('manual');
act('review', { order });
assert.equal(match().phase, 'complete');
assert.deepEqual(createApp(dir).tournament.status().match.commands, []);
const backups = fs.readdirSync(path.join(dir, 'backups'));
assert.equal(backups.length, 4);
const restored = fs.mkdtempSync(path.join(os.tmpdir(), 'decl-restore-'));
fs.copyFileSync(
  path.join(
    dir,
    'backups',
    backups.find((x) => x.endsWith('-1.json')),
  ),
  path.join(restored, 'scoreboard-state.json'),
);
const recovered = createApp(restored);
assert.equal(recovered.getState().leftScore, 12);
assert.equal(recovered.tournament.status().match.paused, true);
console.log(
  'PASS: exact placement tables, match limits, wrong and missing maps, manual recovery, stale controls, skips, replay, backup restore.',
);
