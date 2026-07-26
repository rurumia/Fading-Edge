(function createSpiritActionStrategies(global) {
  "use strict";

  const DEFINITIONS = Object.freeze([
    Object.freeze({id:"expand",name:"边界扩张",description:"优先铺开新墨迹、寻找未控制边界，并兼顾己方墨井。",usesFrontier:true}),
    Object.freeze({id:"aggressive",name:"主动进攻",description:"优先制造击杀和有利交战，随后向最近敌方书灵逼近。"}),
    Object.freeze({id:"avoid",name:"谨慎避战",description:"受到威胁时先脱离敌方攻击范围，安全时再铺色和占井。"}),
    Object.freeze({id:"guard",name:"协同护卫",description:"维持与无人机或友方核心的协同距离，避免阵型脱节。"}),
    Object.freeze({id:"item",name:"争抢资源",description:"主动承担临时物品任务；遇到必杀或致命威胁时仍会改变计划。"}),
    Object.freeze({id:"well",name:"墨井控制",description:"优先包围中立或敌方墨井，并留在可持续推进占领的位置。",usesFrontier:true}),
    Object.freeze({id:"frontline",name:"前线推进",description:"沿最短路线压向敌方领地，持续把双方交界线向前推移。",usesFrontier:true}),
    Object.freeze({id:"intercept",name:"后排拦截",description:"优先截击进入己方半场、接近资源书灵或威胁后排的敌人。"}),
    Object.freeze({id:"survival",name:"生存优先",description:"保持安全距离并回到己方控制区，适合低耐久或关键书灵。"}),
    Object.freeze({id:"support",name:"核心支援",description:"靠近资源书灵、受损友军或协同目标，以阵型收益优先。"})
  ]);
  const BY_ID = new Map(DEFINITIONS.map(definition => [definition.id, definition]));
  const ALIASES = Object.freeze({aggressive:"aggressive",avoid:"avoid",guard:"guard",expand:"expand"});

  function normalize(id, fallback = "expand") {
    const candidate = ALIASES[id] || id;
    return BY_ID.has(candidate) ? candidate : (BY_ID.has(fallback) ? fallback : "expand");
  }

  function definition(id) {
    return BY_ID.get(normalize(id)) || BY_ID.get("expand");
  }

  function options() {
    return DEFINITIONS.map(item => ({...item}));
  }

  function score(id, metrics) {
    const m = metrics;
    switch (normalize(id)) {
      case "aggressive":
        return [m.attack ? 1 : 0, m.attack ? m.attack.kill : m.enemyApproach,
          m.attack ? m.attack.survive : m.frontierProgress,
          m.attack ? m.attack.netDamage : m.depth, m.newPaint, -m.crystalWaste, -m.pathLength];
      case "avoid":
        return m.enemyIsClose
          ? [m.threatMargin >= 0 ? 1 : 0, m.threatMargin, m.friendlyArea, m.areaDistance,
            m.wellApproach, m.newPaint, -m.crystalWaste, -m.pathLength]
          : [m.wellApproach, m.newPaint, m.frontierProgress, m.friendlyArea, -m.crystalWaste, -m.pathLength];
      case "guard":
        return [m.guardTargets ? 1 : 0, m.guardDistance <= 3 ? 1 : 0, m.guardApproach,
          -m.guardDistance, m.newPaint, m.wellExpansion, -m.crystalWaste, -m.pathLength];
      case "item":
        return [m.attack?.kill || 0, m.itemAssigned ? 1 : 0, m.newPaint, m.frontierProgress,
          m.wellExpansion, -m.crystalWaste, -m.pathLength];
      case "well":
        return [m.wellExpansion, m.wellApproach, m.newPaint, m.frontierProgress,
          m.threatMargin, -m.crystalWaste, -m.pathLength];
      case "frontline":
        return [m.frontierProgress, m.depth, m.newPaint, m.enemyApproach,
          m.wellExpansion, -m.crystalWaste, -m.pathLength];
      case "intercept":
        return [m.interceptAttack ? 1 : 0, m.interceptAttack ? m.interceptAttack.kill : m.interceptApproach,
          m.interceptAttack ? m.interceptAttack.netDamage : -m.interceptDistance,
          m.friendlyArea, m.newPaint, -m.crystalWaste, -m.pathLength];
      case "survival":
        return [m.threatMargin >= 0 ? 1 : 0, m.threatMargin, m.friendlyArea,
          m.areaDistance, m.newPaint, m.wellExpansion, -m.crystalWaste, -m.pathLength];
      case "support":
        return [m.supportTargets ? 1 : 0, m.supportDistance <= 3 ? 1 : 0,
          m.supportApproach, -m.supportDistance, m.friendlyArea, m.newPaint,
          m.wellExpansion, -m.crystalWaste, -m.pathLength];
      default:
        return [m.newPaint, m.wellExpansion, m.frontierProgress,
          m.friendlyArea, -m.crystalWaste, -m.pathLength];
    }
  }

  global.GameSpiritActionStrategies = Object.freeze({definitions: DEFINITIONS, options, normalize, definition, score});
})(typeof window === "undefined" ? globalThis : window);
