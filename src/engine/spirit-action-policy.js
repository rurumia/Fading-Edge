(function createSpiritActionPolicy(global) {
  "use strict";

  const ITEM_VALUES = Object.freeze({
    "weapon-module":9,"shelter-umbrella":8,"warp-beacon":7,"ink-bomb":7,
    "fine-circle":6,"copier":6,"ink-bottle":5,"recycler":5,"release-beast":6
  });

  function movementOf(unit, movementFor) {
    if (typeof movementFor === "function") return Math.max(0, Number(movementFor(unit)) || 0);
    return Math.max(0, Number(unit.move) || 0) + Math.max(0, Number(unit.permanentMove) || 0);
  }

  function roleFit(unit, item) {
    const strategy = global.GameSpiritActionStrategies?.normalize(unit.actionLogic || unit.ai) || unit.actionLogic || unit.ai;
    let score = strategy === "item" ? 12 : strategy === "aggressive" ? 2 : 0;
    if (item.typeId === "weapon-module") score += strategy === "aggressive" || (unit.attack || 0) >= 2 ? 5 : 0;
    if (item.typeId === "shelter-umbrella") score += Math.max(0, 5 - (unit.hp || 0));
    if (item.typeId === "warp-beacon") score += Math.max(0, 4 - movementOf(unit));
    if (item.typeId === "fine-circle") score += strategy === "well" || strategy === "support" ? 3 : 0;
    if (item.typeId === "release-beast") score += strategy === "expand" || strategy === "frontline" ? 2 : 0;
    return score;
  }

  function assignItemSeekers(battle, context = {}) {
    const distance = context.distance;
    if (typeof distance !== "function") return new Map();
    const hasTag = typeof context.hasTag === "function" ? context.hasTag : (unit, tag) => unit.tags?.includes(tag);
    const assignments = new Map();
    const items = battle?.temporaryItems || [];
    for (const owner of [1, 2]) {
      const units = (battle?.units || []).filter(unit => !unit.dead && unit.owner === owner && !unit.neutralBeast);
      const activeUnits = units.filter(unit => !unit.resource && !hasTag(unit, "陷阱") && movementOf(unit, context.movementFor) > 0);
      const seekerLimit = Math.min(items.length, activeUnits.length >= 6 ? 2 : 1);
      if (!seekerLimit) continue;
      const pairs = [];
      for (const item of items) {
        for (const unit of units) {
          const holding = item.claimantUnitId === unit.id;
          if (item.claimantUnitId && item.claimOwner === owner && !holding) continue;
          if (hasTag(unit, "陷阱") || (!holding && unit.resource)) continue;
          const movement = movementOf(unit, context.movementFor);
          if (!holding && movement <= 0) continue;
          const itemDistance = distance(unit.cell, item.cell);
          const maxPursuit = Math.max(6, movement * 2 + 2);
          if (!holding && itemDistance > maxPursuit) continue;
          const value = ITEM_VALUES[item.typeId] || 5;
          const score = (holding ? 1000 : 0) + value * 10 + roleFit(unit, item) * 4 - itemDistance * 5;
          pairs.push({unit, item, score, distance:itemDistance, holding});
        }
      }
      pairs.sort((left, right) => right.score - left.score || Number(right.holding) - Number(left.holding) ||
        left.distance - right.distance || (left.unit.birth || left.unit.id) - (right.unit.birth || right.unit.id) ||
        String(left.item.id).localeCompare(String(right.item.id)));
      const assignedItems = new Set();
      let ownerAssignments = 0;
      for (const pair of pairs) {
        if (ownerAssignments >= seekerLimit) break;
        if (assignments.has(pair.unit.id) || assignedItems.has(pair.item.id)) continue;
        assignments.set(pair.unit.id, Object.freeze({
          owner, unitId:pair.unit.id, itemId:pair.item.id, item:pair.item,
          holding:pair.holding, value:ITEM_VALUES[pair.item.typeId] || 5
        }));
        assignedItems.add(pair.item.id);
        ownerAssignments++;
      }
    }
    return assignments;
  }

  function intentFor(unit, assignments) {
    return assignments?.get(unit?.id) || null;
  }

  function scorePlan({unit, plan, intent, baseScore, metrics, distance}) {
    const attack = metrics?.attack || null;
    const strategy = global.GameSpiritActionStrategies?.normalize(unit.actionLogic || unit.ai) || unit.actionLogic || unit.ai;
    let tacticalTier = 1;
    let tacticalReason = global.GameSpiritActionStrategies?.definition(strategy)?.name || "职责行动";
    if (attack?.kill) { tacticalTier = 7; tacticalReason = "击杀机会"; }
    else if ((strategy === "avoid" || strategy === "survival") && metrics?.enemyIsClose) {
      tacticalTier = 6;
      tacticalReason = metrics.threatMargin >= 0 ? "脱离威胁" : "降低受击风险";
    } else if (strategy === "aggressive" && attack) {
      tacticalTier = 6;
      tacticalReason = "攻击机会";
    } else if (attack) {
      tacticalTier = 4;
      tacticalReason = "有利交战";
    }

    let itemTier = 0;
    let itemScore = [];
    if (intent?.item && typeof distance === "function") {
      const before = distance(unit.cell, intent.item.cell);
      const after = distance(plan.cell, intent.item.cell);
      const adjacent = after <= 1;
      const progress = before - after;
      itemTier = intent.holding && adjacent ? 5 : adjacent ? 3 : progress > 0 ? 2 : 0;
      itemScore = [adjacent ? 1 : 0, intent.holding ? 1 : 0, progress, -after, intent.value];
    }

    if (itemTier > tacticalTier) {
      const name = global.GameMapItemSystem?.get(intent.item.typeId)?.name || "临时物品";
      return Object.freeze({score:[itemTier, ...itemScore, ...baseScore], reason:`临时物品任务：${name}`, itemDominant:true});
    }
    return Object.freeze({score:[tacticalTier, ...baseScore, ...itemScore], reason:tacticalReason, itemDominant:false});
  }

  global.GameSpiritActionPolicy = Object.freeze({ITEM_VALUES, assignItemSeekers, intentFor, scorePlan});
})(typeof window === "undefined" ? globalThis : window);
