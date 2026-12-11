const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path');
const settings = require('./settings.js');
function createApp(directory = __dirname, port = Number(process.env.DECL_PORT || 8767)) {
  const stateFile = path.join(directory, 'scoreboard-state.json');
  let state = { ...settings.defaults },
    savedTournament;
  try {
    const saved = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    savedTournament = saved.tournament;
    delete saved.tournament;
    state = settings.migrate(saved);
  } catch (e) {
    if (e.code !== 'ENOENT')
      throw Error('Cannot load scoreboard-state.json. Restore a backup before restarting. ' + e.message);
  }
  function persist(tournament) {
    const snapshot = JSON.stringify({ ...state, tournament }, null, 2);
    const match = tournament.match;
    if (match) {
      const folder = path.join(directory, 'backups');
      fs.mkdirSync(folder, { recursive: true });
      const file = path.join(folder, match.id + '-rounds-' + match.history.length + '.json');
      if (!fs.existsSync(file)) {
        fs.writeFileSync(file + '.tmp', snapshot);
        fs.renameSync(file + '.tmp', file);
      }
    }
    fs.writeFileSync(stateFile + '.tmp', snapshot);
    fs.renameSync(stateFile + '.tmp', stateFile);
  }
  const tournament = require('./tournament.cjs').createTournament({
    load: () => savedTournament,
    save: persist,
    getState: () => ({ ...state }),
    setState: (s) => {
      state = settings.validate(s);
    },
  });
  const files = {
    '/': ['control.html', 'text/html'],
    '/control': ['control.html', 'text/html'],
    '/overlay': ['overlay.html', 'text/html'],
    '/settings.js': ['settings.js', 'text/javascript'],
    '/overlay.js': ['overlay.js', 'text/javascript'],
    '/overlay.css': ['overlay.css', 'text/css'],
    '/control.js': ['control.js', 'text/javascript'],
    '/control.css': ['control.css', 'text/css'],
    '/assets.js': ['assets.js', 'text/javascript'],
  };
  function reply(res, code, data, type = 'application/json', headers = {}) {
    res.writeHead(code, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    });
    res.end(type === 'application/json' ? JSON.stringify(data) : data);
  }
  files['/match'] = ['match.html', 'text/html'];
  files['/match.js'] = ['match.js', 'text/javascript'];
  files['/match.css'] = ['match.css', 'text/css'];
  function commit(action) {
    let next;
    if (action.type === 'adjust') {
      if (!Number.isInteger(action.left) || !Number.isInteger(action.right))
        throw Error('Use whole-number point additions.');
      next = settings.patchState(state, {
        leftScore: state.leftScore + action.left,
        rightScore: state.rightScore + action.right,
      });
    } else if (action.type === 'set') next = settings.patchState(state, action.patch);
    else if (action.type === 'swap') {
      if (tournament.getData().match?.active) throw Error('Stop the match before swapping teams.');
      next = settings.patchState(state, {
        leftName: state.rightName,
        rightName: state.leftName,
        leftScore: state.rightScore,
        rightScore: state.leftScore,
        leftColor: state.rightColor,
        rightColor: state.leftColor,
      });
    } else throw Error('Unknown update.');
    next.revision = state.revision + 1;
    const previous = state;
    state = next;
    try {
      persist(tournament.getData());
    } catch (e) {
      state = previous;
      throw e;
    }
    return { ...state };
  }
  function handler(req, res) {
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host))
      return reply(res, 403, { error: 'Local access only.' });
    const route = new URL(req.url, `http://127.0.0.1:${port}`).pathname;
    if (req.method === 'GET' && route === '/api/state') {
      const tag = '"' + state.revision + '"';
      if (req.headers['if-none-match'] === tag) {
        res.writeHead(304, { ETag: tag, 'Cache-Control': 'no-store' });
        return res.end();
      }
      return reply(res, 200, state, 'application/json', { ETag: tag });
    }
    if (req.method === 'GET' && route === '/api/match') return reply(res, 200, tournament.status());
    if (req.method === 'GET' && Object.hasOwn(files, route)) {
      const [file, type] = files[route];
      return reply(res, 200, fs.readFileSync(path.join(__dirname, file)), type);
    }
    if (req.method === 'GET' && route === '/health')
      return reply(res, 200, { app: 'DECL scoreboard', version: 3 });
    if (req.method === 'POST' && ['/api/state', '/api/match', '/api/bridge'].includes(route)) {
      if (
        req.headers.origin &&
        !['http://127.0.0.1:' + port, 'http://localhost:' + port].includes(req.headers.origin)
      )
        return reply(res, 403, { error: 'Use the local control page.' });
      if (!String(req.headers['content-type'] || '').startsWith('application/json'))
        return reply(res, 415, { error: 'JSON required.' });
      let size = 0,
        chunks = [],
        tooLarge = false;
      req.on('data', (chunk) => {
        size += Buffer.byteLength(chunk);
        if (size > (route === '/api/bridge' ? 150000 : 4500000)) {
          tooLarge = true;
          chunks = [];
        } else if (!tooLarge) chunks.push(Buffer.from(chunk));
      });
      req.on('end', () => {
        if (tooLarge) return reply(res, 413, { error: 'Upload is too large.' });
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          reply(
            res,
            200,
            route === '/api/bridge'
              ? tournament.bridge(body)
              : route === '/api/match'
                ? tournament.action(body)
                : commit(body),
          );
        } catch (e) {
          reply(res, 400, { error: e.message });
        }
      });
      return;
    }
    reply(res, 404, { error: 'Not found.' });
  }
  return { handler, commit, tournament, getState: () => ({ ...state }) };
}
if (require.main === module) {
  const port = Number(process.env.DECL_PORT || 8767),
    app = createApp(__dirname, port),
    server = http.createServer(app.handler);
  server.on('error', (err) => {
    console.error(
      err.code === 'EADDRINUSE'
        ? 'The scoreboard may already be running. Open http://127.0.0.1:' + port + '/control'
        : err.message,
    );
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    if (process.argv.includes('--open') && process.platform === 'win32')
      require('node:child_process').execFile(
        'cmd.exe',
        ['/d', '/c', 'start', '', 'http://127.0.0.1:' + port + '/match'],
        { windowsHide: true },
        () => {},
      );
    console.log(
      `DECL match control: http://127.0.0.1:${port}/match\nDECL design controls: http://127.0.0.1:${port}/control\nOBS URL: http://127.0.0.1:${port}/overlay\nOBS source: 1920 x 1080. Keep this window open.`,
    );
  });
}
module.exports = { createApp };
