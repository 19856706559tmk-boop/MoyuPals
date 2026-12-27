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

// Read backwards into a single reusable buffer. Decode just event headers
// and bounded usage records, not whole logs or embedded screenshots.
const tailLimit = 512 * 1024;
const pageSize = 16 * 1024;
const eventTag = Buffer.from('"event_msg"');
const usageTag = Buffer.from('"token_count"');
const commandTag = Buffer.from('"parsed_cmd":[{"type":"');
function readLatest({file,size},bytes = Buffer.alloc(tailLimit)) {
  let fd, used=0, usage, action;
  try {
    fd=fs.openSync(file,'r');
    const floor=Math.max(0,size-tailLimit);
    let cursor=size, end=tailLimit;
    while (cursor>floor && (!usage || !action)) {
      const length=Math.min(cursor-floor,pageSize);
      cursor-=length;
      const start=tailLimit-used-length;
      used+=length;
      if (fs.readSync(fd,bytes,start,length,cursor)!==length) return null;
      // A partial line left at 'start' stays in place for the next page.
      let i=end;
      while (i>start && (!usage || !action)) {
        const cut=bytes.subarray(start,i).lastIndexOf(10);
        if (cut<0 && cursor>floor) break;
        const begin=start+cut+1;
        const line=bytes.subarray(begin,end);
        end=i=begin-1;
        if (!line.subarray(0,1024).includes(eventTag)) continue;
        if (!usage && line.length<=65536 && line.includes(usageTag)) {
          try {
            const event=JSON.parse(line.toString('utf8'));
            if (event.type==='event_msg' && event.payload?.type==='token_count') {
              const {rate_limits,info}=event.payload;
              usage={timestamp:event.timestamp,payload:{type:'token_count',
                rate_limits,info:{last_token_usage:info?.last_token_usage,model_context_window:info?.model_context_window}}};
            }
          } catch { /* The client can still be appending the final record. */ }
        }
        if (!action) {
          const head=line.toString('utf8',0,1024);
          let metadata=head;
          if (head.includes('"CommandExecution"')) {
            const pos=line.indexOf(commandTag);
            if (pos>=0) metadata+=line.toString('utf8',pos,pos+commandTag.length+40);
          }
          action=activityFromLine(metadata);
        }
      }
    }
    return {usage,action};
  } catch { return null; }
  finally {
    // Drop any text that happened to share a page with usage records.
    bytes.fill(0,tailLimit-used);
    if (fd!==undefined) fs.closeSync(fd);
  }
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
  let lastRead = 0, lastSnapshot = {}, scratch;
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
        hit = { ...f, event: readLatest(f, scratch ??= Buffer.alloc(tailLimit)) };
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

module.exports = { codexSnapshot, parseClaude, makeMonitor, readSmall, activityFromLine, readLatest };
