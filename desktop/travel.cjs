// A single tour has exactly one destination even if several clients are working.
const names = { antigravity: 'Antigravity', openai: 'ChatGPT / Codex', claude: 'Claude' };
function stopId(host) {
  if (host.kind === 'openai' && ['codex','chatgpt'].includes(host.mode)) return host.mode;
  return host.kind;
}
function stopLabel(host) {
  const id = stopId(host);
  return id === 'codex' ? 'Codex' : id === 'chatgpt' ? 'ChatGPT' : names[id];
}
function createTour(random = Math.random) {
  let current = null, until = 0, requested = null;
  const visited = new Set();
  function choose(available, now, paused = false, auto = true) {
    const kinds = available.map(stopId);
    if (!kinds.length) {
      current = requested = null;
      visited.clear();
      return null;
    }
    const here = available.find(item => stopId(item) === current);
    if (here && (paused || (!requested && (now < until || !auto || kinds.length === 1)))) return here;
    const manual = available.find(item => stopId(item) === requested);
    requested = null;
    let next = manual;
    if (!next && !here) next = available.find(item => item.foreground) || available[0];
    if (!next) {
      let pool = available.filter(item => !visited.has(stopId(item)));
      if (!pool.length) {
        visited.clear();
        pool = available.filter(item => stopId(item) !== current);
      }
      next = pool[Math.floor(random() * pool.length)] || here;
    }
    current = stopId(next);
    visited.add(current);
    until = now + 18000 + Math.round(random() * 16000);
    return next;
  }
  return { choose, visit(id) { if (Object.hasOwn(names, id) || ['codex','chatgpt'].includes(id)) requested = id; } };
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

function tripFrame(from, to, fraction) {
  const t = Math.max(0, Math.min(1, fraction));
  const eased = t*t*(3-2*t);
  const mix = (a,b) => Math.round(a+(b-a)*eased);
  const distance = Math.hypot(from.x-to.x, from.y-to.y);
  const lift = Math.min(60, Math.max(16,distance*.07)) * 4*t*(1-t);
  // Keep the stage width stable while crossing displays to avoid rapid reflows.
  const width = t === 1 ? to.width : from.width;
  const height = t === 1 ? to.height : from.height;
  return {
    x: Math.round(mix(from.x+from.width/2,to.x+to.width/2) - width/2),
    y: Math.round(mix(from.y+from.height,to.y+to.height) - height - lift),
    width, height,
  };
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
module.exports = { names, stopId, stopLabel, createTour, antigravityAnchor, tripFrame, firstWindowPerClient };
