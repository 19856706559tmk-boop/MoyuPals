// Adapted from Pixel Companion for the single MoyuPals overlay, 2026-12-26.
Star.host = function () {
  let store, anchor;
  function getStore() {
    if (store && anchor?.isConnected) return store;
    store = null;
    for (const el of document.querySelectorAll('[data-testid="agent-input-box"],[data-testid="conversation-view"],[data-testid="home-greeting"]')) {
      const key = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
      anchor = el;
      for (let f = key && el[key]; f; f = f.return) {
        const props = f.memoizedProps;
        if (props?.store?.getState) return store = props.store;
        for (let c = f.dependencies?.firstContext; c; c = c.next) {
          if (c.memoizedValue?.store?.getState) return store = c.memoizedValue.store;
        }
      }
    }
    return null;
  }

  const activeHints = [
    ['ask','[data-testid="interaction-takeover-card"],[data-testid="ask-question-option"],[data-testid="inline-permission-card"]'],
    ['think','[data-testid="thinking-collapsible-trigger"] .animate-shimmer-text,[data-testid="thinking-indicator"][data-complete="false"]'],
    ['terminal','[data-testid="terminal-running"],[data-testid="command-running"]'],
    ['web','[data-testid="browser-running"]'],
  ];

  function inspect() {
    const cards = document.querySelectorAll('[data-testid="agent-input-box"] .surface-composer-card');
    const card = [...cards].find(c => !c.closest('[data-testid="subagent-tab-conversation"]') && c.offsetWidth > 0);
    const state = getStore()?.getState?.();
    const cv = card?.closest('[data-testid="conversation-view"]');
    const cs = state?.conversation?.convoState;
    const id = cv?.dataset.cascadeId;
    const route = location.pathname.match(/\/c\/([a-f\d-]{36})/i)?.[1];
    const cascadeId = card?.closest('.agy-home') ? '' :
      (id && id !== 'conversation' ? id : route || cs?.cascadeId || cs?.childConversationId || '');
    const rows = state?.trajectorySummaries?.summaries || state?.cascadeTrajectorySummaries || {};
    const row = rows[cascadeId];
    const sum = row?.summary || row;
    const running = Boolean(card?.querySelector('[data-testid="input-cancel-button"],[data-testid="stop-button"]') ||
      sum?.notFullyIdle || sum?.hasActivity || sum?.status === 2 || sum?.hasRunningSubagents);
    let job = running ? 'busy' : '';
    if (cv) {
      for (const [kind, sel] of activeHints) {
        if (!running && kind !== 'ask') continue;
        if ([...cv.querySelectorAll(sel)].some(n => n.offsetHeight > 0)) { job = kind; break; }
      }
    }
    if (!job && Object.values(rows).some(r => {
      const s = r?.summary || r;
      return s?.notFullyIdle || s?.hasRunningSubagents || s?.status === 2;
    })) job = 'busy';
    if (!job && sum?.hasError) job = 'error';
    return { card, cascadeId, getStore, job };
  }
  return { inspect };
};
