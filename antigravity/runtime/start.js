// 摸鱼搭子 · 2026-12-26. The only composer readout is the current context.
Star.start = function (opts) {
  let current, timer, previous, pendingCue, lastCue;
  let lastSample = 0, warning = false, disposed = false;
  const listeners = new AbortController();
  const usage = Star.usage.monitor();
  const dashboard = Star.dashboard(opts);

  function send(message) {
    try {
      window.__moyuPalsMessage(JSON.stringify({ ...message, key: opts.key }));
    } catch { console.warn('摸鱼搭子服务暂时无法连接'); }
  }
  function playPending() {
    if (!pendingCue || !current || document.hidden || (opts.prefs.eco && !document.hasFocus())) return;
    const event = pendingCue;
    pendingCue = null;
    if (opts.prefs.linked && Date.now() - event.at < 30000) {
      lastCue = event;
      window.__moyuPalsRuntime?.cue(event.action);
    }
  }
  function sample() {
    clearTimeout(timer);
    if (!current || disposed || document.hidden || !current.card.isConnected) return;
    lastSample = Date.now();
    try { previous = usage.read(current); } catch { previous = null; }
    dashboard.render(previous);
    const high = previous?.ratio >= .8;
    if (high && !warning) current.notify('vial-high', { fraction: previous.ratio });
    warning = high;
    if (current.cascadeId && (!opts.prefs.eco || document.hasFocus())) {
      timer = setTimeout(sample, current.running ? 3000 : 12000);
    }
  }
  function configure(next) {
    opts.prefs = next;
    if (!next.linked) pendingCue = null;
    window.__moyuPalsRuntime?.syncPower();
    sample();
  }
  opts.toggle = key => {
    configure({ ...opts.prefs, [key]: !opts.prefs[key] });
    send({ action: 'settings', value: opts.prefs });
  };
  opts.onSaveConfig = value => send({ action: 'pets', value });
  opts.signal = cue => {
    window.__moyuPalsRuntime?.cue(cue);
    if (opts.prefs.linked) send({ action: 'signal', cue });
  };
  opts.detached = () => {
    clearTimeout(timer);
    current = null;
    dashboard.detach();
  };
  opts.onSync = info => {
    const switched = current?.card !== info.card || current?.cascadeId !== info.cascadeId || current?.camp !== info.camp;
    const needsUpdate = switched || current?.running !== info.running;
    if (!switched && current?.running && !info.running && !info.hasError && opts.prefs.linked) {
      send({ action: 'signal', cue: 'cheer' });
    }
    if (switched) warning = false;
    current = info;
    dashboard.setCard(info);
    if (needsUpdate || Date.now() - lastSample > 12000) sample();
    playPending();
  };
  function destroy() {
    disposed = true;
    clearTimeout(timer);
    listeners.abort();
    usage.dispose();
    dashboard.destroy();
    window.__moyuPalsRuntime?.destroy();
    delete window.__moyuPals;
  }
  window.__moyuPals = {
    hash: opts.codeHash,
    receive(msg) { if (msg.error) console.warn(msg.error); },
    update(key, value) {
      if (key === 'pets') window.__moyuPalsRuntime?.applyExternalConfig(value);
      if (key === 'settings') configure(value);
      if (key === 'signal' && opts.prefs.linked) { pendingCue = value; playPending(); }
    },
    status() {
      return {
        ...window.__moyuPalsRuntime?.getStatus(), settings: opts.prefs, lastCue, pendingCue,
        context: previous?.source, activeChat: !!current?.cascadeId, showsContext: dashboard.visible(),
      };
    },
    destroy,
  };
  try {
    const result = window.__agPixelCompanionBoot(opts);
    if (result?.status !== 'mounted') { destroy(); return false; }
    const listen = { signal: listeners.signal };
    window.addEventListener('focus', sample, listen);
    window.addEventListener('focus', playPending, listen);
    window.addEventListener('blur', () => { if (opts.prefs.eco) clearTimeout(timer); }, listen);
    window.addEventListener('keydown', event => {
      if (event.altKey && event.shiftKey && !event.ctrlKey && event.code === 'KeyJ') {
        event.preventDefault();
        window.__moyuPalsRuntime?.openSettings();
      }
    }, listen);
    document.addEventListener('visibilitychange', sample, listen);
    return true;
  } catch (err) { destroy(); throw err; }
};
