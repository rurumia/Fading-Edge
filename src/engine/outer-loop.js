(function createOuterLoopSystem(global) {
  "use strict";

  const SCHEMA_VERSION = 12;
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
    const state={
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
      selectedSkillAugments:Object.fromEntries(roleIds.map(id=>[id,null])),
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
      roomInteractions: [],
      releaseMetrics: {battles:[],shops:[]},
      stats: {runs: 0, victories: 0, defeats: 0}
    };
    return state;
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
      selectedSkillAugments:global.GameRoleSkillAugmentationSystem?.normalizeSelections(
        raw.selectedSkillAugments,roleIds,{facilities}
      )||base.selectedSkillAugments,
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
      roomInteractions: global.GameRoomInteractionSystem?.normalize(raw.roomInteractions) || [],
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

  function createRun({role, protocol = DEFAULT_PROTOCOL, deck = [], seed = Date.now(), id = null, mode = "minimal", observationMode="standard", observationDepth="surface", challengeDepth=0,skillAugmentId=null} = {}) {
    if (!role) throw new Error("A role is required to create a run.");
    const normalizedSeed = Number(seed) >>> 0;
    const routeMode = mode === "route" && global.GameRunRouteSystem;
    const state={
      schemaVersion: SCHEMA_VERSION,
      id: id || `run-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      seed: normalizedSeed,
      role,
      protocol,
      skillAugmentId:global.GameRoleSkillAugmentationSystem?.normalizeSelection(role,skillAugmentId)||null,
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
      eventArtifactOffers: {},
      currency: 35,
      research: 0,
      fragments: 0,
      artifacts: [],
      artifactRulesVersion: 3,
      initialDeckSnapshot:[...deck],
      mechanismSources: [],
      rewardCards: [],
      rewardHistory: [],
      eliteArtifactHistory: [],
      latestEliteArtifactReward: null,
      purchases: [],
      shopStock: null,
      shopServiceUsed: false,
      shopStocks: {},
      shopServiceState: {usedShopIds:[],totalUses:0},
      routeIntelPurchased: false,
      routeIntelFloors: [],
      restHistory: [],
      cacheHistory: [],
      commissionMetrics: {},
      anchorReward: null,
      anchorRewardHistory: [],
      relicRuntime: {version:2,counters:{},transactions:{},diagnostics:[],logs:[]},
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
    if(routeMode)global.GameInterfloorRewardSystem?.begin(state,{kind:"start",floor:0,nextFloor:1});
    return state;
  }

  function normalizeRun(raw, roleIds) {
    if (!raw || typeof raw !== "object" || !roleIds.includes(raw.role)) return null;
    const phase = String(raw.phase || "opponent");
    const mode = raw.mode === "route" && global.GameRunRouteSystem ? "route" : "minimal";
    const base = createRun({
      role:raw.role,protocol:raw.protocol,deck:raw.deck,seed:raw.seed,id:raw.id,mode,
      observationMode:raw.observationMode,observationDepth:raw.observationDepth,challengeDepth:raw.challengeDepth,
      skillAugmentId:raw.skillAugmentId
    });
    const normalizedRoute=mode === "route" ? global.GameRunRouteSystem.normalize(raw.route, raw.seed) : null;
    const legacyIntelFloor=raw.routeIntelPurchased ? global.GameRunRouteSystem?.currentFloor(normalizedRoute)?.id : null;
    const routeIntelFloors=unique(raw.routeIntelFloors).map(Number).filter(floor => floor >= 1 && floor <= 3);
    if(legacyIntelFloor&&!routeIntelFloors.length)routeIntelFloors.push(legacyIntelFloor);
    const artifactRulesVersion=Math.max(1,Number(raw.artifactRulesVersion)||(mode==="route"&&global.GameRunRouteSystem?.isV2(normalizedRoute)?2:1));
    return {
      ...base,
      ...raw,
      schemaVersion: SCHEMA_VERSION,
      mode,
      observationMode:raw.observationMode==="narrative"?"narrative":"standard",
      observationDepth:raw.observationDepth==="trace"?"trace":"surface",
      challengeDepth:global.GameObservationChallengeSystem?.clampDepth(raw.challengeDepth)||0,
      skillAugmentId:global.GameRoleSkillAugmentationSystem?.normalizeSelection(raw.role,raw.skillAugmentId)||null,
      seed: Number(raw.seed) >>> 0,
      route: normalizedRoute,
      battleIndex: Math.max(0, Math.min(mode === "route" ? 9 : 4, Number(raw.battleIndex) || 0)),
      encounteredOpponentIds: unique(raw.encounteredOpponentIds).filter(id => roleIds.includes(id)),
      opponentHistory: (Array.isArray(raw.opponentHistory) ? raw.opponentHistory : raw.battleHistory?.map(item => item.opponentId) || []).filter(id => roleIds.includes(id)),
      currentOpponentId: roleIds.includes(raw.currentOpponentId) ? raw.currentOpponentId : null,
      battleHistory: Array.isArray(raw.battleHistory) ? raw.battleHistory : [],
      eventsCompleted: nonNegative(raw.eventsCompleted),
      eventIds: unique(raw.eventIds),
      eventChoices: Array.isArray(raw.eventChoices) ? raw.eventChoices : [],
      resolvedEventKeys: unique(raw.resolvedEventKeys),
      eventArtifactOffers:raw.eventArtifactOffers&&typeof raw.eventArtifactOffers==="object"?raw.eventArtifactOffers:{},
      currency: nonNegative(raw.currency),
      research: nonNegative(raw.research),
      fragments: nonNegative(raw.fragments),
      artifacts: (Array.isArray(raw.artifacts) ? raw.artifacts : []).map((item,index) => {
        const owned=typeof item==="string"?{id:item,level:1}:item;
        return {...owned,level:Math.max(1,Math.min(3,Number(owned.level)||1)),acquiredAt:Math.max(0,Number(owned.acquiredAt)||index),rulesVersion:Math.max(1,Number(owned.rulesVersion)||artifactRulesVersion)};
      }),
      artifactRulesVersion,
      initialDeckSnapshot:Array.isArray(raw.initialDeckSnapshot)?[...raw.initialDeckSnapshot]:[...base.deck],
      mechanismSources: (Array.isArray(raw.mechanismSources) ? raw.mechanismSources : []).filter(item => item?.id && item?.hooks).map(item => ({id:item.id,level:Math.max(1,Number(item.level)||1),hooks:item.hooks})),
      facilityLevels: raw.facilityLevels && typeof raw.facilityLevels === "object" ? {...raw.facilityLevels} : {},
      rewardCards: unique(raw.rewardCards),
      rewardHistory: Array.isArray(raw.rewardHistory) ? raw.rewardHistory : [],
      eliteArtifactHistory: (Array.isArray(raw.eliteArtifactHistory) ? raw.eliteArtifactHistory : []).map(item=>({
        ...item,
        status:["pending","claimed","declined"].includes(item?.status)?item.status:"claimed",
        claimed:["pending","declined"].includes(item?.status)?false:item?.claimed!==false,
        declined:item?.status==="declined"||Boolean(item?.declined)
      })),
      latestEliteArtifactReward: raw.latestEliteArtifactReward && typeof raw.latestEliteArtifactReward === "object" ? {
        ...raw.latestEliteArtifactReward,
        status:["pending","claimed","declined"].includes(raw.latestEliteArtifactReward.status)?raw.latestEliteArtifactReward.status:"claimed",
        claimed:["pending","declined"].includes(raw.latestEliteArtifactReward.status)?false:raw.latestEliteArtifactReward.claimed!==false,
        declined:raw.latestEliteArtifactReward.status==="declined"||Boolean(raw.latestEliteArtifactReward.declined)
      } : null,
      purchases: Array.isArray(raw.purchases) ? raw.purchases : [],
      shopStock: raw.shopStock && typeof raw.shopStock === "object" ? raw.shopStock : null,
      shopServiceUsed: Boolean(raw.shopServiceUsed),
      shopStocks:raw.shopStocks&&typeof raw.shopStocks==="object"?raw.shopStocks:{},
      shopServiceState:raw.shopServiceState&&typeof raw.shopServiceState==="object"?{
        usedShopIds:unique(raw.shopServiceState.usedShopIds),totalUses:nonNegative(raw.shopServiceState.totalUses)
      }:{usedShopIds:raw.shopServiceUsed?["legacy"]:[],totalUses:raw.shopServiceUsed?1:0},
      routeIntelPurchased: Boolean(raw.routeIntelPurchased),
      routeIntelFloors,
      restHistory: Array.isArray(raw.restHistory) ? raw.restHistory : [],
      cacheHistory:Array.isArray(raw.cacheHistory)?raw.cacheHistory:[],
      commissionMetrics:raw.commissionMetrics&&typeof raw.commissionMetrics==="object"?{...raw.commissionMetrics}:{},
      anchorReward:global.GameInterfloorRewardSystem?.normalize(raw.anchorReward)||null,
      anchorRewardHistory:Array.isArray(raw.anchorRewardHistory)?raw.anchorRewardHistory:[],
      relicRuntime:raw.relicRuntime&&typeof raw.relicRuntime==="object"?raw.relicRuntime:base.relicRuntime,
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
    state.phase = ["battle", "emergency", "elite", "boss"].includes(node.type) ? "opponent" : node.type;
    const hooks=global.GameOuterProgressionSystem?.combinedEffects(state).relicHooks;
    global.GameRelicMechanismSystem?.commitHook(state,hooks,"routeNodeEnter",{
      transactionId:`${state.id}:node-enter:${node.id}`,context:{nodeId:node.id,nodeType:node.type,floor:node.floor,column:node.columnIndex}
    });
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
        const revealCount=Math.max(1,Number(global.GameRelicMechanismSystem?.levelValue(reveal,"revealColumns"))||1);
        const futureNodes=state.route.columns.slice(state.route.currentColumnIndex,state.route.currentColumnIndex+revealCount)
          .flatMap(column=>column.nodes)
          .filter(node=>!state.route.relicRevealedNodeIds.includes(node.id));
        state.route.relicRevealedNodeIds.push(...futureNodes.map(node=>node.id));
        if(global.GameRunRouteSystem?.isV2(state.route)){
          if(reveal.sourceLevel>=Math.max(1,Number(reveal.canAddEdgeAtLevel)||Infinity)){
            global.GameRunRouteSystem.addAdjacentEdge(state.route,{fromNodeId:completedNode.id});
          }
          global.GameRunRouteSystem.revealHiddenEdges(state.route,{floor:completedNode.floor,count:revealCount});
        }
        state.route.relicRevealActs.push(completedNode.act);
      }
    }
    const nextFloor=global.GameRunRouteSystem.currentFloor(state.route)?.id||completedNode.floor;
    const floorExit=nextFloor!==completedNode.floor;
    global.GameRunNodeSystem?.evaluate(state,{nodeCompleted:true,floorExit});
    global.GameRelicV033Runtime?.afterRouteNode(state,completedNode);
    if(floorExit){
      const kind=completedNode.bossKind==="mid"?"midBoss":"floor";
      if(global.GameInterfloorRewardSystem?.begin(state,{kind,floor:completedNode.floor,nextFloor}))return true;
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

  function isMidBossBattle(state) {
    return state?.mode === "route" && currentRouteNode(state)?.bossKind === "mid";
  }

  function isFinalBossBattle(state) {
    return state?.mode === "route" ? Boolean(currentRouteNode(state)?.finalBoss) : state?.battleIndex === 3;
  }

  function isEliteBattle(state) {
    return state.mode === "route" && currentRouteNode(state)?.type === "elite";
  }

  function isEmergencyBattle(state){return state?.mode==="route"&&currentRouteNode(state)?.type==="emergency";}

  function battleSeed(state) {
    const opponentHash = [...String(state.currentOpponentId || "")].reduce((value, character) => Math.imul(value ^ character.charCodeAt(0), 16777619), 2166136261);
    return (state.seed ^ Math.imul(state.battleIndex + 1, 0x45d9f3b) ^ opponentHash) >>> 0;
  }

  function completeBattle(state, won, metrics = {}) {
    if (state.phase !== "battle" || !state.currentOpponentId) return false;
    const opponentId = state.currentOpponentId;
    const boss = isBossBattle(state);
    const midBoss = isMidBossBattle(state);
    const finalBoss = isFinalBossBattle(state);
    const elite = isEliteBattle(state);
    const emergency=isEmergencyBattle(state);
    const routeNode=currentRouteNode(state);
    const nodeId = currentRouteNode(state)?.id || null;
    const finalTrial=Boolean(finalBoss&&state.selfProof?.finalTrial);
    state.battleHistory.push({opponentId, won: Boolean(won), boss, midBoss, finalBoss, elite, emergency,
      floor:routeNode?.floor||1,combatTier:finalBoss?4:midBoss?3:routeNode?.floor||1,
      specialBoss:Boolean(finalBoss&&state.observationDepth==="trace"&&!finalTrial), finalTrial, nodeId, index: state.battleIndex, seed: battleSeed(state),
      playerArea:nonNegative(metrics.playerArea),enemyArea:nonNegative(metrics.enemyArea),neutralArea:nonNegative(metrics.neutralArea),
      actions:nonNegative(metrics.actions)});
    if (!won) {
      state.outcome = "defeat";
      state.phase = "summary";
      return true;
    }
    if (!state.encounteredOpponentIds.includes(opponentId)) state.encounteredOpponentIds.push(opponentId);
    state.opponentHistory.push(opponentId);
    state.currentOpponentId = null;
    state.relicPreparedBattle=null;
    state.battleIndex += 1;
    if (finalBoss) {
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
      const routeCurrency=global.GameRunNodeSystem?.currencyFor(routeNode);
      state.currency += (routeCurrency??(midBoss ? 45 : elite ? 60 : 40)) + (elite ? effects.eliteCurrency || 0 : effects.battleCurrency || 0);
      state.phase = "reward";
      if(elite)global.GameOuterProgressionSystem?.prepareEliteArtifact(state);
    }
    return true;
  }

  function abandonRun(state,metrics={}){
    if(!state||state.settlement||!["route","opponent","battle"].includes(state.phase))return false;
    const abandonedFrom=state.phase;
    if(state.phase==="battle"&&state.currentOpponentId){
      if(!completeBattle(state,false,metrics))return false;
      const battle=state.battleHistory.at(-1);
      if(battle)battle.abandoned=true;
    }
    state.outcome="abandoned";
    state.phase="summary";
    state.abandonedAt={phase:abandonedFrom,nodeId:currentRouteNode(state)?.id||null,battleIndex:state.battleIndex};
    state.currentOpponentId=null;
    state.relicPreparedBattle=null;
    return true;
  }

  function completeReward(state) {
    if (state.phase !== "reward") return false;
    if(global.GameOuterProgressionSystem?.hasPendingEliteArtifact(state))return false;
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

  function completeCache(state,choiceId){
    if(state?.phase!=="cache"||state.mode!=="route")return false;
    const node=currentRouteNode(state),result=global.GameRunNodeSystem?.resolveCache(state,node,choiceId);
    return result&&completeRouteNode(state,{cache:result});
  }

  function completeCommission(state){
    if(state?.phase!=="commission"||state.mode!=="route")return false;
    const node=currentRouteNode(state),commission=global.GameRunNodeSystem?.acceptCommission(state,node);
    return commission&&completeRouteNode(state,{commissionId:commission.id});
  }

  function applySettlement(state, profile) {
    if (state.phase !== "summary" && !state.settlement) return null;
    if (state.settlement) return state.settlement;
    const effects = global.GameOuterProgressionSystem?.combinedEffects(state) || {};
    const minimum = profile.facilities.aetherRefinery > 0 ? 0 : WORKSHOP_COST;
    const score=global.GameRunSettlementScoreSystem?.score(state,{effects,minimumAnchors:minimum});
    const anchorGain=score?.anchorGain??minimum;
    const relicAnchors=score?.relicBonus||0;
    const memoryGain=score?.memoryGain||(state.battleHistory.length?1:0);
    syncAnchors(profile);
    profile.resources.anchors += anchorGain;
    profile.resources.research += nonNegative(state.research);
    profile.resources.fragments += nonNegative(state.fragments);
    profile.memories[state.role] = (profile.memories[state.role] || 0) + memoryGain;
    profile.stats.runs += 1;
    if (state.outcome === "victory") profile.stats.victories += 1;
    else if(state.outcome === "defeat") profile.stats.defeats += 1;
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
    state.settlement = {anchorGain, memoryGain, researchGain: nonNegative(state.research), fragmentGain: nonNegative(state.fragments), relicAnchorGain:relicAnchors, score, applied: true};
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
    currentRouteNode, selectRouteNode, completeRouteNode, lockOpponent, isBossBattle, isMidBossBattle, isFinalBossBattle, isEliteBattle,isEmergencyBattle,
    battleSeed, completeBattle,abandonRun, completeReward, completeEvent, completeShop, completeRest,completeCache,completeCommission,
    applySettlement, handleFacility, visitRoom, canReturnToHall, returnToHall
  });
})(typeof window === "undefined" ? globalThis : window);
