// MoyuPals desktop features. No vendor keys, cloud requests or clipboard polling.
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { createRelay } = require('../shared/relay.cjs');
const troupe = require('../shared/troupe.js');
const { readSmall, makeMonitor } = require('./usage.cjs');

function selectedText(handle) {
  if (!handle) return Promise.resolve('');
  return new Promise(resolve => {
    const tool = path.join(__dirname, 'native', 'ComposerBounds.exe');
    execFile(tool, ['--selection', String(handle)], { windowsHide: true, timeout: 4000, maxBuffer: 65536 },
      (err, value) => resolve(err ? '' : Buffer.from(value.trim(), 'base64').toString('utf8').slice(0, 4000)));
  });
}

function features({ claude, data, send, app, host, ipcMain, fromSettings, fromOverlay, openSettings, resetCast }) {
  const file = path.join(data, 'options.json');
  const config = readSmall(file);
  const prefs = { linked: config?.linked !== false, eco: config?.eco !== false,
    plan: config?.plan === 'free' ? 'free' : 'auto' };
  const sample = makeMonitor(claude);
  const source = claude ? 'claude' : 'openai';
  let pending, busy = null, mode = 'unknown', active = false, translator, lastSignal, lastActivity;
  let sending = false, warned = false, nextSample = 0;
  const startedAt = Date.now();
  const relay = createRelay(source, event => {
    if (!prefs.linked) return;
    pending = event;
    playQueued();
  });

  function playQueued() {
    if (!active || !pending) return;
    if (Date.now() - pending.at < 30000) {
      lastSignal = pending;
      send('pal-cue', pending.action);
    }
    pending = null;
  }
  function signal(action) {
    if (!['wave', 'coffee', 'cheer'].includes(action) && !Object.hasOwn(troupe.titles, action)) return;
    send('pal-cue', action);
    if (prefs.linked) relay.publish(action);
  }
  function power() {
    send('pal-power', { active, eco: prefs.eco, claude });
  }
  function usage() {
    // A normal ChatGPT conversation does not inherit the separate Codex budget.
    const client = claude ? 'Claude' : mode === 'codex' ? 'Codex' : 'ChatGPT';
    const values = !claude && mode !== 'codex' ? {} : sample(claude ? prefs.plan : mode);
    // A Free Chat launch may provide no Code bridge. Don't show a previous login's values.
    if (claude && values.at < startedAt - 15000) return { client, free: prefs.plan === 'free', prefs, lastSignal, busy };
    return { client, ...values, prefs, lastSignal, busy };
  }
  function state(nextActive, probe) {
    if (active !== nextActive) {
      active = nextActive;
      power();
      playQueued();
    }
    if (!probe || typeof probe.busy !== 'boolean') return;
    if (mode !== probe.mode) {
      if (!claude && ['codex', 'chatgpt'].includes(mode) && ['codex', 'chatgpt'].includes(probe.mode)) resetCast();
      mode = probe.mode;
      busy = null;
      warned = false;
      nextSample = 0;
    }
    if (busy !== probe.busy) {
      const completed = busy === true && !probe.busy;
      busy = probe.busy;
      send('pal-activity', { busy, completed });
      if (completed && prefs.linked) relay.publish('cheer');
      if (completed) nextSample = Date.now() + 1500;
    }
    if (active && Date.now() >= nextSample) {
      nextSample = Date.now() + (busy ? 15000 : 60000);
      const data = usage();
      const low = [data.five, data.week].some(q => q && q.left <= 20) || data.context?.percent >= 80;
      if (low && !warned) send('character-action', { id: claude ? 'clawd' : 'dragon', action: 'worry' });
      warned = low;
    }
  }

  // Claude Code reports coarse actions even when the window is in the background.
  const activity = path.resolve(__dirname, '../claude/activity.json');
  const watch = claude && setInterval(() => {
    const event = readSmall(activity);
    if (!event || event.at === lastActivity || !Number.isSafeInteger(event.at) ||
        Math.abs(Date.now() - event.at) > 10000) return;
    lastActivity = event.at;
    const action = { prompt: 'lookNod', tool: 'write', done: 'cheerSticks', stopped: 'worry' }[event.kind];
    if (typeof action === 'string') send('character-action', { id: 'clawd', action });
    if (event.kind === 'done' && prefs.linked) relay.publish('cheer');
  }, 1800);

  ipcMain.on('pal-open', event => { if (fromOverlay(event)) openSettings(); });
  ipcMain.handle('pal-status', event => {
    if (!fromSettings(event)) throw Error('Unknown window');
    return usage();
  });
  ipcMain.handle('pal-options', (event, patch) => {
    if (!fromSettings(event)) throw Error('Unknown window');
    const next = { ...prefs };
    if (typeof patch?.linked === 'boolean') next.linked = patch.linked;
    if (typeof patch?.eco === 'boolean') next.eco = patch.eco;
    if (claude && ['free', 'auto'].includes(patch?.plan)) next.plan = patch.plan;
    fs.writeFileSync(file + '.tmp', JSON.stringify(next));
    fs.renameSync(file + '.tmp', file);
    Object.assign(prefs, next);
    if (!prefs.linked) pending = null;
    power();
    return usage();
  });
  ipcMain.on('pal-signal', (event, action) => {
    if (fromSettings(event)) signal(action);
  });
  ipcMain.handle('pal-selection', event => {
    if (!fromSettings(event)) throw Error('Unknown window');
    return selectedText(host()?.handle);
  });
  ipcMain.handle('pal-translate', async (event, text) => {
    if (!fromSettings(event) || typeof text !== 'string' || !text.trim() || text.length > 4000 || sending) throw Error('Invalid request');
    sending = true;
    try {
      if (!translator) {
        const { Translator } = await import('../shared/translator.mjs');
        const runtime = readSmall(path.join(__dirname, '../shared/runtime.json'));
        translator = new Translator(runtime?.python || 'python.exe');
      }
      return await translator.translate(text);
    } finally { sending = false; }
  });
  app.on('before-quit', () => {
    relay.close();
    clearInterval(watch);
    translator?.stop();
  });
  return { signal, state, usage, power };
}
module.exports = { features };
