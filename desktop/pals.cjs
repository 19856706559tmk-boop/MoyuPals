// MoyuPals desktop features. No vendor keys, cloud requests or clipboard polling.
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const activity = require('../shared/activity.js');
const { names } = require('./travel.cjs');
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

function features({ data, send, app, host, ipcMain, fromSettings, onStage = () => true }) {
  const file = path.join(data, 'options.json');
  const config = readSmall(file);
  const prefs = { roam: config?.roam !== false, eco: config?.eco !== false, interact:config?.interact!==false,
    trails:config?.trails!==false,gravity:config?.gravity!==false,
    plan: config?.plan === 'free' ? 'free' : 'auto' };
  const sample = { openai: makeMonitor(false), claude: makeMonitor(true) };
  const activityFile = path.resolve(__dirname, '../claude/activity.json');
  const startedAt = Date.now();
  const latest = new Map();
  let translator, sending = false, lastPayload = '', jobs = {}, travelling = false, direction = 1, phase = 'home';
  // A dismissed pet may still have work in progress. Keep monitoring its
  // client so rejoining shows the latest task, without disturbing the cast.
  const visibleJobs = () => Object.fromEntries(Object.entries(jobs).filter(([id])=>onStage(id)));

  function usage() {
    const current = host();
    const kind = current?.kind;
    const mode = current?.mode || latest.get(kind)?.mode;
    const client = kind === 'openai' ? (mode === 'codex' ? 'Codex' : 'ChatGPT') : names[kind];
    let values = {};
    if (kind === 'claude') {
      values = sample.claude(prefs.plan);
      if (values.at < startedAt - 15000) values = {free:prefs.plan === 'free'};
    } else if (kind === 'openai' && mode === 'codex') values = sample.openai(mode);
    return { client, ...values, prefs, jobs:visibleJobs(), stations: [...latest.keys()].map(key => names[key]) };
  }

  function activityFor(kind, state, now) {
    if (state.job) return state.job;
    if (kind === 'claude') {
      const e = readSmall(activityFile);
      const age = now - e?.at;
      if (age >= 0 && e.at >= startedAt - 15000 && age < 90000) {
        if (e.kind === 'tool') {
          const action = activity.category(e.tool);
          if (age < 8000 || action === 'ask') return action;
        }
        if (e.kind === 'prompt' || e.kind === 'tool') return 'think';
        if (age < 2300 && ['done','stopped'].includes(e.kind)) return e.kind;
      }
    }
    if (kind === 'openai' && state.mode !== 'chatgpt' &&
        (state.mode === 'codex' && state.busy || state.missing)) {
      const recent = sample.openai('codex').action;
      if (state.missing && recent && recent.at >= (state.seen || 0)) {
        if (!recent.job) return '';
        if (now-recent.at < 30000) return now-recent.at < 8000 ? recent.job : 'busy';
      }
      if (state.busy && recent?.job && now-recent.at < 8000) return recent.job;
    }
    return state.busy ? 'busy' : '';
  }

  function report(states, transit = false, facing = 1, location = 'home') {
    travelling = transit;
    direction = facing;
    phase = location;
    const now = Date.now();
    const next = {};
    for (const key of latest.keys()) if (!states.has(key)) latest.delete(key);
    for (const [kind, state] of states) {
      latest.set(kind, state);
      const id = activity.pets[kind];
      const action = activityFor(kind, state, now);
      if (action) next[id] = action;
    }
    jobs = next;
    power();
  }

  function power() {
    const current = host();
    const payload = { eco:prefs.eco, active:!!current?.foreground && phase==='home' && !travelling,
      kind:current?.kind, travelling, direction, phase, jobs:visibleJobs() };
    const signature = JSON.stringify(payload);
    if (signature === lastPayload) return;
    lastPayload = signature;
    send('pal-power',payload);
  }

  function signal(action) {
    if (['wave','coffee','cheer','shuffleShow'].includes(action) ||
        Object.hasOwn(troupe.titles,action) || Object.hasOwn(troupe.duetTitles,action) ||
        Object.hasOwn(troupe.groupTitles,action)) send('pal-cue',action);
  }
  ipcMain.handle('pal-status', event => {
    if (!fromSettings(event)) throw Error('Unknown window');
    return usage();
  });
  ipcMain.handle('pal-options', (event, patch) => {
    if (!fromSettings(event)) throw Error('Unknown window');
    const next = { ...prefs };
    if (typeof patch?.roam === 'boolean') next.roam = patch.roam;
    if (typeof patch?.interact === 'boolean') next.interact=patch.interact;
    if (typeof patch?.trails === 'boolean') next.trails=patch.trails;
    if (typeof patch?.gravity === 'boolean') next.gravity=patch.gravity;
    if (typeof patch?.eco === 'boolean') next.eco = patch.eco;
    if (host()?.kind === 'claude' && ['free', 'auto'].includes(patch?.plan)) next.plan = patch.plan;
    fs.writeFileSync(file + '.tmp', JSON.stringify(next));
    fs.renameSync(file + '.tmp', file);
    Object.assign(prefs, next);
    power();
    return usage();
  });
  ipcMain.on('pal-signal', (event, action) => {
    if (fromSettings(event)) signal(action);
  });
  ipcMain.handle('pal-selection', event => {
    if (!fromSettings(event) || host()?.kind === 'antigravity') return '';
    return selectedText(host()?.handle);
  });
  ipcMain.handle('pal-translate', async (event, text) => {
    if (!fromSettings(event) || host()?.kind === 'antigravity' || typeof text !== 'string' || !text.trim() ||
        text.length > 4000 || sending) throw Error('Invalid request');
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
  app.on('before-quit', () => translator?.stop());
  return { signal, report, prefs, power, usage, working:()=>Object.keys(visibleJobs()).length>0, closePanel() {
    translator?.stop();
    translator=undefined;
  }};
}
module.exports = { features };
