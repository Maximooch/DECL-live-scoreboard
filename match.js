'use strict';
const $ = (id) => document.getElementById(id),
  esc = (x) =>
    String(x ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
let loaded = false,
  lastReview = '',
  latest;
const keys = [
  'leftRoster',
  'rightRoster',
  'maps',
  'mapCount',
  'shuffle',
  'delaySeconds',
  'autoChat',
  'autoMap',
  'hideSidebar',
  'hideHud',
  'route',
  'mapMenuTitle',
  'nextPageLabel',
  'confirmTitle',
  'confirmLabel',
];
const lines = (s) =>
  s
    .split(/[\r\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean);
function message(text, error = false) {
  $('message').textContent = text;
  $('message').classList.toggle('error', error);
}
async function request(url, body) {
  const response = await fetch(
      url,
      body
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        : {},
    ),
    data = await response.json();
  if (!response.ok) throw Error(data.error || 'Request failed');
  return data;
}
async function action(type, extra = {}) {
  try {
    const m = latest?.match;
    const expected = m ? { id: m.id, round: m.round, generation: m.generation, phase: m.phase } : null;
    const warnings = {
      skip: 'Skip this round with zero points? It counts toward the match length.',
      replay: 'Discard this attempt and replay the scheduled map?',
      discard: 'Discard this result and replay the scheduled map?',
      stop: 'Stop this match? Starting again resets the scores.',
      review: 'Apply these placements to ' + m?.currentMap + ' and advance the match?',
    };
    if (warnings[type] && !confirm(warnings[type])) return;
    const response = await request('/api/match', { type, expected, ...extra });
    if (type === 'configure') {
      dirty = false;
      loaded = false;
    }
    render(response);
    if (type === 'manual') $('reviewOrder').focus();
    message(type === 'configure' ? 'Match setup saved.' : 'Updated.');
  } catch (e) {
    message(e.message, true);
  }
}
function readConfig() {
  const c = {};
  for (const k of keys) {
    const el = $(k);
    c[k] = el.type === 'checkbox' ? el.checked : el.value;
  }
  for (const k of ['leftRoster', 'rightRoster', 'maps']) c[k] = lines(c[k]);
  c.mapCount = c.mapCount === '' ? null : Number(c.mapCount);
  c.delaySeconds = Number(c.delaySeconds);
  c.route = lines(c.route).map((s) => {
    const at = s.indexOf('|');
    if (at < 1) throw Error('Each menu step needs: Menu title | Item name');
    return {
      title: s.slice(0, at).trim(),
      label: s
        .slice(at + 1)
        .split('|')[0]
        .trim(),
      button: /\|\s*right\s*$/i.test(s) ? 1 : 0,
    };
  });
  return c;
}
function render(data) {
  latest = data;
  const { config: c, match: m, bridge: b } = data;
  if (!loaded) {
    for (const k of keys) {
      const el = $(k);
      if (el.type === 'checkbox') el.checked = c[k];
      else
        el.value =
          k === 'route'
            ? c.route
                .map((s) => s.title + ' | ' + s.label + (s.button === 1 ? ' | right' : ' | left'))
                .join('\n')
            : Array.isArray(c[k])
              ? c[k].join('\n')
              : c[k];
    }
    loaded = true;
    poolHint();
  }
  $('bridge').textContent = b?.online && b.connected ? 'MOD CONNECTED · ' + b.playerName : 'MOD OFFLINE';
  $('configFields').disabled = !!m?.active && !m.paused;
  for (const k of ['leftRoster', 'rightRoster', 'maps', 'mapCount', 'shuffle'])
    $(k).disabled = !!m?.active;
  $('start').disabled = !!m?.active || !b?.online || !b?.connected;
  $('pause').disabled = !m?.active || m.paused;
  $('resume').disabled = !m?.active || !m.paused;
  $('stop').disabled = !m?.active;
  $('retryMap').disabled = !m?.active || m.paused || m.phase !== 'waiting';
  for (const k of ['manual', 'replay', 'skip', 'discard', 'review'])
    $(k).disabled = !m?.active || m.paused || (k === 'manual' && !!m.review);
  for (const button of document.querySelectorAll('[data-count]')) button.disabled = !!m?.active;
  $('start').disabled ||= dirty;
  $('heading').textContent = m
    ? `${m.phase === 'complete' ? 'Match complete' : m.paused && m.active ? 'Paused' : m.active ? 'Round ' + m.round + ' of ' + m.limit : 'Match stopped'}${m.currentMap ? ' · ' + m.currentMap : ''}`
    : 'Ready for a match';
  $('note').textContent = m?.note || 'Add your rosters and maps, then connect Minecraft.';
  $('sidebarTitle').textContent = b?.sidebar?.title || 'Waiting for Dragon Escape.';
  $('sidebar').innerHTML = (b?.sidebar?.players || [])
    .map(
      (x) => `<li>${esc(typeof x === 'string' ? x : x.name)}${x.eliminated ? ' · eliminated' : ''}</li>`,
    )
    .join('');
  $('menuTitle').textContent = b?.menu?.title || 'No chest menu open';
  $('menu').innerHTML = (b?.menu?.slots || [])
    .map((s) => `<div>${esc(s.slot)} · ${esc(s.label)}</div>`)
    .join('');
  $('automationStatus').textContent = b?.automationStatus || '';
  $('queue').innerHTML = (m?.remaining || c.maps).map((n) => '<li>' + esc(n) + '</li>').join('');
  $('queueHint').textContent =
    c.shuffle === 'round'
      ? 'Random draw from this pool. ' + (m?.active ? m.limit - m.round + ' draws left.' : '')
      : '';
  $('history').innerHTML = m?.history?.length
    ? '<table><thead><tr><th>Round / map</th><th>Points</th><th>Totals</th></tr></thead><tbody>' +
      m.history
        .map(
          (r) =>
            `<tr><td><details><summary>${r.round} · ${esc(r.map)}${r.skipped ? ' (skipped)' : r.manual ? ' (manual)' : ''}</summary>${r.reportedMap && r.reportedMap !== r.map ? 'Reported map: ' + esc(r.reportedMap) : ''}<ol>${r.players.map((p) => `<li>${esc(p.name)} · +${p.points}</li>`).join('')}</ol></details></td><td>+${r.left} / +${r.right}</td><td>${r.totalLeft} – ${r.totalRight}</td></tr>`,
        )
        .join('') +
      '</tbody></table>'
    : '<p>No completed rounds yet.</p>';
  $('reviewBox').hidden = !m?.review;
  if (m?.review) {
    $('reviewReason').textContent = m.review.reason;
    if (lastReview !== m.review.id) {
      $('reviewOrder').value = (m.review.order || []).join('\n');
      lastReview = m.review.id;
    }
  }
}
$('setup').onsubmit = (e) => {
  e.preventDefault();
  try {
    action('configure', { config: readConfig() });
  } catch (err) {
    message(err.message, true);
  }
};
let dirty = false;
function poolHint() {
  const size = lines($('maps').value).length;
  $('poolHint').textContent = ($('mapCount').value || size) + ' of ' + size + ' maps. Maximum 28.';
  $('mapCount').max = Math.min(28, size);
}
$('setup').oninput = () => {
  dirty = true;
  $('start').disabled = true;
  poolHint();
  message('Save your changes before starting.');
};
for (const button of document.querySelectorAll('[data-count]'))
  button.onclick = () => {
    $('mapCount').value = button.dataset.count;
    $('setup').oninput();
  };
for (const k of ['manual', 'skip', 'replay', 'start', 'pause', 'resume', 'stop', 'retryMap', 'discard'])
  $(k).onclick = () => action(k);
$('review').onclick = () => action('review', { order: lines($('reviewOrder').value) });
$('obsUrl').textContent = location.origin + '/overlay';
async function poll() {
  try {
    const [m, s] = await Promise.all([request('/api/match'), request('/api/state')]);
    render(m);
    for (const k of ['leftName', 'rightName', 'leftScore', 'rightScore']) $(k).textContent = s[k];
    $('leftLabel').textContent = s.leftName + ' · players';
    $('rightLabel').textContent = s.rightName + ' · players';
  } catch (e) {
    $('bridge').textContent = 'SERVER OFFLINE';
    message(e.message, true);
  } finally {
    setTimeout(poll, 750);
  }
}
poll();
