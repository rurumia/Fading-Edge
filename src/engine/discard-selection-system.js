(function createDiscardSelectionSystem(global) {
  "use strict";

  const conditions = new Map([
    ["always", () => true],
    ["targetResource", context => Boolean(context.targetEntity?.resource)]
  ]);

  function registerCondition(id, predicate) {
    if (!id || typeof predicate !== "function") throw new Error("Discard condition requires an id and predicate.");
    if (conditions.has(id)) throw new Error(`Duplicate discard condition: ${id}`);
    conditions.set(id, predicate);
  }

  function ruleFor(def, context = {}) {
    const raw = def?.discardRule;
    if (!raw) return null;
    const condition = raw.condition || "always";
    const predicate = conditions.get(condition);
    if (!predicate) throw new Error(`Unknown discard condition: ${condition}`);
    if (!predicate({...context, def})) return null;
    return Object.freeze({
      count: Math.max(1, Math.floor(raw.count || 1)),
      reason: raw.reason || def.name,
      allowProtected: Boolean(raw.allowProtected),
      allowArchived: Boolean(raw.allowArchived)
    });
  }

  function candidates(side, sourceInstance, rule) {
    if (!side || !rule) return [];
    return side.hand.filter(instance => instance !== sourceInstance &&
      (rule.allowProtected || !instance.protected) &&
      (rule.allowArchived || !instance.archive));
  }

  function validate(side, sourceInstance, rule, instances) {
    if (!rule || !Array.isArray(instances) || instances.length !== rule.count) return false;
    if (new Set(instances).size !== instances.length) return false;
    const allowed = new Set(candidates(side, sourceInstance, rule));
    return instances.every(instance => allowed.has(instance));
  }

  function choose(side, sourceInstance, rule) {
    const selected = candidates(side, sourceInstance, rule)
      .sort((a, b) => b.priority - a.priority || b.order - a.order)
      .slice(0, rule.count);
    return selected.length === rule.count ? selected : [];
  }

  function commit(side, sourceInstance, rule, instances) {
    if (!validate(side, sourceInstance, rule, instances)) return [];
    instances.forEach(instance => {
      side.hand.splice(side.hand.indexOf(instance), 1);
      side.discard.push(instance);
    });
    return [...instances];
  }

  global.GameDiscardSelectionSystem = Object.freeze({
    registerCondition,
    ruleFor,
    candidates,
    validate,
    choose,
    commit
  });
})(window);
