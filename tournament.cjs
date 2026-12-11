'use strict';
const crypto = require('node:crypto');
const copy = (x) => JSON.parse(JSON.stringify(x)),
  key = (x) => String(x).toLowerCase();
const defaults = {
  mapCount: null,
  leftRoster: [],
  rightRoster: [],
  maps: [
    'Frost Run',
    'Mystical Mines',
    'Pirate Bay',
    'Through Hell',
    'Terracola Gorge',
    'Kamakoa Blossom',
    'Into the Jungle',
    'Blue Orchid',
    "Steve's Swamp",
    'Lotus Crescent',
    'Zodiac',
    'Journey Reborn',
    'Fen',
    'Time Travel',
    'Fungi Galore',
    'Quiescent Pines',
    "Poseidon's Realm",
    'Maple Treeway',
    'Skylands',
    'Darkened Heights',
    'Sandstorm',
    'Dark Magic Woods',
    "A Builder's Bedroom",
    'Utopia',
    'Acropolis',
    'Birch Falls',
    'Ancient Clash',
    'Crystalline Colony 2.0',
  ],
  shuffle: 'match',
  autoChat: true,
  autoMap: true,
  delaySeconds: 8,
  hideSidebar: true,
  hideHud: false,
  route: [
    { title: 'Game Panel', label: 'Set Game', button: 0 },
    { title: 'Set Game', label: 'Legacy Games', button: 0 },
    { title: 'Set Game', label: 'Dragon Escape', button: 1 },
  ],
  mapMenuTitle: 'Set Map',
  nextPageLabel: '',
  confirmTitle: '',
  confirmLabel: '',
};
function fresh() {
  return { version: 1, config: copy(defaults), match: null };
}
function names(value, label) {
  if (
    !Array.isArray(value) ||
    value.some((x) => typeof x !== 'string' || !/^[A-Za-z0-9_]{1,16}$/.test(x))
  )
    throw Error(label + ' must contain Minecraft usernames.');
  if (new Set(value.map(key)).size !== value.length) throw Error('Duplicate player in ' + label);
  return value;
}
function cleanText(x, max = 80) {
  if (typeof x !== 'string' || x.length > max || /[\x00-\x1f\u00a7]/.test(x))
    throw Error('Invalid text.');
  return x.trim();
}
function configure(raw) {
  const c = { ...defaults, ...raw };
  names(c.leftRoster, 'Left team');
  names(c.rightRoster, 'Right team');
  if (c.leftRoster.length > 4 || c.rightRoster.length > 4) throw Error('Maximum four players per team.');
  const all = [...c.leftRoster, ...c.rightRoster];
  if (new Set(all.map(key)).size !== all.length) throw Error('A player cannot be on both teams.');
  if (!Array.isArray(c.maps) || c.maps.length > 28) throw Error('Enter up to 28 maps.');
  c.maps = c.maps.map((x) => cleanText(x, 60)).filter(Boolean);
  if (
    c.mapCount !== null &&
    (!Number.isInteger(c.mapCount) || c.mapCount < 1 || c.mapCount > c.maps.length)
  )
    throw Error('Choose 1 to ' + c.maps.length + ' maps from this pool.');
  if (new Set(c.maps.map(key)).size !== c.maps.length) throw Error('Enter each map once.');
  if (!['match', 'round', 'ordered'].includes(c.shuffle)) throw Error('Invalid map order.');
  for (const k of ['autoChat', 'autoMap', 'hideSidebar', 'hideHud'])
    if (typeof c[k] !== 'boolean') throw Error('Invalid switch.');
  if (!Number.isInteger(c.delaySeconds) || c.delaySeconds < 3 || c.delaySeconds > 60)
    throw Error('Map delay must be 3–60 seconds.');
  if (!Array.isArray(c.route) || c.route.length > 8) throw Error('Use up to eight menu steps.');
  c.route = c.route.map((s) => ({
    title: cleanText(s.title),
    label: cleanText(s.label),
    button: s.button === 1 ? 1 : 0,
  }));
  for (const k of ['mapMenuTitle', 'nextPageLabel', 'confirmTitle', 'confirmLabel'])
    c[k] = cleanText(c[k]);
  for (const s of c.route)
    if (!s.title || !s.label || /\b(start|begin|launch)\b/i.test(s.label))
      throw Error('Each menu step needs a title and item name. Do not include a Start button.');
  if (c.confirmLabel && (!c.confirmTitle || /\b(start|begin|launch)\b/i.test(c.confirmLabel)))
    throw Error('Confirmation needs a title and must not start the game.');
  return c;
}
function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function id() {
  return crypto.randomUUID();
}
function score(order, c) {
  names(order, 'Placements');
  const roster = [...c.leftRoster, ...c.rightRoster];
  if (order.length !== roster.length || roster.some((n) => !order.some((x) => key(x) === key(n))))
    throw Error('The result must include every roster player exactly once.');
  if (![3, 4].includes(c.leftRoster.length) || c.leftRoster.length !== c.rightRoster.length)
    throw Error('Expected equal teams of three or four.');
  const awards = roster.length === 8 ? [8, 6, 5, 4, 3, 2, 1, 0] : [5, 4, 3, 2, 1, 0];
  let left = 0,
    right = 0;
  const players = order.map((name, i) => {
    const points = awards[i],
      team = c.leftRoster.some((n) => key(n) === key(name)) ? 'left' : 'right';
    if (team === 'left') left += points;
    else right += points;
    return { name, place: i + 1, points, team };
  });
  return { left, right, players };
}
function createTournament({ load, save, getState, setState, now = Date.now }) {
  let data = load() || fresh(),
    latest = null,
    lastSeen = 0;
  data.config.mapCount ??= null;
  if (data.match) {
    data.match.limit ??= data.config.mapCount ?? data.config.maps.length;
    // A restored final snapshot must never re-send the final announcement.
    if (!data.match.active) data.match.commands = [];
  }
  if (data.match?.active) {
    data.match.paused = true;
    data.match.generation++;
    data.match.commands = [];
    data.match.note = 'Scoreboard restarted. Reconnect and resume the match.';
    save(data);
  }
  function transaction(fn) {
    const before = copy(data);
    const stateBefore = getState();
    try {
      const result = fn();
      if (
        JSON.stringify(before) !== JSON.stringify(data) ||
        stateBefore.revision !== getState().revision
      )
        save(data);
      return result;
    } catch (e) {
      data = before;
      setState(stateBefore);
      throw e;
    }
  }
  function status() {
    return {
      config: copy(data.config),
      match: copy(data.match),
      bridge: latest ? { ...copy(latest), online: now() - lastSeen < 5000, lastSeen } : null,
    };
  }
  function command(type, extra, delay = 0) {
    const m = data.match;
    m.commands.push({
      id: id(),
      type,
      matchId: m.id,
      generation: m.generation,
      connectionId: m.connectionId,
      notBefore: now() + delay,
      expiresAt: now() + 120000,
      ...extra,
    });
  }
  function chooseMap() {
    const m = data.match;
    if (m.round > m.limit || !m.remaining.length) {
      m.round = m.limit;
      m.remaining = [];
      m.active = false;
      m.phase = 'complete';
      m.note = 'Match complete. See round history for results.';
      return;
    }
    const index = data.config.shuffle === 'round' ? crypto.randomInt(m.remaining.length) : 0;
    m.currentMap = m.remaining.splice(index, 1)[0];
    m.phase = 'waiting';
    m.loadedMap = null;
    const s = getState();
    setState({ ...s, map: m.currentMap, game: m.round, revision: s.revision + 1 });
    if (data.config.autoMap) {
      if (!data.config.mapMenuTitle) {
        m.note = 'Next map: ' + m.currentMap + '. Set the /menu route to enable selection.';
        return;
      }
      command(
        'map',
        {
          map: m.currentMap,
          route: data.config.route,
          mapMenuTitle: data.config.mapMenuTitle,
          nextPageLabel: data.config.nextPageLabel,
          confirmTitle: data.config.confirmTitle,
          confirmLabel: data.config.confirmLabel,
        },
        m.history.length ? data.config.delaySeconds * 1000 : 0,
      );
      m.note = 'Selecting ' + m.currentMap + '. The host starts the round.';
    } else m.note = 'Select ' + m.currentMap + ' and start when ready.';
  }
  function complete(event, manual = false) {
    const m = data.match,
      c = data.config;
    if (!m.active || m.paused) throw Error('The match is not running.');
    if (m.phase !== 'racing' && m.phase !== 'review')
      throw Error('No active round is awaiting results.');
    let result;
    try {
      const reported = event.map?.trim() || m.loadedMap;
      if (!manual && reported && key(reported) !== key(m.currentMap))
        throw Error(
          'Expected ' +
            m.currentMap +
            ' but the server reported ' +
            reported +
            '. Replay or explicitly accept this result for the scheduled map.',
        );
      if (!manual && event.incompletePodium)
        throw Error('Incomplete or duplicate podium. Verify placements.');
      if (!manual && !event.hasSidebar) throw Error('No recent sidebar was captured.');
      result = score(event.order, c);
      if (!manual && !reported)
        throw Error('Map not confirmed. Verify ' + m.currentMap + ' before accepting.');
    } catch (e) {
      if (manual) throw e;
      m.phase = 'review';
      m.review = { ...event, reason: e.message };
      m.note = 'Round needs review: ' + e.message;
      return;
    }
    const s = getState(),
      left = s.leftScore + result.left,
      right = s.rightScore + result.right;
    if (left > 99999 || right > 99999) throw Error('Score limit reached.');
    const record = {
      id: event.id,
      round: m.round,
      map: m.currentMap,
      reportedMap: event.map || m.loadedMap || null,
      ...result,
      totalLeft: left,
      totalRight: right,
      at: now(),
      manual,
    };
    m.history.push(record);
    m.review = null;
    setState({ ...s, leftScore: left, rightScore: right, revision: s.revision + 1 });
    if (c.autoChat) {
      const label = (x) => x.replace(/[\x00-\x1f\u00a7]/g, '').slice(0, 16);
      command('chat', {
        text: `[DECL] R${m.round} ${label(s.leftName)} +${result.left} = ${left} | ${label(s.rightName)} +${result.right} = ${right}`,
      });
    }
    m.round++;
    chooseMap();
  }
  function action(a) {
    return transaction(() => {
      const m = data.match;
      if (
        a.expected &&
        (!m ||
          a.expected.id !== m.id ||
          a.expected.round !== m.round ||
          a.expected.generation !== m.generation ||
          a.expected.phase !== m.phase)
      )
        throw Error('Match changed. Check the current round and try again.');
      if (['manual', 'replay', 'discard', 'skip', 'review'].includes(a.type) && (!m?.active || m.paused))
        throw Error('Resume the match first.');
      if (a.type === 'configure') {
        const c = configure(a.config);
        if (m?.active) {
          if (!m.paused) throw Error('Pause before changing automation settings.');
          for (const k of ['leftRoster', 'rightRoster', 'maps', 'mapCount', 'shuffle'])
            if (JSON.stringify(c[k]) !== JSON.stringify(data.config[k]))
              throw Error('Stop the match before changing rosters or the map pool.');
        }
        data.config = c;
      } else if (a.type === 'start') {
        if (m?.active) throw Error('A match is already running.');
        const c = configure(data.config);
        if (![3, 4].includes(c.leftRoster.length) || c.leftRoster.length !== c.rightRoster.length)
          throw Error('Enter equal teams of three or four players.');
        if (!c.maps.length) throw Error('Enter your map pool first.');
        if (!latest?.connected || now() - lastSeen >= 5000)
          throw Error('Connect the Forge mod before starting the match.');
        data.match = {
          id: id(),
          active: true,
          paused: false,
          generation: 1,
          clientId: latest.clientId,
          connectionId: latest.connectionId,
          round: 1,
          limit: c.mapCount ?? c.maps.length,
          currentMap: '',
          remaining:
            c.shuffle === 'round'
              ? [...c.maps]
              : (c.shuffle === 'match' ? shuffle(c.maps) : c.maps).slice(0, c.mapCount ?? c.maps.length),
          history: [],
          commands: [],
          seen: [],
          phase: 'waiting',
          review: null,
          note: '',
        };
        const s = getState();
        setState({
          ...s,
          leftScore: 0,
          rightScore: 0,
          game: 1,
          formatText: `${c.leftRoster.length} v ${c.rightRoster.length}`,
          revision: s.revision + 1,
        });
        chooseMap();
      } else if (a.type === 'pause') {
        if (!m?.active) throw Error('No active match.');
        m.paused = true;
        m.generation++;
        m.commands = [];
        m.note = 'Paused. Scoring and menu control are stopped.';
      } else if (a.type === 'resume') {
        if (!m?.active) throw Error('No active match.');
        if (!latest?.connected || now() - lastSeen >= 5000) throw Error('Reconnect Minecraft first.');
        m.clientId = latest.clientId;
        m.connectionId = latest.connectionId;
        m.paused = false;
        m.generation++;
        m.note = 'Resumed. Start the next round, or review the current result.';
      } else if (a.type === 'stop') {
        if (m) {
          m.active = false;
          m.paused = true;
          m.generation++;
          m.commands = [];
          m.note = 'Stopped. Scores and round history are retained.';
        }
      } else if (a.type === 'retryMap') {
        if (!m?.active || m.paused || m.phase !== 'waiting')
          throw Error('Map selection is only available between rounds.');
        if (!data.config.mapMenuTitle) throw Error('Set the map menu title first.');
        if (m.commands.some((x) => x.type === 'map')) throw Error('A map selection is already queued.');
        command('map', {
          map: m.currentMap,
          route: data.config.route,
          mapMenuTitle: data.config.mapMenuTitle,
          nextPageLabel: data.config.nextPageLabel,
          confirmTitle: data.config.confirmTitle,
          confirmLabel: data.config.confirmLabel,
        });
      } else if (a.type === 'manual') {
        if (m.review) throw Error('This round is already under review.');
        m.generation++;
        m.commands = [];
        m.phase = 'review';
        m.note = 'Manual placement entry. Check the scheduled map before accepting.';
        m.review = { id: id(), map: m.loadedMap, order: [], reason: m.note };
      } else if (a.type === 'skip') {
        const s = getState();
        m.history.push({
          id: id(),
          round: m.round,
          map: m.currentMap,
          skipped: true,
          players: [],
          left: 0,
          right: 0,
          totalLeft: s.leftScore,
          totalRight: s.rightScore,
          at: now(),
        });
        m.generation++;
        m.commands = [];
        m.review = null;
        m.round++;
        chooseMap();
      } else if (a.type === 'review') {
        if (!m?.review) throw Error('No round needs review.');
        complete({ ...m.review, order: a.order }, true);
      } else if (a.type === 'discard' || a.type === 'replay') {
        if (a.type === 'discard' && !m?.review) throw Error('No round needs review.');
        m.review = null;
        m.phase = 'waiting';
        m.loadedMap = null;
        m.note = 'Replay this map. Select it manually or use Retry map selection.';
        m.generation++;
        m.commands = [];
      } else throw Error('Unknown match action.');
      return status();
    });
  }
  function bridge(body) {
    if (
      !body ||
      typeof body.clientId !== 'string' ||
      body.clientId.length > 80 ||
      typeof body.connectionId !== 'string' ||
      body.connectionId.length > 80 ||
      typeof body.connected !== 'boolean'
    )
      throw Error('Invalid mod heartbeat.');
    const m = data.match;
    if (m?.active && m.clientId !== body.clientId)
      return {
        active: false,
        error: 'Another Minecraft client owns this match.',
        commands: [],
        generation: 0,
        roster: [],
      };
    latest = {
      clientId: body.clientId,
      connectionId: body.connectionId,
      connected: body.connected,
      playerName: String(body.playerName || '').slice(0, 16),
      sidebar: body.sidebar || {},
      menu: body.menu || {},
      automationStatus: String(body.automationStatus || '').slice(0, 240),
    };
    lastSeen = now();
    const events = Array.isArray(body.events) ? body.events.slice(0, 25) : [];
    const ack = events.map((e) => e.id);
    transaction(() => {
      const m = data.match;
      if (!m) return;
      if (m.active && (!body.connected || m.connectionId !== body.connectionId)) {
        if (!m.paused) {
          m.paused = true;
          m.generation++;
          m.commands = [];
          m.note = 'Minecraft disconnected or changed server. Resume from controls.';
        }
      }
      for (const e of events) {
        if (typeof e.id !== 'string' || e.id.length > 100 || m.seen.includes(e.id)) continue;
        if (e.matchId !== m.id || e.generation !== m.generation || body.connectionId !== m.connectionId)
          continue;
        if (['started', 'finished', 'mapLoaded'].includes(e.type) && e.round !== m.round) continue;
        m.seen.push(e.id);
        m.seen = m.seen.slice(-1000);
        if (e.type === 'command') {
          const cmd = m.commands.find((x) => x.id === e.commandId);
          if (cmd) {
            m.commands = m.commands.filter((x) => x.id !== cmd.id);
            if (cmd.type === 'map')
              m.note = e.ok
                ? 'Selection sent for ' + m.currentMap + '. Verify in Minecraft before starting.'
                : 'Map selection stopped: ' + String(e.message || 'Unknown error').slice(0, 180);
          }
        } else if (e.type === 'halt' && m.active) {
          m.paused = true;
          m.generation++;
          m.commands = [];
          m.note = 'Emergency stop from Minecraft. Resume from controls.';
        } else if (m.active && !m.paused && e.type === 'started' && m.phase === 'waiting') {
          m.phase = 'racing';
          m.note = 'Round ' + m.round + ' in progress.';
          m.commands = m.commands.filter((x) => x.type !== 'map');
        } else if (m.active && !m.paused && e.type === 'mapLoaded' && m.phase === 'racing' && e.map) {
          m.loadedMap = String(e.map).trim().slice(0, 120);
          if (key(m.loadedMap) !== key(m.currentMap)) {
            m.phase = 'review';
            m.note =
              'Expected ' +
              m.currentMap +
              ' but the server loaded ' +
              m.loadedMap +
              '. Replay the scheduled map or enter placements manually.';
            m.review = { id: e.id, map: m.loadedMap, order: [], reason: m.note };
          } else m.note = 'Server confirmed ' + m.currentMap + '. Round in progress.';
        } else if (m.active && !m.paused && e.type === 'finished' && m.phase === 'racing') complete(e);
      }
      const expired = m.commands.filter((x) => x.expiresAt < now());
      if (expired.length) {
        m.commands = m.commands.filter((x) => x.expiresAt >= now());
        m.note = 'A queued action expired. Check Minecraft before retrying.';
      }
    });
    const next = data.match;
    return {
      ack,
      matchId: next?.id || '',
      connectionId: next?.connectionId || '',
      generation: next?.generation || 0,
      active: !!(next?.active && !next.paused),
      phase: next?.phase || 'idle',
      round: next?.round || 1,
      roster: [...data.config.leftRoster, ...data.config.rightRoster],
      hideSidebar: data.config.hideSidebar,
      hideHud: data.config.hideHud,
      commands: next && !next.paused ? next.commands.filter((x) => x.notBefore <= now()) : [],
    };
  }
  return { status, action, bridge, getData: () => data };
}
module.exports = { createTournament, score, configure, fresh, defaults };
