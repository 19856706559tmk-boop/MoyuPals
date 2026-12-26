// Per-user, local-only IPC. One bounded event slot per source, no chat content.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const os = require('node:os');
const clients = ['antigravity', 'openai', 'claude'];
const { titles } = require('./troupe.js');
const actions = new Set(['wave', 'coffee', 'cheer', 'rest', ...Object.keys(titles)]);
const lifetime = 30000;

// MSIX virtualizes AppData for processes started from packaged clients. All
// adapters use a per-user directory in the same writable installation instead.
const profileId = createHash('sha256').update(os.homedir().toLowerCase()).digest('hex').slice(0,16);
const localDir = path.resolve(__dirname, '..', '.local', profileId);
function createRelay(source, receive, folder = path.join(localDir, 'relay')) {
  if (!clients.includes(source)) throw Error('Unknown client');
  fs.mkdirSync(folder, { recursive: true });
  const started = Date.now();
  const seen = new Map();
  let watcher, poll, debounce, lastSent = 0, closed = false;
  const slot = client => path.join(folder, client + '.json');
  function check() {
    if (closed) return;
    for (const client of clients) {
      if (client === source) continue;
      let event;
      try {
        const file = slot(client);
        const info = fs.statSync(file, { throwIfNoEntry: false });
        if (!info || info.size > 400 || Date.now() - info.mtimeMs > lifetime) continue;
        event = JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch { continue; }
      if (!event || typeof event.id !== 'string' || !actions.has(event.action) ||
          !Number.isSafeInteger(event.at) || seen.get(client) === event.id) continue;
      const age = Date.now() - event.at;
      if (event.at < started || age < 0 || age > lifetime) continue;
      seen.set(client, event.id);
      receive({ source: client, action: event.action, at: event.at });
    }
  }
  const fallback = () => {
    watcher?.close();
    watcher = null;
    if (!closed && !poll) {
      poll = setInterval(check, 3500);
      poll.unref();
    }
  };
  try {
    watcher = fs.watch(folder, { persistent: false }, (_event, filename) => {
      if (filename && (!filename.endsWith('.json') || filename === source + '.json')) return;
      clearTimeout(debounce);
      debounce = setTimeout(check, 50);
    });
    watcher.on('error', fallback);
  } catch { fallback(); }
  return {
    publish(action) {
      const at = Date.now();
      if (closed || !actions.has(action) || at - lastSent < 800) return false;
      const id = randomUUID();
      const tmp = path.join(folder, id + '.tmp');
      try {
        if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });
        fs.writeFileSync(tmp, JSON.stringify({ id, action, at }), { flag: 'wx' });
        fs.renameSync(tmp, slot(source));
        lastSent = at;
        return true;
      } catch {
        try { fs.unlinkSync(tmp); } catch {}
        return false;
      }
    },
    close() {
      closed = true;
      clearInterval(poll);
      clearTimeout(debounce);
      watcher?.close();
    },
  };
}
module.exports = { createRelay, localDir };
