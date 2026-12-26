// Current conversation only. Use Antigravity's in-memory context counters.
(function () {
  function count(value) {
    if (typeof value !== 'bigint' && typeof value !== 'number' &&
        !(typeof value === 'string' && /^\d+$/.test(value))) return null;
    const n = Number(value);
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
  }

  function liveContext(usage) {
    const used = count(usage?.estimatedTokensUsed);
    if (used == null) return null;
    const max = count(usage?.maxContextTokens) || null;
    return { used, max, ratio: max ? used / max : null,
      source: usage.estimatedAfterCompaction ? '压缩后估算' : '会话估算' };
  }

  // Adapted from Obsidian Prism's renderer adapter. Read an already open session.
  function findManager(card) {
    const anchors = [card.closest('[data-testid="agent-input-box"]'),
      card.closest('[data-testid="conversation-view"]'), document.querySelector('[data-testid="new-conversation-button"]')];
    const isManager = v => typeof v?.peek === 'function' && typeof v.getAgentStates === 'function';
    for (const el of anchors) {
      if (!el) continue;
      const key = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
      let fiber = key && el[key];
      for (let i = 0; fiber && i < 80; i++, fiber = fiber.return) {
        if (isManager(fiber.memoizedProps?.value)) return fiber.memoizedProps.value;
        for (let c = fiber.dependencies?.firstContext; c; c = c.next) {
          if (isManager(c.memoizedValue)) return c.memoizedValue;
        }
      }
    }
    return null;
  }

  function monitor() {
    let manager, anchor, nextLookup = 0;
    function read({ card, cascadeId, getStore }) {
      if (!cascadeId) return null;
      if (card !== anchor || (!manager && Date.now() >= nextLookup)) {
        manager = findManager(card);
        nextLookup = Date.now() + 10000;
        anchor = card;
      }
      try {
        const result = liveContext(manager?.peek(cascadeId)?.getState()?.contextWindowUsage);
        if (result) return result;
      } catch { manager = null; }
      const state = getStore()?.getState();
      const row = state?.trajectorySummaries?.summaries?.[cascadeId] || state?.cascadeTrajectorySummaries?.[cascadeId];
      return liveContext(row?.summary?.contextWindowUsage || row?.contextWindowUsage);
    }
    return { read, dispose() { manager = anchor = null; } };
  }

  Star.usage = { monitor, liveContext };
})();
