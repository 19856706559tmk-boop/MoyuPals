// 摸鱼搭子 · Antigravity sidecar, 2026-12-25. GPL-3.0-only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { Script } from 'node:vm';
import { CdpSession } from './cdp.mjs';
import { Translator } from '../../../shared/translator.mjs';
import { createRelay } from '../../../shared/relay.cjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const data = path.join(root, 'data');
const portFile = path.join(process.env.APPDATA, 'Antigravity', 'DevToolsActivePort');
const binding = '__moyuPalsMessage';
const read = filename => fs.readFileSync(path.join(root, filename), 'utf8').replace(/^\uFEFF/, '');
const manifest = JSON.parse(read('plugin.json'));
const translator = new Translator(process.argv[2] || 'python.exe');
const clients = new Map();
const defaults = { translate: true, eco: true, meter: 'auto', linked: true };
let stopping = false;
let timer;
fs.mkdirSync(data, { recursive: true });

function log(message) {
  const file = path.join(data, 'runtime.log');
  try {
    if (fs.statSync(file, { throwIfNoEntry: false })?.size > 65536) fs.truncateSync(file);
    fs.appendFileSync(file, '[' + new Date().toISOString() + '] ' + message + '\n');
  } catch { /* An unavailable log must not affect Antigravity. */ }
}

function load(filename, fallback) {
  try { return JSON.parse(read('data/' + filename + '.json')); }
  catch (error) {
    if (error.code !== 'ENOENT') log('Invalid settings in ' + filename);
    return fallback;
  }
}

function save(filename, value) {
  const target = path.join(data, filename + '.json');
  const temp = target + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
    fs.renameSync(temp, target);
  } finally {
    try { fs.unlinkSync(temp); } catch {}
  }
}

function validatePrefs(value) {
  return {
    translate: value?.translate !== false,
    linked: value?.linked !== false,
    eco: value?.eco !== false,
    meter: ['auto', 'always', 'menu'].includes(value?.meter) ? value.meter : 'auto',
  };
}

let prefs = validatePrefs(load('settings', defaults));
let pets = load('pets', JSON.parse(read('config.default.json')));

function compileClient() {
  const sources = ['../shared/dual-mascot-rig.js', 'runtime/companion-ui.js', 'runtime/host-antigravity.js',
    'runtime/usage.js', 'runtime/thought.js', 'runtime/dashboard.js', 'runtime/start.js'].map(read);
  const [rig, ...scripts] = sources;
  const css = read('runtime/companion.css');
  const panelCss = read('runtime/dashboard.css');
  const hash = createHash('sha256').update([...sources, css, panelCss].join('\0')).digest('hex').slice(0, 16);
  const program = [
    '(function(opts) {',
    'if (window !== window.top || !document.body) return false;',
    'window.__moyuPals?.destroy();',
    'const Star = {};',
    'const rig = { exports: {} };',
    '(function(module, exports){', rig, '})(rig, rig.exports);',
    'opts.rigMod = rig.exports;',
    'opts.cssText = ' + JSON.stringify(css) + ';',
    'opts.panelCss = ' + JSON.stringify(panelCss) + ';',
    ...scripts, 'return Star.start(opts);', '})',
  ].join('\n');
  new Script(program);
  return { hash, program };
}

const client = compileClient();
if (process.argv.includes('--check')) {
  console.log('Client syntax OK', manifest.version, client.hash);
  process.exit(0);
}

// Only the desktop client's ephemeral loopback endpoint is eligible.
async function pages() {
  const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
  const port = Number(lines[0]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid port');
  const origin = 'http://127.0.0.1:' + port;
  async function get(route) {
    const res = await fetch(origin + route, { signal: AbortSignal.timeout(2400), redirect: 'error' });
    if (!res.ok) throw Error('Debug endpoint unavailable');
    return res.json();
  }
  const [version, targets] = await Promise.all([get('/json/version'), get('/json/list')]);
  if (lines[1] && new URL(version.webSocketDebuggerUrl).pathname !== lines[1]) throw Error('Session changed');
  return targets.filter(page => {
    if (page.type !== 'page' || !page.webSocketDebuggerUrl) return false;
    try {
      const socket = new URL(page.webSocketDebuggerUrl);
      if (socket.origin !== 'ws://127.0.0.1:' + port || !socket.pathname.startsWith('/devtools/page/')) return false;
      const url = new URL(page.url);
      if (url.protocol === 'app:') return /antigravity/i.test(url.hostname);
      if (!['https:', 'http:'].includes(url.protocol) || !['127.0.0.1', 'localhost'].includes(url.hostname)) return false;
      return !/^\/(viewer|sandbox|stream|api|launchpad)([./]|$)/.test(url.pathname);
    } catch { return false; }
  });
}

async function broadcast(sender, kind, value) {
  const expr = 'window.__moyuPals?.update(' + JSON.stringify(kind) + ',' + JSON.stringify(value) + ')';
  const work = [];
  for (const entry of clients.values()) {
    if (entry !== sender && entry.mounted) work.push(entry.session.evaluate(expr, 3000, entry.context));
  }
  await Promise.allSettled(work);
}

async function handleMessage(entry, event) {
  if (event.name !== binding || event.executionContextId !== entry.context || !entry.mounted ||
      typeof event.payload !== 'string' || event.payload.length > 65536) return;
  const context = entry.context;
  const valid = () => !stopping && !entry.session.closed && entry.context === context;
  let msg;
  try { msg = JSON.parse(event.payload); } catch { return; }
  if (!msg || msg.key !== entry.key) return;
  const reply = async data => {
    if (valid()) await entry.session.evaluate('window.__moyuPals?.receive(' + JSON.stringify(data) + ')', 3000, context).catch(() => {});
  };
  try {
    if (msg.action === 'signal' && prefs.linked) {
      relay.publish(msg.cue);
    } else if (msg.action === 'translate' && Number.isSafeInteger(msg.id)) {
      if (!prefs.translate) return reply({ id: msg.id, error: '思考翻译已关闭' });
      const translation = await translator.translate(msg.text, valid);
      await reply({ id: msg.id, translation });
    } else if (msg.action === 'settings') {
      const next = validatePrefs(msg.value);
      save('settings', next);
      prefs = next;
      if (!prefs.translate) translator.stop();
      await broadcast(entry, 'settings', prefs);
    } else if (msg.action === 'pets' && typeof msg.value?.mascot === 'string' && msg.value.mascot.length < 64) {
      save('pets', msg.value);
      pets = msg.value;
      await broadcast(entry, 'pets', pets);
    }
  } catch {
    if (msg.action === 'translate') await reply({ id: msg.id, error: '本机翻译暂不可用' });
    else {
      log('Unable to save preferences');
      await reply({ error: '保存失败，请检查摸鱼搭子目录的写入权限' });
    }
  }
}

async function mount(entry) {
  if (entry.busy || entry.session.closed || stopping) return;
  entry.busy = true;
  try {
    const { session } = entry;
    const { frameTree } = await session.send('Page.getFrameTree');
    const context = entry.contexts.get(frameTree.frame.id);
    if (!context) return;
    const state = await session.evaluate(
      'window === top && !!document.body && !!document.querySelector(\'[data-testid="agent-input-box"],[data-testid="conversation-view"],.agy-home,[data-testid="new-conversation-button"]\') && (window.__moyuPals?.hash || true)',
      3000, context);
    if (!state || (entry.mounted && state === client.hash && entry.context === context)) return;
    entry.mounted = false;
    entry.context = context;
    entry.key = randomUUID();
    const opts = { codeHash: client.hash, version: manifest.version, prefs, initialConfig: pets, key: entry.key };
    const ok = await session.evaluate(client.program + '(' + JSON.stringify(opts) + ')', 8000, context);
    if (ok && entry.context === context) {
      entry.mounted = true;
      log('Mounted ' + client.hash);
    }
  } catch (error) {
    log('Mount failed: ' + String(error.message).split('\n')[0].slice(0, 120));
  } finally { entry.busy = false; }
}

async function connect(page) {
  const url = page.webSocketDebuggerUrl;
  let entry = clients.get(url);
  if (!entry) {
    const session = await CdpSession.connect(url);
    if (stopping) { session.close(); return; }
    entry = { session, contexts: new Map(), mounted: false };
    clients.set(url, entry);
    session.onClose = () => {
      if (clients.get(url) === entry) clients.delete(url);
      clearTimeout(entry.retry);
    };
    session.on('Runtime.executionContextCreated', ({ context }) => {
      if (context.auxData?.isDefault) entry.contexts.set(context.auxData.frameId, context.id);
    });
    session.on('Runtime.executionContextDestroyed', ({ executionContextId }) => {
      for (const [id, ctx] of entry.contexts) if (ctx === executionContextId) entry.contexts.delete(id);
      if (entry.context === executionContextId) { entry.context = null; entry.mounted = false; }
    });
    session.on('Runtime.executionContextsCleared', () => {
      entry.contexts.clear();
      entry.context = null;
      entry.mounted = false;
    });
    session.on('Page.loadEventFired', () => {
      clearTimeout(entry.retry);
      entry.retry = setTimeout(() => mount(entry), 900);
    });
    session.on('Runtime.bindingCalled', event => void handleMessage(entry, event));
    try {
      await session.send('Page.enable');
      await session.send('Runtime.enable');
      await session.send('Runtime.addBinding', { name: binding });
    } catch (error) {
      session.close();
      throw error;
    }
  }
  await mount(entry);
}

let lastState;
async function poll() {
  if (stopping) return;
  let delay = 3000;
  let status = 'Waiting for Antigravity';
  try {
    const targets = await pages();
    const active = new Set(targets.map(target => target.webSocketDebuggerUrl));
    for (const [url, entry] of clients) {
      if (!active.has(url)) entry.session.close();
    }
    await Promise.allSettled(targets.map(connect));
    const mounted = Array.from(clients.values()).filter(entry => entry.mounted).length;
    if (mounted) delay = 15000;
    status = 'Windows ' + mounted + '/' + targets.length;
  } catch (error) {
    if (error.code !== 'ENOENT') status = 'Waiting for local debug connection';
  }
  if (status !== lastState) { log(status); lastState = status; }
  if (!stopping) timer = setTimeout(poll, delay);
}

async function stop() {
  if (stopping) return;
  stopping = true;
  relay.close();
  clearTimeout(timer);
  translator.stop();
  await Promise.allSettled(Array.from(clients.values(), async entry => {
    clearTimeout(entry.retry);
    const { session, mounted, context } = entry;
    if (mounted) await session.evaluate('window.__moyuPals?.destroy()', 1500, context).catch(() => {});
    await session.send('Runtime.removeBinding', { name: binding }, 1500).catch(() => {});
    session.close();
  }));
  process.exit(0);
}

const relay = createRelay('antigravity', event => {
  if (prefs.linked) void broadcast(null, 'signal', event);
});
for (const signal of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(signal, stop);
log('Starting ' + manifest.version + ' / ' + client.hash);
void poll();
