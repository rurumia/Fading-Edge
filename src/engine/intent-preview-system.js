(function createIntentPreviewSystem(global) {
  "use strict";

  function targetCell(target) {
    return target?.cell || target?.unit?.cell || (target?.r !== undefined ? target : null);
  }

  function rangeText(def, target) {
    if (!def) return "范围未知";
    if (def.target === "none" || def.target === "overloadChoice" || def.target === "discardArchive") return "不指定战场目标";
    if (def.target === "summon") return "锁定 1 个召唤位置";
    if (["own", "groundOwn", "flying", "enemy"].includes(def.target)) return "锁定 1 个书灵";
    if (["constructSwap"].includes(def.target)) return "锁定 2 个书灵";
    const profile = global.GameSpatialEffectProfiles?.get?.(def.name);
    if (profile?.shape === "circle") return `圆形区域 · 半径 ${profile.radiusU || "?"}U`;
    if (profile?.shape === "vertical") return `纵向区域 · 宽 ${profile.widthU || "?"}U`;
    return targetCell(target) ? "锁定目标附近区域" : "目标范围将在合法位置锁定";
  }

  function reasonText({def, target, meaningful = true, context = null} = {}) {
    if (!meaningful) return "当前计划没有合法目标；执行时将改为牺牲。";
    if (!def) return "敌方已锁定这项行动。";
    if (def.target === "summon") return context?.ownArea < context?.enemyArea
      ? "敌方区域落后，优先部署书灵扩张控制。"
      : "该位置兼顾前线推进与召唤安全。";
    if (def.target === "enemy") return "该目标是当前计划中收益最高的合法敌方书灵。";
    if (["own", "groundOwn", "flying"].includes(def.target)) return "该目标最能利用本牌的强化或位置收益。";
    if (def.target === "none") return "这张牌无需目标，当前资源与局面满足发动条件。";
    if (def.target === "overloadChoice") return target?.payOverload
      ? "敌方资源足够，选择支付过载费用保留下一行动。"
      : "敌方选择保留墨水并承受行动延迟。";
    if (def.target === "discardArchive") return "敌方按既定优先级归档可用弃牌。";
    return "该目标在敌方锁定计划中具有最高公开收益。";
  }

  function dangerShapes(def, target) {
    const center = targetCell(target);
    if (!center) return [];
    const profile = global.GameSpatialEffectProfiles?.get?.(def?.name);
    if (def?.target === "summon") return [{kind: "circle", center, radiusU: 0.82, label: "召唤位置"}];
    if (profile?.shape === "circle") return [{kind: "circle", center, radiusU: profile.radiusU || 1.5, label: "预计影响区域"}];
    if (profile?.shape === "vertical") return [{kind: "vertical", center, widthU: profile.widthU || 10, label: "预计影响区域"}];
    if (["enemy", "own", "groundOwn", "flying"].includes(def?.target)) return [{kind: "circle", center, radiusU: 0.72, label: "锁定目标"}];
    return [];
  }

  function describe({def, target, meaningful = true, context = null} = {}) {
    return Object.freeze({
      reasonText: reasonText({def, target, meaningful, context}),
      rangeText: rangeText(def, target),
      dangerShapes: Object.freeze(dangerShapes(def, target))
    });
  }

  global.GameIntentPreviewSystem = Object.freeze({describe, reasonText, rangeText, dangerShapes});
})(typeof window === "undefined" ? globalThis : window);
