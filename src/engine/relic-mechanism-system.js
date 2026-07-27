(function createRelicMechanismSystem(global) {
  "use strict";

  const HOOKS = Object.freeze([
    "observationStart", "routeNodeEnter", "routeNodeComplete", "battleSetup", "battleStart",
    "turnStart", "turnEnd", "battleEnd", "rewardGenerated", "rewardClaimed", "eventGenerated",
    "eventResolved", "shopGenerated", "shopPurchase", "restEntered", "restResolved",
    "temporaryItemSchedule", "temporaryItemCap", "temporaryItemCount", "temporaryItemPool",
    "temporaryItemPlacement", "temporaryItemOpeningSpawn", "temporaryItemSpawned", "temporaryItemClaim",
    "settlement", "routeGenerated", "combatTierResolved", "cardDrawn", "cardCostResolved", "cardPlayed",
    "cardDiscarded", "cardArchived", "unitSummoned", "unitMoved", "territoryPainted", "unitDamaged",
    "unitRemoved", "wellControlChanged", "continuousAreaResolved", "temporaryItemConsumed", "unitStatsResolved"
  ]);
  const HOOK_SET = new Set(HOOKS);
  const OPERATION_ORDER = Object.freeze(["set", "add", "multiply", "min", "max"]);
  const DEFAULT_CHAIN_CAP = 8;
  const ACTION_CAP = 8;

  function asEntries(value) {
    if (value == null) return [];
    return Array.isArray(value) ? value : [value];
  }

  function compile(sources = []) {
    const compiled = {};
    sources.forEach((source, sourceIndex) => {
      for (const [hookId, raw] of Object.entries(source?.hooks || {})) {
        if (!HOOK_SET.has(hookId)) throw new Error(`Unknown relic mechanism hook: ${hookId}`);
        compiled[hookId] ||= [];
        for (const entry of asEntries(raw)) {
          compiled[hookId].push(Object.freeze({
            ...entry,
            sourceId: source.id || "anonymous-relic",
            sourceLevel: Math.max(1, Number(source.level) || 1),
            acquiredAt: Math.max(0, Number(source.acquiredAt) || sourceIndex),
            priority: Number.isFinite(Number(entry.priority)) ? Number(entry.priority) : 100
          }));
        }
      }
    });
    return Object.freeze(Object.fromEntries(Object.entries(compiled).map(([id, list]) => [id, Object.freeze(
      list.sort((left, right) => left.priority - right.priority || left.acquiredAt - right.acquiredAt || left.sourceId.localeCompare(right.sourceId))
    )])));
  }

  function intersects(actual, expected) {
    const values = Array.isArray(actual) ? actual : actual == null ? [] : [actual];
    const wanted = Array.isArray(expected) ? expected : [expected];
    return wanted.some(value => values.includes(value));
  }

  function matches(entry, context = {}) {
    const condition = entry.when || {};
    return Object.entries(condition).every(([key, expected]) => {
      if (key === "allTags") return (Array.isArray(expected) ? expected : [expected]).every(tag =>
        [...(context.cardTags || []), ...(context.unitTags || []), ...(context.choiceTags || [])].includes(tag));
      if (key === "anyTags") return intersects(
        [...(context.cardTags || []), ...(context.unitTags || []), ...(context.choiceTags || [])], expected);
      const actual = context[key];
      return Array.isArray(expected) ? expected.includes(actual) || intersects(actual, expected) : actual === expected;
    });
  }

  function levelValue(entry, key = "value") {
    const values = entry[`${key}ByLevel`] || (key === "value" ? entry.levelValues : null);
    if (Array.isArray(values) && values.length) return values[Math.min(values.length - 1, entry.sourceLevel - 1)];
    const base = Number(entry[key]) || 0;
    return entry.perLevel ? base * entry.sourceLevel : base;
  }

  function entries(compiled, hookId, context = {}) {
    if (!HOOK_SET.has(hookId)) throw new Error(`Unknown relic mechanism hook: ${hookId}`);
    return (compiled?.[hookId] || []).filter(entry => (!entry.minimumLevel || entry.sourceLevel >= entry.minimumLevel) && matches(entry, context));
  }

  function applyNumber(compiled, hookId, initialValue, context = {}) {
    let value = Number(initialValue) || 0;
    const matched = entries(compiled, hookId, context);
    for (const operation of OPERATION_ORDER) {
      for (const entry of matched) {
        const currentOperation = entry.operation || "add";
        if (currentOperation !== operation) continue;
        const amount = Number(levelValue(entry)) || 0;
        if (operation === "set") value = amount;
        else if (operation === "add") value += amount;
        else if (operation === "multiply") value *= amount;
        else if (operation === "min") value = Math.min(value, amount);
        else if (operation === "max") value = Math.max(value, amount);
      }
    }
    return value;
  }

  function collect(run, artifactFor) {
    const artifactSources = typeof artifactFor === "function" ? (run?.artifacts || []).map((owned, index) => {
      const definition = artifactFor(owned.id);
      return definition?.hooks ? {
        id: owned.id, level: owned.level, acquiredAt: owned.acquiredAt ?? index, hooks: definition.hooks
      } : null;
    }).filter(Boolean) : [];
    return compile([...artifactSources, ...(run?.mechanismSources || [])]);
  }

  function ensureRuntime(state) {
    if (!state || typeof state !== "object") return {version: 2, counters: {}, transactions: {}, diagnostics: [], logs: []};
    state.relicRuntime ||= {version: 2, counters: {}, transactions: {}, diagnostics: [], logs: []};
    state.relicRuntime.counters ||= {};
    state.relicRuntime.transactions ||= {};
    state.relicRuntime.diagnostics ||= [];
    state.relicRuntime.logs ||= [];
    return state.relicRuntime;
  }

  function scopeKey(entry, hookId, context = {}, fallback = "global") {
    const scope = entry.once || "transaction";
    if (scope === "transaction") return `${hookId}:${context.transactionId || fallback}`;
    const field = `${scope}Key`;
    return `${hookId}:${scope}:${context[field] ?? context[scope] ?? fallback}`;
  }

  function preview(state, compiled, hookId, request = {}) {
    const context = {...(request.context || {})};
    const transactionId = String(request.transactionId || context.transactionId || `${hookId}:${Date.now()}`);
    context.transactionId = transactionId;
    const runtime = ensureRuntime(state);
    const chainDepth = Math.max(0, Number(request.chainDepth ?? context.chainDepth) || 0);
    const originRelicId = request.originRelicId || context.originRelicId || null;
    const applicable = entries(compiled, hookId, context).filter(entry => {
      if (originRelicId === entry.sourceId && !entry.allowSelfChain) return false;
      const key = `${entry.sourceId}:${scopeKey(entry, hookId, context, transactionId)}`;
      return !entry.once || !runtime.counters[key]?.usedCount;
    });
    const value = request.initialValue == null ? undefined : applyNumber(
      Object.freeze({[hookId]: Object.freeze(applicable)}), hookId, request.initialValue, context);
    return Object.freeze({
      transactionId, hookId, context: Object.freeze(context), entries: Object.freeze(applicable), value,
      chainDepth, chainCap: Math.max(1, Number(request.chainCap) || DEFAULT_CHAIN_CAP), originRelicId,
      actions: Object.freeze((request.actions || []).slice(0, ACTION_CAP))
    });
  }

  function validate(state, draft, validator = null) {
    const runtime = ensureRuntime(state);
    if (!draft || !HOOK_SET.has(draft.hookId)) return Object.freeze({ok: false, reason: "invalid-preview", draft});
    if (runtime.transactions[draft.transactionId]?.committed) return Object.freeze({ok: false, reason: "already-committed", draft});
    if (draft.chainDepth > draft.chainCap) return Object.freeze({ok: false, reason: "chain-cap", draft});
    const result = typeof validator === "function" ? validator(draft) : true;
    if (result === false) return Object.freeze({ok: false, reason: "validation-failed", draft});
    if (typeof result === "string") return Object.freeze({ok: false, reason: result, draft});
    return Object.freeze({ok: true, draft, metadata: result && result !== true ? result : null});
  }

  function commit(state, validation, apply = null, afterCommit = null) {
    if (!validation?.ok) return false;
    const draft = validation.draft;
    const runtime = ensureRuntime(state);
    if (runtime.transactions[draft.transactionId]?.committed) return runtime.transactions[draft.transactionId].result;
    let result;
    try {
      result = typeof apply === "function" ? apply(draft, validation.metadata) : {value: draft.value, actions: draft.actions};
    } catch (error) {
      runtime.diagnostics.push({transactionId: draft.transactionId, hookId: draft.hookId, reason: "apply-error", message: String(error?.message || error)});
      return false;
    }
    if (result === false) return false;
    for (const entry of draft.entries) {
      if (!entry.once) continue;
      const key = `${entry.sourceId}:${scopeKey(entry, draft.hookId, draft.context, draft.transactionId)}`;
      const counter = runtime.counters[key] || {sourceId: entry.sourceId, scopeKey: key, usedCount: 0, lastTransactionId: null};
      counter.usedCount += 1;
      counter.lastTransactionId = draft.transactionId;
      runtime.counters[key] = counter;
    }
    runtime.transactions[draft.transactionId] = {committed: true, hookId: draft.hookId, result};
    if (draft.actions.length >= ACTION_CAP) runtime.diagnostics.push({transactionId: draft.transactionId, hookId: draft.hookId, reason: "action-cap"});
    const sourceIds = [...new Set(draft.entries.map(entry => entry.sourceId))];
    if (sourceIds.length) runtime.logs.push({transactionId: draft.transactionId, hookId: draft.hookId, sourceIds, count: draft.entries.length});
    if (typeof afterCommit === "function") afterCommit(result, draft);
    return result;
  }

  function commitHook(state, compiled, hookId, request = {}, apply = null, afterCommit = null) {
    const draft = preview(state, compiled, hookId, request);
    const checked = validate(state, draft, request.validator);
    return commit(state, checked, apply, afterCommit);
  }

  function canAddSource(run, source) {
    if (!run || !source?.id || !source.hooks || run.mechanismSources?.some(entry => entry.id === source.id)) return false;
    try { compile([source]); } catch (_error) { return false; }
    return true;
  }

  function addSource(run, source) {
    if (!canAddSource(run, source)) return false;
    run.mechanismSources ||= [];
    run.mechanismSources.push({
      id: source.id, level: Math.max(1, Number(source.level) || 1), acquiredAt: run.mechanismSources.length, hooks: source.hooks
    });
    return true;
  }

  global.GameRelicMechanismSystem = Object.freeze({
    HOOKS, OPERATION_ORDER, DEFAULT_CHAIN_CAP, ACTION_CAP, compile, entries, applyNumber, collect,
    ensureRuntime, preview, validate, commit, commitHook, canAddSource, addSource, levelValue
  });
})(typeof window === "undefined" ? globalThis : window);
