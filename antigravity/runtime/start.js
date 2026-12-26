// The desktop process owns all three pets. Only the context readout lives here.
Star.start = function (opts) {
  const host = Star.host();
  const usage = Star.usage.monitor();
  const dashboard = Star.dashboard(opts);
  let timer, heartbeat, current, lastContext, lastRead = 0, previous, disposed = false;
  const listeners = new AbortController();

  function sample() {
    clearTimeout(timer);
    timer = 0;
    if (disposed) return;
    const info = host.inspect();
    const now = Date.now();
    const changed = info.card !== current?.card || info.cascadeId !== current?.cascadeId || info.job !== current?.job;
    current = info;
    let relative = null;
    if (info.card) {
      const shell = info.card.closest('.surface-composer') || info.card;
      const r = shell.getBoundingClientRect();
      if (innerWidth && innerHeight && r.width) {
        relative = [r.x / innerWidth, r.y / innerHeight, r.width / innerWidth, r.height / innerHeight];
      }
      dashboard.setCard(info);
      if (changed || now-lastRead > (info.job ? 2400 : 11000)) {
        lastRead = now;
        try { lastContext = usage.read(info); } catch { lastContext = null; }
        dashboard.render(lastContext);
      }
    } else {
      dashboard.detach();
      lastContext = null;
    }
    const event = { relative, job:info.job, front:document.hasFocus(), left:screenX, top:screenY, width:outerWidth, height:outerHeight };
    const signature = JSON.stringify(event);
    if (signature !== previous || now-heartbeat >= 4000) {
      try {
        window.__moyuPalsMessage(JSON.stringify({ ...event, key:opts.key }));
        previous = signature;
        heartbeat = now;
      } catch {}
    }
  }
  function schedule() {
    if (!timer && !disposed) timer = setTimeout(sample, 180);
  }
  const observer = new MutationObserver(schedule);
  observer.observe(document.body,{childList:true,subtree:true});
  const poll = setInterval(sample, 2000);
  for (const name of ['resize','focus','blur','visibilitychange']) {
    window.addEventListener(name,schedule,{signal:listeners.signal});
  }
  function destroy() {
    disposed = true;
    listeners.abort();
    clearTimeout(timer);
    clearInterval(poll);
    observer.disconnect();
    usage.dispose();
    dashboard.destroy();
    delete window.__moyuPals;
  }
  window.__moyuPals = {
    hash:opts.codeHash, destroy,
    status:()=>({job:current?.job, activeChat:!!current?.cascadeId, context:lastContext?.source, showsContext:dashboard.visible()}),
  };
  try { sample(); return true; } catch (err) { destroy(); throw err; }
};
