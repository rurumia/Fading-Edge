(function createRunRouteSystem(global) {
  "use strict";

  const SCHEMA_VERSION = 1;
  const TYPE_META = Object.freeze({
    battle: {label: "普通战", risk: "标准对局", reward: "卡牌奖励 · 塔币"},
    elite: {label: "精英战", risk: "敌方获得强化协议", reward: "强化卡牌奖励 · 更多塔币"},
    event: {label: "事件", risk: "结果取决于选择", reward: "资源、卡牌或路线调整"},
    shop: {label: "商店", risk: "消耗塔币", reward: "购买卡牌与卡页整理"},
    rest: {label: "休整", risk: "只能选择一项整备", reward: "精简、塔币或路线情报"},
    boss: {label: "Boss", risk: "稳定性检验协议", reward: "完成观测 · 存在锚点"}
  });

  const TITLE_POOLS = Object.freeze({
    battle: ["未定边界", "漂移回廊", "回声卷轴", "失焦门厅", "星轨侧廊", "墨迹断层"],
    elite: ["边界重压", "静默检验", "逆流守门", "稳定阈值"],
    event: ["未命名的门廊", "边界测量", "雾中的空白基座", "未寄出的邀请", "摇晃的观测窗"],
    shop: ["茜斯忒的临时商店", "迁移中的货架"],
    rest: ["无风平台", "暂稳锚室", "未点燃的壁炉"],
    boss: ["塔心稳定试验"]
  });

  const COLUMN_SPECS = Object.freeze([
    {act: 1, types: ["battle"]},
    {act: 1, types: ["event", "rest"]},
    {act: 1, types: ["battle", "elite"]},
    {act: 2, types: ["battle", "elite"]},
    {act: 2, types: ["shop", "event"]},
    {act: 2, types: ["battle", "rest"]},
    {act: 2, types: ["elite"]},
    {act: 3, types: ["battle"]},
    {act: 3, types: ["event", "rest"]},
    {act: 3, types: ["boss"]}
  ]);

  const ACTS = Object.freeze([
    {id: 1, title: "第一幕 · 落笔", summary: "让第一条可重复路线留在塔中。"},
    {id: 2, title: "第二幕 · 定界", summary: "在漂移空间中建立防御与补给边界。"},
    {id: 3, title: "第三幕 · 稳定试验", summary: "证明新塔能够承受一次完整观测。"}
  ]);

  const STORY_IDS = Object.freeze({
    1: "lin-first-route",
    4: "fine-boundary-survey",
    8: "mist-foundation"
  });

  function seeded(seed) {
    let state = Number(seed) >>> 0;
    return function random() {
      state = (state + 0x6D2B79F5) | 0;
      let value = Math.imul(state ^ state >>> 15, 1 | state);
      value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
      return ((value ^ value >>> 14) >>> 0) / 4294967296;
    };
  }

  function nodeTitle(type, random, columnIndex, optionIndex) {
    const pool = TITLE_POOLS[type];
    const offset = Math.floor(random() * pool.length);
    return pool[(offset + columnIndex + optionIndex) % pool.length];
  }

  function createNode(type, act, columnIndex, optionIndex, random) {
    const meta = TYPE_META[type];
    return {
      id: `route-${columnIndex}-${optionIndex}-${type}`,
      type,
      act,
      title: nodeTitle(type, random, columnIndex, optionIndex),
      label: meta.label,
      risk: meta.risk,
      reward: meta.reward,
      storyId: type === "event" ? STORY_IDS[columnIndex] || null : null
    };
  }

  function generate(seed) {
    const normalizedSeed = Number(seed) >>> 0;
    const random = seeded(normalizedSeed ^ 0x72a4f19b);
    const columns = COLUMN_SPECS.map((spec, columnIndex) => {
      const types = [...spec.types];
      if (types.length > 1 && random() >= 0.5) types.reverse();
      return {
        id: `column-${columnIndex}`,
        index: columnIndex,
        act: spec.act,
        nodes: types.map((type, optionIndex) => createNode(type, spec.act, columnIndex, optionIndex, random))
      };
    });
    return {
      schemaVersion: SCHEMA_VERSION,
      seed: normalizedSeed,
      acts: ACTS.map(act => ({...act})),
      columns,
      currentColumnIndex: 0,
      selectedNodeId: null,
      completedNodeIds: [],
      relicRevealedNodeIds: [],
      relicRevealActs: [],
      history: []
    };
  }

  function findNode(route, nodeId) {
    for (const column of route?.columns || []) {
      const node = column.nodes.find(candidate => candidate.id === nodeId);
      if (node) return node;
    }
    return null;
  }

  function currentColumn(route) {
    return route?.columns?.[route.currentColumnIndex] || null;
  }

  function availableNodes(route) {
    if (!route || route.selectedNodeId) {
      const selected = findNode(route, route?.selectedNodeId);
      return selected ? [selected] : [];
    }
    return currentColumn(route)?.nodes || [];
  }

  function selectedNode(route) {
    return findNode(route, route?.selectedNodeId) || null;
  }

  function selectNode(route, nodeId) {
    if (!route || routeComplete(route)) return false;
    if (route.selectedNodeId) return route.selectedNodeId === nodeId;
    if (!availableNodes(route).some(node => node.id === nodeId)) return false;
    route.selectedNodeId = nodeId;
    return true;
  }

  function completeSelectedNode(route, outcome = {}) {
    const node = selectedNode(route);
    if (!node) return false;
    if (!route.completedNodeIds.includes(node.id)) route.completedNodeIds.push(node.id);
    route.history.push({
      nodeId: node.id,
      type: node.type,
      act: node.act,
      columnIndex: route.currentColumnIndex,
      ...outcome
    });
    route.selectedNodeId = null;
    route.currentColumnIndex += 1;
    return true;
  }

  function routeComplete(route) {
    return Boolean(route && route.currentColumnIndex >= route.columns.length);
  }

  function normalize(raw, seed) {
    const base = generate(raw?.seed ?? seed);
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.columns)) return base;
    const validShape = raw.columns.length === base.columns.length && raw.columns.every((column, index) =>
      Array.isArray(column?.nodes) && column.nodes.length === base.columns[index].nodes.length &&
      column.nodes.every(node => TYPE_META[node?.type])
    );
    if (!validShape) return base;
    const currentColumnIndex = Math.max(0, Math.min(raw.columns.length, Number(raw.currentColumnIndex) || 0));
    const completedNodeIds = [...new Set(Array.isArray(raw.completedNodeIds) ? raw.completedNodeIds : [])]
      .filter(id => findNode(raw, id));
    const selected = findNode(raw, raw.selectedNodeId);
    const selectedInCurrent = selected && raw.columns[currentColumnIndex]?.nodes?.some(node => node.id === selected.id);
    return {
      schemaVersion: SCHEMA_VERSION,
      seed: Number(raw.seed) >>> 0,
      acts: ACTS.map(act => ({...act})),
      columns: raw.columns.map((column, index) => ({
        id: String(column.id || `column-${index}`),
        index,
        act: Number(column.act) || base.columns[index].act,
        nodes: column.nodes.map(node => ({...node, ...TYPE_META[node.type], title: String(node.title || TYPE_META[node.type].label)}))
      })),
      currentColumnIndex,
      selectedNodeId: selectedInCurrent ? selected.id : null,
      completedNodeIds,
      relicRevealedNodeIds:[...new Set(Array.isArray(raw.relicRevealedNodeIds)?raw.relicRevealedNodeIds:[])].filter(id=>findNode(raw,id)),
      relicRevealActs:[...new Set(Array.isArray(raw.relicRevealActs)?raw.relicRevealActs:[])].map(Number).filter(id=>id>=1&&id<=3),
      history: Array.isArray(raw.history) ? raw.history.filter(item => findNode(raw, item?.nodeId)) : []
    };
  }

  function enumeratePaths(route) {
    if (!route?.columns?.length) return [];
    return route.columns.reduce((paths, column) => {
      const next = [];
      for (const path of paths) for (const node of column.nodes) next.push([...path, node]);
      return next;
    }, [[]]);
  }

  function validate(route) {
    const issues = [];
    if (!route || route.columns?.length !== COLUMN_SPECS.length) issues.push("route-column-count");
    const paths = enumeratePaths(route);
    for (const path of paths) {
      const battles = path.filter(node => ["battle", "elite", "boss"].includes(node.type)).length;
      const nonBattles = path.length - battles;
      if (battles < 6 || battles > 7) issues.push("battle-count");
      if (nonBattles < 3 || nonBattles > 4) issues.push("nonbattle-count");
      if (path.at(-1)?.type !== "boss") issues.push("missing-final-boss");
      if (path.some((node, index) => index >= 2 && [node.type, path[index - 1].type, path[index - 2].type]
        .every(type => ["event", "shop", "rest"].includes(type)))) issues.push("three-nonbattle-chain");
    }
    return {valid: issues.length === 0, issues: [...new Set(issues)], paths: paths.length};
  }

  global.GameRunRouteSystem = Object.freeze({
    SCHEMA_VERSION,
    TYPE_META,
    ACTS,
    generate,
    normalize,
    findNode,
    currentColumn,
    availableNodes,
    selectedNode,
    selectNode,
    completeSelectedNode,
    routeComplete,
    enumeratePaths,
    validate
  });
})(typeof window === "undefined" ? globalThis : window);
