'use strict';
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { createApp } = require('../server.cjs'),
  { score, configure, defaults } = require('../tournament.cjs');
const left = ['Bluwu', 'CraftainJulius', 'Slowbake', 'PlayerFour'],
  right = ['__Monster', 'Coolhairguy', 'Mapibri', 'PlayerEight'];
assert.deepEqual(score([...left, ...right], { leftRoster: left, rightRoster: right }).left, 23);
assert.equal(score([...left, ...right], { leftRoster: left, rightRoster: right }).right, 6);
assert.equal(
  score([...left.slice(0, 3), ...right.slice(0, 3)], {
    leftRoster: left.slice(0, 3),
    rightRoster: right.slice(0, 3),
  }).left,
  12,
);
assert.throws(() => score([...left, ...right.slice(0, 3)], { leftRoster: left, rightRoster: right }));
assert.throws(() => configure({ ...defaults, leftRoster: ['Bluwu'], rightRoster: ['bluwu'] }));
assert.equal(defaults.maps.length, 28);
assert.equal(defaults.route[2].button, 1);
assert.equal(defaults.mapMenuTitle, 'Set Map');
let clock = 100000,
  serial = 0;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'decl-tournament-'));
let app = createApp(dir),
  t = app.tournament;
function heartbeat(events = [], overrides = {}) {
  return t.bridge({
    clientId: 'host',
    connectionId: 'server-1',
    connected: true,
    playerName: 'Host',
    sidebar: { title: 'DRAGON ESCAPE', players: left.concat(right) },
    menu: {},
    events,
    ...overrides,
  });
}
function event(type, extra = {}) {
  const m = t.status().match;
  return {
    id: 'event-' + ++serial,
    type,
    matchId: m.id,
    generation: m.generation,
    round: m.round,
    ...extra,
  };
}
heartbeat();
t.action({
  type: 'configure',
  config: { ...defaults, leftRoster: left, rightRoster: right, maps: defaults.maps.slice(0, 3) },
});
t.action({ type: 'start' });
let m = t.status().match;
assert.equal(new Set([m.currentMap, ...m.remaining]).size, 3);
assert.equal(m.commands[0].type, 'map');
assert.equal(m.commands[0].route[2].button, 1);
assert.equal(app.getState().leftScore, 0);
heartbeat([event('started')]);
assert.equal(t.status().match.phase, 'racing');
assert.equal(t.status().match.commands.filter((x) => x.type === 'map').length, 0);
let end = event('finished', {
  hasSidebar: true,
  order: [left[0], right[0], left[1], right[1], left[2], right[2], left[3], right[3]],
  map: m.currentMap,
});
heartbeat([end]);
assert.equal(app.getState().leftScore, 17);
assert.equal(app.getState().rightScore, 12);
assert.equal(t.status().match.history.length, 1);
assert.equal(t.status().match.round, 2);
assert.equal(t.status().match.phase, 'waiting');
heartbeat([end, end]);
assert.equal(app.getState().leftScore, 17);
assert.equal(t.status().match.history.length, 1);
const pending = t.status().match.commands;
assert.ok(pending.some((x) => x.type === 'chat' && x.text.includes('+17 = 17') && x.text.length <= 100));
assert.ok(pending.some((x) => x.type === 'map' && x.notBefore > Date.now()));
assert.ok(pending.every((x) => x.type !== 'start'));
const other = heartbeat([event('finished', { hasSidebar: true, order: [...left, ...right] })], {
  clientId: 'other',
});
assert.equal(other.active, false);
assert.equal(t.status().match.history.length, 1);
heartbeat([event('started')]);
heartbeat([{ ...end, id: 'new-stale-event' }]);
assert.equal(t.status().match.history.length, 1);
const partial = event('finished', { hasSidebar: true, order: [...left, ...right.slice(0, 2)] });
heartbeat([partial]);
assert.equal(t.status().match.phase, 'review');
assert.equal(app.getState().leftScore, 17);
assert.ok(t.status().match.review.reason.includes('every roster'));
assert.throws(() => t.action({ type: 'review', order: [...left, ...right, left[0]] }));
t.action({ type: 'review', order: [...left, ...right] });
assert.equal(app.getState().leftScore, 40);
assert.equal(t.status().match.history.length, 2);
t.action({ type: 'pause' });
const before = app.getState().leftScore;
heartbeat([event('started'), event('finished', { hasSidebar: true, order: [...left, ...right] })]);
assert.equal(app.getState().leftScore, before);
assert.equal(t.status().match.commands.length, 0);
t.action({ type: 'resume' });
heartbeat([event('started')]);
heartbeat([
  event('finished', { map: t.status().match.currentMap, hasSidebar: true, order: [...right, ...left] }),
]);
assert.equal(t.status().match.active, false);
assert.equal(t.status().match.phase, 'complete');
assert.equal(t.status().match.history.length, 3);
assert.equal(new Set(t.status().match.history.map((x) => x.map)).size, 3);
assert.equal(app.getState().leftScore, 46);
assert.equal(app.getState().rightScore, 41);
assert.equal(app.getState().leftScore + app.getState().rightScore, 87);
assert.ok(heartbeat().commands.some((c) => c.type === 'chat'));
app = createApp(dir);
t = app.tournament;
assert.equal(app.getState().leftScore, 46);
assert.equal(t.status().match.history.length, 3);
heartbeat();
t.action({
  type: 'configure',
  config: {
    ...defaults,
    leftRoster: left.slice(0, 3),
    rightRoster: right.slice(0, 3),
    maps: ['Frost Run'],
    shuffle: 'round',
  },
});
t.action({ type: 'start' });
heartbeat([event('started')]);
heartbeat([
  event('finished', { hasSidebar: false, order: [...left.slice(0, 3), ...right.slice(0, 3)] }),
]);
assert.equal(t.status().match.phase, 'review');
assert.equal(app.getState().leftScore, 0);
t.action({ type: 'review', order: [...left.slice(0, 3), ...right.slice(0, 3)] });
assert.equal(app.getState().leftScore, 12);
assert.equal(app.getState().rightScore, 3);
heartbeat();
t.action({ type: 'start' });
heartbeat([], { connectionId: 'new-server' });
assert.equal(t.status().match.paused, true);
assert.equal(t.status().match.commands.length, 0);
t.action({ type: 'resume' });
assert.equal(t.status().match.connectionId, 'new-server');
app = createApp(dir);
t = app.tournament;
assert.equal(t.status().match.paused, true);
assert.equal(t.status().match.commands.length, 0);
console.log(
  'PASS: 4v4/3v3, 28 map defaults, right-click route, complete and incomplete results, duplicate/stale events, single host, public chat, delayed map queue, no auto-start, review, pause/resume, disconnect, restart and persisted totals.',
);
