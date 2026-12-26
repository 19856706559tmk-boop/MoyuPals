// MoyuPals. Read bounded, recent usage records. Never retain message contents.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const activity = require('../shared/activity.js');

function percentage(n) {
  return typeof n === 'number' && n >= 0 && n <= 100 ? n : null;
}

function quota(used, reset, now) {
  if (percentage(used) == null || (Number.isFinite(reset) && reset <= now)) return null;
  return { left: Math.round((100 - used) * 10) / 10, reset: Number.isFinite(reset) ? reset : null };
}

function context(used, max) {
  if (!Number.isSafeInteger(used) || used < 0 || !Number.isSafeInteger(max) || max <= 0) return null;
  return { used, max, percent: Math.round(used * 1000 / max) / 10 };
}

function codexSnapshot(record, now = Date.now()) {
  const data = record?.payload;
  const at = Date.parse(record?.timestamp);
  if (data?.type !== 'token_count' || !Number.isFinite(at) || now - at > 86400000 || at > now + 60000) return null;
  const limits = data.rate_limits;
  const result = { at };
  if (limits && (!limits.limit_id || limits.limit_id === 'codex')) {
    for (const w of [limits.primary, limits.secondary]) {
      const key = w?.window_minutes === 300 ? 'five' : w?.window_minutes === 10080 ? 'week' : '';
      if (key) result[key] = quota(w.used_percent, w.resets_at == null ? NaN : w.resets_at * 1000, now);
    }
  }
  // Per-request tokens already include cache hits. Cumulative usage is a different metric.
  const info = data.info;
  result.context = context(info?.last_token_usage?.total_tokens, info?.model_context_window);
  return result;
}

function parseClaude(data, mode = 'auto', now = Date.now()) {
  const result = { free: mode === 'free' || data?.plan === 'free' };
  if (!Number.isSafeInteger(data?.at) || data.at > now + 60000 || now - data.at > 5 * 3600000) return result;
  result.at = data.at;
  for (const limit of Array.isArray(data.rateLimits) ? data.rateLimits : []) {
    const item = quota(limit?.percentUsed, Date.parse(limit?.resetsAt), now);
    if (limit?.kind === 'five_hour') result.five = item;
    if (limit?.kind === 'seven_day' && !result.free) result.week = item;
  }
  result.context = context(data.context?.used, data.context?.max);
  return result;
}

function readSmall(file) {
  try {
    if (fs.statSync(file).size < 32768) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {}
  return null;
}

function recentFiles(root, now) {
  const candidates = [];
  // Long-running conversations keep the directory of their first turn.
  for (let days = 0; days < 8; days++) {
    const dt = new Date(now);
    dt.setDate(dt.getDate() - days);
    const dir = path.join(root, String(dt.getFullYear()), String(dt.getMonth() + 1).padStart(2, '0'), String(dt.getDate()).padStart(2, '0'));
    let names;
    try { names = fs.readdirSync(dir); } catch { continue; }
    for (const name of names) {
      if (!/^rollout-[0-9a-fT_-]+\.jsonl$/i.test(name)) continue;
      try {
        const file = path.join(dir, name);
        const st = fs.lstatSync(file);
        if (st.isFile() && now - st.mtimeMs < 86400000) candidates.push({ file, time: st.mtimeMs, size: st.size });
      } catch {}
    }
  }
  return candidates.sort((a,b) => b.time - a.time).slice(0, 4);
}

function readLatest({ file, size }) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const bytes = Buffer.alloc(Math.min(512 * 1024, size));
    const length = fs.readSync(fd, bytes, 0, bytes.length, size - bytes.length);
    const lines = bytes.toString('utf8', 0, length).split('\n');
    let usage, action;
    for (let i = lines.length - 1; i >= 0 && (!usage || !action); i--) {
      const line = lines[i];
      if (!line.includes('"event_msg"')) continue;
      try {
        if (!usage && line.length <= 16384 && line.includes('"token_count"')) {
          const event = JSON.parse(line);
          if (event.type === 'event_msg' && event.payload?.type === 'token_count') usage = event;
        }
        if (!action) action = activityFromLine(line);
      } catch { /* An in-progress final line is retried on the next sample. */ }
    }
    return { usage, action };
  } catch { return null; }
  finally { if (fd !== undefined) fs.closeSync(fd); }
  return null;
}

function activityFromLine(line) {
  const head = line.slice(0, 1024);
  const at = Date.parse(head.match(/"timestamp"\s*:\s*"([^"]+)"/)?.[1]);
  if (!Number.isFinite(at)) return null;
  if (/"type":"(?:task_complete|turn_aborted)"/.test(head)) return { at, job:'' };
  if (/"type":"task_started"/.test(head)) return { at, job:'think' };
  if (!head.includes('"item_completed"')) return null;
  const type = head.match(/"item":\{"type":"([A-Za-z]+)"/)?.[1];
  if (!type || !/^(CommandExecution|FileChange|ImageView|WebSearch|CollabAgentToolCall|McpToolCall|Plan)$/.test(type)) return null;
  if (type === 'CommandExecution') {
    const parsed = line.match(/"parsed_cmd":\[\{"type":"([^"]+)"/)?.[1];
    if (parsed === 'read') return {at,job:'read'};
    if (parsed === 'search' || parsed === 'list_files') return {at,job:'search'};
  }
  return {at, job:activity.category(type)};
}

function makeMonitor(claude) {
  const cache = new Map();
  const root = path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'sessions');
  const local = path.resolve(__dirname, '..', 'claude');
  let lastRead = 0, lastSnapshot = {};
  return function sample(mode) {
    if (claude) return parseClaude(readSmall(path.join(local, 'quota.json')), mode);
    if (mode === 'chatgpt') return {};
    const now = Date.now();
    if (now - lastRead < 1600) return lastSnapshot;
    lastRead = now;
    const files = recentFiles(root, now);
    for (const name of cache.keys()) {
      if (!files.some(f => f.file === name)) cache.delete(name);
    }
    let newest = {}, action = null;
    for (const f of files) {
      let hit = cache.get(f.file);
      if (hit?.time !== f.time || hit.size !== f.size) {
        hit = { ...f, event: readLatest(f) };
        cache.set(f.file, hit);
      }
      const row = codexSnapshot(hit.event?.usage, now);
      const candidate = hit.event?.action;
      if (candidate && candidate.at > (action?.at || 0) && candidate.at <= now + 1000) action = candidate;
      if (row && row.at > (newest.at || 0)) newest = row;
    }
    lastSnapshot = { ...newest, action };
    return lastSnapshot;
  };
}

module.exports = { codexSnapshot, parseClaude, makeMonitor, readSmall, activityFromLine };
