// One sample stream per client window. The current stop never determines which
// other clients are allowed to report activity.
const path = require('node:path');
const fs = require('node:fs');
const { localDir } = require('../shared/profile.cjs');
const { readSmall } = require('./usage.cjs');
const { trackComposer } = require('./composer.cjs');
const { firstWindowPerClient, antigravityAnchor, rememberedComposer } = require('./travel.cjs');
const { clientWindows, clientFrame, isClientVisible, isClientWindowOpen, isForeground, hasAdapter } = require('./windows.cjs');

function selectReport(reports, frame, screen, foreground, now) {
  if (!Array.isArray(reports)) return null;
  const candidates = reports.filter(r => r && now-r.at < 13000 && r.at <= now+1000);
  const box = screen.screenToDipRect(null,frame);
  const score = r => Math.abs(box.x-r.left) + Math.abs(box.y-r.top) +
    Math.abs(box.width-r.width) + Math.abs(box.height-r.height) + (r.front === foreground ? 0 : 200);
  return candidates.sort((a,b)=>score(a)-score(b))[0] || null;
}

function stations(enabled, screen, changed) {
  const probes = new Map();
  const tokenFile=path.resolve(__dirname,'../antigravity/data/adapter-id');
  // During an upgrade an existing v1.3 sidecar may live until Antigravity reloads.
  const file = path.join(localDir,'antigravity.json');
  let windows = [], nextScan = 0, nextRead = 0, reports = [];
  let adapter, pending, active=false, closed=false, token='', checkToken=0;
  function updateAdapter(now,present) {
    if (closed) return;
    if (present && now>=checkToken) {
      checkToken=now+5000;
      try { token=fs.readFileSync(tokenFile,'utf8').trim(); } catch { token=''; }
    }
    active=present && !!token && hasAdapter(token);
    if (!active && adapter) {
      const old=adapter;
      adapter=null;
      reports=[];
      pending=old.stop().catch(()=>{}).finally(()=>{pending=null;});
    }
    if (pending) return;
    if (active && !adapter) {
      pending=import('../antigravity/sidecars/daemon/main.mjs').then(({startAdapter})=>{
        if (!active || closed) return;
        adapter=startAdapter(data=>{
          if (closed || !active) return;
          reports=data;
          changed();
        });
      }).catch(err=>console.error('Antigravity:',err.message)).finally(()=>{ pending=null; });
    }
  }
  function read(now) {
    if (now >= nextScan) {
      const previous = new Map(windows.map(w => [w.handle,w]));
      windows = clientWindows(enabled);
      for (const host of windows) {
        const old = previous.get(host.handle);
        const sameWindow = old?.pid === host.pid;
        if (sameWindow) host.lastSample = old.lastSample;
        host.firstSeen = sameWindow ? old.firstSeen : now;
      }
      nextScan = now+1500;
      for (const [key,probe] of probes) {
        if (!windows.some(w => w.handle === key)) { probe.close(); probes.delete(key); }
      }
    }
    if (now >= nextRead && enabled.has('antigravity')) {
      const present=windows.some(w=>w.kind==='antigravity');
      updateAdapter(now,present);
      if (present && !active) reports = readSmall(file)?.windows;
      nextRead = now+700;
    }
    const status = new Map();
    const visible = [];
    let count = 0;
    for (const host of windows) {
      if (!isClientWindowOpen(host)) continue;
      count++;
      host.foreground = isForeground(host);
      host.visible = isClientVisible(host);
      const frame = clientFrame(host);
      if (!frame?.width || !frame.height) host.visible = false;
      const agy = host.kind === 'antigravity';
      const report = agy && selectReport(reports,frame || {x:0,y:0,width:1,height:1},screen,host.foreground,now);
      let anchor = frame && report && antigravityAnchor(frame,report);
      if (anchor && probes.has(host.handle)) {
        probes.get(host.handle).close();
        probes.delete(host.handle);
        host.lastSample = null;
      }
      let sample;
      let blocked;
      if (!anchor && host.visible) {
        let probe = probes.get(host.handle);
        if (!probe) { probe = trackComposer(changed); probes.set(host.handle,probe); }
        sample = probe.read(host.handle, frame);
        if (sample) {
          anchor = sample.anchor;
          blocked = sample.blocked;
          host.lastSample = { mode:sample.mode,busy:sample.busy,at:sample.seenAt,anchor,blocked,frame:sample.frame };
        } else {
          const cached=rememberedComposer(host.lastSample,frame,host.foreground,now);
          if (cached) ({anchor,blocked}=cached);
        }
        if (probe.imageBounds(host.handle)) host.visible = false;
      }
      const last = host.lastSample;
      const state = { job:report?.job || '', mode:sample?.mode || last?.mode || 'unknown',
        missing:!sample, seen:last?.at,
        busy:sample?.busy ?? (last && now-last.at < 30000 && last.busy) ?? false };
      const existing = status.get(host.kind);
      if (!existing || state.job || state.busy || (!existing.job && !existing.busy && host.foreground)) {
        status.set(host.kind,state);
      }
      if (!host.visible) continue;
      if (!anchor && (host.kind === 'claude' || agy || now-host.firstSeen >= 1800)) {
        const width = Math.min(820, Math.floor(frame.width*.60));
        anchor = { x:frame.x + frame.width - width - 36, y:frame.y + frame.height - 55, width,height:24 };
      }
      if (anchor) visible.push({...host, frame,anchor,blocked,mode:state.mode});
    }
    return { count, status, visible:firstWindowPerClient(visible) };
  }
  function close() {
    closed=true;
    for (const probe of probes.values()) probe.close();
    probes.clear();
    return adapter ? adapter.stop().catch(()=>{}) : pending;
  }
  return { read, close };
}
module.exports = { stations, selectReport };
