(function createAIStrategyRegistry(global) {
  "use strict";

  const strategies = new Map();
  const fallback = Object.freeze({
    cardScore: () => [0],
    targetScore: () => [0],
    keepScore: () => 0,
    shouldUseSkill: () => false
  });

  function register(role, strategy) {
    if (!role || !strategy) throw new Error("AI strategy requires a role and implementation.");
    if (strategies.has(role)) throw new Error(`Duplicate AI strategy: ${role}`);
    strategies.set(role, Object.freeze({...fallback, ...strategy, role}));
  }

  function get(role) {
    return strategies.get(role) || fallback;
  }

  function ids() {
    return [...strategies.keys()];
  }

  function compareScores(left = [], right = []) {
    const size = Math.max(left.length, right.length);
    for (let index = 0; index < size; index++) {
      const difference = (right[index] || 0) - (left[index] || 0);
      if (difference) return difference;
    }
    return 0;
  }

  global.GameAIStrategyRegistry = Object.freeze({register, get, ids, compareScores});
})(window);
