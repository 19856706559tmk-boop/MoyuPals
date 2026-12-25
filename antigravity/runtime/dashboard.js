// 摸鱼搭子 · compact composer readout and popover. Keep CSS isolated from host themes.
Star.dashboard = function (opts, actions) {
  const events = new AbortController();
  const on = (node, type, handler, capture = false) =>
    node.addEventListener(type, handler, { signal: events.signal, capture });
  function build(markup) {
    const host = document.createElement('div');
    host.setAttribute('data-moyupals', '');
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = opts.panelCss;
    const template = document.createElement('template');
    template.innerHTML = markup;
    shadow.append(style, template.content);
    return host;
  }

  const badge = build(
    '<button id="chip" type="button" title="摸鱼搭子 · 额度、上下文与翻译 (Alt+Shift+J)" aria-label="打开摸鱼搭子" aria-expanded="false">' +
      '<i class="dial"></i><div class="readings">' +
      '<span>5h <b id="five">—</b></span><span>周 <b id="week">—</b></span>' +
      '<span>上下文 <b id="ctx">—</b></span></div></button>');
  const popup = build(
    '<div class="panel" role="dialog" aria-label="摸鱼搭子">' +
    '<header><span class="star">✦</span><strong>摸鱼搭子</strong><button id="refresh" title="刷新额度">刷新额度</button>' +
    '<button id="close" aria-label="关闭">×</button></header>' +
    '<section><div class="row"><div class="section-title">剩余额度</div><span class="meta" id="time"></span></div>' +
    '<div id="quota"></div><div class="meta" id="source"></div></section>' +
    '<section id="conversation"><div class="row"><div class="section-title">上下文已用</div><b id="percent">—</b></div>' +
    '<div class="track"><div class="fill" id="used"></div></div><div class="meta"><span id="numbers"></span><span id="kind"></span></div></section>' +
    '<section><div class="switch-row"><span>思考翻译 · 英译中</span><button id="translate" class="switch" role="switch" aria-label="思考翻译"></button></div>' +
    '<div class="switch-row"><span>节能模式</span><button id="eco" class="switch" role="switch" aria-label="节能模式"></button></div>' +
    '<div class="switch-row"><span>跨客户端联动</span><button id="linked" class="switch" role="switch" aria-label="跨客户端联动"></button></div>' +
    '<label class="switch-row"><span>输入框上沿</span><select id="meter"><option value="auto">自动精简</option>' +
    '<option value="always">显示读数</option><option value="menu">隐藏</option></select></label>' +
    '<div id="hint"></div><div id="message" role="status"></div></section>' +
    '<footer><button id="pets">伙伴设置</button><button id="wave">接力招手</button><span>Alt + Shift + J</span></footer>' +
    '<details><summary>开源致谢</summary>Pixel Companion · CryingCamel<br>Obsidian Prism · RMvdesi<br>GPL-3.0-only</details></div>');
  const find = id => popup.shadowRoot.getElementById(id);
  const chip = badge.shadowRoot.getElementById('chip');
  const dial = chip.querySelector('.dial');
  const panel = popup.shadowRoot.querySelector('.panel');
  popup.style.cssText = 'position:fixed;z-index:2147483600;display:none;left:12px;top:12px';
  badge.style.cssText = 'position:absolute;left:11px;bottom:calc(100% + 5px);z-index:21;line-height:1';
  document.body.append(popup);
  let open = false, card = null, stage = null, prefs = opts.prefs, peek = false;
  let lastQuota = '', lastSpace, message = '', ridge = 0, shell;
  const fmt = new Intl.NumberFormat('en-US');
  const pct = x => x == null ? '—' : x > 0 && x < .01 ? '<1%' : Math.round(x * 100) + '%';
  const setText = (el, value) => { if (el.textContent !== value) el.textContent = value; };
  const time = ms => new Date(ms).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });

  function resetTime(ms) {
    if (!ms) return '重置时间未知';
    const date = new Date(ms);
    const prefix = date.toDateString() === new Date().toDateString() ? '今天' : (date.getMonth() + 1) + '/' + date.getDate();
    return prefix + ' ' + time(ms) + ' 重置';
  }
  function position() {
    if (!open || !card) return;
    const box = (shell || card).getBoundingClientRect();
    const size = panel.getBoundingClientRect();
    const top = box.top > size.height + 45 ? box.top - size.height - 40 :
      box.bottom + size.height + 18 < innerHeight ? box.bottom + 8 : innerHeight - size.height - 14;
    popup.style.top = Math.round(Math.max(12, top)) + 'px';
    popup.style.left = Math.round(Math.max(12, Math.min(innerWidth - size.width - 12, box.right - size.width))) + 'px';
  }
  function setOpen(next) {
    if (next && !card?.isConnected) return;
    open = next;
    popup.style.display = open ? 'block' : 'none';
    chip.setAttribute('aria-expanded', String(open));
    if (open) {
      actions.open();
      position();
    }
    actions.reschedule();
  }

  function updateLayout() {
    if (!card || !stage) return;
    // On the home screen the location + project picker sits above the actual editor.
    // Anchor to its outer edge even when the picker wraps to a second line.
    const top = (shell || card).getBoundingClientRect().top;
    const offset = Math.max(0, Math.round(card.getBoundingClientRect().top - top));
    const hat = document.querySelector('[data-testid="holiday-hat-button"]')?.getBoundingClientRect();
    const inset = hat?.right - card.getBoundingClientRect().left;
    const left = hat?.width > 0 && inset > 0 && inset < 100 ? Math.ceil(6 + inset) : 11;
    const newRidge = offset + ':' + left;
    if (ridge !== newRidge) {
      ridge = newRidge;
      stage.style.bottom = 'calc(100% + ' + (offset - 3) + 'px)';
      badge.style.bottom = 'calc(100% + ' + (offset + 6) + 'px)';
      badge.style.left = left + 'px';
    }
    const other = document.getElementById('ag-context-meter') || document.getElementById('ag-composer-status-bar');
    const hide = peek || prefs.meter === 'menu' || card.clientWidth < 192 ||
      document.documentElement.hasAttribute('data-ag-pc-layout-editing');
    const mini = (prefs.meter === 'auto' && !!other) || card.clientWidth < 510;
    const space = hide ? left : left + (mini ? 28 : chip.offsetWidth) + 7;
    if (lastSpace === space && badge.hidden === hide && chip.classList.contains('mini') === mini) return;
    badge.hidden = hide;
    chip.classList.toggle('mini', mini);
    lastSpace = hide ? left : left + chip.offsetWidth + 7;
    stage.style.left = lastSpace + 'px';
  }

  const sizing = new ResizeObserver(() => { updateLayout(); position(); });
  sizing.observe(chip);
  sizing.observe(panel);

  function updateConfig(value) {
    prefs = value;
    for (const name of ['eco', 'translate', 'linked']) find(name).setAttribute('aria-checked', String(prefs[name]));
    find('meter').value = prefs.meter;
    setText(find('hint'), (prefs.translate ? '展开英文思考即可查看本机译文。' : '思考翻译已关闭。') +
      (prefs.eco ? '切到后台时暂停走动。' : '前台走动最高 60 帧。'));
    updateLayout();
  }
  function setCard(info) {
    if (card !== info.card || stage !== info.stage || !badge.isConnected) {
      if (card) sizing.unobserve(card);
      if (shell) sizing.unobserve(shell);
      card = info.card;
      stage = info.stage;
      ridge = null;
      shell = card.closest('.surface-composer') || card;
      card.append(badge);
      sizing.observe(card);
      if (shell !== card) sizing.observe(shell);
      lastSpace = null;
    }
    peek = info.peek;
    for (const host of [badge, popup]) {
      const theme = document.documentElement.getAttribute('data-ag-pc-theme') || 'dark';
      if (host.dataset.theme !== theme) host.dataset.theme = theme;
    }
    if (peek && open) setOpen(false);
    updateLayout();
  }

  function paintQuota(pools) {
    const sig = JSON.stringify(pools);
    if (sig === lastQuota) return;
    lastQuota = sig;
    const rows = document.createDocumentFragment();
    for (const pool of pools) {
      const group = document.createElement('div');
      group.className = 'pool';
      const label = document.createElement('div');
      label.className = 'pool-name';
      label.textContent = pool.name;
      group.append(label);
      for (const [key, title] of [['five', '5 小时'], ['week', '每周']]) {
        const item = document.createElement('div');
        const b = pool[key];
        item.innerHTML = '<div class="stat"><span></span><b></b></div><div class="track"><div class="fill"></div></div><div class="meta"></div>';
        item.querySelector('span').textContent = title;
        item.querySelector('b').textContent = pct(b?.fraction);
        const fill = item.querySelector('.fill');
        fill.classList.add(key);
        fill.style.width = (b?.fraction || 0) * 100 + '%';
        item.classList.toggle('warn', !!b && b.fraction <= .2);
        item.querySelector('.meta').textContent = b ? resetTime(b.reset) : '暂无读数';
        group.append(item);
      }
      rows.append(group);
    }
    find('quota').replaceChildren(rows);
  }

  function render(sample) {
    const { pools, active, context, at, source, error, loading, canFetch, hasChat } = sample;
    const ratio = context?.ratio;
    for (const [id, value] of [['five', active?.five?.fraction], ['week', active?.week?.fraction], ['ctx', ratio]]) {
      const el = badge.shadowRoot.getElementById(id);
      setText(el, pct(value));
      el.classList.toggle('warn', value != null && (id === 'ctx' ? value >= .8 : value <= .2));
    }
    const warn = ratio >= .8 || [active?.five, active?.week].some(b => b && b.fraction <= .2);
    dial.style.setProperty('--level', (ratio == null ? 60 : Math.min(100, ratio * 100)) + '%');
    dial.style.setProperty('--ring', warn ? 'var(--warn)' : 'var(--iris)');
    chip.title = '摸鱼搭子 · ' + (active?.name || '额度') + '  5h ' + pct(active?.five?.fraction) + '  周 ' + pct(active?.week?.fraction) +
      '  上下文已用 ' + pct(ratio) + '  (Alt+Shift+J)';
    if (!open) return;
    const wait = Math.ceil((sample.refreshAfter - Date.now()) / 1000);
    find('refresh').disabled = loading || wait > 0;
    setText(find('refresh'), loading ? '刷新中…' : wait > 0 ? wait + ' 秒' : canFetch ? '刷新额度' : '重新读取');
    setText(find('time'), at ? (Date.now() - at > 600000 ? '上次 ' : '更新 ') + time(at) : '');
    paintQuota(pools);
    setText(find('source'), !pools.length ? (loading ? '正在获取额度…' : '暂无额度数据') :
      source + ' · ' + (active ? '当前 ' + active.name : '按额度池显示'));
    setText(find('percent'), pct(ratio));
    find('percent').classList.toggle('warn', ratio >= .8);
    find('used').style.width = Math.min(100, (ratio || 0) * 100) + '%';
    find('used').classList.toggle('danger', ratio >= .8);
    let count = hasChat ? '暂无上下文数据' : '进入对话后显示';
    if (context?.used != null) count = fmt.format(context.used) + (context.max ? ' / ' + fmt.format(context.max) : '') + ' tokens';
    else if (ratio != null) count = '当前会话';
    setText(find('numbers'), count);
    setText(find('kind'), context?.source || '');
    setText(find('message'), message || error);
  }

  on(chip, 'click', e => { e.stopPropagation(); setOpen(!open); });
  on(find('close'), 'click', () => setOpen(false));
  on(find('refresh'), 'click', actions.refresh);
  on(find('pets'), 'click', () => { setOpen(false); actions.pets(); });
  on(find('wave'), 'click', () => { setOpen(false); actions.wave(); });
  for (const key of ['translate', 'eco', 'linked']) on(find(key), 'click', () => actions.configure({ ...prefs, [key]: !prefs[key] }));
  on(find('meter'), 'change', e => actions.configure({ ...prefs, meter: e.target.value }));
  on(window, 'resize', position);
  on(window, 'keydown', e => {
    if (e.altKey && e.shiftKey && !e.ctrlKey && e.code === 'KeyJ') {
      e.preventDefault();
      setOpen(!open);
    } else if (open && e.key === 'Escape') { e.stopPropagation(); setOpen(false); }
  }, true);
  on(document, 'pointerdown', e => {
    if (open && !e.composedPath().includes(popup) && !e.composedPath().includes(badge)) setOpen(false);
  }, true);
  updateConfig(prefs);
  return {
    render, setCard, updateConfig, isOpen: () => open, show: () => setOpen(true),
    detach() {
      if (card) sizing.unobserve(card);
      if (shell) sizing.unobserve(shell);
      shell = null;
      card = null;
      stage = null;
      badge.remove();
      setOpen(false);
    },
    report(text) { message = text; setText(find('message'), text); },
    destroy() { sizing.disconnect(); events.abort(); badge.remove(); popup.remove(); },
  };
};
