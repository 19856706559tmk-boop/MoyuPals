// 摸鱼搭子 · Antigravity sidecar, 2026-12-25. GPL-3.0-only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { Script } from 'node:vm';
import { CdpSession } from './cdp.mjs';
import { localDir } from '../../../shared/profile.cjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const data = path.join(root, 'data');
const portFile = path.join(process.env.APPDATA, 'Antigravity', 'DevToolsActivePort');
const binding = '__moyuPalsMessage';
const read = filename => fs.readFileSync(path.join(root, filename), 'utf8').replace(/^\uFEFF/, '');
const manifest = JSON.parse(read('plugin.json'));
const clients = new Map();
const statusFile = path.join(localDir, 'antigravity.json');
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

function publish() {
  const windows = [...clients.values()].map(c => c.report).filter(Boolean);
  const temp = statusFile + '.' + randomUUID() + '.tmp';
  try {
    fs.mkdirSync(localDir, { recursive:true });
    fs.writeFileSync(temp, JSON.stringify({at:Date.now(),windows}), {flag:'wx'});
    fs.renameSync(temp, statusFile);
  } catch {
    log('Could not update desktop status');
  } finally { try { fs.unlinkSync(temp); } catch {} }
}

function compileClient() {
  const scripts = ['runtime/host-antigravity.js', 'runtime/usage.js', 'runtime/dashboard.js', 'runtime/start.js'].map(read);
  const panelCss = read('runtime/dashboard.css');
  const hash = createHash('sha256').update([...scripts, panelCss].join('\0')).digest('hex').slice(0, 16);
  const program = [
    '(function(opts) {',
    'if (window !== window.top || !document.body) return false;',
    'window.__moyuPals?.destroy();',
    'const Star = {};',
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

function handleMessage(entry,event) {
  if (event.name !== binding || event.executionContextId !== entry.context ||
      typeof event.payload !== 'string' || event.payload.length > 1024) return;
  let data;
  try { data = JSON.parse(event.payload); } catch { return; }
  if (!data || data.key !== entry.key) return;
  const { left,top,width,height,relative,job,front } = data;
  if (![left,top,width,height].every(Number.isFinite)) return;
  if (relative !== null && (!Array.isArray(relative) || relative.length !== 4 ||
      !relative.every(n => Number.isFinite(n) && n >= -0.05 && n <= 1.1))) return;
  if (!['','busy','think','ask','terminal','web','error'].includes(job)) return;
  entry.report = {at:Date.now(),left,top,width,height,relative,job,front:front===true};
  publish();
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
    const opts = { codeHash: client.hash, version: manifest.version, key: entry.key };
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
      publish();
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
  try { fs.unlinkSync(statusFile); } catch {}
  clearTimeout(timer);
  await Promise.allSettled(Array.from(clients.values(), async entry => {
    clearTimeout(entry.retry);
    const { session, mounted, context } = entry;
    if (mounted) await session.evaluate('window.__moyuPals?.destroy()', 1500, context).catch(() => {});
    await session.send('Runtime.removeBinding', { name: binding }, 1500).catch(() => {});
    session.close();
  }));
  process.exit(0);
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(signal, stop);
log('Starting ' + manifest.version + ' / ' + client.hash);
void poll();
