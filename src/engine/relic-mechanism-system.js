(function createRelicMechanismSystem(global) {
  "use strict";

  const HOOKS = Object.freeze([
    "observationStart",
    "routeNodeEnter",
    "routeNodeComplete",
    "battleSetup",
    "battleStart",
    "turnStart",
    "turnEnd",
    "battleEnd",
    "rewardGenerated",
    "rewardClaimed",
    "eventGenerated",
    "eventResolved",
    "shopGenerated",
    "shopPurchase",
    "restEntered",
    "restResolved",
    "temporaryItemSchedule",
    "temporaryItemCap",
    "temporaryItemCount",
    "temporaryItemPool",
    "temporaryItemPlacement",
    "temporaryItemOpeningSpawn",
    "temporaryItemSpawned",
    "temporaryItemClaim",
    "settlement"
  ]);
  const HOOK_SET = new Set(HOOKS);

  function asEntries(value) {
    if (value == null) return [];
    return Array.isArray(value) ? value : [value];
  }

  function compile(sources = []) {
    const compiled = {};
    for (const source of sources) {
      for (const [hookId, raw] of Object.entries(source?.hooks || {})) {
        if (!HOOK_SET.has(hookId)) throw new Error(`Unknown relic mechanism hook: ${hookId}`);
        compiled[hookId] ||= [];
        for (const entry of asEntries(raw)) {
          compiled[hookId].push(Object.freeze({
            ...entry,
            sourceId:source.id || "anonymous-relic",
            sourceLevel:Math.max(1, Number(source.level) || 1)
          }));
        }
      }
    }
    return Object.freeze(Object.fromEntries(Object.entries(compiled).map(([id, entries]) => [id, Object.freeze(entries)])));
  }

  function matches(entry, context = {}) {
    const condition = entry.when || {};
    return Object.entries(condition).every(([key, expected]) => {
      const actual = context[key];
      return Array.isArray(expected) ? expected.includes(actual) : actual === expected;
    });
  }

  function entries(compiled, hookId, context = {}) {
    if (!HOOK_SET.has(hookId)) throw new Error(`Unknown relic mechanism hook: ${hookId}`);
    return (compiled?.[hookId] || []).filter(entry => matches(entry, context));
  }

  function applyNumber(compiled, hookId, initialValue, context = {}) {
    let value = Number(initialValue) || 0;
    for (const entry of entries(compiled, hookId, context)) {
      const levelScale = entry.perLevel ? entry.sourceLevel : 1;
      const amount = (Number(entry.value) || 0) * levelScale;
      switch (entry.operation || "add") {
        case "set": value = amount; break;
        case "multiply": value *= amount; break;
        case "min": value = Math.min(value, amount); break;
        case "max": value = Math.max(value, amount); break;
        default: value += amount;
      }
    }
    return value;
  }

  function collect(run, artifactFor) {
    const artifactSources = typeof artifactFor === "function" ? (run?.artifacts || []).map(owned => {
      const definition = artifactFor(owned.id);
      return definition?.hooks ? {id:owned.id, level:owned.level, hooks:definition.hooks} : null;
    }).filter(Boolean) : [];
    return compile([...artifactSources,...(run?.mechanismSources||[])]);
  }

  function canAddSource(run,source){
    if(!run||!source?.id||!source.hooks||run.mechanismSources?.some(entry=>entry.id===source.id))return false;
    try{compile([source]);}
    catch(_error){return false;}
    return true;
  }

  function addSource(run,source){
    if(!canAddSource(run,source))return false;
    run.mechanismSources||=[];
    run.mechanismSources.push({id:source.id,level:Math.max(1,Number(source.level)||1),hooks:source.hooks});
    return true;
  }

  global.GameRelicMechanismSystem = Object.freeze({HOOKS, compile, entries, applyNumber, collect, canAddSource, addSource});
})(typeof window === "undefined" ? globalThis : window);
