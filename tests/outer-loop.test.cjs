const test = require("node:test");
const assert = require("node:assert/strict");
const {existsSync}=require("node:fs");

require("../src/engine/role-skill-augmentation-system.js");
require("../src/content/artifact-catalog-v031.js");
require("../src/content/run-node-content-v032.js");
require("../src/content/outer-loop-content.js");
require("../src/content/room-interaction-content-v033.js");
require("../src/content/tower-foundation-content.js");
require("../src/content/trace-content.js");
require("../src/content/self-proof-content.js");
require("../src/content/narrative-knowledge-content.js");
require("../src/engine/narrative-knowledge-system.js");
require("../src/engine/room-interaction-system.js");
require("../src/engine/tower-foundation-system.js");
require("../src/engine/trace-evidence-system.js");
require("../src/engine/battle-opening-resource-system.js");
require("../src/engine/trace-boss-system.js");
require("../src/engine/self-proof-system.js");
require("../src/engine/elit-boss-system.js");
require("../src/engine/observation-challenge-system.js");
require("../src/engine/enemy-enhancement-system.js");
require("../src/engine/boss-challenge-enhancement-system.js");
require("../src/engine/relic-mechanism-system.js");
require("../src/engine/battle-relic-bridge.js");
require("../src/engine/artifact-pool-system.js");
require("../src/engine/run-node-system.js");
require("../src/engine/interfloor-reward-system.js");
require("../src/engine/shop-inventory-system.js");
require("../src/engine/event-artifact-offer-system.js");
require("../src/engine/outer-progression-system.js");
require("../src/engine/relic-v032-runtime.js");
require("../src/engine/relic-v033-runtime.js");
require("../src/engine/run-settlement-score-system.js");
require("../src/engine/developer-resource-system.js");
require("../src/engine/run-route-generator.js");
require("../src/engine/run-route-system.js");
require("../src/engine/presentation-settings-system.js");
require("../src/engine/intent-preview-system.js");
require("../src/engine/narrative-playback-system.js");
require("../src/engine/release-readiness-system.js");
require("../src/engine/formal-archive-system.js");
require("../src/engine/chapter-boss-system.js");
require("../src/engine/outer-loop.js");
require("../src/engine/save-system.js");

const roles = ["sina", "fine", "20735", "alisa"];
const system = global.GameOuterLoopSystem;

function claimAnchorReward(run){
  if(run.phase!=="anchor")return false;
  const artifactId=run.anchorReward?.candidates?.[0];
  assert.ok(artifactId,"anchor reward must expose at least one candidate");
  assert.equal(global.GameInterfloorRewardSystem.claim(run,artifactId),true);
  return true;
}

function resolveRouteUtilityNode(run,node){
  if(node.type==="event")return system.completeEvent(run,{choice:0});
  if(node.type==="shop")return system.completeShop(run);
  if(node.type==="rest")return system.completeRest(run,{choice:"currency"});
  if(node.type==="cache"){
    const choice=global.GameRunNodeSystem.cacheChoices(run,node).find(item=>item.kind==="currency")||
      global.GameRunNodeSystem.cacheChoices(run,node)[0];
    return system.completeCache(run,choice.id);
  }
  if(node.type==="commission")return system.completeCommission(run);
  return false;
}

test("a new profile exposes names only and no setting facts", () => {
  const profile = system.createProfile(roles);
  const knowledge = global.GameNarrativeKnowledgeSystem;
  assert.deepEqual(knowledge.visibleKnowledge(profile), []);
  const roomText = global.GameOuterLoopContent.rooms.map(room => {
    const view = knowledge.roomPresentation(profile, room);
    return `${view.name} ${view.organization} ${view.function} ${view.stageName}`;
  }).join(" ");
  assert.match(roomText, /茜娜/);
  assert.match(roomText, /菲涅/);
  assert.match(roomText, /艾丽特/);
  assert.doesNotMatch(roomText, /\belit\b/i);
  assert.doesNotMatch(roomText, /汐露砥|第三脑|防御主管|三周目|创世引擎/);
});

test("developer resource grants are validated, role-scoped, and additive",()=>{
  const profile=system.createProfile(roles);
  const result=global.GameDeveloperResourceSystem.grant(profile,{
    role:"alisa",anchors:"120.9",memories:3,research:4,fragments:5
  });
  assert.equal(result.applied,true);
  assert.deepEqual(result.grants,{anchors:120,memories:3,research:4,fragments:5});
  assert.equal(profile.resources.anchors,120);
  assert.equal(profile.anchors,120);
  assert.equal(profile.memories.alisa,3);
  assert.equal(profile.memories.fine,0);
  assert.equal(profile.resources.research,4);
  assert.equal(profile.resources.fragments,5);
  assert.equal(global.GameDeveloperResourceSystem.grant(profile,{role:"missing",memories:1}),null);
  assert.equal(global.GameDeveloperResourceSystem.amount(-10),0);
});

test("aether refinery unlocks role skill calibrations in order and a run locks one snapshot", () => {
  const augments=global.GameRoleSkillAugmentationSystem;
  const profile=system.createProfile(roles);
  const sina=augments.definitions("sina");
  assert.deepEqual(augments.options(profile,"sina").map(item=>item.id),[null,...sina.map(item=>item.id)]);
  assert.equal(augments.select(profile,"sina",sina[0].id),false);

  profile.facilities.aetherRefinery=1;
  assert.equal(augments.select(profile,"sina",sina[0].id),true);
  assert.equal(augments.select(profile,"sina",sina[1].id),false);
  const run=system.createRun({role:"sina",seed:341,mode:"route",skillAugmentId:augments.selected(profile,"sina")});
  profile.facilities.aetherRefinery=3;
  assert.equal(augments.select(profile,"sina",sina[2].id),true);
  assert.equal(run.skillAugmentId,sina[0].id);
  assert.equal(system.normalizeRun(JSON.parse(JSON.stringify(run)),roles).skillAugmentId,sina[0].id);
});

test("knowledge facts unlock only from their completed evidence nodes", () => {
  const profile = system.createProfile(roles);
  const knowledge = global.GameNarrativeKnowledgeSystem;
  knowledge.recordDialogue(profile, "fine-research-3");
  assert.equal(knowledge.isKnown(profile, "fine-research-motive"), true);
  assert.equal(knowledge.isKnown(profile, "fine-xiludi-researcher"), false);
  knowledge.recordDialogue(profile, "fine-research-4");
  assert.equal(knowledge.isKnown(profile, "fine-xiludi-researcher"), true);
  assert.equal(knowledge.isKnown(profile, "fine-defense-chief"), false);
  knowledge.recordDialogue(profile, "fine-research-7");
  assert.equal(knowledge.isKnown(profile, "fine-defense-chief"), true);
  assert.equal(knowledge.isKnown(profile, "fine-cooperation-interface"), false);
  knowledge.recordDialogue(profile, "fine-research-8");
  assert.equal(knowledge.isKnown(profile, "fine-cooperation-interface"), true);
  assert.equal(new Set(profile.unlockedKnowledge).size, profile.unlockedKnowledge.length);
});

test("Lin cycle and engine truths have separate late main-story sources", () => {
  const profile = system.createProfile(roles);
  const knowledge = global.GameNarrativeKnowledgeSystem;
  for (const id of ["main-return-1", "main-xilu-2", "main-elit-3", "main-engine-4"]) knowledge.recordDialogue(profile, id);
  assert.equal(knowledge.isKnown(profile, "lin-third-cycle"), false);
  assert.equal(knowledge.isKnown(profile, "engine-blank-blueprint"), false);
  knowledge.recordDialogue(profile, "main-lin-third-5");
  assert.equal(knowledge.isKnown(profile, "lin-third-cycle"), true);
  assert.equal(knowledge.isKnown(profile, "engine-blank-blueprint"), false);
  knowledge.recordDialogue(profile, "main-engine-6");
  assert.equal(knowledge.isKnown(profile, "engine-blank-blueprint"), true);
});

test("legacy profiles backfill narrative fields and recover facts from read evidence", () => {
  const profile = system.normalizeProfile({schemaVersion:3,readDialogues:["fine-research-4"]}, roles);
  assert.ok(Array.isArray(profile.discoveredEventIds));
  assert.ok(Array.isArray(profile.unlockedKnowledge));
  assert.ok(profile.unlockedKnowledge.includes("fine-xiludi-researcher"));
});

test("legacy main-story records migrate without replaying earlier foundation chapters", () => {
  const profile=system.normalizeProfile({schemaVersion:3,stats:{runs:4},readDialogues:["main-xilu-2"]},roles);
  assert.deepEqual(profile.foundation.completedChapterIds,[
    "foundation-invitation","main-return-1","foundation-first-facility","foundation-risk-review"
  ]);
  assert.equal(global.GameTowerFoundationSystem.next(profile,"prologue"),null);
});

test("ordinary character speech does not self-report hidden background", () => {
  const ordinary = global.GameOuterLoopContent.towerDialogues.filter(item => ["琳", "菲涅", "艾丽特"].includes(item.speaker));
  const text = ordinary.map(item => `${item.title} ${item.copy}`).join(" ");
  assert.doesNotMatch(text, /三周目|第三脑|汐露砥|防御主管|研究员|创世引擎/);
});

test("v0.2.6 tower foundation chapters advance deterministically through all seven gates", () => {
  const profile = system.createProfile(roles);
  const foundation = global.GameTowerFoundationSystem;
  const knowledge = global.GameNarrativeKnowledgeSystem;
  assert.equal(global.GameTowerFoundationContent.chapters.length,7);
  assert.equal(foundation.next(profile,"prologue").id,"foundation-invitation");
  assert.equal(foundation.complete(profile,"foundation-risk-review"),false);
  assert.ok(foundation.complete(profile,"foundation-invitation"));

  profile.stats.runs=1;
  assert.equal(foundation.next(profile,"settlement").id,"main-return-1");
  assert.ok(foundation.complete(profile,"main-return-1"));
  assert.equal(foundation.next(profile,"facility"),null);
  profile.facilities.aetherRefinery=1;
  assert.equal(foundation.next(profile,"facility").id,"foundation-first-facility");
  assert.ok(foundation.complete(profile,"foundation-first-facility"));

  profile.stats.runs=2;
  assert.equal(foundation.next(profile,"return").id,"foundation-risk-review");
  assert.ok(foundation.complete(profile,"foundation-risk-review"));
  assert.equal(knowledge.isKnown(profile,"fine-research-motive"),true);
  assert.equal(knowledge.isKnown(profile,"fine-xiludi-researcher"),false);

  profile.stats.runs=3;
  assert.ok(foundation.complete(profile,"foundation-roster"));
  for(const id of ["sina-tower-member","20735-tower-member","alisa-tower-member","elit-tower-member"]){
    assert.equal(knowledge.isKnown(profile,id),true,id);
  }

  profile.stats.runs=4;
  assert.ok(foundation.complete(profile,"foundation-dinner"));
  assert.equal(knowledge.isKnown(profile,"fine-xiludi-researcher"),true);
  assert.equal(knowledge.isKnown(profile,"fine-cooperation-interface"),true);
  assert.equal(knowledge.isKnown(profile,"fine-defense-chief"),false);

  profile.stats.runs=5;
  assert.equal(foundation.next(profile,"return"),null);
  for(const id of system.FACILITY_IDS)profile.facilities[id]=Math.max(1,profile.facilities[id]||0);
  assert.equal(foundation.next(profile,"return").id,"foundation-stable");
  assert.ok(foundation.complete(profile,"foundation-stable"));
  assert.equal(foundation.progress(profile).stable,true);
  assert.equal(knowledge.isKnown(profile,"tower-minimum-stable"),true);
});

test("a minimal run enforces four unique opponents and makes the fourth battle the boss", () => {
  const run = system.createRun({role: "alisa", seed: 1234, deck: ["test"]});
  for (let index = 0; index < 3; index++) {
    const opponent = roles[index];
    assert.ok(system.availableOpponents(run, roles).includes(opponent));
    assert.equal(system.lockOpponent(run, opponent, roles), true);
    assert.equal(system.isBossBattle(run), false);
    assert.equal(system.completeBattle(run, true), true);
    assert.equal(run.phase, "reward");
    assert.equal(system.completeReward(run), true);
    assert.equal(run.phase, "event");
    assert.equal(system.completeEvent(run, {index}), true);
  }
  assert.equal(run.phase, "shop");
  assert.equal(system.completeShop(run), true);
  assert.deepEqual(system.availableOpponents(run, roles), ["alisa"]);
  assert.equal(system.lockOpponent(run, "alisa", roles), true);
  assert.equal(system.isBossBattle(run), true);
  assert.equal(system.completeBattle(run, true), true);
  assert.equal(run.phase, "summary");
  assert.equal(run.outcome, "victory");
  assert.deepEqual(run.encounteredOpponentIds, roles);
});

test("a failed battle ends the run without allowing a different opponent after locking", () => {
  const run = system.createRun({role: "sina", seed: 7});
  assert.equal(system.lockOpponent(run, "fine", roles), true);
  assert.equal(system.lockOpponent(run, "20735", roles), false);
  assert.equal(system.completeBattle(run, false), true);
  assert.equal(run.phase, "summary");
  assert.equal(run.outcome, "defeat");
  assert.equal(run.battleHistory.length, 1);
});

test("abandoning from route or battle preserves progress and enters normal settlement", () => {
  const routeRun=system.createRun({role:"alisa",seed:812,mode:"route"});
  routeRun.phase="route";
  routeRun.currency=73;
  routeRun.artifacts=[{id:"sealed-ink-vial",level:1}];
  assert.equal(system.abandonRun(routeRun),true);
  assert.equal(routeRun.phase,"summary");
  assert.equal(routeRun.outcome,"abandoned");
  assert.equal(routeRun.currency,73);
  assert.equal(routeRun.artifacts.length,1);
  assert.equal(system.abandonRun(routeRun),false);

  const battleRun=system.createRun({role:"fine",seed:813,mode:"route"});
  battleRun.phase="opponent";
  const opponent=system.availableOpponents(battleRun,roles)[0];
  assert.equal(system.lockOpponent(battleRun,opponent,roles),true);
  assert.equal(system.abandonRun(battleRun,{playerArea:321.5,enemyArea:210,neutralArea:1268.5,actions:17}),true);
  assert.equal(battleRun.outcome,"abandoned");
  assert.equal(battleRun.battleHistory.length,1);
  assert.equal(battleRun.battleHistory[0].abandoned,true);
  assert.equal(battleRun.battleHistory[0].playerArea,321.5);
  const profile=system.createProfile(roles);
  const settlement=system.applySettlement(battleRun,profile);
  assert.ok(settlement?.applied);
  assert.equal(profile.stats.runs,1);
  assert.equal(profile.stats.defeats,0);
});

test("settlement is idempotent and the first cycle can repair the ink workshop", () => {
  const profile = system.createProfile(roles);
  const run = system.createRun({role: "fine", seed: 8});
  system.lockOpponent(run, "sina", roles);
  system.completeBattle(run, false);
  const first = system.applySettlement(run, profile);
  const anchors = profile.anchors;
  const memory = profile.memories.fine;
  const second = system.applySettlement(run, profile);
  assert.deepEqual(second, first);
  assert.equal(profile.anchors, anchors);
  assert.equal(profile.memories.fine, memory);
  assert.ok(profile.anchors >= system.WORKSHOP_COST);
  assert.equal(system.handleFacility(run, profile), true);
  assert.equal(profile.facilities.inkWorkshop, 1);
  assert.ok(profile.unlockedProtocols.includes(system.UNLOCKED_PROTOCOL));
});

test("run settlement scoring caps base anchors at two hundred and depth ten doubles them to four hundred",()=>{
  const route=global.GameRunRouteSystem.generate(9090);
  route.history=route.columns.map((column,index)=>({
    nodeId:column.nodes[0].id,type:["battle","event","shop","rest","cache","commission","emergency","elite","boss"][index%9],won:true
  }));
  const run={
    mode:"route",route,outcome:"victory",challengeDepth:10,currency:200,eventsCompleted:5,
    initialDeckSnapshot:[],deck:[],artifacts:Array.from({length:10},(_,index)=>({id:`relic-${index}`,level:3})),
    battleHistory:Array.from({length:9},(_,index)=>({
      won:true,boss:index>=7,midBoss:index===7,finalBoss:index===8,elite:index===5,emergency:index===3,playerArea:1000
    }))
  };
  const result=global.GameRunSettlementScoreSystem.score(run);
  assert.equal(result.rawScore,200);
  assert.equal(result.baseAnchors,200);
  assert.equal(result.difficultyMultiplier,2);
  assert.equal(result.maxAnchors,400);
  assert.equal(result.anchorGain,400);
  assert.equal(result.metrics.playerArea,9000);
  assert.equal(result.components.reduce((total,item)=>total+item.cap,0),200);

  const interrupted=global.GameRunSettlementScoreSystem.score({
    mode:"minimal",outcome:"defeat",challengeDepth:4,currency:25,artifacts:[],battleHistory:[{won:false,playerArea:420}]
  });
  assert.ok(interrupted.anchorGain>0&&interrupted.anchorGain<280);
  assert.equal(interrupted.memoryGain,1);
});

test("return scheduling forces at most one main and one character entry", () => {
  const profile = system.createProfile(roles);
  const run = system.createRun({role: "20735", seed: 9});
  system.lockOpponent(run, "sina", roles);
  system.completeBattle(run, false);
  system.applySettlement(run, profile);
  system.handleFacility(run, profile);
  const schedule = global.GameOuterProgressionSystem.scheduleReturnDialogues(profile, run);
  assert.ok(schedule.queue.length <= 2);
  assert.equal(system.canReturnToHall(run), schedule.queue.length === 0);
  while (global.GameOuterProgressionSystem.currentScheduledDialogue(run)) {
    global.GameOuterProgressionSystem.completeScheduledDialogue(profile, run);
  }
  assert.equal(system.canReturnToHall(run), true);
  assert.equal(system.returnToHall(run), true);
  assert.equal(run.phase, "hall");
});

test("route generation is deterministic and every branch reaches a boss", () => {
  for (let seed = 0; seed < 1000; seed++) {
    const first = global.GameRunRouteSystem.generate(seed);
    const second = global.GameRunRouteSystem.generate(seed);
    assert.deepEqual(second, first);
    const validation = global.GameRunRouteSystem.validate(first);
    assert.equal(validation.valid, true, `invalid route seed ${seed}: ${validation.issues.join(",")}`);
    assert.equal(validation.schemaVersion, 2);
    assert.ok(validation.paths > 0);
    assert.ok(Object.keys(validation.battleCounts).every(count => Number(count) >= 7 && Number(count) <= 9));
    assert.equal(first.columns.length, 17);
    assert.equal(first.floors.length, 3);
    assert.equal(first.columns.flatMap(column => column.nodes).filter(node => node.type === "boss").length, 2);
  }
});

test("route nodes lock per column and survive normalization", () => {
  const route = global.GameRunRouteSystem.generate(42);
  const firstNode = global.GameRunRouteSystem.availableNodes(route)[0];
  assert.equal(global.GameRunRouteSystem.selectNode(route, firstNode.id), true);
  assert.equal(global.GameRunRouteSystem.selectNode(route, "missing"), false);
  assert.equal(global.GameRunRouteSystem.completeSelectedNode(route, {won: true}), true);
  assert.equal(route.currentColumnIndex, 1);
  assert.equal(route.history.length, 1);
  const restored = global.GameRunRouteSystem.normalize(JSON.parse(JSON.stringify(route)), 0);
  assert.deepEqual(restored, route);
  assert.ok(global.GameRunRouteSystem.availableNodes(restored).length >= 2);
  assert.ok(global.GameRunRouteSystem.availableNodes(restored).length <= 4);
});

test("legacy route schema v1 remains playable without regeneration", () => {
  const legacy = {
    schemaVersion: 1,
    seed: 17,
    currentColumnIndex: 1,
    completedNodeIds: ["old-battle"],
    history: [{nodeId: "old-battle", type: "battle", act: 1}],
    columns: [
      {id: "old-0", act: 1, nodes: [{id: "old-battle", type: "battle", act: 1, title: "旧检验"}]},
      {id: "old-1", act: 1, nodes: [{id: "old-event", type: "event", act: 1, title: "旧事件"}]}
    ]
  };
  const restored = global.GameRunRouteSystem.normalize(JSON.parse(JSON.stringify(legacy)), 999);
  assert.equal(restored.schemaVersion, 1);
  assert.equal(restored.seed, 17);
  assert.deepEqual(restored.completedNodeIds, ["old-battle"]);
  assert.deepEqual(restored.history, legacy.history);
  assert.equal(global.GameRunRouteSystem.availableNodes(restored)[0].id, "old-event");
  assert.equal(global.GameRunRouteSystem.nodeVisibility(restored, "old-event", {revealDistance: 1}), "full");
});

test("a full route advances each node type through the outer loop state machine", () => {
  const run = system.createRun({role: "alisa", seed: 99, mode: "route"});
  assert.equal(run.phase,"anchor");
  claimAnchorReward(run);
  assert.equal(run.phase, "route");
  let sawMidBoss = false;
  while (run.phase !== "summary") {
    if(run.phase==="anchor"){
      claimAnchorReward(run);
      continue;
    }
    assert.equal(run.phase, "route");
    const choices = global.GameRunRouteSystem.availableNodes(run.route);
    const node = choices.find(candidate => candidate.type === "battle") || choices[0];
    assert.equal(system.selectRouteNode(run, node.id), true);
    if (["battle", "elite", "boss"].includes(node.type)) {
      const opponent = system.availableOpponents(run, roles)[0];
      assert.equal(system.lockOpponent(run, opponent, roles), true);
      assert.equal(system.completeBattle(run, true), true);
      if (node.bossKind === "mid") sawMidBoss = true;
      if (!node.finalBoss) {
        assert.equal(run.phase, "reward");
        assert.equal(system.completeReward(run), true);
      }
    } else assert.ok(resolveRouteUtilityNode(run,node),node.type);
  }
  assert.equal(run.outcome, "victory");
  assert.equal(run.route.currentColumnIndex, run.route.columns.length);
  assert.equal(run.route.history.at(-1).type, "boss");
  assert.equal(sawMidBoss, true);
  assert.equal(run.battleHistory.filter(item => item.boss).length, 2);
  assert.equal(run.battleHistory.filter(item => item.midBoss).length, 1);
  assert.equal(run.battleHistory.filter(item => item.finalBoss).length, 1);
  assert.ok(run.battleHistory.length >= 7 && run.battleHistory.length <= 9);
});

test("schema v1 runs migrate without being converted to the route format", () => {
  const legacy = {
    schemaVersion: 1,
    id: "legacy",
    seed: 12,
    role: "fine",
    protocol: "observer",
    deck: [],
    phase: "event",
    battleIndex: 1,
    encounteredOpponentIds: ["sina"],
    currentOpponentId: null,
    battleHistory: [{opponentId: "sina", won: true, boss: false, index: 0}],
    eventsCompleted: 0
  };
  const migrated = system.normalizeRun(legacy, roles);
  assert.equal(migrated.schemaVersion, 12);
  assert.equal(migrated.mode, "minimal");
  assert.equal(migrated.route, null);
  assert.equal(migrated.phase, "event");
});

test("v0.3.4 enables forty-four versioned artifact definitions with complete level rules", () => {
  const content = global.GameOuterLoopContent;
  assert.equal(content.genericEvents.length, 40);
  for (const role of roles) {
    assert.equal(content.roleEvents.filter(item => item.role === role).length, 4);
    assert.equal(content.protocols.filter(item => item.role === role).length, 3);
    assert.equal(content.memories.filter(item => item.role === role).length, 8);
    assert.equal(content.proofs.filter(item => item.role === role).length, 3);
  }
  assert.equal(content.artifacts.length, 44);
  assert.equal(new Set(content.artifacts.map(item => item.id)).size, 44);
  assert.equal(content.artifacts.filter(item => item.enabled).length, 44);
  assert.equal(content.artifacts.filter(item => !item.enabled).length, 0);
  assert.ok(content.artifacts.every(item => item.unique && item.price >= 0));
  assert.ok(content.artifacts.every(item => ["普通", "罕见", "塔心"].includes(item.rarity)));
  assert.ok(content.artifacts.every(item => Array.isArray(item.tags) && item.primaryMechanic && Number.isFinite(item.powerBudget)));
  assert.ok(content.artifacts.every(item => [3,4].includes(item.artifactRulesVersion) && item.art));
  assert.ok(content.artifacts.every(item => item.maxLevel === 1 || item.levelDescriptions.length === 3));
  assert.ok(GameArtifactCatalogV031.newArtifacts.every(item => Object.keys(content.artifactFor(item.id).hooks).length > 0));
  assert.ok(content.artifacts.every(item => existsSync(item.art.asset || item.art.sheet)));
  assert.equal(content.artifacts.filter(item => item.sourceRecord === "旧藏").length, 16);
  assert.ok(content.artifacts.every(item => item.rarity !== "旧藏"));
  assert.equal(content.rooms.length, 5);
  assert.ok(content.rooms.every(room => room.stages.length === 4));
  assert.equal(content.rooms.find(item => item.id === "fine").organization, "第三脑组织汐露砥");
  assert.ok(content.towerDialogues.filter(item => item.room === "elit" && item.kind === "member").length >= 4);
  assert.ok(content.towerDialogues.filter(item => item.room === "elit" && item.kind === "foreshadow").length >= 2);
  assert.ok(content.towerDialogues.filter(item => item.room === "fine").length >= 8);
  assert.ok(content.towerDialogues.every(item => item.condition?.minRuns >= 1 && item.evidence && item.knowledgeBoundary));
  assert.equal(global.GameTowerFoundationContent.chapters.length,7);
  assert.ok(global.GameTowerFoundationContent.chapters.every((chapter,index)=>chapter.order===index+1&&chapter.asset&&chapter.checkpoint));
});

test("v0.3.3 triune astrolabe offers one calibration after three node types",()=>{
  const run=system.createRun({role:"alisa",seed:933,mode:"route"});
  run.artifacts=[{id:"triune-astrolabe",level:1,acquiredAt:0}];
  assert.equal(GameRelicV033Runtime.afterRouteNode(run,{floor:1,type:"battle"}),false);
  assert.equal(GameRelicV033Runtime.afterRouteNode(run,{floor:1,type:"event"}),false);
  const offer=GameRelicV033Runtime.afterRouteNode(run,{floor:1,type:"rest"});
  assert.equal(offer.options.length,3);
  assert.ok(GameRelicV033Runtime.chooseCalibration(run,"attack"));
  const effects=GameRelicV033Runtime.prepareBattle(run,{primedInk:2});
  assert.equal(effects.relicInitialAttack,.1);
  assert.equal(run.relicCalibrationQueue,null);
  const restored=GameRelicV033Runtime.prepareBattle(run,{primedInk:0});
  assert.equal(restored.relicInitialAttack,.1);
  assert.equal(restored.primedInk,2);
});

test("v0.3.3 frenzy calibration discounts strict-priority cards without changing order",()=>{
  const definition=GameOuterLoopContent.artifactFor("silent-calibration-ring");
  const hooks=GameRelicMechanismSystem.compile([{id:definition.id,level:3,hooks:definition.hooks}]);
  const battle={global:8,frenzyStart:1,round:4,player:{owner:1,role:"20735"},units:[],outerEffects:{relicHooks:hooks}};
  const side={owner:1};
  assert.equal(GameRelicV033Runtime.cardCost(battle,side,{},null,3),2);
  GameRelicV033Runtime.handle(battle,"cardPlayed",{owner:1,frenzy:true,cardTags:["协议"]});
  assert.equal(GameRelicV033Runtime.cardCost(battle,side,{},null,3),2.5);
});

test("v0.3.3 relic attack runtime preserves one-decimal modifiers and policy diversity",()=>{
  const hooks=GameRelicMechanismSystem.compile([{id:"broken-string-baton",level:3,hooks:GameOuterLoopContent.artifactFor("broken-string-baton").hooks}]);
  const units=[
    {id:1,owner:1,dead:false,actionLogic:"expand",relicAttackModifiers:{}},
    {id:2,owner:1,dead:false,actionLogic:"resource",relicAttackModifiers:{}},
    {id:3,owner:1,dead:false,actionLogic:"resource",relicAttackModifiers:{test:{value:.1}}}
  ];
  const battle={round:1,units,outerEffects:{relicHooks:hooks}};
  assert.equal(GameRelicV033Runtime.modifierTotal(battle,units[0]),.3);
  assert.equal(GameRelicV033Runtime.modifierTotal(battle,units[2]),.2);
});

test("v0.3.1 artifact pools are deterministic, allow upgrades, and exclude maxed relics", () => {
  const pool = global.GameArtifactPoolSystem;
  const runA = system.createRun({role: "alisa", seed: 4071, mode: "route"});
  const runB = system.createRun({role: "alisa", seed: 4071, mode: "route"});
  const hasLivePower = definition => pool.hasAnyTag(definition, pool.COMBAT_GUARANTEE);
  const startA = pool.startingArtifacts(runA);
  const startB = pool.startingArtifacts(runB);
  assert.deepEqual(startA.map(item => item.id), startB.map(item => item.id));
  assert.equal(startA.length, 3);
  assert.ok(startA.filter(hasLivePower).length >= 2);

  for (let seed = 0; seed < 250; seed++) {
    const run = system.createRun({role: roles[seed % roles.length], seed, mode: "route"});
    const elite = pool.eliteArtifact(run);
    assert.ok(elite && elite.enabled && hasLivePower(elite));
    assert.notEqual(elite.poolGroup, "remembrance");
    const shop = pool.shopArtifacts(run);
    assert.equal(shop.length, 2);
    assert.ok(shop.some(hasLivePower));
    assert.ok(shop.every(item => item.enabled && item.poolGroup !== "remembrance"));
    assert.notEqual(shop[0].primaryMechanic, shop[1].primaryMechanic);
  }

  runA.artifacts = [{id: startA[0].id, level: 1}];
  const candidates = pool.candidates(runA, {source: "event", count: 40, salt: "held-exclusion"});
  assert.ok(candidates.some(item => item.id === startA[0].id));
  runA.artifacts[0].level=startA[0].maxLevel;
  const maxedCandidates=pool.candidates(runA,{source:"event",count:40,salt:"maxed-exclusion"});
  assert.ok(maxedCandidates.every(item=>item.id!==startA[0].id));
  assert.ok(candidates.every(item => item.enabled && item.poolGroup !== "remembrance"));
});

test("role skill relics enter only the matching mid-boss pool after refinery level four", () => {
  const pool=global.GameArtifactPoolSystem;
  const augments=global.GameRoleSkillAugmentationSystem;
  for(const role of roles){
    const run=system.createRun({role,seed:7340+roles.indexOf(role),mode:"route"});
    run.facilityLevels.aetherRefinery=3;
    assert.equal(pool.candidates(run,{source:"boss",count:44}).some(item=>item.skillRole),false);
    run.facilityLevels.aetherRefinery=4;
    const expected=augments.artifactId(role);
    assert.equal(pool.midBossArtifacts(run)[0].id,expected);
    run.artifacts=[{id:expected,level:3}];
    assert.equal(pool.midBossArtifacts(run).some(item=>item.id===expected),false);
  }
});

test("duplicate artifact acquisition upgrades once per copy and stops at max level",()=>{
  const run=system.createRun({role:"alisa",seed:4072});
  const definition=global.GameOuterLoopContent.artifacts.find(item=>item.enabled&&item.maxLevel===3);
  assert.ok(definition);
  assert.equal(global.GameOuterProgressionSystem.addArtifact(run,definition.id),true);
  assert.equal(run.artifacts.find(item=>item.id===definition.id).level,1);
  assert.equal(global.GameOuterProgressionSystem.addArtifact(run,definition.id),true);
  assert.equal(run.artifacts.find(item=>item.id===definition.id).level,2);
  assert.equal(global.GameOuterProgressionSystem.addArtifact(run,definition.id),true);
  assert.equal(run.artifacts.find(item=>item.id===definition.id).level,3);
  assert.equal(global.GameOuterProgressionSystem.addArtifact(run,definition.id),false);
  assert.equal(global.GameOuterProgressionSystem.canAddArtifact(run,definition.id),false);
  assert.equal(run.artifacts.filter(item=>item.id===definition.id).length,1);
});

test("interfloor relic rewards can be declined without changing inventory or currency",()=>{
  const run=system.createRun({role:"fine",seed:4073,mode:"route"});
  const key=run.anchorReward.key,currency=run.currency;
  assert.equal(global.GameInterfloorRewardSystem.decline(run),true);
  assert.equal(run.phase,"route");
  assert.equal(run.currency,currency);
  assert.equal(run.artifacts.length,0);
  assert.equal(run.anchorRewardHistory.at(-1).key,key);
  assert.equal(run.anchorRewardHistory.at(-1).declined,true);
  assert.equal(run.anchorRewardHistory.at(-1).artifactId,null);
  assert.equal(global.GameInterfloorRewardSystem.decline(run),false);
});

test("elite relic rewards stay pending until claimed or declined and survive save normalization",()=>{
  const run=system.createRun({role:"alisa",seed:4074});
  run.phase="reward";
  run.battleIndex=1;
  run.battleHistory=[{won:true,elite:true,index:0,opponentId:"fine"}];
  const reward=global.GameOuterProgressionSystem.prepareEliteArtifact(run);
  assert.equal(reward.status,"pending");
  assert.equal(run.artifacts.some(item=>item.id===reward.artifactId),false);
  assert.equal(global.GameOuterProgressionSystem.resolveReward(run),false);
  const restored=system.normalizeRun(JSON.parse(JSON.stringify(run)),roles);
  assert.equal(global.GameOuterProgressionSystem.hasPendingEliteArtifact(restored),true);
  assert.ok(global.GameOuterProgressionSystem.claimEliteArtifact(restored,reward.key));
  assert.equal(restored.artifacts.some(item=>item.id===reward.artifactId),true);
  assert.equal(global.GameOuterProgressionSystem.claimEliteArtifact(restored,reward.key),false);

  const declined=system.createRun({role:"fine",seed:4075});
  declined.phase="reward";
  declined.battleIndex=1;
  declined.battleHistory=[{won:true,elite:true,index:0,opponentId:"alisa"}];
  const declinedReward=global.GameOuterProgressionSystem.prepareEliteArtifact(declined);
  assert.ok(global.GameOuterProgressionSystem.declineEliteArtifact(declined,declinedReward.key));
  assert.equal(declined.artifacts.length,0);
  assert.equal(global.GameOuterProgressionSystem.hasPendingEliteArtifact(declined),false);
  assert.equal(global.GameOuterProgressionSystem.declineEliteArtifact(declined,declinedReward.key),false);
});

test("trace chapters expose sourced evidence and require player-reviewed conclusions", () => {
  const profile=system.createProfile(roles);
  profile.foundation.completedChapterIds=global.GameTowerFoundationContent.chapters.map(item=>item.id);
  const trace=global.GameTraceEvidenceSystem;
  assert.equal(global.GameTraceContent.evidence.length,18);
  assert.equal(global.GameTraceContent.conclusions.length,7);
  assert.equal(global.GameTraceContent.chapters.length,7);
  assert.equal(global.GameTraceContent.routeEvents.length,4);
  assert.equal(new Set(global.GameTraceContent.evidence.map(item=>item.sourceKind)).size,4);

  for(const chapter of global.GameTraceContent.chapters.slice(0,6)){
    profile.stats.runs=chapter.minRuns;
    assert.equal(trace.next(profile).id,chapter.id);
    assert.ok(trace.completeChapter(profile,chapter.id));
    assert.ok(trace.readyConclusions(profile).some(item=>item.id===chapter.gateConclusion));
    assert.ok(trace.confirmConclusion(profile,chapter.gateConclusion));
  }
  assert.equal(trace.traceDepthUnlocked(profile),true);
  assert.equal(trace.next(profile),null);
  trace.recordTraceBossVictory(profile);
  const finalChapter=global.GameTraceContent.chapters.at(-1);
  assert.equal(trace.next(profile).id,finalChapter.id);
  assert.ok(trace.completeChapter(profile,finalChapter.id));
  assert.ok(trace.confirmConclusion(profile,finalChapter.gateConclusion));
  assert.equal(trace.progress(profile).complete,true);
});

test("observation settings and run migration preserve only unlocked valid modes", () => {
  const lockedProfile=system.createProfile(roles);
  assert.deepEqual(global.GameTraceEvidenceSystem.normalizeSettings({mode:"narrative",depth:"trace"},lockedProfile),{mode:"narrative",depth:"surface"});
  lockedProfile.trace.confirmedConclusionIds.push("second-cycle-destroyed");
  assert.deepEqual(global.GameTraceEvidenceSystem.normalizeSettings({mode:"narrative",depth:"trace"},lockedProfile),{mode:"narrative",depth:"trace"});
  const restored=system.normalizeRun({role:"alisa",mode:"route",seed:7,observationMode:"narrative",observationDepth:"trace"},roles);
  assert.equal(restored.observationMode,"narrative");
  assert.equal(restored.observationDepth,"trace");
  const invalid=system.normalizeRun({role:"alisa",mode:"minimal",seed:8,observationMode:"easy",observationDepth:"unknown"},roles);
  assert.equal(invalid.observationMode,"standard");
  assert.equal(invalid.observationDepth,"surface");
});

test("deep observation adds route evidence events and marks the final battle as a special boss", () => {
  const surface=global.GameOuterLoopContent.eventsForRole("alisa");
  const deep=global.GameOuterLoopContent.eventsForRole("alisa",{trace:true});
  assert.equal(deep.length,surface.length+global.GameTraceContent.routeEvents.length);
  const run=system.createRun({role:"alisa",mode:"minimal",seed:19,observationDepth:"trace"});
  for(let index=0;index<3;index++){
    assert.ok(system.lockOpponent(run,roles[index],roles));
    assert.ok(system.completeBattle(run,true));
    assert.ok(system.completeReward(run));
    run.phase="opponent";
  }
  assert.ok(system.lockOpponent(run,roles[3],roles));
  assert.ok(global.GameTraceBossSystem.activeFor(run,true));
  assert.ok(system.completeBattle(run,true));
  assert.equal(run.battleHistory.at(-1).specialBoss,true);
});

test("second-cycle protocol applies deterministic setup and every-third-enemy-turn correction", () => {
  const battle={isTraceBoss:true,global:0,enemy:{cap:10,ink:4},units:[
    {id:1,owner:2,hp:3,birth:2,shield:0,name:"甲"},{id:2,owner:2,hp:1,birth:1,shield:0,name:"乙"}
  ]};
  assert.ok(global.GameTraceBossSystem.applyBattleStart(battle));
  assert.equal(battle.enemy.cap,14);
  assert.equal(battle.enemy.ink,8);
  assert.deepEqual(battle.units.map(item=>item.shield),[1,1]);
  battle.global=5;
  const result=global.GameTraceBossSystem.applyTurnStart(battle,2,{gainInk:(side,amount)=>side.ink+=amount});
  assert.equal(result.turn,3);
  assert.equal(result.targetId,2);
  assert.equal(battle.enemy.ink,10);
  assert.deepEqual(battle.units.map(item=>item.shield),[1,2]);
});

test("every opening ink grant atomically raises current ink and cap by the same amount",()=>{
  const side={ink:40,cap:40};
  assert.deepEqual(global.GameBattleOpeningResourceSystem.grantWhole(side,3),{ink:6,cap:6});
  assert.deepEqual(side,{ink:46,cap:46,openingInkCapBonus:6});
  assert.deepEqual(global.GameBattleOpeningResourceSystem.grant(side,2),{ink:2,cap:2});
  assert.deepEqual(side,{ink:48,cap:48,openingInkCapBonus:8});
});

test("the first eight v0.2.7 anchor relics expose three gameplay levels", () => {
  const relics=global.GameOuterLoopContent.artifacts.filter(item=>item.v027);
  assert.equal(relics.length,8);
  assert.ok(relics.every(item=>item.maxLevel===3&&item.levelDescriptions.length===3&&item.art.asset.endsWith(`${item.id}.png`)));
  const compiled=global.GameRelicMechanismSystem.compile(relics.map(item=>({id:item.id,hooks:item.hooks})));
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"temporaryItemCap",3),5);
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"temporaryItemSchedule",3),2);
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"rewardClaimed",0,{choice:"skip",boss:false}),12);
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"rewardClaimed",0,{choice:"skip",boss:true}),0);
  assert.equal(global.GameRelicMechanismSystem.entries(compiled,"battleStart").length,1);
  assert.equal(global.GameRelicMechanismSystem.entries(compiled,"temporaryItemOpeningSpawn").at(0).typeId,"ink-bottle");
  assert.equal(global.GameRelicMechanismSystem.entries(compiled,"temporaryItemPool").at(0).fixedTypeId,"copier");
  assert.equal(global.GameRelicMechanismSystem.levelValue(global.GameRelicMechanismSystem.entries(compiled,"temporaryItemClaim",{phase:"begin",owner:1}).at(0),"min"),2);
  assert.equal(global.GameRelicMechanismSystem.entries(compiled,"temporaryItemPlacement",{odd:true}).at(0).half,"disadvantaged");
});

test("v0.2.8 adds seven three-level anchor relics across route, economy, battle, and settlement hooks",()=>{
  const relics=global.GameOuterLoopContent.artifacts.filter(item=>item.v028);
  assert.equal(relics.length,7);
  assert.ok(relics.every(item=>item.maxLevel===3&&item.levelDescriptions.length===3&&item.art.asset.endsWith(`${item.id}.png`)));
  const compiled=global.GameRelicMechanismSystem.compile(relics.map(item=>({id:item.id,hooks:item.hooks})));
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"battleSetup",0),2);
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"turnStart",0,{owner:1,ownerTurn:4}),-2);
  const ticket=global.GameRelicMechanismSystem.entries(compiled,"eventResolved",{forfeitCard:true,first:true}).at(0);
  assert.equal(global.GameRelicMechanismSystem.levelValue(ticket,"currency"),12);
  assert.equal(ticket.fragment,1);
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"restResolved",0,{removedCard:false,first:true}),15);
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"settlement",0,{outcome:"victory",eventsAtLeast3:true}),1);
});

test("v0.3.2 relic runtime consumes primed ink and applies unchanged-deck opening ink",()=>{
  const run=system.createRun({role:"alisa",seed:281});
  run.deck=["A","B"];
  run.initialDeckSnapshot=["A","B"];
  run.artifacts=[
    {id:"tea-warmth-aftertime",level:2,acquiredAt:0},
    {id:"unsigned-plinth",level:3,acquiredAt:1}
  ];
  assert.equal(global.GameRelicV032Runtime.afterRest(run,{removedCard:false,first:true}),2);
  const effects=global.GameRelicV032Runtime.prepareBattle(run,global.GameOuterProgressionSystem.combinedEffects(run));
  assert.equal(effects.primedInk,2);
  assert.equal(effects.deckUnchanged,true);
  assert.equal(run.relicPrimedInk,0);
  const battle={seed:281,isBoss:false,isElite:false,player:{ink:0,cap:30},outerEffects:effects};
  const applied=global.GameRelicV032Runtime.applyBattleStart(battle,{gainInk:(side,amount)=>side.ink+=amount});
  assert.deepEqual(applied.map(item=>item.ink),[2,4]);
  assert.equal(battle.player.ink,12);
  assert.equal(battle.player.cap,42);
});

test("cold-start pick revokes on turn four, then five, and never at level three",()=>{
  for(const [level,revokeTurn] of [[1,4],[2,5],[3,0]]){
    const run=system.createRun({role:"alisa",seed:290+level});
    run.artifacts=[{id:"cold-start-pick",level,acquiredAt:0}];
    const battle={seed:run.seed,player:{cap:20,ink:20,relicTemporaryCap:4},outerEffects:global.GameOuterProgressionSystem.combinedEffects(run)};
    for(let turn=1;turn<=5;turn++)global.GameRelicV032Runtime.applyTurnStart(battle,1,turn);
    assert.equal(battle.player.cap,revokeTurn?16:20);
    assert.equal(battle.player.ink,revokeTurn?16:20);
    assert.equal(battle.player.relicTemporaryCap,revokeTurn?0:4);
  }
});

test("reverse price tag level three discounts the shop relic and the next calibration",()=>{
  const run=system.createRun({role:"fine",seed:301});
  run.phase="shop";
  run.currency=300;
  run.artifacts=[
    {id:"reverse-price-tag",level:3,acquiredAt:0},
    {id:"cold-start-pick",level:1,acquiredAt:1}
  ];
  const stock=global.GameOuterProgressionSystem.buildShopStock(run,["A","B","C","D"]);
  const offer=stock.artifacts[0];
  assert.equal(offer.baseCost-offer.cost,30);
  assert.ok(global.GameOuterProgressionSystem.buyShopItem(run,offer));
  assert.equal(run.pendingArtifactUpgradeDiscount,10);
  const upgraded=global.GameOuterProgressionSystem.upgradeArtifact(run,"cold-start-pick");
  assert.equal(upgraded.cost,55);
  assert.equal(run.pendingArtifactUpgradeDiscount,0);
});

test("unchanged-deck skip reward composes once with the recycling voucher",()=>{
  const run=system.createRun({role:"alisa",seed:311});
  run.phase="reward";
  run.currency=0;
  run.battleIndex=1;
  run.deck=["A"];
  run.initialDeckSnapshot=["A"];
  run.artifacts=[
    {id:"black-iron-recycling-voucher",level:1,acquiredAt:0},
    {id:"unsigned-plinth",level:1,acquiredAt:1}
  ];
  run.battleHistory=[{boss:false,elite:false,midBoss:false}];
  assert.ok(global.GameOuterProgressionSystem.resolveReward(run));
  assert.equal(run.currency,38);
});

test("level-three misaligned star nail reveals two columns and adds one legal branch",()=>{
  const run=system.createRun({role:"alisa",seed:321,mode:"route"});
  claimAnchorReward(run);
  run.artifacts=[{id:"misaligned-star-nail",level:3,acquiredAt:0}];
  const route=run.route;
  route.currentColumnIndex=2;
  const node=route.columns[2].nodes.find(item=>item.type==="elite")||route.columns[2].nodes[0];
  route.selectedNodeId=node.id;
  route.history=[
    {nodeId:route.columns[0].nodes[0].id,type:"battle",act:1,floor:1},
    {nodeId:route.columns[1].nodes[0].id,type:"event",act:1,floor:1}
  ];
  const edgeCount=route.edges.length;
  assert.ok(system.completeRouteNode(run,{won:true}));
  const futureIds=route.columns.slice(3,5).flatMap(column=>column.nodes.map(item=>item.id));
  assert.ok(futureIds.every(id=>route.relicRevealedNodeIds.includes(id)));
  assert.equal(route.edges.length,edgeCount+1);
  assert.ok(route.edges.at(-1).id.startsWith("edge-relic-"));
});

test("all v0.2.8 generated runtime artwork exists",()=>{
  const paths=[
    ...global.GameOuterLoopContent.artifacts.filter(item=>item.v028).map(item=>item.art.asset),
    global.GameElitBossSystem.DEFINITION.asset,
    ...global.GameSelfProofContent.ENDINGS.map(item=>item.asset),
    global.GameSelfProofContent.BLUEPRINT.asset
  ];
  assert.equal(paths.length,12);
  assert.ok(paths.every(path=>existsSync(path)),paths.filter(path=>!existsSync(path)).join(", "));
});

test("self-proof chapters unlock the final trial and every ending starts the blank blueprint",()=>{
  const profile=system.createProfile(roles);
  profile.foundation.completedChapterIds=global.GameTowerFoundationContent.chapters.map(item=>item.id);
  profile.trace.completedChapterIds=global.GameTraceContent.chapters.map(item=>item.id);
  profile.trace.confirmedConclusionIds=global.GameTraceContent.conclusions.map(item=>item.id);
  profile.trace.traceBossVictories=1;
  profile.stats.runs=20;
  for(const chapter of global.GameSelfProofContent.CHAPTERS){
    assert.equal(global.GameSelfProofSystem.next(profile).id,chapter.id);
    assert.ok(global.GameSelfProofSystem.completeChapter(profile,chapter.id));
  }
  assert.equal(global.GameSelfProofSystem.trialUnlocked(profile),true);
  for(const ending of global.GameSelfProofContent.ENDINGS){
    const run=system.createRun({role:"alisa",mode:"route",seed:ending.id.length});
    global.GameSelfProofSystem.prepareRun(profile,run);
    run.phase="ending";
    assert.ok(global.GameSelfProofSystem.chooseEnding(run,ending.id));
    assert.ok(global.GameSelfProofSystem.applyRunResult(profile,run));
  }
  assert.deepEqual(profile.selfProof.endingIds,["seal","inherit","co-build"]);
  assert.equal(profile.selfProof.towerStable,true);
  assert.equal(profile.selfProof.freeExpedition,true);
  assert.equal(profile.selfProof.genesisProject.status,"planned");
  const expedition=system.createRun({role:"alisa",mode:"route",seed:99});
  global.GameSelfProofSystem.prepareRun(profile,expedition);
  assert.equal(expedition.campaignStage,"free-expedition");
  assert.equal(expedition.selfProof.finalTrial,false);
});

test("Elit final trial publishes rain, advances three phases, and wins only after final maintenance",()=>{
  const previousGeometry=global.GameContinuousGeometry;
  global.GameContinuousGeometry={circle:(center,radius)=>({kind:"circle",center,radius})};
  const battle={isElitBoss:true,seed:13,global:0,settlementLimit:90,player:{role:"sina"},outerEffects:{},units:[],spatial:{paint:{
    analyze:()=>({friendlyStrongRatio:1}),apply:()=>({changedSamples:1})
  }}};
  assert.ok(global.GameElitBossSystem.applyBattleStart(battle));
  assert.ok(battle.elitBoss.forecast.length>=2);
  global.GameElitBossSystem.applyTurnEnd(battle,1);
  global.GameElitBossSystem.applyTurnEnd(battle,1);
  global.GameElitBossSystem.applyTurnEnd(battle,1);
  assert.equal(battle.elitBoss.phase,3);
  assert.equal(battle.elitBoss.anchors.filter(item=>item.stable).length,4);
  for(let index=0;index<3;index++)global.GameElitBossSystem.applyTurnEnd(battle,2);
  assert.equal(global.GameElitBossSystem.checkVictory(battle),true);
  global.GameContinuousGeometry=previousGeometry;
});

test("observation challenge exposes depths zero through ten, ten rules, eight puzzles, and a stable weekly seed",()=>{
  const challenge=global.GameObservationChallengeSystem;
  assert.equal(challenge.RULES.length,10);
  assert.equal(challenge.PUZZLES.length,8);
  assert.equal(challenge.rulesForDepth(0).length,0);
  assert.equal(challenge.rulesForDepth(10).length,10);
  assert.equal(challenge.weeklySeed(new Date("2026-07-20T00:00:00Z")),challenge.weeklySeed(new Date("2026-07-26T23:59:59Z")));
  const profile=system.createProfile(roles);
  assert.equal(challenge.normalizeDepth(profile,10),0);
  profile.facilities.astralObservatory=3;
  assert.equal(challenge.normalizeDepth(profile,10),10);
});

test("depth ten applies all public battle modifiers without reading hidden card state",()=>{
  const battle={challengeDepth:10,enemy:{ink:4,cap:10},player:{ink:4,cap:10},settlementLimit:90,units:[{owner:2,dead:false,shield:0,hp:3,maxHp:3}]};
  const result=global.GameObservationChallengeSystem.applyBattleStart(battle);
  assert.equal(result.rules.length,10);
  assert.equal(battle.enemy.ink,8);
  assert.equal(battle.enemy.cap,16);
  assert.equal(battle.enemy.openingInkCapBonus,4);
  assert.deepEqual(battle.player,{ink:4,cap:8});
  assert.equal(battle.units[0].shield,1);
  assert.equal(battle.units[0].hp,4);
  assert.equal(battle.settlementLimit,76);
  assert.equal(battle.challengeTemporaryItemCap,-1);
});

test("elite enhancement protocols expose the exact effect they apply",()=>{
  const run=system.createRun({role:"alisa",mode:"route",seed:77});
  const eliteColumn=run.route.columns.findIndex(column=>column.nodes.some(node=>node.type==="elite"));
  run.route.currentColumnIndex=eliteColumn;
  const eliteNode=run.route.columns[eliteColumn].nodes.find(node=>node.type==="elite");
  system.selectRouteNode(run,eliteNode.id);
  const protocol=global.GameEnemyEnhancementSystem.context(run,true);
  assert.ok(protocol.name&&protocol.effectText);
  const battle={isElite:true,enemy:{ink:4,cap:10},units:[{owner:2,dead:false,shield:0,hp:3,maxHp:3}]};
  assert.ok(global.GameEnemyEnhancementSystem.applyBattleStart(battle,protocol));
  assert.equal(battle.enemyEnhancement.effectText,protocol.effectText);
  assert.equal(battle.enemy.cap,10+(protocol.effect.cap||0)+(protocol.effect.ink||0));
  assert.ok(battle.enemy.ink!==4||battle.enemy.cap!==10||battle.units[0].shield||battle.units[0].hp!==3);
});

test("difficulty six bosses receive one stable random enhancement with exact public effects",()=>{
  const run=system.createRun({role:"20735",mode:"route",seed:714,challengeDepth:6});
  const bossNode=run.route.columns.flatMap(column=>column.nodes).find(node=>node.type==="boss");
  const first=global.GameBossChallengeEnhancementSystem.context(run,true,bossNode);
  const repeated=global.GameBossChallengeEnhancementSystem.context(run,true,bossNode);
  assert.equal(global.GameBossChallengeEnhancementSystem.ENHANCEMENTS.length,6);
  assert.deepEqual(first,repeated);
  assert.ok(first.name&&first.effectText);
  assert.equal(global.GameBossChallengeEnhancementSystem.context({...run,challengeDepth:5},true,bossNode),null);
  const battle={isBoss:true,enemy:{ink:10,cap:30},player:{ink:10,cap:30},settlementLimit:90,
    units:[{owner:2,dead:false,shield:0,hp:3,maxHp:3,attack:1,paint:1}]};
  const before=JSON.stringify(battle);
  const applied=global.GameBossChallengeEnhancementSystem.applyBattleStart(battle,first);
  assert.equal(applied.effectText,first.effectText);
  assert.notEqual(JSON.stringify(battle),before);
});

test("every event has two executable choices with an explicit cost", () => {
  const events = [...global.GameOuterLoopContent.genericEvents, ...global.GameOuterLoopContent.roleEvents, ...global.GameOuterLoopContent.storyEvents];
  for (const event of events) {
    assert.ok(event.choices.length >= 2, event.id);
    for (const choice of event.choices) {
      assert.ok(choice.label && choice.detail, `${event.id} has an empty choice`);
      assert.ok(choice.cost && Object.keys(choice.cost).length, `${event.id}/${choice.label} has no cost`);
    }
  }
});

test("an event can persist a temporary-item mechanism source for the current observation", () => {
  const run=system.createRun({role:"alisa",seed:52});
  run.phase="event";
  const event={id:"mechanism-event"};
  const choice={cost:{currency:1},effect:{mechanismSource:{id:"event-cap",hooks:{temporaryItemCap:{operation:"add",value:2}}}}};
  assert.equal(global.GameOuterProgressionSystem.applyEventChoice(run,event,choice,{deckLength:()=>5}),true);
  const hooks=global.GameOuterProgressionSystem.combinedEffects(run).relicHooks;
  assert.equal(global.GameRelicMechanismSystem.applyNumber(hooks,"temporaryItemCap",3),5);
  const restored=system.normalizeRun(JSON.parse(JSON.stringify(run)),roles);
  assert.equal(restored.mechanismSources.length,1);
  assert.equal(global.GameOuterProgressionSystem.applyEventChoice(run,event,choice,{deckLength:()=>5}),false);
});

test("an invalid event mechanism source does not partially commit its costs or rewards", () => {
  const run=system.createRun({role:"alisa",seed:53});
  run.phase="event";
  const source={id:"shared-cap-source",hooks:{temporaryItemCap:{operation:"add",value:1}}};
  assert.equal(global.GameRelicMechanismSystem.addSource(run,source),true);
  const currency=run.currency;
  const research=run.research;
  const choice={cost:{currency:7},effect:{currency:20,research:2,mechanismSource:source}};
  assert.equal(global.GameOuterProgressionSystem.applyEventChoice(run,{id:"duplicate-source-event"},choice,{deckLength:()=>5}),false);
  assert.equal(run.currency,currency);
  assert.equal(run.research,research);
  assert.equal(run.resolvedEventKeys.length,0);
});

test("the standingless ticket pays currency once per floor and fragments once per observation",()=>{
  const run=system.createRun({role:"alisa",seed:54});
  run.phase="event";
  run.currency=30;
  assert.ok(global.GameOuterProgressionSystem.addArtifact(run,"standingless-ticket-stub"));
  const choice={cost:{forfeitCard:true},effect:{}};
  assert.ok(global.GameOuterProgressionSystem.applyEventChoice(run,{id:"forfeit-a"},choice,{deckLength:()=>5}));
  assert.equal(run.currency,42);
  assert.equal(run.fragments,1);
  assert.ok(global.GameOuterProgressionSystem.applyEventChoice(run,{id:"forfeit-b"},choice,{deckLength:()=>5}));
  assert.equal(run.currency,42);
  assert.equal(run.fragments,1);
});

test("paid event artifact offers upgrade duplicates until max level and remain atomic",()=>{
  const run=system.createRun({role:"fine",seed:55});
  run.phase="event";
  run.currency=400;
  const event={id:"paid-artifact"},choice={cost:{currency:10},effect:{artifact:true}};
  const offer=global.GameEventArtifactOfferSystem.ensure(run,event,0,choice);
  assert.equal(offer.items.length,3);
  assert.ok(offer.items.every(item=>item.price>=48&&item.price<=96));
  const selected=offer.items[0];
  const before=run.currency;
  assert.ok(global.GameOuterProgressionSystem.applyEventChoice(run,event,choice,{
    deckLength:()=>5,artifactId:selected.artifactId,currencyCost:selected.price
  }));
  assert.equal(run.currency,before-selected.price);
  assert.ok(run.artifacts.some(item=>item.id===selected.artifactId));

  const definition=global.GameOuterLoopContent.artifactFor(selected.artifactId);
  for(let level=2;level<=definition.maxLevel;level++){
    const duplicateEvent={id:`paid-artifact-duplicate-${level}`},beforeDuplicate=run.currency;
    assert.equal(global.GameOuterProgressionSystem.applyEventChoice(run,duplicateEvent,choice,{
      deckLength:()=>5,artifactId:selected.artifactId,currencyCost:selected.price
    }),true);
    assert.equal(run.currency,beforeDuplicate-selected.price);
    assert.equal(run.artifacts.find(item=>item.id===selected.artifactId).level,level);
  }
  const maxedEvent={id:"paid-artifact-maxed"},currency=run.currency,resolved=run.resolvedEventKeys.length;
  assert.equal(global.GameOuterProgressionSystem.applyEventChoice(run,maxedEvent,choice,{
    deckLength:()=>5,artifactId:selected.artifactId,currencyCost:selected.price
  }),false);
  assert.equal(run.currency,currency);
  assert.equal(run.resolvedEventKeys.length,resolved);
});

test("legacy workshop profiles migrate to the aether refinery without losing anchors", () => {
  const profile = system.normalizeProfile({anchors: 93, facilities: {inkWorkshop: 1}}, roles);
  assert.equal(profile.schemaVersion, 12);
  assert.equal(profile.resources.anchors, 93);
  assert.equal(profile.anchors, 93);
  assert.equal(profile.facilities.aetherRefinery, 1);
  assert.equal(profile.facilities.inkWorkshop, 1);
});

test("facility upgrades are atomic and cannot charge twice at max level", () => {
  const profile = system.createProfile(roles);
  profile.resources.anchors = 2000;
  profile.anchors = 2000;
  for (let level = 1; level <= 4; level++) {
    const result = global.GameOuterProgressionSystem.upgradeFacility(profile, "battleSandbox");
    assert.equal(result.level, level);
  }
  const anchors = profile.resources.anchors;
  assert.equal(global.GameOuterProgressionSystem.upgradeFacility(profile, "battleSandbox"), false);
  assert.equal(profile.resources.anchors, anchors);
});

test("facility functions change progression and battle setup inputs", () => {
  const profile = system.createProfile(roles);
  profile.facilities.aetherRefinery = 2;
  profile.resources.research = 3;
  assert.equal(global.GameOuterProgressionSystem.convertResearch(profile), true);
  assert.equal(profile.resources.research, 1);
  assert.equal(profile.resources.anchors, 12);
  assert.equal(global.GameOuterProgressionSystem.convertResearch(profile), false);
  const run = system.createRun({role: "fine"});
  run.facilityLevels.boundaryDefense = 3;
  assert.equal(global.GameOuterProgressionSystem.combinedEffects(run).openingShield, 2);
});

test("room environments advance through four stable stages", () => {
  const profile = system.createProfile(roles);
  const progression = global.GameOuterProgressionSystem;
  assert.equal(progression.roomStage(profile, "alisa"), 1);
  profile.memories.alisa = 2;
  assert.equal(progression.roomStage(profile, "alisa"), 2);
  profile.memories.alisa = 4;
  assert.equal(progression.roomStage(profile, "alisa"), 3);
  profile.memories.alisa = 6;
  assert.equal(progression.roomStage(profile, "alisa"), 4);
  profile.memories.alisa = 99;
  assert.equal(progression.roomStage(profile, "alisa"), 4);
});

test("v0.3.3 room CG interactions cover five rooms and persist by visitor and stage", () => {
  assert.equal(GameRoomInteractionContent.rooms.length,5);
  GameRoomInteractionContent.rooms.forEach(room=>{
    assert.equal(room.hotspots.length,3);
    assert.equal(Object.keys(room.responses).length,5);
    room.hotspots.forEach(item=>assert.equal(item.stages.length,4));
  });
  const profile=GameOuterLoopSystem.createProfile(["sina","20735","alisa","fine"]);
  const first=GameRoomInteractionSystem.inspect(profile,{roomId:"20735",hotspotId:"maintenance-console",visitor:"alisa",stage:1});
  const repeated=GameRoomInteractionSystem.inspect(profile,{roomId:"20735",hotspotId:"maintenance-console",visitor:"alisa",stage:1});
  const later=GameRoomInteractionSystem.inspect(profile,{roomId:"20735",hotspotId:"maintenance-console",visitor:"alisa",stage:3});
  assert.equal(first.firstTime,true);
  assert.equal(repeated.firstTime,false);
  assert.equal(later.firstTime,true);
  assert.equal(profile.roomInteractions.length,2);
  const migrated=GameOuterLoopSystem.normalizeProfile(profile,["sina","20735","alisa","fine"]);
  assert.equal(migrated.schemaVersion,12);
  assert.equal(migrated.roomInteractions.length,2);
});

test("reward, shop purchase, and event resolution are idempotent", () => {
  const progression = global.GameOuterProgressionSystem;
  const rewardRun = system.createRun({role: "alisa", seed: 18});
  rewardRun.phase = "reward";
  rewardRun.battleIndex = 1;
  rewardRun.rewardCards = ["A"];
  assert.equal(progression.resolveReward(rewardRun, "A"), true);
  assert.equal(progression.resolveReward(rewardRun, "A"), false);

  const shopRun = system.createRun({role: "alisa", seed: 20});
  shopRun.phase = "shop";
  shopRun.currency = 1000;
  const stock = progression.buildShopStock(shopRun, ["A", "B", "C", "D"]);
  const item = stock.artifacts[0];
  assert.equal(progression.buyShopItem(shopRun, item), true);
  const currency = shopRun.currency;
  assert.equal(progression.buyShopItem(shopRun, item), false);
  assert.equal(shopRun.currency, currency);

  const eventRun = system.createRun({role: "alisa", seed: 22});
  eventRun.phase = "event";
  eventRun.currency = 100;
  const event = global.GameOuterLoopContent.genericEvents[0];
  assert.equal(progression.applyEventChoice(eventRun, event, event.choices[0], {deckLength: () => 5}), true);
  const after = eventRun.currency;
  assert.equal(progression.applyEventChoice(eventRun, event, event.choices[0], {deckLength: () => 5}), false);
  assert.equal(eventRun.currency, after);
});

test("manual save slots round-trip snapshots and deletion is scoped to one slot", () => {
  const values = new Map();
  const storage = {getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key)};
  const manager = global.GameSaveSystem.createManager({storage, prefix: "test-save"});
  const profile = system.createProfile(roles);
  const run = system.createRun({role: "sina", seed: 42});
  assert.ok(manager.save(1, {profile, run, runtime: {role: "sina"}}));
  const loaded = manager.load(1);
  assert.equal(loaded.run.seed, 42);
  loaded.profile.resources.anchors = 999;
  assert.equal(manager.load(1).profile.resources.anchors, 0);
  assert.equal(manager.remove(1), true);
  assert.equal(manager.load(1), null);
});

test("v1 manual saves migrate and a corrupt current slot recovers the previous valid backup", () => {
  const values=new Map();
  const storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
  const manager=global.GameSaveSystem.createManager({storage,prefix:"migration-save"});
  values.set("migration-save.1",JSON.stringify({saveVersion:1,savedAt:"old",profile:system.createProfile(roles),run:null}));
  assert.equal(manager.load(1).saveVersion,3);
  assert.equal(manager.load(1).migratedFrom,1);
  manager.save(1,{profile:system.createProfile(roles),run:null,runtime:{role:"sina"}});
  manager.save(1,{profile:system.createProfile(roles),run:null,runtime:{role:"fine"}});
  values.set("migration-save.1","{broken");
  const recovered=manager.load(1);
  assert.equal(recovered.recoveredFromBackup,true);
  assert.equal(recovered.runtime.role,"sina");
});

test("presentation settings normalize supported speeds, frenzy modes, and remappable actions", () => {
  const settings=global.GamePresentationSettingsSystem.normalize({battleSpeed:3.7,frenzyMode:"step",fontScale:1.2});
  assert.equal(settings.battleSpeed,4);
  assert.equal(settings.frenzyMode,"step");
  assert.equal(settings.fontScale,1.15);
  assert.equal(global.GamePresentationSettingsSystem.requiresFrenzyStep(settings,{frenzy:true,owner:1}),true);
  const remapped=global.GamePresentationSettingsSystem.remap(settings,"endTurn","KeyE");
  assert.equal(global.GamePresentationSettingsSystem.actionForCode(remapped,"KeyE"),"endTurn");
  assert.equal(global.GamePresentationSettingsSystem.battleSpeed({...settings,frenzyMode:"fast"},{frenzy:true}),4);
});

test("public enemy intent preview describes reason, range, and danger without hidden state", () => {
  const target={r:4,c:50};
  const preview=global.GameIntentPreviewSystem.describe({def:{name:"测试召唤",target:"summon"},target,meaningful:true,context:{ownArea:50,enemyArea:90}});
  assert.match(preview.reasonText,/区域落后/);
  assert.match(preview.rangeText,/召唤位置/);
  assert.deepEqual(preview.dangerShapes[0].center,target);
});

test("narrative playback supports progressive history, skip, summary, and bounded permanent history", () => {
  const playback=global.GameNarrativePlaybackSystem;
  const entry={id:"scene",title:"场景",speaker:"琳",copy:"第一句。第二句！第三句？"};
  const session=playback.create(entry);
  assert.equal(playback.visible(session).length,1);
  playback.advance(session);
  assert.equal(playback.visible(session).length,2);
  playback.skip(session);
  assert.equal(playback.complete(session),true);
  assert.match(playback.summary(entry),/第一句/);
  let history=[];
  for(let index=0;index<90;index++)history=playback.appendHistory(history,{...entry,id:`scene-${index}`});
  assert.equal(history.length,80);
});

test("release readiness reports duration, long battles, role spread, and shop purchase gates",()=>{
  const profile=system.createProfile(roles),metrics=global.GameReleaseReadinessSystem;
  for(const role of roles)for(let index=0;index<10;index++)metrics.recordBattle(profile,{role,won:index<5,actions:60,durationMs:10*60000});
  for(let index=0;index<6;index++)metrics.recordShop(profile,index%2?1:2);
  const report=metrics.report(profile);
  assert.deepEqual(report.gates,{duration:true,settlement:true,roleSpread:true,shop:true});
  assert.equal(report.samples.normalBattles,40);
});

test("four chapter bosses publish independent role rules and never replace trace or final trials",()=>{
  const bosses=global.GameChapterBossSystem;
  assert.deepEqual(Object.keys(bosses.DEFINITIONS).sort(),["20735","alisa","fine","sina"]);
  for(const role of roles){
    const definition=bosses.context({currentOpponentId:role,selfProof:{finalTrial:false},observationDepth:"surface"},true);
    assert.equal(definition.role,role);
    assert.ok(definition.name&&definition.effectText&&definition.examiner);
  }
  assert.equal(bosses.context({currentOpponentId:"sina",selfProof:{finalTrial:true},observationDepth:"surface"},true),null);
  assert.equal(bosses.context({currentOpponentId:"sina",selfProof:{finalTrial:false},observationDepth:"trace"},true),null);
  const battle={enemy:{ink:10,cap:10},units:[{owner:2,dead:false,permanentMove:0,shield:0,maxHp:3,hp:3}]};
  bosses.applyBattleStart(battle,bosses.forRole("20735"));
  assert.equal(battle.enemy.ink,16);
  assert.equal(battle.enemy.cap,16);
});

test("formal archive records complete run snapshots, challenges, and achievements idempotently",()=>{
  const archive=global.GameFormalArchiveSystem,profile=system.createProfile(roles);
  const run=system.createRun({role:"alisa",mode:"route",seed:3030,challengeDepth:10});
  run.outcome="victory";run.battleHistory=[{won:true,opponentId:"fine"}];run.eventsCompleted=3;
  run.artifacts=[{id:global.GameOuterLoopContent.artifacts[0].id,level:1}];
  assert.ok(archive.recordRun(profile,run));
  assert.equal(archive.recordRun(profile,run),profile.runArchive[0]);
  assert.ok(archive.recordChallenge(profile,run));
  assert.equal(profile.runArchive.length,1);
  assert.equal(profile.challengeRecords.length,1);
  archive.evaluateAchievements(profile);
  assert.ok(profile.unlockedAchievements.includes("depth-ten"));
  const normalized=system.normalizeProfile(JSON.parse(JSON.stringify(profile)),roles);
  assert.equal(normalized.runArchive[0].seed,3030);
  assert.equal(normalized.challengeRecords[0].depth,10);
  profile.resources.fragments=1;
  assert.equal(archive.restoreEventRecord(profile,["event-a","event-b"]),"event-a");
  assert.equal(profile.resources.fragments,0);
  assert.equal(archive.restoreEventRecord(profile,["event-a","event-b"]),null);
});

test("v0.3.1 save manager migrates v2 slots without dropping profile data",()=>{
  const values=new Map(),storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
  values.set("v3-save.1",JSON.stringify({saveVersion:2,savedAt:"rc",profile:system.createProfile(roles),run:null}));
  const loaded=global.GameSaveSystem.createManager({storage,prefix:"v3-save"}).load(1);
  assert.equal(loaded.saveVersion,3);
  assert.equal(loaded.migratedFrom,2);
  assert.equal(loaded.profile.schemaVersion,12);
});

test("event, shop, and rest route nodes each return to the route map", () => {
  for (const type of ["event", "shop", "rest"]) {
    const run = system.createRun({role: "fine", seed: 314, mode: "route"});
    claimAnchorReward(run);
    const columnIndex = run.route.columns.findIndex(column => column.nodes.some(node => node.type === type));
    run.route.currentColumnIndex = columnIndex;
    const node = run.route.columns[columnIndex].nodes.find(candidate => candidate.type === type);
    assert.equal(system.selectRouteNode(run, node.id), true);
    assert.equal(run.phase, type);
    if (type === "event") assert.equal(system.completeEvent(run, {choice: 0}), true);
    if (type === "shop") assert.equal(system.completeShop(run), true);
    if (type === "rest") assert.equal(system.completeRest(run, {choice: "currency"}), true);
    assert.equal(run.phase, "route");
    assert.equal(run.route.currentColumnIndex, columnIndex + 1);
  }
});

test("route opponent rotation uses every role before repeating and avoids immediate repeats", () => {
  const run = system.createRun({role: "sina", seed: 2718, mode: "route"});
  claimAnchorReward(run);
  const selected = [];
  while (selected.length < 6 && run.phase !== "summary") {
    if(run.phase==="anchor"){
      claimAnchorReward(run);
      continue;
    }
    const choices = global.GameRunRouteSystem.availableNodes(run.route);
    const node = choices.find(candidate => ["battle", "elite", "boss"].includes(candidate.type)) || choices[0];
    assert.equal(system.selectRouteNode(run, node.id), true);
    if (["battle", "elite", "boss"].includes(node.type)) {
      const opponent = system.availableOpponents(run, roles)[0];
      selected.push(opponent);
      assert.equal(system.lockOpponent(run, opponent, roles), true);
      assert.equal(system.completeBattle(run, true), true);
      if (!node.finalBoss) assert.equal(system.completeReward(run), true);
    } else assert.ok(resolveRouteUtilityNode(run,node),node.type);
  }
  assert.equal(new Set(selected.slice(0, 4)).size, 4);
  assert.ok(selected.every((opponent, index) => index === 0 || opponent !== selected[index - 1]));
});
