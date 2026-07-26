(function createOuterProgressionSystem(global) {
  "use strict";

  function content() {
    if (!global.GameOuterLoopContent) throw new Error("Outer-loop content must load before progression rules.");
    return global.GameOuterLoopContent;
  }

  function unique(values) {
    return [...new Set(Array.isArray(values) ? values : [])];
  }

  function hash(seed, text) {
    let value = Number(seed) >>> 0;
    for (const character of String(text)) value = Math.imul(value ^ character.charCodeAt(0), 16777619) >>> 0;
    return value;
  }

  function combinedEffects(run) {
    const result = {};
    const add = (effect, scale = 1) => Object.entries(effect || {}).forEach(([key, value]) => {
      if (typeof value === "number") result[key] = (result[key] || 0) + value * scale;
    });
    add(content().protocolFor(run?.protocol)?.effect);
    for (const owned of run?.artifacts || []) add(content().artifactFor(owned.id)?.effect, Math.max(1, Number(owned.level) || 1));
    const defenseLevel = Math.max(0, Number(run?.facilityLevels?.boundaryDefense) || 0);
    if (defenseLevel) result.openingShield = (result.openingShield || 0) + Math.ceil(defenseLevel / 2);
    if(run?.observationMode==="narrative"){
      result.startInk=(result.startInk||0)+2;
      result.initialCap=(result.initialCap||0)+1;
      result.narrativeMode=1;
    }
    if(run?.observationDepth==="trace")result.traceProtocol=1;
    result.relicHooks = global.GameRelicMechanismSystem?.collect(run, id => content().artifactFor(id)) || {};
    return result;
  }

  function addArtifact(run, artifactId) {
    const definition = content().artifactFor(artifactId);
    if (!run || !definition || run.artifacts.some(item => item.id === artifactId)) return false;
    run.artifacts.push({id: artifactId, level: 1});
    return true;
  }

  function deterministicArtifact(run, salt = "artifact") {
    const available = content().artifacts.filter(def => !run.artifacts.some(item => item.id === def.id));
    if (!available.length) return null;
    return available[hash(run.seed, `${salt}:${run.battleIndex}:${run.eventsCompleted}`) % available.length];
  }

  function upgradeArtifact(run, artifactId = null, free = false) {
    const upgradeable = item => item.level < (content().artifactFor(item.id)?.maxLevel || 1);
    const owned = artifactId ? run.artifacts.find(item => item.id === artifactId && upgradeable(item)) : run.artifacts.find(upgradeable);
    if (!owned) return false;
    const discount = combinedEffects(run).artifactUpgradeDiscount || 0;
    const cost = free ? 0 : Math.max(20, 45 + owned.level * 20 - discount);
    if (run.currency < cost) return false;
    run.currency -= cost;
    owned.level += 1;
    return {id: owned.id, level: owned.level, cost};
  }

  function rewardKey(run) {
    return `${run.id}:reward:${Math.max(0, run.battleIndex - 1)}`;
  }

  function resolveReward(run, cardName = null) {
    if (!run || run.phase !== "reward") return false;
    const key = rewardKey(run);
    if (run.rewardHistory.some(item => item.key === key)) return false;
    if (cardName && !run.rewardCards.includes(cardName)) return false;
    if (cardName) run.rewardHistory.push({key, type: "card", cardName});
    else {
      const effects = combinedEffects(run);
      const battle=run.battleHistory.at(-1)||{};
      const relicCurrency=global.GameRelicMechanismSystem?.applyNumber(effects.relicHooks,"rewardClaimed",0,{
        choice:"skip",boss:Boolean(battle.boss),elite:Boolean(battle.elite)
      })||0;
      const currency = 25 + (effects.skipRewardCurrency || 0) + relicCurrency;
      run.currency += currency;
      const upgrade = effects.skipArtifactUpgrade ? upgradeArtifact(run, null, true) : false;
      run.rewardHistory.push({key, type: "skip", currency, upgradedArtifactId: upgrade?.id || null});
    }
    return true;
  }

  function grantEliteArtifact(run){
    const battle=run?.battleHistory?.at(-1);
    if(!battle?.won||!battle.elite)return null;
    const key=`${run.id}:elite:${battle.index}`;
    const existing=(run.eliteArtifactHistory||[]).find(item=>item.key===key);
    if(existing)return existing;
    const pool=content().artifacts.filter(definition=>(definition.v027||definition.v028)&&definition.acquisition?.includes("elite")&&
      !run.artifacts.some(item=>item.id===definition.id));
    const definition=pool.length?pool[hash(run.seed,`${key}:${battle.opponentId}`)%pool.length]:null;
    const result=definition&&addArtifact(run,definition.id)
      ?{key,artifactId:definition.id,currency:0}
      :{key,artifactId:null,currency:30};
    if(result.currency)run.currency+=result.currency;
    run.eliteArtifactHistory||=[];
    run.eliteArtifactHistory.push(result);
    run.latestEliteArtifactReward=result;
    return result;
  }

  function canUpgradeArtifact(run){
    return Boolean(run?.artifacts?.some(item=>item.level<(content().artifactFor(item.id)?.maxLevel||1)));
  }

  function buildShopStock(run, cardNames) {
    if (run.shopStock?.cards) return run.shopStock;
    const discount = combinedEffects(run).shopDiscount || 0;
    const start = hash(run.seed, `shop:${run.route?.currentColumnIndex || 0}`) % Math.max(1, cardNames.length);
    const cards = [0, 3, 7, 11].map((step, index) => ({
      id: `card-${index}`,
      type: "card",
      name: cardNames[(start + step) % cardNames.length],
      cost: Math.max(25, Math.round((42 + index * 8) * (1 - discount))),
      sold: false
    }));
    const artifactPool = content().artifacts.filter(def => !run.artifacts.some(item => item.id === def.id));
    const artifacts = [0, 5].map((step, index) => artifactPool[(start + step) % Math.max(1, artifactPool.length)]).filter(Boolean).map((def, index) => ({
      id: `artifact-${index}`,
      type: "artifact",
      artifactId: def.id,
      name: def.name,
      cost: def.price,
      sold: false
    }));
    const shopHooks=combinedEffects(run).relicHooks;
    const priceTag=global.GameRelicMechanismSystem?.entries(shopHooks,"shopGenerated").find(entry=>entry.action==="discountFirstArtifact");
    if(priceTag&&artifacts[0]){
      artifacts[0].baseCost=artifacts[0].cost;
      artifacts[0].cost=Math.max(0,artifacts[0].cost-(Number(priceTag.value)||0));
      artifacts[0].relicDiscountSource=priceTag.sourceId;
    }
    run.shopStock = {cards, artifacts};
    return run.shopStock;
  }

  function buyShopItem(run, item, onCard) {
    if (!run || run.phase !== "shop" || !item || item.sold || run.currency < item.cost) return false;
    if (item.type === "artifact" && !addArtifact(run, item.artifactId)) return false;
    if (item.type === "card" && typeof onCard === "function" && onCard(item.name) === false) return false;
    run.currency -= item.cost;
    item.sold = true;
    run.purchases.push(item.type === "artifact" ? item.artifactId : item.name);
    if(item.relicDiscountSource)run.shopRelicDiscountConsumed=true;
    return true;
  }

  function buyShopService(run, removeCard) {
    const cost = Math.max(10, 35 - (combinedEffects(run).serviceDiscount || 0));
    if (!run || run.phase !== "shop" || run.shopServiceUsed || run.currency < cost || typeof removeCard !== "function") return false;
    if (removeCard() === false) return false;
    run.currency -= cost;
    run.shopServiceUsed = true;
    run.purchases.push("card-service");
    return true;
  }

  function buyRouteIntel(run) {
    const cost = combinedEffects(run).freeRouteIntel ? 0 : 20;
    if (!run || run.phase !== "shop" || run.routeIntelPurchased || run.currency < cost) return false;
    run.currency -= cost;
    run.routeIntelPurchased = true;
    run.purchases.push("route-intel");
    return true;
  }

  function eventKey(run, event) {
    return `${run.id}:event:${run.route?.selectedNodeId || run.eventsCompleted}:${event.id}`;
  }

  function canApplyEventChoice(run, event, choice, deckLength) {
    if (!run || run.phase !== "event" || !event || !choice || run.resolvedEventKeys.includes(eventKey(run, event))) return false;
    if ((choice.cost?.currency || 0) > run.currency) return false;
    if (choice.cost?.removeCard && deckLength <= 1) return false;
    return true;
  }

  function applyEventChoice(run, event, choice, handlers = {}) {
    const deckLength = Number(handlers.deckLength?.()) || 0;
    if (!canApplyEventChoice(run, event, choice, deckLength)) return false;
    const mechanismSource = choice.effect?.mechanismSource;
    if (mechanismSource && !global.GameRelicMechanismSystem?.canAddSource(run, mechanismSource)) return false;
    const key = eventKey(run, event);
    if (choice.cost?.removeCard && (typeof handlers.removeCard !== "function" || handlers.removeCard() === false)) return false;
    if (choice.effect?.card && typeof handlers.addCard !== "function") return false;
    run.currency -= choice.cost?.currency || 0;
    const effect = choice.effect || {};
    if (effect.currency) run.currency += Math.round(effect.currency * (combinedEffects(run).eventCurrencyMultiplier || 1));
    if (effect.card && handlers.addCard() === false) return false;
    if (effect.artifactId) {
      if(!addArtifact(run,effect.artifactId))run.currency+=30;
    }else if (effect.artifact) {
      const artifact = deterministicArtifact(run, event.id);
      if (artifact) addArtifact(run, artifact.id);
      else run.currency += 30;
    }
    run.research += (effect.research || 0) + (effect.research ? combinedEffects(run).researchBonus || 0 : 0);
    run.fragments += effect.fragment || 0;
    const forfeitCard=Boolean(choice.cost?.forfeitCard);
    const firstForfeit=forfeitCard&&!run.relicEventForfeitUsed;
    const relicFragment=global.GameRelicMechanismSystem?.applyNumber(combinedEffects(run).relicHooks,"eventResolved",0,{forfeitCard,first:firstForfeit})||0;
    if(firstForfeit)run.relicEventForfeitUsed=true;
    run.fragments+=relicFragment;
    if(mechanismSource)global.GameRelicMechanismSystem.addSource(run,mechanismSource);
    run.resolvedEventKeys.push(key);
    return true;
  }

  function resolveRest(run, choice, handlers = {}) {
    if (!run || run.phase !== "rest" || run.restHistory.some(item => item.nodeId === run.route?.selectedNodeId)) return false;
    let result = null;
    if (choice === "remove") result = typeof handlers.removeCard === "function" && handlers.removeCard() !== false ? {choice} : null;
    if (choice === "upgrade") result = upgradeArtifact(run) || null;
    if (choice === "protect") result = typeof handlers.protectCard === "function" && handlers.protectCard() !== false ? {choice} : null;
    if (choice === "scout") {
      const gain = 20 + (combinedEffects(run).restCurrency || 0);
      run.currency += gain;
      result = {choice, gain};
    }
    if (choice === "dialogue") {
      run.research += 1;
      result = {choice, research: 1};
    }
    if (!result) return false;
    const removedCard=choice==="remove";
    const first=run.restHistory.length===0;
    const relicCurrency=global.GameRelicMechanismSystem?.applyNumber(combinedEffects(run).relicHooks,"restResolved",0,{removedCard,first})||0;
    if(relicCurrency){run.currency+=relicCurrency;result.relicCurrency=relicCurrency;}
    run.restHistory.push({nodeId: run.route?.selectedNodeId || `rest-${run.restHistory.length}`, ...result});
    return result;
  }

  function facilityCost(profile, facilityId) {
    const definition = content().facilityFor(facilityId);
    const level = profile.facilities[facilityId] || 0;
    return definition && level < definition.maxLevel ? definition.costs[level + 1] : null;
  }

  function upgradeFacility(profile, facilityId) {
    const cost = facilityCost(profile, facilityId);
    if (cost == null || profile.resources.anchors < cost) return false;
    profile.resources.anchors -= cost;
    profile.anchors = profile.resources.anchors;
    profile.facilities[facilityId] += 1;
    profile.facilities.inkWorkshop = profile.facilities.aetherRefinery;
    return {facilityId, level: profile.facilities[facilityId], cost};
  }

  function convertResearch(profile) {
    if (!profile || (profile.facilities.aetherRefinery || 0) < 1 || profile.resources.research < 2) return false;
    profile.resources.research -= 2;
    profile.resources.anchors += 10 + Math.max(0, profile.facilities.aetherRefinery - 1) * 2;
    profile.anchors = profile.resources.anchors;
    return true;
  }

  function unlockProfileContent(profile, role) {
    const amount = profile.memories[role] || 0;
    const memories = content().memories.filter(item => item.role === role && item.index <= amount).map(item => item.id);
    const proofs = content().proofs.filter(item => item.role === role && item.requires <= amount).map(item => item.id);
    profile.unlockedMemories = unique([...profile.unlockedMemories, ...memories]);
    profile.unlockedProofs = unique([...profile.unlockedProofs, ...proofs]);
    global.GameNarrativeKnowledgeSystem?.evaluate(profile);
    return {memories, proofs};
  }

  function roomStage(profile, roomId) {
    const memoryProgress = Math.max(0, Number(profile.memories?.[roomId]) || 0);
    const readProgress = content().towerDialogues.filter(item => item.room === roomId && profile.readDialogues.includes(item.id)).length;
    return Math.max(1, Math.min(4, 1 + Math.floor(Math.max(memoryProgress, readProgress) / 2)));
  }

  function scheduleReturnDialogues(profile, run) {
    if (run.scheduledDialogues) return run.scheduledDialogues;
    const foundationChapter = global.GameTowerFoundationSystem?.next(profile,"return") || null;
    const traceChapter = foundationChapter ? null : global.GameTraceEvidenceSystem?.next(profile,"return") || null;
    const selfProofChapter = foundationChapter||traceChapter ? null : global.GameSelfProofSystem?.next(profile,"return") || null;
    const main = foundationChapter ? {...foundationChapter,chapterId:foundationChapter.id,room:"centralHall",kind:"foundation"}
      : traceChapter ? {...traceChapter,traceChapterId:traceChapter.id,room:"centralHall",kind:"trace"}
      : selfProofChapter ? {...selfProofChapter,selfProofChapterId:selfProofChapter.id,room:"centralHall",kind:"self-proof"} : null;
    const roomCandidates = content().towerDialogues.filter(item => !profile.readDialogues.includes(item.id) && (item.condition?.minRuns || 0) <= profile.stats.runs);
    const preferred = roomCandidates.find(item => item.room === run.role) || roomCandidates[0] || null;
    const memory = content().memories.find(item => item.role === run.role && profile.unlockedMemories.includes(item.id) && !profile.readDialogues.includes(item.id));
    const character = roomCandidates.find(item => item.room === run.role) || memory || preferred || null;
    const queue = [main, character].filter(Boolean).map(item => ({
      id:item.id,title:item.title,copy:item.copy,speaker:item.speaker||(item===memory?run.role:"琳"),
      room:item.room||item.role||"centralHall",kind:item.kind||null,chapterId:item.chapterId||null,
      traceChapterId:item.traceChapterId||null,asset:item.asset||null,assetPosition:item.assetPosition||"center",
      selfProofChapterId:item.selfProofChapterId||null,
      eyebrow:item.eyebrow||null
    }));
    run.scheduledDialogues = {queue, index: 0, completed: queue.length === 0};
    return run.scheduledDialogues;
  }

  function currentScheduledDialogue(run) {
    const schedule = run?.scheduledDialogues;
    return schedule && !schedule.completed ? schedule.queue[schedule.index] || null : null;
  }

  function completeScheduledDialogue(profile, run) {
    const schedule = run?.scheduledDialogues;
    const current = currentScheduledDialogue(run);
    if (!schedule || !current) return false;
    if(current.chapterId){
      if(!global.GameTowerFoundationSystem?.complete(profile,current.chapterId))return false;
    }else if(current.traceChapterId){
      if(!global.GameTraceEvidenceSystem?.completeChapter(profile,current.traceChapterId))return false;
    }else if(current.selfProofChapterId){
      if(!global.GameSelfProofSystem?.completeChapter(profile,current.selfProofChapterId))return false;
    }else if (global.GameNarrativeKnowledgeSystem) global.GameNarrativeKnowledgeSystem.recordDialogue(profile, current.id);
    else profile.readDialogues = unique([...profile.readDialogues, current.id]);
    run.completedDialogueIds = unique([...run.completedDialogueIds, current.id]);
    schedule.index += 1;
    schedule.completed = schedule.index >= schedule.queue.length;
    if ((combinedEffects(run).dialogueResearch || 0) && run.completedDialogueIds.length === 1) profile.resources.research += 1;
    return true;
  }

  global.GameOuterProgressionSystem = Object.freeze({
    combinedEffects, addArtifact, deterministicArtifact, upgradeArtifact, canUpgradeArtifact, grantEliteArtifact, resolveReward,
    buildShopStock, buyShopItem, buyShopService, buyRouteIntel, canApplyEventChoice,
    applyEventChoice, resolveRest, facilityCost, upgradeFacility, convertResearch, unlockProfileContent,
    roomStage, scheduleReturnDialogues, currentScheduledDialogue, completeScheduledDialogue
  });
})(typeof window === "undefined" ? globalThis : window);
