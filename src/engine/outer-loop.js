(function createOuterLoopSystem(global) {
  "use strict";

  const SCHEMA_VERSION = 8;
  const WORKSHOP_COST = 60;
  const DEFAULT_PROTOCOL = "observer";
  const UNLOCKED_PROTOCOL = "tailwind-chart";
  const FACILITY_IDS = ["centralHall", "battleSandbox", "aetherRefinery", "astralObservatory", "boundaryDefense"];

  function unique(values) {
    return [...new Set(Array.isArray(values) ? values : [])];
  }

  function nonNegative(value) {
    return Math.max(0, Number(value) || 0);
  }

  function allProtocolIds() {
    const ids = global.GameOuterLoopContent?.protocols?.map(item => item.id) || [DEFAULT_PROTOCOL];
    return unique([DEFAULT_PROTOCOL, ...ids]);
  }

  function createProfile(roleIds) {
    const memories = Object.fromEntries(roleIds.map(id => [id, 0]));
    return {
      schemaVersion: SCHEMA_VERSION,
      anchors: 0,
      resources: {anchors: 0, research: 0, fragments: 0},
      memories,
      facilities: {
        centralHall: 1,
        battleSandbox: 0,
        aetherRefinery: 0,
        astralObservatory: 0,
        boundaryDefense: 0,
        inkWorkshop: 0
      },
      ownedArtifacts: [],
      unlockedProtocols: allProtocolIds(),
      readDialogues: [],
      discoveredEventIds: [],
      unlockedKnowledge: [],
      unlockedMemories: [],
      unlockedProofs: [],
      battleArchive: [],
      runArchive: [],
      challengeRecords: [],
      unlockedAchievements: [],
      foundation: global.GameTowerFoundationSystem?.createState() || {version:1,completedChapterIds:[]},
      trace: global.GameTraceEvidenceSystem?.createState() || {version:1,completedChapterIds:[],evidenceIds:[],confirmedConclusionIds:[],traceBossVictories:0},
      selfProof: global.GameSelfProofSystem?.createState() || {version:1,completedChapterIds:[],confirmedConditionIds:[],endingIds:[],towerStable:false,freeExpedition:false,genesisProject:{status:"locked",startedAtRun:null}},
      observationSettings: {mode:"standard",depth:"surface",challengeDepth:0},
      presentationSettings: global.GamePresentationSettingsSystem?.normalize() || {},
      narrativeHistory: [],
      releaseMetrics: {battles:[],shops:[]},
      stats: {runs: 0, victories: 0, defeats: 0}
    };
  }

  function normalizeProfile(raw, roleIds) {
    const base = createProfile(roleIds);
    if (!raw || typeof raw !== "object") return base;
    const oldWorkshop = nonNegative(raw.facilities?.inkWorkshop);
    const resources = {
      anchors: nonNegative(raw.resources?.anchors ?? raw.anchors),
      research: nonNegative(raw.resources?.research),
      fragments: nonNegative(raw.resources?.fragments)
    };
    const facilities = {...base.facilities};
    for (const id of FACILITY_IDS) facilities[id] = Math.min(4, nonNegative(raw.facilities?.[id]));
    facilities.centralHall = Math.max(1, facilities.centralHall);
    facilities.aetherRefinery = Math.max(facilities.aetherRefinery, oldWorkshop > 0 ? 1 : 0);
    facilities.inkWorkshop = facilities.aetherRefinery;
    const memories = {...base.memories};
    for (const id of roleIds) memories[id] = nonNegative(raw.memories?.[id]);
    const normalized = {
      ...base,
      schemaVersion: SCHEMA_VERSION,
      anchors: resources.anchors,
      resources,
      memories,
      facilities,
      ownedArtifacts: unique(raw.ownedArtifacts),
      unlockedProtocols: unique([...allProtocolIds(), ...(raw.unlockedProtocols || [])]),
      readDialogues: unique(raw.readDialogues),
      discoveredEventIds: unique(raw.discoveredEventIds),
      unlockedKnowledge: unique(raw.unlockedKnowledge),
      unlockedMemories: unique(raw.unlockedMemories),
      unlockedProofs: unique(raw.unlockedProofs),
      battleArchive: (Array.isArray(raw.battleArchive) ? raw.battleArchive : []).slice(-30),
      runArchive:(Array.isArray(raw.runArchive)?raw.runArchive:[]).slice(-20),
      challengeRecords:(Array.isArray(raw.challengeRecords)?raw.challengeRecords:[]).slice(-60),
      unlockedAchievements:unique(raw.unlockedAchievements),
      foundation: global.GameTowerFoundationSystem?.normalizeState(raw.foundation, {...base, facilities, stats:raw.stats}, raw) || base.foundation,
      trace: global.GameTraceEvidenceSystem?.normalizeState(raw.trace) || base.trace,
      selfProof: global.GameSelfProofSystem?.normalizeState(raw.selfProof) || base.selfProof,
      observationSettings: {...base.observationSettings},
      presentationSettings: global.GamePresentationSettingsSystem?.normalize(raw.presentationSettings) || {...base.presentationSettings},
      narrativeHistory: (Array.isArray(raw.narrativeHistory) ? raw.narrativeHistory : []).slice(-80),
      releaseMetrics: {
        battles:(Array.isArray(raw.releaseMetrics?.battles)?raw.releaseMetrics.battles:[]).slice(-120),
        shops:(Array.isArray(raw.releaseMetrics?.shops)?raw.releaseMetrics.shops:[]).slice(-60)
      },
      stats: {
        runs: nonNegative(raw.stats?.runs),
        victories: nonNegative(raw.stats?.victories),
        defeats: nonNegative(raw.stats?.defeats)
      }
    };
    if (global.GameTowerFoundationSystem) normalized.foundation = global.GameTowerFoundationSystem.normalizeState(raw.foundation, normalized, raw);
    if (global.GameTraceEvidenceSystem) {
      normalized.trace=global.GameTraceEvidenceSystem.normalizeState(raw.trace);
      normalized.observationSettings=global.GameTraceEvidenceSystem.normalizeSettings(raw.observationSettings,normalized);
    }
    if(global.GameSelfProofSystem)normalized.selfProof=global.GameSelfProofSystem.normalizeState(raw.selfProof);
    normalized.observationSettings.challengeDepth=global.GameObservationChallengeSystem?.normalizeDepth(normalized,raw.observationSettings?.challengeDepth)||0;
    global.GameNarrativeKnowledgeSystem?.evaluate(normalized);
    global.GameFormalArchiveSystem?.ensure(normalized);
    global.GameFormalArchiveSystem?.evaluateAchievements(normalized);
    return normalized;
  }

  function syncAnchors(profile) {
    const anchors = nonNegative(profile.resources?.anchors ?? profile.anchors);
    profile.resources = {...profile.resources, anchors};
    profile.anchors = anchors;
    profile.facilities.inkWorkshop = profile.facilities.aetherRefinery;
  }

  function createRun({role, protocol = DEFAULT_PROTOCOL, deck = [], seed = Date.now(), id = null, mode = "minimal", observationMode="standard", observationDepth="surface", challengeDepth=0} = {}) {
    if (!role) throw new Error("A role is required to create a run.");
    const normalizedSeed = Number(seed) >>> 0;
    const routeMode = mode === "route" && global.GameRunRouteSystem;
    return {
      schemaVersion: SCHEMA_VERSION,
      id: id || `run-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      seed: normalizedSeed,
      role,
      protocol,
      observationMode:observationMode==="narrative"?"narrative":"standard",
      observationDepth:observationDepth==="trace"?"trace":"surface",
      challengeDepth:global.GameObservationChallengeSystem?.clampDepth(challengeDepth)||0,
      facilityLevels: {},
      deck: [...deck],
      mode: routeMode ? "route" : "minimal",
      phase: routeMode ? "route" : "opponent",
      route: routeMode ? global.GameRunRouteSystem.generate(normalizedSeed) : null,
      battleIndex: 0,
      encounteredOpponentIds: [],
      opponentHistory: [],
      currentOpponentId: null,
      battleHistory: [],
      eventsCompleted: 0,
      eventIds: [],
      eventChoices: [],
      resolvedEventKeys: [],
      currency: 35,
      research: 0,
      fragments: 0,
      artifacts: [],
      initialDeckSnapshot:[...deck],
      mechanismSources: [],
      rewardCards: [],
      rewardHistory: [],
      eliteArtifactHistory: [],
      latestEliteArtifactReward: null,
      purchases: [],
      shopStock: null,
      shopServiceUsed: false,
      routeIntelPurchased: false,
      restHistory: [],
      outcome: null,
      endingId:null,
      campaignStage:"foundation",
      selfProof:{active:false,finalTrial:false,endingId:null},
      settlement: null,
      facilityHandled: false,
      scheduledDialogues: null,
      completedDialogueIds: [],
      visitedRoomIds: []
    };
  }

  function normalizeRun(raw, roleIds) {
    if (!raw || typeof raw !== "object" || !roleIds.includes(raw.role)) return null;
    const phase = String(raw.phase || "opponent");
    const mode = raw.mode === "route" && global.GameRunRouteSystem ? "route" : "minimal";
    const base = createRun({
      role:raw.role,protocol:raw.protocol,deck:raw.deck,seed:raw.seed,id:raw.id,mode,
      observationMode:raw.observationMode,observationDepth:raw.observationDepth,challengeDepth:raw.challengeDepth
    });
    return {
      ...base,
      ...raw,
      schemaVersion: SCHEMA_VERSION,
      mode,
      observationMode:raw.observationMode==="narrative"?"narrative":"standard",
      observationDepth:raw.observationDepth==="trace"?"trace":"surface",
      challengeDepth:global.GameObservationChallengeSystem?.clampDepth(raw.challengeDepth)||0,
      seed: Number(raw.seed) >>> 0,
      route: mode === "route" ? global.GameRunRouteSystem.normalize(raw.route, raw.seed) : null,
      battleIndex: Math.max(0, Math.min(mode === "route" ? 7 : 4, Number(raw.battleIndex) || 0)),
      encounteredOpponentIds: unique(raw.encounteredOpponentIds).filter(id => roleIds.includes(id)),
      opponentHistory: (Array.isArray(raw.opponentHistory) ? raw.opponentHistory : raw.battleHistory?.map(item => item.opponentId) || []).filter(id => roleIds.includes(id)),
      currentOpponentId: roleIds.includes(raw.currentOpponentId) ? raw.currentOpponentId : null,
      battleHistory: Array.isArray(raw.battleHistory) ? raw.battleHistory : [],
      eventsCompleted: nonNegative(raw.eventsCompleted),
      eventIds: unique(raw.eventIds),
      eventChoices: Array.isArray(raw.eventChoices) ? raw.eventChoices : [],
      resolvedEventKeys: unique(raw.resolvedEventKeys),
      currency: nonNegative(raw.currency),
      research: nonNegative(raw.research),
      fragments: nonNegative(raw.fragments),
      artifacts: (Array.isArray(raw.artifacts) ? raw.artifacts : []).map(item => typeof item === "string" ? {id: item, level: 1} : {...item, level: Math.max(1, Math.min(3, Number(item.level) || 1))}),
      initialDeckSnapshot:Array.isArray(raw.initialDeckSnapshot)?[...raw.initialDeckSnapshot]:[...base.deck],
      mechanismSources: (Array.isArray(raw.mechanismSources) ? raw.mechanismSources : []).filter(item => item?.id && item?.hooks).map(item => ({id:item.id,level:Math.max(1,Number(item.level)||1),hooks:item.hooks})),
      facilityLevels: raw.facilityLevels && typeof raw.facilityLevels === "object" ? {...raw.facilityLevels} : {},
      rewardCards: unique(raw.rewardCards),
      rewardHistory: Array.isArray(raw.rewardHistory) ? raw.rewardHistory : [],
      eliteArtifactHistory: Array.isArray(raw.eliteArtifactHistory) ? raw.eliteArtifactHistory : [],
      latestEliteArtifactReward: raw.latestEliteArtifactReward && typeof raw.latestEliteArtifactReward === "object" ? raw.latestEliteArtifactReward : null,
      purchases: Array.isArray(raw.purchases) ? raw.purchases : [],
      shopStock: raw.shopStock && typeof raw.shopStock === "object" ? raw.shopStock : null,
      shopServiceUsed: Boolean(raw.shopServiceUsed),
      routeIntelPurchased: Boolean(raw.routeIntelPurchased),
      restHistory: Array.isArray(raw.restHistory) ? raw.restHistory : [],
      endingId:global.GameSelfProofContent?.endingFor(raw.endingId)?raw.endingId:null,
      campaignStage:["foundation","trace","self-proof-preparation","self-proof","free-expedition"].includes(raw.campaignStage)?raw.campaignStage:"foundation",
      selfProof:raw.selfProof&&typeof raw.selfProof==="object"?{...base.selfProof,...raw.selfProof}:base.selfProof,
      scheduledDialogues: raw.scheduledDialogues && typeof raw.scheduledDialogues === "object" ? raw.scheduledDialogues : null,
      completedDialogueIds: unique(raw.completedDialogueIds),
      visitedRoomIds: unique(raw.visitedRoomIds),
      phase
    };
  }

  function availableOpponents(state, roleIds) {
    if (state.currentOpponentId) return [state.currentOpponentId];
    if (state.mode === "route") {
      const history = Array.isArray(state.opponentHistory) ? state.opponentHistory : [];
      const counts = Object.fromEntries(roleIds.map(id => [id, history.filter(item => item === id).length]));
      const minimum = Math.min(...Object.values(counts));
      let candidates = roleIds.filter(id => counts[id] === minimum);
      const previous = history.at(-1);
      if (candidates.length > 1 && candidates.includes(previous)) candidates = candidates.filter(id => id !== previous);
      return candidates;
    }
    return roleIds.filter(id => !state.encounteredOpponentIds.includes(id));
  }

  function currentRouteNode(state) {
    return state?.mode === "route" ? global.GameRunRouteSystem?.selectedNode(state.route) || null : null;
  }

  function selectRouteNode(state, nodeId) {
    if (state?.mode !== "route" || state.phase !== "route") return false;
    if (!global.GameRunRouteSystem.selectNode(state.route, nodeId)) return false;
    const node = currentRouteNode(state);
    state.phase = ["battle", "elite", "boss"].includes(node.type) ? "opponent" : node.type;
    return true;
  }

  function completeRouteNode(state, outcome = {}) {
    if (state?.mode !== "route" || !currentRouteNode(state)) return false;
    const completedNode=currentRouteNode(state);
    if (!global.GameRunRouteSystem.completeSelectedNode(state.route, outcome)) return false;
    const hooks=global.GameOuterProgressionSystem?.combinedEffects(state).relicHooks;
    const reveal=global.GameRelicMechanismSystem?.entries(hooks,"routeNodeComplete").find(entry=>entry.action==="revealNextNode");
    if(reveal&&!state.route.relicRevealActs.includes(completedNode.act)){
      const types=new Set(state.route.history.filter(item=>item.act===completedNode.act).map(item=>item.type));
      if(types.size>=Math.max(1,Number(reveal.differentTypes)||3)){
        const nextColumn=state.route.columns[state.route.currentColumnIndex+1]||state.route.columns[state.route.currentColumnIndex];
        const target=nextColumn?.nodes?.[0];
        if(target&&!state.route.relicRevealedNodeIds.includes(target.id))state.route.relicRevealedNodeIds.push(target.id);
        state.route.relicRevealActs.push(completedNode.act);
      }
    }
    state.phase = global.GameRunRouteSystem.routeComplete(state.route) ? "summary" : "route";
    return true;
  }

  function lockOpponent(state, opponentId, roleIds) {
    if (state.phase !== "opponent" && state.phase !== "battle") return false;
    if (state.currentOpponentId) return state.currentOpponentId === opponentId;
    if (!availableOpponents(state, roleIds).includes(opponentId)) return false;
    state.currentOpponentId = opponentId;
    state.phase = "battle";
    return true;
  }

  function isBossBattle(state) {
    return state.mode === "route" ? currentRouteNode(state)?.type === "boss" : state.battleIndex === 3;
  }

  function isEliteBattle(state) {
    return state.mode === "route" && currentRouteNode(state)?.type === "elite";
  }

  function battleSeed(state) {
    const opponentHash = [...String(state.currentOpponentId || "")].reduce((value, character) => Math.imul(value ^ character.charCodeAt(0), 16777619), 2166136261);
    return (state.seed ^ Math.imul(state.battleIndex + 1, 0x45d9f3b) ^ opponentHash) >>> 0;
  }

  function completeBattle(state, won) {
    if (state.phase !== "battle" || !state.currentOpponentId) return false;
    const opponentId = state.currentOpponentId;
    const boss = isBossBattle(state);
    const elite = isEliteBattle(state);
    const nodeId = currentRouteNode(state)?.id || null;
    const finalTrial=Boolean(boss&&state.selfProof?.finalTrial);
    state.battleHistory.push({opponentId, won: Boolean(won), boss, elite, specialBoss:Boolean(boss&&state.observationDepth==="trace"&&!finalTrial), finalTrial, nodeId, index: state.battleIndex, seed: battleSeed(state)});
    if (!won) {
      state.outcome = "defeat";
      state.phase = "summary";
      return true;
    }
    if (!state.encounteredOpponentIds.includes(opponentId)) state.encounteredOpponentIds.push(opponentId);
    state.opponentHistory.push(opponentId);
    state.currentOpponentId = null;
    state.battleIndex += 1;
    if (boss) {
      if (state.mode === "route") global.GameRunRouteSystem.completeSelectedNode(state.route, {won: true, opponentId});
      if(finalTrial){
        state.outcome=null;
        state.phase="ending";
      }else{
        state.outcome = "victory";
        state.phase = "summary";
      }
    } else {
      const effects = global.GameOuterProgressionSystem?.combinedEffects(state) || {};
      state.currency += (elite ? 60 : 40) + (elite ? effects.eliteCurrency || 0 : effects.battleCurrency || 0);
      state.phase = "reward";
      if(elite)global.GameOuterProgressionSystem?.grantEliteArtifact(state);
    }
    return true;
  }

  function completeReward(state) {
    if (state.phase !== "reward") return false;
    if (state.mode === "route") return completeRouteNode(state, {won: true, reward: state.rewardHistory.at(-1) || null});
    state.phase = "event";
    return true;
  }

  function completeEvent(state, choice = null) {
    if (state.phase !== "event" || (state.mode !== "route" && state.eventsCompleted >= 3)) return false;
    state.eventChoices.push(choice);
    state.eventsCompleted += 1;
    if (state.mode === "route") return completeRouteNode(state, {choice});
    state.phase = state.eventsCompleted === 3 ? "shop" : "opponent";
    return true;
  }

  function completeShop(state) {
    if (state.phase !== "shop") return false;
    if (state.mode === "route") return completeRouteNode(state, {purchases: [...state.purchases]});
    state.phase = "opponent";
    return true;
  }

  function completeRest(state, choice = null) {
    if (state.phase !== "rest" || state.mode !== "route") return false;
    return completeRouteNode(state, {choice});
  }

  function applySettlement(state, profile) {
    if (state.phase !== "summary" && !state.settlement) return null;
    if (state.settlement) return state.settlement;
    const effects = global.GameOuterProgressionSystem?.combinedEffects(state) || {};
    const baseAnchors = state.outcome === "victory" ? 100 : 35 + state.battleIndex * 10;
    const minimum = profile.facilities.aetherRefinery > 0 ? 0 : WORKSHOP_COST;
    const anchorGain = Math.max(minimum, Math.round(baseAnchors * (effects.anchorMultiplier || 1)));
    const settlementContext={outcome:state.outcome,eventsAtLeast3:state.eventsCompleted>=3};
    const relicMemory=global.GameRelicMechanismSystem?.applyNumber(effects.relicHooks,"settlement",0,settlementContext)||0;
    const deckUnchanged=JSON.stringify(state.initialDeckSnapshot||[])===JSON.stringify(state.deck||[]);
    const relicAnchors=global.GameRelicMechanismSystem?.applyNumber(effects.relicHooks,"battleEnd",0,{boss:true,won:state.outcome==="victory",deckUnchanged})||0;
    const memoryGain = (state.outcome === "victory" ? 3 : 1) + (effects.memoryGain || 0)+relicMemory;
    syncAnchors(profile);
    profile.resources.anchors += anchorGain+relicAnchors;
    profile.resources.research += nonNegative(state.research);
    profile.resources.fragments += nonNegative(state.fragments);
    profile.memories[state.role] = (profile.memories[state.role] || 0) + memoryGain;
    profile.stats.runs += 1;
    if (state.outcome === "victory") profile.stats.victories += 1;
    else profile.stats.defeats += 1;
    profile.ownedArtifacts = unique([...profile.ownedArtifacts, ...state.artifacts.map(item => item.id)]);
    profile.battleArchive = [...profile.battleArchive, ...state.battleHistory.map(item => ({...item, runId: state.id, role: state.role}))].slice(-30);
    syncAnchors(profile);
    global.GameOuterProgressionSystem?.unlockProfileContent(profile, state.role);
    for (const choice of state.eventChoices || []) {
      if (choice?.eventId) {
        global.GameNarrativeKnowledgeSystem?.recordEvent(profile, choice.eventId);
        global.GameTraceEvidenceSystem?.recordEvent(profile, choice.eventId);
      }
    }
    if(state.outcome==="victory"&&state.battleHistory.some(item=>item.specialBoss&&item.won))global.GameTraceEvidenceSystem?.recordTraceBossVictory(profile);
    if(state.outcome==="victory"&&state.endingId)global.GameSelfProofSystem?.applyRunResult(profile,state);
    global.GameNarrativeKnowledgeSystem?.evaluate(profile);
    global.GameFormalArchiveSystem?.recordRun(profile,state);
    global.GameFormalArchiveSystem?.recordChallenge(profile,state);
    global.GameFormalArchiveSystem?.evaluateAchievements(profile);
    state.settlement = {anchorGain:anchorGain+relicAnchors, memoryGain, researchGain: nonNegative(state.research), fragmentGain: nonNegative(state.fragments), relicAnchorGain:relicAnchors, applied: true};
    state.phase = "facility";
    return state.settlement;
  }

  function handleFacility(state, profile, facilityId = null) {
    if (state.phase !== "facility") return false;
    if (facilityId) {
      if (!global.GameOuterProgressionSystem?.upgradeFacility(profile, facilityId)) return false;
    } else if (profile.facilities.aetherRefinery < 1 && profile.resources.anchors >= WORKSHOP_COST) {
      profile.resources.anchors -= WORKSHOP_COST;
      profile.facilities.aetherRefinery = 1;
    }
    if (profile.facilities.aetherRefinery > 0) profile.unlockedProtocols = unique([...profile.unlockedProtocols, UNLOCKED_PROTOCOL]);
    syncAnchors(profile);
    state.facilityHandled = true;
    state.phase = "return";
    return true;
  }

  function visitRoom(state, roomId, roomIds) {
    if (!["return", "rooms"].includes(state.phase) || !roomIds.includes(roomId)) return false;
    if (!state.visitedRoomIds.includes(roomId)) state.visitedRoomIds.push(roomId);
    return true;
  }

  function canReturnToHall(state) {
    return ["return", "rooms"].includes(state.phase) && (!state.scheduledDialogues || state.scheduledDialogues.completed);
  }

  function returnToHall(state) {
    if (!canReturnToHall(state)) return false;
    state.phase = "hall";
    return true;
  }

  global.GameOuterLoopSystem = Object.freeze({
    SCHEMA_VERSION, WORKSHOP_COST, DEFAULT_PROTOCOL, UNLOCKED_PROTOCOL, FACILITY_IDS,
    createProfile, normalizeProfile, syncAnchors, createRun, normalizeRun, availableOpponents,
    currentRouteNode, selectRouteNode, completeRouteNode, lockOpponent, isBossBattle, isEliteBattle,
    battleSeed, completeBattle, completeReward, completeEvent, completeShop, completeRest,
    applySettlement, handleFacility, visitRoom, canReturnToHall, returnToHall
  });
})(typeof window === "undefined" ? globalThis : window);
