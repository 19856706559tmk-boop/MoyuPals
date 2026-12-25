// 摸鱼搭子 · renderer lifecycle. All persistent settings live in the sidecar.
Star.start = function (opts) {
  let current, timer, disposed = false, previous, lastSample = 0, warning = false;
  const listeners = new AbortController();
  let pendingCue = null, lastCue = null;
  function playPending() {
    if (!pendingCue || !current || document.hidden || (opts.prefs.eco && !document.hasFocus())) return;
    const event = pendingCue;
    pendingCue = null;
    if (opts.prefs.linked && Date.now() - event.at < 30000) {
      lastCue = event;
      window.__moyuPalsRuntime?.cue(event.action);
    }
  }
  function send(message) {
    try {
      window.__moyuPalsMessage(JSON.stringify({ ...message, key: opts.key }));
      return true;
    } catch { return false; }
  }
  const usage = Star.usage.monitor(() => sample());
  const thoughts = Star.thoughts(send);
  function reschedule() {
    clearTimeout(timer);
    if (!current || disposed || document.hidden || (opts.prefs.eco && !document.hasFocus() && !dashboard.isOpen())) return;
    const delay = dashboard.isOpen() ? 1500 : current.running ? 4000 : 20000;
    timer = setTimeout(sample, delay);
  }

  function sample() {
    if (!current || disposed || document.hidden || !current.card.isConnected) return;
    lastSample = Date.now();
    try {
      previous = usage.read(current, dashboard.isOpen());
      dashboard.render(previous);
      const high = previous.context?.ratio >= .8 || [previous.active?.five, previous.active?.week].some(b => b && b.fraction <= .2);
      if (high && !warning) current.notify('vial-high', { fraction: previous.context?.ratio || 0 });
      warning = high;
    } catch {
      dashboard.report('暂时无法读取用量，请稍后重试');
    } finally { reschedule(); }
  }
  function configure(next, persist) {
    opts.prefs = next;
    if (!next.linked) pendingCue = null;
    dashboard.updateConfig(next);
    window.__moyuPalsRuntime?.syncPower();
    syncTranslation();
    if (persist && !send({ action: 'settings', value: next })) dashboard.report('未连接到摸鱼搭子服务');
    sample();
  }
  function syncTranslation() {
    const chat = current?.card.closest('[data-testid="conversation-view"]') ||
      (current?.cascadeId && document.querySelector('[data-testid="conversation-view"]'));
    thoughts.sync(chat || null, opts.prefs.translate && !!chat);
  }

  const dashboard = Star.dashboard(opts, {
    open() { current?.notify('vial-opened', {}); sample(); },
    refresh() { void usage.refresh(); sample(); },
    pets() { window.__moyuPalsRuntime?.openSettings(); },
    wave() { opts.signal('wave'); },
    configure: value => configure(value, true),
    reschedule,
  });
  opts.onSaveConfig = value => {
    if (!send({ action: 'pets', value })) dashboard.report('伙伴设置尚未保存');
  };
  opts.showDashboard = dashboard.show;
  opts.signal = cue => {
    window.__moyuPalsRuntime?.cue(cue);
    if (opts.prefs.linked) send({ action: 'signal', cue });
  };
  opts.detached = () => {
    if (!current) return;
    clearTimeout(timer);
    current = null;
    dashboard.detach();
    syncTranslation();
  };
  opts.onSync = info => {
    const switched = current?.card !== info.card || current?.cascadeId !== info.cascadeId || current?.camp !== info.camp;
    const needsUpdate = switched || current?.running !== info.running;
    if (!switched && current?.running && !info.running && !info.hasError && opts.prefs.linked) {
      send({ action: 'signal', cue: 'cheer' });
    }
    if (switched) {
      warning = false;
      thoughts.sync(null, false);
    }
    current = info;
    dashboard.setCard(info);
    if (switched) syncTranslation();
    if (needsUpdate || Date.now() - lastSample > 15000) sample();
    playPending();
  };

  function destroy() {
    disposed = true;
    clearTimeout(timer);
    listeners.abort();
    thoughts.destroy();
    usage.dispose();
    dashboard.destroy();
    window.__moyuPalsRuntime?.destroy();
    delete window.__moyuPals;
  }

  window.__moyuPals = {
    hash: opts.codeHash,
    receive(msg) {
      if (msg.id !== undefined) thoughts.receive(msg);
      else if (msg.error) dashboard.report(msg.error);
    },
    update(key, value) {
      if (key === 'pets') window.__moyuPalsRuntime?.applyExternalConfig(value);
      if (key === 'settings') configure(value, false);
      if (key === 'signal' && opts.prefs.linked) { pendingCue = value; playPending(); }
    },
    status() {
      return {
        ...window.__moyuPalsRuntime?.getStatus(), settings: opts.prefs, lastCue, pendingCue,
        meters: previous?.pools?.map(p => ({ name: p.name, five: !!p.five, week: !!p.week })),
        context: previous?.context?.source, activeChat: !!current?.cascadeId,
        service: previous?.canFetch, error: previous?.error, panel: dashboard.isOpen(),
      };
    },
    destroy,
  };
  try {
    const result = window.__agPixelCompanionBoot(opts);
    if (result?.status !== 'mounted') { destroy(); return false; }
    window.addEventListener('focus', sample, { signal: listeners.signal });
    window.addEventListener('focus', playPending, { signal: listeners.signal });
    window.addEventListener('blur', reschedule, { signal: listeners.signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearTimeout(timer);
      else sample();
    }, { signal: listeners.signal });
    return true;
  } catch (err) {
    destroy();
    throw err;
  }
};
