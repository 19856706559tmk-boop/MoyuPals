// 摸鱼搭子 · local bilingual view for the expanded Antigravity thinking disclosure.
// The trigger / adjacent body convention comes from Obsidian Prism's thought-client.
Star.thoughts = function (send) {
  const trigger = '[data-testid="thinking-collapsible-trigger"]';
  const entries = new Map();
  const requests = new Map();
  const translated = new Map();
  let enabled = false, scheduled = 0, seq = 0, scope;

  function request(text) {
    if (translated.has(text)) return Promise.resolve(translated.get(text));
    return new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => {
        requests.delete(id);
        reject(Error('翻译超时'));
      }, 45000);
      requests.set(id, { resolve, reject, timer });
      if (!send({ action: 'translate', id, text })) {
        clearTimeout(timer);
        requests.delete(id);
        reject(Error('翻译器未连接'));
      }
    });
  }

  function receive(msg) {
    const job = requests.get(msg.id);
    if (!job) return;
    clearTimeout(job.timer);
    requests.delete(msg.id);
    if (msg.error) job.reject(Error(msg.error));
    else job.resolve(msg.translation);
  }

  function chunks(text) {
    const parts = [];
    // Break at a sentence or word boundary so late changes reuse the existing prefix.
    while (text.length > 1400) {
      const end = Math.max(text.lastIndexOf('\n', 1400), text.lastIndexOf('. ', 1400));
      const split = end > 400 ? end + 1 : Math.max(800, text.lastIndexOf(' ', 1400));
      parts.push(text.slice(0, split));
      text = text.slice(split);
    }
    if (text) parts.push(text);
    return parts;
  }

  function active(entry) {
    const { button, body } = entry;
    return enabled && !document.hidden && button.isConnected && body.isConnected &&
      button.getAttribute('aria-expanded') === 'true' && button.nextElementSibling === body &&
      entry.visible && body.getClientRects().length > 0 && body.offsetHeight > 0;
  }

  function readProse(body) {
    const copy = body.cloneNode(true);
    for (const el of copy.querySelectorAll('pre,script,style,svg,textarea,input,button,[contenteditable], [hidden], [aria-hidden="true"], .ag-prism-thought-overlay')) el.remove();
    for (const el of copy.querySelectorAll('br,p,li,h1,h2,h3,h4,div')) el.append('\n');
    for (const el of copy.querySelectorAll('code')) el.textContent = '\x60' + el.textContent + '\x60';
    return copy.textContent.trim().replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n');
  }

  function render(entry, text, action) {
    if (!entry.note.isConnected) entry.body.after(entry.note);
    entry.note.textContent = text;
    if (!action) return;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = '重试';
    retry.addEventListener('click', () => {
      entry.text = null;
      schedule(entry, 0);
    });
    entry.note.append(retry);
  }

  async function run(entry) {
    if (!active(entry)) return;
    const text = readProse(entry.body);
    if (text === entry.text && (entry.unchanged || entry.note.isConnected)) return;
    entry.unchanged = false;
    const revision = ++entry.revision;
    entry.text = text;
    if (!/[a-z]{3,}/i.test(text) || text.length > 50000) {
      entry.unchanged = true;
      entry.note.remove();
      return;
    }
    const current = () => revision === entry.revision && active(entry);
    const output = [];
    try {
      render(entry, '本机翻译中…');
      for (const part of chunks(text)) {
        const zh = await request(part);
        if (!current()) { if (revision === entry.revision) entry.text = null; return; }
        if (translated.size >= 80) translated.delete(translated.keys().next().value);
        translated.set(part, zh);
        output.push(zh);
        render(entry, output.join('\n'));
      }
      if (output.join('').trim() === text.trim()) {
        entry.unchanged = true;
        entry.note.remove();
      }
    } catch (error) {
      if (current()) render(entry, error.message, true);
    }
  }

  function schedule(entry, delay = 500) {
    clearTimeout(entry.timer);
    if (entry.visible && !document.hidden) entry.timer = setTimeout(() => run(entry), delay);
  }

  const visibility = new IntersectionObserver(changes => {
    for (const change of changes) {
      const entry = entries.get(change.target);
      if (!entry) continue;
      entry.visible = change.isIntersecting;
      schedule(entry, 160);
    }
  }, { rootMargin: '40px 0px' });

  function detach(entry) {
    entry.revision++;
    clearTimeout(entry.timer);
    entry.observer.disconnect();
    visibility.unobserve(entry.body);
    entry.note.remove();
    entries.delete(entry.body);
  }

  function scan() {
    scheduled = 0;
    if (!enabled || document.hidden) return;
    for (const entry of entries.values()) {
      if (!entry.body.isConnected || entry.button.nextElementSibling !== entry.body ||
          entry.button.getAttribute('aria-expanded') !== 'true' || !scope.contains(entry.body)) detach(entry);
      else if (!entry.note.isConnected && !entry.unchanged) schedule(entry);
    }
    for (const button of scope.querySelectorAll(trigger + '[aria-expanded="true"]')) {
      const body = button.nextElementSibling;
      if (!body || entries.has(body) || body.matches(trigger + ',.star-zh,[data-testid="agent-input-box"]')) continue;
      const note = document.createElement('div');
      note.className = 'star-zh';
      note.setAttribute('lang', 'zh-CN');
      note.setAttribute('data-prism-ignore', '');
      const entry = { button, body, note, revision: 0, visible: false };
      entry.observer = new MutationObserver(() => schedule(entry));
      entries.set(body, entry);
      entry.observer.observe(body, { subtree: true, characterData: true, childList: true });
      visibility.observe(body);
    }
  }

  function queueScan() {
    if (!scheduled && enabled && !document.hidden) scheduled = setTimeout(scan, 160);
  }
  const changes = new MutationObserver(records => {
    if (!enabled || scheduled || document.hidden) return;
    for (const event of records) {
      if (event.target.matches?.(trigger) || event.target.querySelector?.(':scope > ' + trigger) ||
          entries.size && [...entries.keys()].some(body => !body.isConnected)) return queueScan();
      for (const node of event.addedNodes) {
        if (node.nodeType === 1 && (node.matches(trigger) || node.querySelector(trigger))) return queueScan();
      }
    }
  });

  function clear() {
    clearTimeout(scheduled);
    scheduled = 0;
    changes.disconnect();
    visibility.disconnect();
    for (const entry of entries.values()) detach(entry);
    for (const job of requests.values()) {
      clearTimeout(job.timer);
      job.reject(Error('已取消'));
    }
    requests.clear();
    translated.clear();
  }

  function sync(nextScope, on) {
    if (scope === nextScope && enabled === on) return;
    clear();
    scope = nextScope;
    enabled = Boolean(on && scope);
    if (enabled) {
      changes.observe(scope, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-expanded'] });
      queueScan();
    }
  }

  const onVisible = () => {
    if (document.hidden || !enabled) return;
    for (const entry of entries.values()) schedule(entry);
    queueScan();
  };
  document.addEventListener('visibilitychange', onVisible);
  return { sync, receive, destroy() {
    enabled = false;
    clear();
    document.removeEventListener('visibilitychange', onVisible);
  } };
};
