// Per-user, local-only IPC. One bounded event slot per source, no chat content.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const clients = ['antigravity', 'openai', 'claude'];
const actions = new Set(['wave', 'coffee', 'cheer', 'rest']);
const lifetime = 30000;

function createRelay(source, receive, folder = path.join(process.env.LOCALAPPDATA, 'MoyuPals', 'relay')) {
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
        if (fs.statSync(file).size > 400) continue;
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
    if (!poll && !closed) {
      poll = setInterval(check, 3000);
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
module.exports = { createRelay };
