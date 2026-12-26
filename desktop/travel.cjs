// One home per team. Neither time, background activity nor opening another
// window is a request to change home. Ignore momentary Alt+Tab focus.
const names = { antigravity: 'Antigravity', openai: 'ChatGPT / Codex', claude: 'Claude' };
function stopId(host) {
  if (host.kind === 'openai' && ['codex','chatgpt'].includes(host.mode)) return host.mode;
  return host.kind;
}
function stopLabel(host) {
  const id = stopId(host);
  return id === 'codex' ? 'Codex' : id === 'chatgpt' ? 'ChatGPT' : names[id];
}
function createFollower(dwell = 1200) {
  let home = null, pending = null, since = 0;
  function choose(available, now, hold = false) {
    const front = available.find(w => w.foreground);
    const here = available.find(w => w.handle === home);
    if (home === null && available.length) {
      const first = front || available[0];
      home = first.handle;
      return first;
    }
    if (!front || front.handle === home) {
      pending = null;
    } else {
      if (pending !== front.handle) {
        pending = front.handle;
        since = now;
      }
      if (!hold && now - since >= dwell) {
        home = front.handle;
        pending = null;
        return front;
      }
    }
    // The previous window can be minimized or lose its composer temporarily.
    // Keep its location instead of picking another app in enumeration order.
    return here || null;
  }
  return { choose };
}

// Coordinates originate from CSS pixels. Map the normalized input rectangle
// into a physical client area before Electron's per-monitor DPI conversion.
function antigravityAnchor(frame, report) {
  if (!Array.isArray(report?.relative) || report.relative.length !== 4) return null;
  const [x,y,width,height] = report.relative;
  if (![x,y,width,height].every(Number.isFinite) || width <= 0 || height <= 0 ||
      y <= 0 || y > 1 || x < 0 || x + width > 1.02) return null;
  return {x:Math.round(frame.x + x*frame.width),y:Math.round(frame.y + y*frame.height),
    width:Math.round(width*frame.width),height:Math.round(height*frame.height)};
}

function rememberedComposer(last,frame,foreground,now) {
  if (!last?.frame || !last.anchor || (foreground && now-last.at>3000)) return null;
  // When another app covers Chromium, accessibility may expose only the
  // three title-bar buttons. Keep the same point relative to the host.
  const dx=frame.x-last.frame.x+(frame.width-last.frame.width)/2;
  const dy=frame.y-last.frame.y+frame.height-last.frame.height;
  const shift = r => r && ({...r,x:Math.round(r.x+dx),y:Math.round(r.y+dy)});
  const anchor=shift(last.anchor);
  if (anchor.y<frame.y || anchor.y>frame.y+frame.height || anchor.x+anchor.width<frame.x || anchor.x>frame.x+frame.width) return null;
  return {anchor,blocked:shift(last.blocked)};
}

function firstWindowPerClient(windows) {
  const selected = new Map();
  for (const host of windows) {
    const key = stopId(host);
    const old = selected.get(key);
    if (!old || (host.visible && (!old.visible || host.foreground))) selected.set(key,host);
  }
  return [...selected.values()];
}
module.exports = { names, stopId, stopLabel, createFollower, antigravityAnchor, rememberedComposer, firstWindowPerClient };
