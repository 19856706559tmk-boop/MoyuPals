// MoyuPals · Pixel Companion derivative, modified 2026-12-25. GPL-3.0-only.
// SPDX-License-Identifier: GPL-3.0-only
const { spawn } = require('node:child_process');
const path = require('node:path');
const { createInterface } = require('node:readline');
const { isDeepStrictEqual: sameRect } = require('node:util');

const refreshInterval = 40;
const idleInterval = 160;

function toRect(value) {
  return Array.isArray(value) && value.length === 4 && value.every(Number.isFinite)
    ? { x: value[0], y: value[1], width: value[2], height: value[3] }
    : null;
}

// Each window keeps an independent channel on a single UI Automation helper.
// Detach channels independently and discard responses from previous workers.
let helper, nextChannel = 0, retryAt = 0, failures = 0;
let icons=[], lastQuery=-Infinity, sampled=-Infinity, retire;
function desktopIcons() {
  const now=Date.now();
  if(!helper && now>=retryAt && now-lastQuery>9000)start();
  if(helper && now-lastQuery>9000) {
    lastQuery=now;
    helper.stdin.write('icons\n');
    // An Antigravity-only session may have no active composer channels.
    // Release the helper after a one-off geometry query in that case.
    clearTimeout(retire);
    if(!subscribers.size)retire=setTimeout(()=>{
      if(subscribers.size)return;
      const child=helper;
      helper=undefined;
      child?.kill();
    },3500).unref();
  }
  return now-sampled<16000 ? icons : [];
}
const subscribers = new Map();
function start() {
  const child = spawn(path.join(__dirname, 'native', 'ComposerBounds.exe'), ['--shared'], {
    windowsHide:true, stdio:['pipe','pipe','ignore'],
  });
  helper=child;
  const lines=createInterface({input:child.stdout});
  const ended=()=>{
    if (helper!==child) return;
    helper=undefined;
    lines.close();
    child.kill();
    retryAt=Date.now()+Math.min(30000,1000*2**failures++);
    for(const notify of subscribers.values()) notify(null);
  };
  child.on('error',ended);
  child.on('exit',ended);
  child.stdin.on('error',ended);
  lines.on('line',line=>{
    if (helper!==child) return;
    const sep=line.indexOf(' ');
    if (sep<1) return;
    if (line.startsWith('icons ')) {
      try { icons=JSON.parse(line.slice(sep+1)).map(toRect).filter(Boolean); sampled=Date.now(); }
      catch { icons=[]; }
      return;
    }
    const notify=subscribers.get(Number(line.slice(0,sep)));
    if (notify) notify(line.slice(sep+1));
  });
}

function trackComposer(onChange) {
  const channel=++nextChannel;
  let requested = null;
  let requestedFrame = null;
  let requestGeneration = 0;
  let pending = null;
  let latest = null;
  let previewWindow = null;
  let preview = null;
  let inputWindow = null;
  let inputVisible = false;
  let nextSample = 0;

  subscribers.set(channel,line=>{
      if (line===null) {pending=latest=null;return;}
      if (!pending) return;
      const { generation, frame } = pending;
      pending = null;
      if (generation !== requestGeneration) return;
      const [rawAnchor, rawBlocked, imagePreview, hasComposer, mode, busy] = JSON.parse(line) ?? [];
      const anchor = toRect(rawAnchor), blocked = toRect(rawBlocked);
      const now = Date.now();
      failures = 0;
      const previousPreview = previewWindow === requested ? preview : null;
      if (imagePreview === false || Array.isArray(imagePreview)) {
        previewWindow = requested;
        preview = imagePreview === false ? null : { image: toRect(imagePreview) };
      }
      const currentPreview = previewWindow === requested ? preview : null;
      const previewChanged = Boolean(previousPreview) !== Boolean(currentPreview)
        || !sameRect(previousPreview?.image, currentPreview?.image);
      const confirmedAbsent = hasComposer === false && imagePreview === false;
      const wasVisible = inputVisible;
      if (hasComposer === true) inputVisible = true;
      else if (confirmedAbsent) inputVisible = false;
      const visibilityChanged = wasVisible !== inputVisible;
      if (!anchor && !currentPreview) {
        nextSample = now + (inputVisible ? refreshInterval : idleInterval);
        // Retain usable geometry only when the probe could not verify the page.
        if (!confirmedAbsent && latest && now - latest.seenAt < idleInterval) {
          if (previewChanged) onChange();
          return;
        }
      }
      const changed = (anchor && (mode !== latest?.mode || busy !== latest?.busy)) ||
        !sameRect(anchor, latest?.anchor ?? null) || !sameRect(blocked, latest?.blocked ?? null)
        || (anchor && !sameRect(frame, latest?.frame));
      latest = anchor && { anchor, blocked, frame, mode, busy, seenAt: now };
      if (changed || previewChanged || visibilityChanged) onChange();
  });

  return {
    imageBounds(handle) {
      return handle === previewWindow ? preview?.image ?? null : null;
    },
    hasVisibleInput(handle) {
      return handle === inputWindow && inputVisible;
    },
    read(handle, frame = null) {
      const now = Date.now();
      if (requested !== handle) {
        requested = handle;
        requestGeneration += 1;
        latest = null;
        nextSample = 0;
        if (handle && inputWindow !== handle) {
          inputWindow = handle;
          inputVisible = false;
          previewWindow = null;
          preview = null;
        }
      }
      if (!sameRect(requestedFrame, frame)) {
        requestedFrame = frame;
        nextSample = 0;
      }
      if (!handle) return null;
      if (pending && now - pending.started > 2400) {
        helper.kill();
        return null;
      }
      if (!helper && now >= retryAt) start();
      if (helper && !pending && now >= nextSample) {
        pending = { generation: requestGeneration, frame, started: now };
        nextSample = now + refreshInterval;
        helper.stdin.write(channel+' '+String(handle)+'\n');
      }
      return latest;
    },
    close() {
      if (!subscribers.has(channel)) return;
      requested = pending = latest = null;
      subscribers.delete(channel);
      if (!subscribers.size) {
        const child=helper;
        helper=undefined;
        child?.kill();
        retryAt=failures=0;
      } else if (helper) helper.stdin.write(channel+' 0\n');
    },
  };
}

module.exports = { trackComposer, desktopIcons };
