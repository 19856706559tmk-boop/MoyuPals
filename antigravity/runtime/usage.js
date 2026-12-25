// 摸鱼搭子 · 2026-12-25. Antigravity read-only metrics, adapted from Obsidian Prism's
// renderer-rpc-adapter and quota-fallback (AG Pulse). No access to account files.
(function () {
  const number = value => {
    if (typeof value === 'string' && !value.trim()) return null;
    if (!['string', 'number', 'bigint'].includes(typeof value)) return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  function timestamp(value) {
    const raw = value?.seconds ?? value;
    const n = number(raw);
    const ms = n === null ? Date.parse(String(raw || '')) : n > 1e11 ? n : n * 1000;
    return Number.isFinite(ms) && ms > 0 && ms < 8640000000000000 ? ms : null;
  }

  function windowName(bucket) {
    const name = [bucket.window, bucket.windowType, bucket.bucketId, bucket.displayName, bucket.windowKey].join(' ');
    if (/week|7[\s_-]?(d|day)|1w\b|周/i.test(name)) return 'week';
    if (/5[\s_-]?h|five[\s_-]?hour|5\s*小时/i.test(name)) return 'five';
    const duration = bucket.windowDuration ?? bucket.duration ?? bucket.durationSeconds;
    const seconds = Number(String(duration?.seconds ?? duration).replace(/s$/, ''));
    if (seconds === 18000) return 'five';
    if (seconds === 604800) return 'week';
    return '';
  }

  function poolName(label) {
    if (/claude|anthropic|sonnet|opus|haiku|gpt|openai|third[-_ ]?party|\b3p\b/i.test(label)) return 'Claude / GPT';
    if (/gemini|google|neon|carbon|hydrogen|argon|helium|orchestrator|wtu/i.test(label)) return 'Gemini';
    if (/deepseek/i.test(label)) return 'DeepSeek';
    return '';
  }

  function readBucket(raw, now) {
    if (!raw || raw.disabled || raw.noPermission || raw.available === false || raw.expired) return null;
    const reset = timestamp(raw.resetTime ?? raw.resetAt);
    if (reset && reset <= now) return null;
    const rem = raw.remaining;
    const nested = rem?.case === 'remainingFraction' ? rem.value : rem?.remainingFraction;
    const fraction = number(raw.remainingFraction ?? nested ?? raw.fraction);
    if (fraction === null || fraction > 1) return null;
    return { fraction, reset };
  }

  function groupsOf(groups, now = Date.now()) {
    const pools = new Map();
    if (!Array.isArray(groups)) return [];
    for (const g of groups) {
      if (!g || g.disabled || g.noPermission || !Array.isArray(g.buckets)) continue;
      const title = String(g.displayName || g.name || g.id || '').trim();
      const bucketIds = g.buckets.map(b => b?.bucketId || '').join(' ');
      const family = poolName(title) || poolName(bucketIds) || poolName(g.description || '');
      const id = family || title.slice(0, 45) || '当前模型';
      const pool = pools.get(id) || { name: id };
      for (const b of g.buckets) {
        const bucket = readBucket(b, now);
        if (!bucket) continue;
        const key = windowName(b);
        if (!key) continue;
        const prev = pool[key];
        if (!prev || bucket.fraction < prev.fraction) pool[key] = bucket;
      }
      if (pool.five || pool.week) pools.set(id, pool);
    }
    return Array.from(pools.values());
  }

  function liveContext(usage) {
    const used = number(usage?.estimatedTokensUsed);
    const max = number(usage?.maxContextTokens);
    if (used === null || !Number.isSafeInteger(used)) return null;
    const hasMax = max > 0 && Number.isSafeInteger(max);
    return { used, max: hasMax ? max : null, ratio: hasMax ? used / max : null,
      source: usage.estimatedAfterCompaction ? '压缩后估算' : '会话估算' };
  }

  function meterContext() {
    const node = document.getElementById('ag-context-meter');
    const shadow = node?.shadowRoot;
    if (!shadow || node.dataset.compacting === 'true') return null;
    const label = shadow.getElementById('badge-pct-val')?.textContent?.trim();
    const match = /^~?(\d+(?:\.\d+)?)%$/.exec(label || '');
    if (!match) return null;
    return { ratio: Number(match[1]) / 100, source: 'AGY-Context' };
  }

  function findServices(card) {
    const refs = {};
    function inspect(v) {
      if (!v || typeof v !== 'object') return;
      if (typeof v.peek === 'function' && typeof v.getAgentStates === 'function') refs.agents = v;
      const service = v.core?.cloudCodeService || v.cloudCodeService;
      if (typeof service?.retrieveUserQuotaSummary === 'function') refs.cloud = service;
    }
    const anchors = [card?.closest('[data-testid="agent-input-box"]'), document.querySelector('[data-testid="conversation-view"]'),
      document.querySelector('[data-testid="new-conversation-button"],[data-testid="home-greeting"]')];
    for (const el of anchors) {
      if (!el) continue;
      const key = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
      let fiber = key && el[key];
      for (let i = 0; fiber && i < 80; i++, fiber = fiber.return) {
        inspect(fiber.memoizedProps);
        inspect(fiber.memoizedProps?.value);
        for (let c = fiber.dependencies?.firstContext; c; c = c.next) inspect(c.memoizedValue);
        if (refs.agents && refs.cloud) return refs;
      }
    }
    return refs;
  }

  function cachedQuota(state, since) {
    const queries = Object.values(state?.modelQuotaApi?.queries || {});
    let newest = null;
    for (const q of queries) {
      if (q?.status !== 'fulfilled' || !q.data?.groups?.length) continue;
      const at = Number(q.fulfilledTimeStamp || 0);
      if (at < since || (newest && at <= newest.at)) continue;
      newest = { groups: q.data.groups, at, source: '客户端' };
    }
    return newest;
  }

  function monitor(changed) {
    let services = {}, anchor, nextLookup = 0, user, userKnown = false, since = 0;
    let currentId = '', switched = 0, refreshAfter = 0, lastFetch = 0, summary, epoch = 0;
    let loading = false, error = '', stopped = false, lastIdentity;
    const reset = () => {
      summary = null;
      lastFetch = 0;
      refreshAfter = 0;
      loading = false;
      user = undefined;
      error = '';
      epoch++;
    };

    async function request(force) {
      const now = Date.now();
      if (stopped || loading || !services.cloud || document.hidden || !userKnown || !user) return;
      const expired = summary?.groups.some(group => Array.isArray(group?.buckets) && group.buckets.some(b => {
        const reset = timestamp(b?.resetTime ?? b?.resetAt);
        return reset && reset > summary.at && reset <= now;
      }));
      if (force ? now < refreshAfter : now - lastFetch < (expired ? 60000 : 300000)) return;
      if (lastIdentity?.getStore()?.getState()?.userStatus?.isUsingLocalGeminiApiKey) return;
      const ticket = epoch;
      lastFetch = now;
      if (force) refreshAfter = now + 60000;
      loading = true;
      error = '';
      let timeout;
      try {
        const result = await Promise.race([
          services.cloud.retrieveUserQuotaSummary(force),
          new Promise((_, reject) => { timeout = setTimeout(() => reject(Error('Timeout')), 12000); }),
        ]);
        if (ticket !== epoch || stopped) return;
        const groups = result?.groups || result?.response?.groups;
        if (!Array.isArray(groups)) throw Error('Unavailable');
        summary = { groups, at: Date.now(), source: '客户端' };
      } catch {
        if (ticket === epoch) error = '刷新失败，等待客户端更新';
      } finally {
        clearTimeout(timeout);
        if (ticket === epoch && !stopped) {
          loading = false;
          changed();
        }
      }
    }

    function read(info, panelOpen) {
      lastIdentity = info;
      const now = Date.now();
      const { card, cascadeId, camp } = info;
      const state = info.getStore()?.getState();
      const nextUser = state?.userStatus?.email || state?.userStatus?.userId || '';
      if (userKnown && nextUser !== user) {
        since = now;
        reset();
        anchor = null;
      }
      if (state?.userStatus) userKnown = true;
      user = nextUser;
      if (currentId !== cascadeId) {
        currentId = cascadeId;
        switched = now;
        anchor = null;
      }
      if (anchor !== card || ((!services.agents || !services.cloud) && now >= nextLookup)) {
        services = findServices(card);
        anchor = card;
        nextLookup = now + 15000;
      }

      let context = null;
      if (cascadeId) {
        let usage;
        try { usage = services.agents?.peek(cascadeId)?.getState()?.contextWindowUsage; } catch {}
        const row = state?.trajectorySummaries?.summaries?.[cascadeId];
        context = liveContext(usage || row?.summary?.contextWindowUsage || row?.contextWindowUsage);
        if (now - switched >= 1600 && context?.ratio == null) context = meterContext() || context;
      }

      const cached = user ? cachedQuota(state, since) : null;
      if (cached && (!summary || cached.at > summary.at)) summary = cached;
      let pools = groupsOf(summary?.groups, now);
      let source = summary?.source || '', at = summary?.at || 0;
      const selected = poolName(camp);
      if (!pools.length) {
        const configs = state?.userStatus?.cascadeModelConfigData?.clientModelConfigs || [];
        pools = groupsOf(configs.filter(c => c?.quotaInfo).map(c => ({
          displayName: c.label || c.displayName || c.modelId, buckets: [c.quotaInfo],
        })), now);
        source = '模型配置';
        at = 0;
      }
      pools.sort((a, b) => Number(b.name === selected) - Number(a.name === selected));
      const active = pools.find(p => p.name === selected) || (!selected && pools.length === 1 ? pools[0] : null);
      const canFetch = Boolean(user && services.cloud && !state?.userStatus?.isUsingLocalGeminiApiKey);
      const gap = pools.some(pool => !pool.five || !pool.week);
      if (canFetch && (panelOpen || document.hasFocus()) && (!at || now - at > 300000 || !pools.length || gap)) void request(false);
      return { pools, active, context, at, source, loading, error, canFetch, refreshAfter, hasChat: !!cascadeId };
    }
    return {
      read, refresh: () => request(true),
      dispose() { stopped = true; reset(); services = {}; lastIdentity = null; },
    };
  }
  Star.usage = { monitor, groupsOf, liveContext, windowName };
})();
