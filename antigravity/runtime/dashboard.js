// The native/third-party context chip owns its row while it is visible.
Star.dashboard = function (opts) {
  const badge = document.createElement('div');
  badge.setAttribute('data-moyupals', 'context');
  const shadow = badge.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = opts.panelCss;
  const meter = document.createElement('span');
  meter.className = 'meter';
  meter.setAttribute('role', 'status');
  const dial = document.createElement('i');
  dial.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span');
  meter.append(dial, text);
  shadow.append(style, meter);

  let card, shell, box, stage, hasChat, other, insetKey;
  const sizing = new ResizeObserver(syncLayout);
  function syncLayout() {
    if (!card?.isConnected || !box) return;
    const cardBox = card.getBoundingClientRect();
    const offset = Math.max(0, Math.round(cardBox.top - shell.getBoundingClientRect().top));
    const hat = document.querySelector('[data-testid="holiday-hat-button"]')?.getBoundingClientRect();
    const inset = hat?.right - cardBox.left;
    const left = hat?.width > 0 && inset > 0 && inset < 100 ? Math.ceil(6 + inset) : 12;
    const key = offset + ':' + left;
    if (key !== insetKey) {
      insetKey = key;
      stage.style.bottom = 'calc(100% + ' + (offset - 3) + 'px)';
      stage.style.left = left + 'px';
    }

    const chip = box.querySelector('#csb-group-context, .csb-context-pill, [data-testid="context-usage-indicator"]');
    if (other !== chip) {
      if (other) sizing.unobserve(other);
      other = chip;
      if (other) sizing.observe(other);
    }
    const occupied = other && other.offsetWidth > 0 && other.offsetHeight > 0 &&
      getComputedStyle(other).visibility !== 'hidden';
    if (!hasChat || occupied) {
      if (badge.isConnected) badge.remove();
    } else if (badge.parentElement !== box) {
      box.append(badge);
    }
  }

  function detach() {
    sizing.disconnect();
    badge.remove();
    card = shell = stage = box = other = insetKey = null;
  }

  function setCard(info) {
    if (card !== info.card || stage !== info.stage) {
      detach();
      card = info.card;
      stage = info.stage;
      shell = card.closest('.surface-composer') || card;
      box = card.closest('[data-testid="agent-input-box"]') || shell.parentElement;
      sizing.observe(card);
      sizing.observe(shell);
      if (box) sizing.observe(box);
    }
    const theme = document.documentElement.getAttribute('data-ag-pc-theme') || 'dark';
    if (badge.dataset.theme !== theme) badge.dataset.theme = theme;
    hasChat = !!info.cascadeId;
    syncLayout();
  }

  function render(context) {
    const ratio = context?.ratio;
    const percent = ratio == null ? '暂无' : (ratio > 0 && ratio < .01 ? '<1' : Math.round(ratio * 100)) + '%';
    const label = '上下文 ' + percent;
    if (text.textContent !== label) text.textContent = label;
    dial.style.setProperty('--level', Math.min(100, (ratio || 0)*100) + '%');
    meter.classList.toggle('warn', ratio >= .8);
    meter.title = context ? context.source + ' · 已用 ' + context.used.toLocaleString() +
      (context.max ? ' / ' + context.max.toLocaleString() : '') + ' tokens' : '暂无当前会话上下文数据';
    syncLayout();
  }
  return { render, setCard, detach, destroy: detach, visible: () => badge.isConnected };
};
