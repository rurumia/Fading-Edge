const test = require("node:test");
const assert = require("node:assert/strict");
const {existsSync}=require("node:fs");

require("../src/content/outer-loop-content.js");
require("../src/content/tower-foundation-content.js");
require("../src/content/trace-content.js");
require("../src/content/self-proof-content.js");
require("../src/content/narrative-knowledge-content.js");
require("../src/engine/narrative-knowledge-system.js");
require("../src/engine/tower-foundation-system.js");
require("../src/engine/trace-evidence-system.js");
require("../src/engine/trace-boss-system.js");
require("../src/engine/self-proof-system.js");
require("../src/engine/elit-boss-system.js");
require("../src/engine/observation-challenge-system.js");
require("../src/engine/enemy-enhancement-system.js");
require("../src/engine/relic-mechanism-system.js");
require("../src/engine/outer-progression-system.js");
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
    assert.equal(validation.paths, 64);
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
  assert.equal(global.GameRunRouteSystem.availableNodes(restored).length, 2);
});

test("a full route advances each node type through the outer loop state machine", () => {
  const run = system.createRun({role: "alisa", seed: 99, mode: "route"});
  assert.equal(run.phase, "route");
  while (run.phase !== "summary") {
    assert.equal(run.phase, "route");
    const choices = global.GameRunRouteSystem.availableNodes(run.route);
    const node = choices.find(candidate => candidate.type === "battle") || choices[0];
    assert.equal(system.selectRouteNode(run, node.id), true);
    if (["battle", "elite", "boss"].includes(node.type)) {
      const opponent = system.availableOpponents(run, roles)[0];
      assert.equal(system.lockOpponent(run, opponent, roles), true);
      assert.equal(system.completeBattle(run, true), true);
      if (node.type !== "boss") assert.equal(system.completeReward(run), true);
    } else if (node.type === "event") {
      assert.equal(system.completeEvent(run, {choice: 0}), true);
    } else if (node.type === "shop") {
      assert.equal(system.completeShop(run), true);
    } else if (node.type === "rest") {
      assert.equal(system.completeRest(run, {choice: "currency"}), true);
    }
  }
  assert.equal(run.outcome, "victory");
  assert.equal(run.route.currentColumnIndex, run.route.columns.length);
  assert.equal(run.route.history.at(-1).type, "boss");
  assert.ok(run.battleHistory.length >= 6 && run.battleHistory.length <= 7);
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
  assert.equal(migrated.schemaVersion, 8);
  assert.equal(migrated.mode, "minimal");
  assert.equal(migrated.route, null);
  assert.equal(migrated.phase, "event");
});

test("v0.3.0 content meets event, artifact, chapter, protocol, memory, proof, and room minimums", () => {
  const content = global.GameOuterLoopContent;
  assert.equal(content.genericEvents.length, 40);
  for (const role of roles) {
    assert.equal(content.roleEvents.filter(item => item.role === role).length, 4);
    assert.equal(content.protocols.filter(item => item.role === role).length, 3);
    assert.equal(content.memories.filter(item => item.role === role).length, 8);
    assert.equal(content.proofs.filter(item => item.role === role).length, 3);
  }
  assert.equal(content.artifacts.length, 31);
  assert.equal(new Set(content.artifacts.map(item => item.id)).size, 31);
  assert.ok(content.artifacts.every(item => item.unique && item.price >= 0));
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

test("the first eight v0.2.7 anchor relics compile as single-level gameplay hooks", () => {
  const relics=global.GameOuterLoopContent.artifacts.filter(item=>item.v027);
  assert.equal(relics.length,8);
  assert.ok(relics.every(item=>item.maxLevel===1&&item.art.asset.endsWith(`${item.id}.png`)));
  const compiled=global.GameRelicMechanismSystem.compile(relics.map(item=>({id:item.id,hooks:item.hooks})));
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"temporaryItemCap",3),5);
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"temporaryItemSchedule",3),2);
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"rewardClaimed",0,{choice:"skip",boss:false}),12);
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"rewardClaimed",0,{choice:"skip",boss:true}),0);
  assert.equal(global.GameRelicMechanismSystem.entries(compiled,"battleStart").length,1);
  assert.equal(global.GameRelicMechanismSystem.entries(compiled,"temporaryItemOpeningSpawn").at(0).typeId,"ink-bottle");
  assert.equal(global.GameRelicMechanismSystem.entries(compiled,"temporaryItemPool").at(0).fixedTypeId,"copier");
  assert.equal(global.GameRelicMechanismSystem.entries(compiled,"temporaryItemClaim",{phase:"begin",owner:1}).at(0).min,2);
  assert.equal(global.GameRelicMechanismSystem.entries(compiled,"temporaryItemPlacement",{odd:true}).at(0).half,"disadvantaged");
});

test("v0.2.8 adds seven single-level anchor relics across route, economy, battle, and settlement hooks",()=>{
  const relics=global.GameOuterLoopContent.artifacts.filter(item=>item.v028);
  assert.equal(relics.length,7);
  assert.ok(relics.every(item=>item.maxLevel===1&&item.art.asset.endsWith(`${item.id}.png`)));
  const compiled=global.GameRelicMechanismSystem.compile(relics.map(item=>({id:item.id,hooks:item.hooks})));
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"battleSetup",0),2);
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"turnStart",0,{owner:1,ownerTurn:4}),-2);
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"eventResolved",0,{forfeitCard:true,first:true}),1);
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"restResolved",0,{removedCard:false,first:true}),15);
  assert.equal(global.GameRelicMechanismSystem.applyNumber(compiled,"settlement",0,{outcome:"victory",eventsAtLeast3:true}),1);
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
  assert.deepEqual(battle.enemy,{ink:8,cap:12});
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
  assert.ok(battle.enemy.ink!==4||battle.enemy.cap!==10||battle.units[0].shield||battle.units[0].hp!==3);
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

test("legacy workshop profiles migrate to the aether refinery without losing anchors", () => {
  const profile = system.normalizeProfile({anchors: 93, facilities: {inkWorkshop: 1}}, roles);
  assert.equal(profile.schemaVersion, 8);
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
  const battle={enemy:{ink:10},units:[{owner:2,dead:false,permanentMove:0,shield:0,maxHp:3,hp:3}]};
  bosses.applyBattleStart(battle,bosses.forRole("20735"));
  assert.equal(battle.enemy.ink,16);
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

test("v0.3.0 save manager migrates v2 slots without dropping profile data",()=>{
  const values=new Map(),storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
  values.set("v3-save.1",JSON.stringify({saveVersion:2,savedAt:"rc",profile:system.createProfile(roles),run:null}));
  const loaded=global.GameSaveSystem.createManager({storage,prefix:"v3-save"}).load(1);
  assert.equal(loaded.saveVersion,3);
  assert.equal(loaded.migratedFrom,2);
  assert.equal(loaded.profile.schemaVersion,8);
});

test("event, shop, and rest route nodes each return to the route map", () => {
  for (const type of ["event", "shop", "rest"]) {
    const run = system.createRun({role: "fine", seed: 314, mode: "route"});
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
  const selected = [];
  for (let battle = 0; battle < 6; battle++) {
    const columnIndex = run.route.columns.findIndex((column, index) => index >= run.route.currentColumnIndex &&
      column.nodes.some(node => ["battle", "elite", "boss"].includes(node.type)));
    run.route.currentColumnIndex = columnIndex;
    run.phase = "route";
    const node = run.route.columns[columnIndex].nodes.find(candidate => ["battle", "elite", "boss"].includes(candidate.type));
    system.selectRouteNode(run, node.id);
    const opponent = system.availableOpponents(run, roles)[0];
    selected.push(opponent);
    system.lockOpponent(run, opponent, roles);
    system.completeBattle(run, true);
    if (node.type !== "boss") system.completeReward(run);
  }
  assert.equal(new Set(selected.slice(0, 4)).size, 4);
  assert.ok(selected.every((opponent, index) => index === 0 || opponent !== selected[index - 1]));
});
