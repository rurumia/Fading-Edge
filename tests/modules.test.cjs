const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

global.window = global;

function load(relativePath) {
  const target = path.join(__dirname, "..", relativePath);
  delete require.cache[require.resolve(target)];
  require(target);
}

load("src/engine/effect-registry.js");
load("src/engine/role-skill-augmentation-system.js");
load("src/battlefield/world-space.js");
load("src/battlefield/geometry.js");
load("src/engine/archive-system.js");
load("src/engine/archive-target-snapshot.js");
load("src/engine/archive-cast-system.js");
load("src/engine/hand-system.js");
load("src/engine/discard-selection-system.js");
load("src/engine/modifier-system.js");
load("src/engine/status-system.js");
load("src/engine/drone-link-system.js");
load("src/engine/target-resolver.js");
load("src/engine/opponent-selection.js");
load("src/engine/disorder-storm-system.js");
load("src/engine/map-rules.js");
load("src/engine/relic-mechanism-system.js");
load("src/engine/map-item-system.js");
load("src/engine/spirit-action-strategies.js");
load("src/engine/spirit-action-policy.js");
load("src/content/character-20735.js");
load("src/content/effects-20735.js");
load("src/content/character-alisa.js");
load("src/content/effects-alisa.js");
load("src/ai/area-purge-targeting.js");
load("src/ai/strategy-registry.js");
load("src/ai/strategy-sina.js");
load("src/ai/strategy-fine.js");
load("src/ai/strategy-20735.js");
load("src/ai/strategy-alisa.js");
load("src/ai/strategy-planner.js");
load("src/ai/frenzy-planner.js");
load("src/engine/turn-engine.js");
load("src/ui/run-loadout-view.js");
load("src/ui/territory-progress-view.js");

global.window=global;
load("src/engine/opponent-ai.js");

test("enemy archive cadence leaves alternating turns for normal intents", () => {
  assert.equal(GameOpponentIntentRules.shouldEnemyArchive(1),true);
  assert.equal(GameOpponentIntentRules.shouldEnemyArchive(3),false);
  assert.equal(GameOpponentIntentRules.shouldEnemyArchive(5),true);
  assert.equal(GameOpponentIntentRules.shouldEnemyArchive(7),false);
});

test("all role calibrations alter their signature skill instead of generic combat stats", () => {
  const system=GameRoleSkillAugmentationSystem;
  const definitions=["sina","fine","20735","alisa"].flatMap(role=>system.definitions(role));
  assert.equal(definitions.length,12);
  assert.ok(definitions.every(item=>item.description&&item.role&&item.unlockLevel>=1));
  assert.ok(definitions.every(item=>!/(攻击力|开局墨水|最大耐久)[+＋]/.test(item.description)));
  assert.equal(system.skillCooldown({skillAugmentId:"alisa-twin-stage"},"alisa",1),2);
  assert.equal(system.overclockCost(3),5);
  assert.deepEqual(system.alisaTrapBehavior({skillAugmentId:"alisa-barbed-thread"},{owner:1,skillPuppet:true}),{
    damage:1,range:1.15,pulls:true
  });
});

test("20735 overclock archive waits two turns unless its matching boss relic is active",()=>{
  const system=GameRoleSkillAugmentationSystem;
  const battle={skillAugmentId:"20735-overclock-bypass",skillArtifact:null};
  assert.equal(system.overclockCooldown(battle,1),2);
  const side={owner:1,overclockArchiveUsed:false,overclockArchiveCd:0};
  assert.equal(system.overclockReady(battle,side),true);
  assert.equal(system.beginOverclockCooldown(battle,side),2);
  assert.equal(system.overclockReady(battle,side),false);
  side.overclockArchiveUsed=false;
  assert.equal(system.tickOverclockCooldown(side),1);
  assert.equal(system.overclockReady(battle,side),false);
  assert.equal(system.tickOverclockCooldown(side),0);
  assert.equal(system.overclockReady(battle,side),true);
  battle.skillArtifact={id:"parallel-archive-core",level:1};
  assert.equal(system.overclockCooldown(battle,1),1);
  battle.skillAugmentId="20735-validation-return";
  assert.equal(system.overclockCooldown(battle,1),2);
});

test("every playable role owns an independent enemy AI strategy", () => {
  assert.deepEqual(GameAIStrategyRegistry.ids().sort(),["20735","alisa","fine","sina"]);
  const context={flyingOwn:0,groundedOwn:3,phase:.2,hasOwn:()=>false};
  const def={name:"全体升空！",type:"效果卡",cost:10};
  const sinaScore=GameAIStrategyRegistry.get("sina").cardScore({def,context});
  const fineScore=GameAIStrategyRegistry.get("fine").cardScore({
    def,context:{...context,crystalArea:0,enemyUnits:[]}
  });
  assert.ok(sinaScore[0]>fineScore[0]);
});

test("enemy card ranking combines base tier with tactical synergy and actual impact", () => {
  const strategy={cardScore:({def})=>def.name==="rigid"?[9,-6,-8]:[8,8,-6]};
  const context={};
  const rigid={d:{name:"rigid",cost:8},inst:{},play:{meaningful:true,score:[1,2]}};
  const tactical={d:{name:"tactical",cost:6},inst:{},play:{meaningful:true,score:[1,10]}};
  const rigidScore=GameAIStrategyPlanner.cardDecisionScore(strategy,rigid,context);
  const tacticalScore=GameAIStrategyPlanner.cardDecisionScore(strategy,tactical,context);
  assert.ok(tacticalScore[0]>rigidScore[0]);
});

test("area purge targeting prefers the band with the best territory swing", () => {
  const oldProfiles=global.GameSpatialEffectProfiles;
  const oldAdapter=global.GameBattlefieldAdapter;
  try{
    global.GameSpatialEffectProfiles={geometry:(name,target)=>({
      kind:"rect",center:{x:target.c,y:1},width:2,height:10
    })};
    global.GameBattlefieldAdapter={cellToWorld:cell=>({x:cell.c,y:cell.r})};
    const cells=[];
    for(let c=0;c<9;c++)for(let r=0;r<3;r++)cells.push({c,r,owner:0});
    cells.filter(cell=>Math.abs(cell.c-2)<=1).forEach((cell,index)=>cell.owner=index<7?2:1);
    cells.filter(cell=>Math.abs(cell.c-6)<=1).forEach((cell,index)=>cell.owner=index<5?2:0);
    const dense=GameAreaPurgeTargeting.evaluate(1,{c:2,r:1},{cells,units:[]});
    const sparse=GameAreaPurgeTargeting.evaluate(1,{c:6,r:1},{cells,units:[]});
    assert.equal(dense.enemyInkRemoved,7);
    assert.equal(dense.friendlyInkRemoved,2);
    assert.equal(dense.projectedAreaDeltaGain,5);
    assert.ok(dense.score>sparse.score);
  }finally{
    global.GameSpatialEffectProfiles=oldProfiles;
    global.GameBattlefieldAdapter=oldAdapter;
  }
});

test("area purge targeting rejects enemy density that costs more friendly territory", () => {
  const oldProfiles=global.GameSpatialEffectProfiles;
  const oldAdapter=global.GameBattlefieldAdapter;
  try{
    global.GameSpatialEffectProfiles={geometry:(name,target)=>({
      kind:"rect",center:{x:target.c,y:1},width:2,height:10
    })};
    global.GameBattlefieldAdapter={cellToWorld:cell=>({x:cell.c,y:cell.r})};
    const cells=[];
    for(let c=0;c<9;c++)for(let r=0;r<4;r++)cells.push({c,r,owner:0});
    cells.filter(cell=>Math.abs(cell.c-2)<=1).forEach((cell,index)=>cell.owner=index<8?2:1);
    cells.filter(cell=>Math.abs(cell.c-6)<=1).forEach((cell,index)=>cell.owner=index<7?2:0);
    const mixed=GameAreaPurgeTargeting.evaluate(1,{c:2,r:1},{cells,units:[]});
    const clean=GameAreaPurgeTargeting.evaluate(1,{c:6,r:1},{cells,units:[]});
    assert.equal(mixed.projectedAreaDeltaGain,4);
    assert.equal(clean.projectedAreaDeltaGain,7);
    assert.ok(clean.score>mixed.score);
  }finally{
    global.GameSpatialEffectProfiles=oldProfiles;
    global.GameBattlefieldAdapter=oldAdapter;
  }
});

test("enemy 20735 area purge can target the player half and reads continuous ink", () => {
  const oldProfiles=global.GameSpatialEffectProfiles;
  const oldAdapter=global.GameBattlefieldAdapter;
  try{
    global.GameSpatialEffectProfiles={geometry:(name,target)=>({
      kind:"rect",center:{x:target.c,y:15},width:10,height:30
    })};
    global.GameBattlefieldAdapter={cellToWorld:cell=>({x:cell.c,y:cell.r})};
    const cells=[];
    for(let c=0;c<=60;c++)cells.push({c,r:15,owner:0,well:null,spellBlocked:false});
    const candidates=GameAreaPurgeTargeting.candidateCells(cells,2);
    assert.ok(candidates.some(cell=>cell.c===10));
    const paintField={sample:point=>point.x>=5&&point.x<=15?1:point.x>=25&&point.x<=35?-1:0};
    const playerBand=GameAreaPurgeTargeting.evaluate(2,{c:10,r:15},{cells,units:[],paintField});
    const ownBand=GameAreaPurgeTargeting.evaluate(2,{c:30,r:15},{cells,units:[],paintField});
    assert.ok(playerBand.enemyInkRemoved>250);
    assert.equal(playerBand.friendlyInkRemoved,0);
    assert.ok(playerBand.score>ownBand.score);
    const strategy=GameAIStrategyRegistry.get("20735");
    assert.doesNotThrow(()=>strategy.targetScore({
      def:{name:"区域净化协议"},target:{c:10,r:15},play:{purgeMetrics:playerBand},context:{owner:2}
    }));
  }finally{
    global.GameSpatialEffectProfiles=oldProfiles;
    global.GameBattlefieldAdapter=oldAdapter;
  }
});

test("shared summon placement avoids lethal pressure while rewarding wells and future paint", () => {
  const strategy={targetScore:()=>[0]};
  const def={target:"summon",type:"资源书灵",stats:{hp:3,paint:1}};
  const play={meaningful:true,score:[1,8],territory:4,waste:0};
  const context={
    owner:2,contestedWells:[{cell:{r:0,c:4}}],distanceToEnemy:target=>target.c===4?5:2,
    distanceToFriendly:()=>2,distanceToWells:target=>target.c===4?0:6,
    threatAt:target=>target.c===4?0:8
  };
  const safe={r:0,c:4,owner:2},exposed={r:0,c:8,owner:0};
  const safeScore=GameAIStrategyPlanner.targetDecisionScore(strategy,def,safe,play,context);
  const exposedScore=GameAIStrategyPlanner.targetDecisionScore(strategy,def,exposed,play,context);
  assert.ok(safeScore[0]>exposedScore[0]);
});

test("intent execution preflights ink and modular discard costs", () => {
  const source={id:1},discard={id:2,priority:9,order:1};
  const side={ink:3,hand:[source,discard],discard:[]};
  const def={name:"test",cost:4,target:"none"};
  const previous=global.discardRuleForCard;
  global.discardRuleForCard=()=>null;
  assert.equal(GameAIStrategyPlanner.executionDetails(side,source,def,null).reason,"墨水不足");
  side.ink=6;
  global.discardRuleForCard=()=>({count:1,reason:"test",allowProtected:false,allowArchived:false});
  assert.equal(GameAIStrategyPlanner.executionDetails(side,source,def,null).executable,true);
  discard.protected=true;
  assert.equal(GameAIStrategyPlanner.executionDetails(side,source,def,null).reason,"无法支付弃牌成本");
  if(previous===undefined)delete global.discardRuleForCard;
  else global.discardRuleForCard=previous;
});

test("frenzy obeys configured play priority instead of tactical score", () => {
  const first={id:1,priority:0,order:2};
  const second={id:2,priority:1,order:0};
  const third={id:3,priority:1,order:1};
  const chosen=GameFrenzyPlanner.choosePlay([third,second,first],instance=>
    instance===first?null:{instance,score:instance===third?999:1});
  assert.equal(chosen.instance,second);
});

test("frenzy sacrifice keeps protected cards and removes lowest configured priorities first", () => {
  const protectedCard={id:1,priority:9,order:3,protected:true};
  const cards=[{id:2,priority:1,order:0},{id:3,priority:8,order:1},{id:4,priority:8,order:2},protectedCard];
  assert.deepEqual(GameFrenzyPlanner.sacrificeCandidates(cards).map(card=>card.id),[4,3,2]);
});

test("frenzy archive spends near-full ink on a playable card instead", () => {
  const archived={id:1,priority:0,order:0};
  const playable={id:2,priority:1,order:0};
  const details={
    archivePlan:{instance:archived,def:{cost:10}},playablePlan:{inst:playable},
    ink:18,cap:20,pendingSkillArchives:0
  };
  assert.equal(GameFrenzyPlanner.shouldUseArchive(details),false);
});

test("frenzy archive stores an unaffordable priority card while ink is low", () => {
  const archived={id:1,priority:0,order:0};
  const playable={id:2,priority:1,order:0};
  const details={
    archivePlan:{instance:archived,def:{cost:10}},playablePlan:{inst:playable},
    ink:4,cap:20,pendingSkillArchives:0
  };
  assert.equal(GameFrenzyPlanner.shouldUseArchive(details),true);
});

test("frenzy archive breaks an unplayable hand but never builds a second pending skill archive", () => {
  const archivePlan={instance:{id:1,priority:0,order:0},def:{cost:10}};
  assert.equal(GameFrenzyPlanner.shouldUseArchive({
    archivePlan,playablePlan:null,ink:4,cap:20,pendingSkillArchives:0
  }),true);
  assert.equal(GameFrenzyPlanner.shouldUseArchive({
    archivePlan,playablePlan:null,ink:18,cap:20,pendingSkillArchives:0
  }),false);
  assert.equal(GameFrenzyPlanner.shouldUseArchive({
    archivePlan,playablePlan:null,ink:4,cap:20,pendingSkillArchives:1
  }),false);
});

test("frenzy archive does not replace an affordable strict-priority play", () => {
  const first={id:1,priority:0,order:0};
  assert.equal(GameFrenzyPlanner.shouldUseArchive({
    archivePlan:{instance:first,def:{cost:4}},playablePlan:{inst:first},
    ink:4,cap:20,pendingSkillArchives:0
  }),false);
});

test("disorder storm keeps complete envelopes apart and resolves flying units in stable order", () => {
  const storm=GameDisorderStormSystem;
  const cells=[
    {id:"edge",x:1,y:1},{id:"first",x:5,y:5},{id:"near",x:7,y:5},{id:"second",x:15,y:5}
  ];
  const legal=storm.legalCandidates(cells,{pointForCell:cell=>cell,radiusU:3,widthU:20,heightU:10});
  assert.deepEqual(legal.map(cell=>cell.id),["first","near","second"]);
  const landed=[];
  const battle={cells,units:[{id:2,birth:2,height:2,cell:{}},{id:1,birth:1,height:2,cell:{}}]};
  const results=storm.resolve(battle,{
    pointForCell:cell=>cell,pointForUnit:unit=>unit.cell,radiusU:3,widthU:20,heightU:10,rng:()=>0,
    moveAndLand:(unit,cell)=>{unit.height=1;unit.cell=cell;cell.ground=unit;landed.push(unit.id);return true}
  });
  assert.deepEqual(landed,[1,2]);
  assert.equal(results.length,2);
  assert.ok(Math.hypot(results[0].center.x-results[1].center.x,results[0].center.y-results[1].center.y)>=6);
});

test("run loadout preview keeps the first three relics in acquisition order", () => {
  const state={artifacts:[{id:"first",level:1},{id:"second",level:2},{id:"third",level:1},{id:"fourth",level:1}]};
  const preview=GameRunLoadoutView.previewArtifacts(state,id=>({id,name:id}));
  assert.deepEqual(preview.map(entry=>entry.definition.id),["first","second","third"]);
  assert.equal(preview[1].owned.level,2);
  assert.ok(GameRunLoadoutView.RUN_SCREEN_IDS.includes("battle"));
  assert.ok(GameRunLoadoutView.RUN_SCREEN_IDS.includes("summaryScreen"));
});

test("territory progress keeps exact segment ratios and readable labels at empty edges", () => {
  const state=GameTerritoryProgressView.model({player:450,neutral:900,enemy:450});
  assert.deepEqual(state.labels,{player:"25.0%",neutral:"50.0%",enemy:"25.0%"});
  assert.equal(state.percentages.player+state.percentages.neutral+state.percentages.enemy,100);
  const empty=GameTerritoryProgressView.model({player:0,neutral:1800,enemy:0});
  assert.deepEqual(empty.labels,{player:"0.0%",neutral:"100.0%",enemy:"0.0%"});
  assert.ok(empty.labelPositions.player<empty.labelPositions.neutral);
  assert.ok(empty.labelPositions.neutral<empty.labelPositions.enemy);
});

test("temporary map items scale from one to three with territory disparity", () => {
  assert.equal(global.GameMapItemSystem.atlasUrl, "images/battle_map_items_atlas.png");
  assert.equal(GameMapItemSystem.spawnCount(400,400,1800),1);
  assert.equal(GameMapItemSystem.spawnCount(620,390,1800),2);
  assert.equal(GameMapItemSystem.spawnCount(1000,300,1800),3);
  assert.equal(GameMapItemSystem.definitions().length,9);
});

test("spirit action registry exposes ten configurable strategies with player-facing descriptions", () => {
  const strategies = GameSpiritActionStrategies.options();
  assert.equal(strategies.length, 10);
  assert.equal(new Set(strategies.map(strategy => strategy.id)).size, 10);
  assert.ok(strategies.every(strategy => strategy.name && strategy.description.length >= 10));
  for (const id of ["expand","aggressive","avoid","guard","item","well","frontline","intercept","survival","support"])
    assert.ok(strategies.some(strategy => strategy.id === id));
});

test("one temporary item assigns only one active seeker per faction", () => {
  const item={id:"item-a",typeId:"weapon-module",cell:{r:0,c:5},claimantUnitId:null,claimOwner:0};
  const units=Array.from({length:3},(_,index)=>({
    id:index+1,birth:index+1,owner:1,cell:{r:0,c:index},dead:false,resource:false,
    move:3,attack:index,ai:"expand",actionLogic:index===2?"item":"expand",tags:[]
  }));
  const assignments=GameSpiritActionPolicy.assignItemSeekers({units,temporaryItems:[item]}, {
    distance:(left,right)=>Math.abs(left.c-right.c),hasTag:(unit,tag)=>unit.tags.includes(tag),movementFor:unit=>unit.move
  });
  assert.equal(assignments.size,1);
  assert.equal(assignments.get(3).itemId,"item-a");
});

test("large formations assign at most two seekers to distinct temporary items", () => {
  const units=Array.from({length:6},(_,index)=>({
    id:index+1,birth:index+1,owner:1,cell:{r:0,c:index},dead:false,resource:false,
    move:4,attack:1,ai:"expand",actionLogic:"item",tags:[]
  }));
  const items=Array.from({length:3},(_,index)=>({
    id:`item-${index}`,typeId:"ink-bottle",cell:{r:0,c:7+index*2},claimantUnitId:null,claimOwner:0
  }));
  const assignments=GameSpiritActionPolicy.assignItemSeekers({units,temporaryItems:items}, {
    distance:(left,right)=>Math.abs(left.c-right.c),hasTag:(unit,tag)=>unit.tags.includes(tag),movementFor:unit=>unit.move
  });
  assert.equal(assignments.size,2);
  assert.equal(new Set([...assignments.values()].map(intent=>intent.itemId)).size,2);
});

test("an existing item claimant keeps the task while traps, resources and distant spirits are excluded", () => {
  const item={id:"held",typeId:"ink-bottle",cell:{r:0,c:4},claimantUnitId:2,claimOwner:1};
  const units=[
    {id:1,birth:1,owner:1,cell:{r:0,c:3},dead:false,resource:false,move:3,ai:"item",tags:["陷阱"]},
    {id:2,birth:2,owner:1,cell:{r:0,c:4},dead:false,resource:true,move:0,ai:"avoid",tags:[]},
    {id:3,birth:3,owner:1,cell:{r:0,c:30},dead:false,resource:false,move:2,ai:"item",tags:[]}
  ];
  const assignments=GameSpiritActionPolicy.assignItemSeekers({units,temporaryItems:[item]}, {
    distance:(left,right)=>Math.abs(left.c-right.c),hasTag:(unit,tag)=>unit.tags.includes(tag),movementFor:unit=>unit.move
  });
  assert.deepEqual([...assignments.keys()],[2]);
  assert.equal(assignments.get(2).holding,true);
});

test("lethal combat outranks an unclaimed temporary item task", () => {
  const unit={id:1,owner:1,cell:{r:0,c:0},actionLogic:"item",ai:"expand"};
  const intent={item:{id:"item",typeId:"weapon-module",cell:{r:0,c:2}},holding:false,value:9};
  const decision=GameSpiritActionPolicy.scorePlan({
    unit,plan:{cell:{r:0,c:1}},intent,baseScore:[99],distance:(left,right)=>Math.abs(left.c-right.c),
    metrics:{attack:{kill:1,survive:1,netDamage:3},enemyIsClose:false,threatMargin:2}
  });
  assert.equal(decision.score[0],7);
  assert.equal(decision.reason,"击杀机会");
  assert.equal(decision.itemDominant,false);
});

test("relic mechanism registry exposes all forty-one data-driven hooks", () => {
  assert.equal(GameRelicMechanismSystem.HOOKS.length,41);
  assert.equal(new Set(GameRelicMechanismSystem.HOOKS).size,41);
  for(const id of ["battleStart","eventResolved","shopPurchase","temporaryItemCap","temporaryItemOpeningSpawn","settlement","unitStatsResolved"]){
    assert.ok(GameRelicMechanismSystem.HOOKS.includes(id));
  }
});

test("relic transactions preview without gameplay mutation and commit only once", () => {
  const state={relicRuntime:{version:2,counters:{},transactions:{},diagnostics:[],logs:[]},currency:10};
  const hooks=GameRelicMechanismSystem.compile([{id:"once-source",hooks:{
    eventResolved:{operation:"add",value:4,once:"observation",observationKey:"current"}
  }}]);
  const before=JSON.stringify(state);
  const draft=GameRelicMechanismSystem.preview(state,hooks,"eventResolved",{
    transactionId:"event-1",initialValue:2,context:{observation:"current"}
  });
  const checked=GameRelicMechanismSystem.validate(state,draft);
  assert.equal(draft.value,6);
  assert.equal(JSON.stringify(state),before);
  let applications=0;
  const first=GameRelicMechanismSystem.commit(state,checked,preview=>{
    applications++;
    state.currency+=preview.value;
    return {currency:state.currency};
  });
  const second=GameRelicMechanismSystem.commit(state,checked,()=>{applications++;return false;});
  assert.deepEqual(second,first);
  assert.equal(applications,1);
  assert.equal(state.currency,16);

  const repeated=GameRelicMechanismSystem.preview(state,hooks,"eventResolved",{
    transactionId:"event-2",initialValue:2,context:{observation:"current"}
  });
  assert.equal(repeated.entries.length,0);
  assert.equal(repeated.value,2);
});

test("relic transaction chain caps and numeric operations are deterministic", () => {
  const state={relicRuntime:{version:2,counters:{},transactions:{},diagnostics:[],logs:[]}};
  const hooks=GameRelicMechanismSystem.compile([
    {id:"add",acquiredAt:4,hooks:{cardCostResolved:{operation:"add",value:3}}},
    {id:"set",acquiredAt:3,hooks:{cardCostResolved:{operation:"set",value:4}}},
    {id:"multiply",acquiredAt:2,hooks:{cardCostResolved:{operation:"multiply",value:2}}},
    {id:"maximum",acquiredAt:1,hooks:{cardCostResolved:{operation:"max",value:12}}},
    {id:"minimum",acquiredAt:0,hooks:{cardCostResolved:{operation:"min",value:10}}}
  ]);
  assert.equal(GameRelicMechanismSystem.applyNumber(hooks,"cardCostResolved",99),12);
  const draft=GameRelicMechanismSystem.preview(state,hooks,"cardCostResolved",{
    transactionId:"chain-overflow",initialValue:1,chainDepth:9,chainCap:8
  });
  assert.equal(GameRelicMechanismSystem.validate(state,draft).reason,"chain-cap");
  assert.equal(Object.keys(state.relicRuntime.transactions).length,0);
});

test("relic hooks raise the temporary item cap and place a fixed beast item on the enemy half", () => {
  const relicHooks=GameRelicMechanismSystem.compile([{
    id:"sealed-beast-key",level:1,hooks:{
      temporaryItemCap:{operation:"add",value:2},
      temporaryItemOpeningSpawn:{typeId:"release-beast",half:"enemy",position:"center",count:1}
    }
  }]);
  const cells=Array.from({length:180},(_,index)=>({r:Math.floor(index/60),c:index%60,ground:null,well:null,mapItem:null,crystal:false,spellBlocked:false}));
  const battle={
    round:0,rng:()=>.25,cells,wells:[],units:[],player:{},enemy:{},
    outerEffects:{relicHooks},temporaryItems:[],isBoss:false,isElite:false
  };
  GameMapItemSystem.initialize(battle,battle.rng,{distance:(left,right)=>Math.abs(left.r-right.r)+Math.abs(left.c-right.c)});
  assert.equal(battle.mapItemState.activeCap,5);
  assert.equal(battle.temporaryItems.length,1);
  assert.equal(battle.temporaryItems[0].typeId,"release-beast");
  assert.ok(battle.temporaryItems[0].cell.c>=30);
});

test("temporary item spawn count never exceeds its relic-adjusted active cap", () => {
  const relicHooks=GameRelicMechanismSystem.compile([{id:"narrow-field",hooks:{temporaryItemCap:{operation:"set",value:1}}}]);
  const cells=Array.from({length:180},(_,index)=>({r:Math.floor(index/60),c:index%60,ground:null,well:null,mapItem:null,crystal:false,spellBlocked:false}));
  const battle={round:5,rng:()=>.1,cells,wells:[],units:[],player:{},enemy:{},outerEffects:{relicHooks},isBoss:false,isElite:false};
  const distance=(left,right)=>Math.abs(left.r-right.r)+Math.abs(left.c-right.c);
  GameMapItemSystem.initialize(battle,battle.rng,{distance});
  GameMapItemSystem.spawn(battle,{playerArea:1000,enemyArea:200,total:1800,distance},battle.rng);
  assert.equal(battle.temporaryItems.length,1);
  GameMapItemSystem.spawn(battle,{playerArea:1000,enemyArea:200,total:1800,distance},battle.rng);
  assert.equal(battle.temporaryItems.length,1);
  assert.equal(battle.mapItemState.waitingForSlot,true);
  assert.equal(battle.mapItemState.nextSpawnRound,null);
});

test("a full temporary item field waits for one item to be consumed before scheduling one replacement", () => {
  const relicHooks=GameRelicMechanismSystem.compile([{id:"single-slot",hooks:{temporaryItemCap:{operation:"set",value:1}}}]);
  const cells=Array.from({length:180},(_,index)=>({r:Math.floor(index/60),c:index%60,ground:null,well:null,mapItem:null,crystal:false,spellBlocked:false}));
  const battle={round:5,rng:()=>.1,cells,wells:[],units:[],player:{},enemy:{},outerEffects:{relicHooks},isBoss:false,isElite:false};
  const distance=(left,right)=>Math.abs(left.r-right.r)+Math.abs(left.c-right.c);
  GameMapItemSystem.initialize(battle,battle.rng,{distance});
  GameMapItemSystem.spawn(battle,{playerArea:1000,enemyArea:200,total:1800,distance},battle.rng);
  const item=battle.temporaryItems[0];
  item.required=1;
  const unit={id:99,owner:1,birth:1,cell:item.cell,dead:false,tags:[]};
  battle.units=[unit,...Array.from({length:5},(_,index)=>({id:200+index,neutralBeast:true,dead:false,tags:[],cell:cells[120+index]}))];
  const activated=GameMapItemSystem.advanceClaims(battle,{distance,hasTag:(entity,tag)=>entity.tags.includes(tag)});
  assert.equal(activated.length,1);
  assert.equal(battle.temporaryItems.length,0);
  assert.equal(battle.mapItemState.pendingReplacement,true);
  assert.equal(battle.mapItemState.nextSpawnRound,8);
  assert.equal(GameMapItemSystem.due(battle),false);
  battle.round=8;
  assert.equal(GameMapItemSystem.due(battle),true);
  GameMapItemSystem.spawn(battle,{playerArea:1000,enemyArea:200,total:1800,distance},battle.rng);
  assert.equal(battle.temporaryItems.length,1);
  assert.equal(battle.mapItemState.pendingReplacement,false);
  assert.equal(battle.mapItemState.waitingForSlot,true);
  assert.equal(battle.units.filter(candidate=>candidate.neutralBeast).length,5);
});

test("odd temporary item spawns favor the disadvantaged half", () => {
  const lowRoll=()=>.1;
  assert.deepEqual(GameMapItemSystem.ownersForCount(1,300,700,lowRoll),[1]);
  const owners=GameMapItemSystem.ownersForCount(3,800,200,lowRoll);
  assert.equal(owners.filter(owner=>owner===2).length,2);
  assert.equal(owners.filter(owner=>owner===1).length,1);
});

test("a non-trap spirit activates a temporary item after three continuous rounds", () => {
  const cell={r:0,c:0,mapItem:null},unit={id:7,owner:1,birth:1,cell:{r:0,c:1},dead:false,tags:[]};
  const item={id:"item",typeId:"ink-bottle",cell,claimantUnitId:null,claimOwner:0,progress:0,required:3};
  cell.mapItem=item;
  const battle={temporaryItems:[item],units:[unit]};
  const context={distance:(left,right)=>Math.abs(left.c-right.c),hasTag:(entity,tag)=>entity.tags.includes(tag)};
  assert.deepEqual(GameMapItemSystem.advanceClaims(battle,context),[]);
  assert.deepEqual(GameMapItemSystem.advanceClaims(battle,context),[]);
  const activated=GameMapItemSystem.advanceClaims(battle,context);
  assert.equal(activated[0].unit,unit);
  assert.equal(battle.temporaryItems.length,0);
  assert.equal(cell.mapItem,null);
});

test("trap spirits cannot occupy temporary items", () => {
  const item={id:"item",typeId:"ink-bottle",cell:{r:0,c:0},claimantUnitId:null,claimOwner:0,progress:0,required:3};
  const battle={temporaryItems:[item],units:[{id:1,owner:1,birth:1,cell:{r:0,c:1},dead:false,tags:["陷阱"]}]};
  const activated=GameMapItemSystem.advanceClaims(battle,{
    distance:(left,right)=>Math.abs(left.c-right.c),hasTag:(entity,tag)=>entity.tags.includes(tag)
  });
  assert.deepEqual(activated,[]);
  assert.equal(item.progress,0);
});

test("discard selection excludes the played and protected cards and commits exactly once", () => {
  const source={id:1,name:"使用牌",priority:0,order:0};
  const low={id:2,name:"低优先级",priority:1,order:1};
  const high={id:3,name:"高优先级",priority:8,order:2};
  const protectedCard={id:4,name:"保护牌",priority:9,order:3,protected:true};
  const side={hand:[source,low,high,protectedCard],discard:[]};
  const rule=GameDiscardSelectionSystem.ruleFor({name:"测试牌",discardRule:{count:1,reason:"测试"}});
  assert.deepEqual(GameDiscardSelectionSystem.candidates(side,source,rule),[low,high]);
  assert.deepEqual(GameDiscardSelectionSystem.choose(side,source,rule),[high]);
  assert.equal(GameDiscardSelectionSystem.validate(side,source,rule,[source]),false);
  assert.deepEqual(GameDiscardSelectionSystem.commit(side,source,rule,[high]),[high]);
  assert.deepEqual(side.hand,[source,low,protectedCard]);
  assert.deepEqual(side.discard,[high]);
});

test("conditional discard rules only activate for matching card targets", () => {
  const def={name:"系统维护",discardRule:{count:1,condition:"targetResource"}};
  assert.equal(GameDiscardSelectionSystem.ruleFor(def,{targetEntity:{resource:false}}),null);
  assert.equal(GameDiscardSelectionSystem.ruleFor(def,{targetEntity:{resource:true}}).count,1);
});

test("expired flight retries landing when the ground layer is temporarily full", () => {
  const unit = {flying: 1};
  let attempts = 0;
  assert.equal(GameFlightStatus.advance(unit, () => { attempts++; return false; }), false);
  assert.equal(attempts, 1);
  assert.equal(unit.flying, 1);
  assert.equal(GameFlightStatus.advance(unit, () => { attempts++; return true; }), true);
  assert.equal(attempts, 2);
  assert.equal(unit.flying, 0);
});

test("crystal tiles reject ownership changes and every later cell effect", () => {
  const rules = GameMapRulesSystem.createDefault();
  const cell = {owner: 2, crystal: true, studied: false, spellBlocked: false};
  assert.equal(rules.tryChangeOwner(cell, 0, {source: "card"}), false);
  assert.equal(rules.tryCellEffect(cell, "neutralize", current => { current.owner = 0; }, {source: "card"}), false);
  assert.equal(rules.tryCellEffect(cell, "studied", current => { current.studied = true; }, {source: "skill"}), false);
  assert.equal(rules.tryCellEffect(cell, "studied", current => { current.studied = true; }, {sourceCleanup: true}), false);
  assert.equal(rules.tryCellEffect(cell, "spell-block", current => { current.spellBlocked = true; }, {source: "card"}), false);
  assert.deepEqual(cell, {owner: 2, crystal: true, studied: false, spellBlocked: false});
});

test("non-crystal tiles still accept normal cell effects", () => {
  const rules = GameMapRulesSystem.createDefault();
  const cell = {owner: 2, crystal: false, studied: false, spellBlocked: false};
  assert.equal(rules.tryCellEffect(cell, "neutralize", current => { current.owner = 0; }, {source: "card"}), true);
  assert.equal(rules.tryCellEffect(cell, "studied", current => { current.studied = true; }, {source: "skill"}), true);
  assert.equal(cell.owner, 0);
  assert.equal(cell.studied, true);
});

test("area purge neutralizes one continuous band and pushes every intersecting unit", () => {
  const crystalUnit = {id: 1};
  const normalUnit = {id: 2};
  const pushed = [], applied = [];
  const shape = {kind: "rect", center: {x: 5, y: 15}, width: 10, height: 30};
  const api = {
    spatialShape: () => shape,
    applySpatialEffect: (name, target, operation) => applied.push({name, target, operation}),
    unitsTouchingShape: target => target === shape ? [crystalUnit, normalUnit] : [],
    pushToHalfEdge: unit => pushed.push(unit)
  };
  GameEffectRegistry.invoke("20735.area-purge", "play", {owner: 1, target: {x: 5, y: 12}, api});
  assert.equal(applied.length, 1);
  assert.equal(applied[0].operation.mode, "neutralize");
  assert.deepEqual(pushed, [crystalUnit, normalUnit]);
});

test("20735 registers one character and a complete 17-card deck", () => {
  const module = GameContentModules.characters.find(entry => entry.role.id === "20735");
  assert.ok(module);
  assert.equal(module.cards.length, 17);
  assert.equal(new Set(module.cards.map(card => card.name)).size, 17);
  assert.equal(module.cards.filter(card => card.type === "资源书灵").length, 4);
  assert.equal(module.cards.at(-1).name, "超维归档：奇点");
  module.cards.forEach(card => assert.ok(GameEffectRegistry.has(card.effectId), card.effectId));
});

test("Alisa registers the 17-card deck and every card effect", () => {
  const module=GameContentModules.characters.find(entry=>entry.role.id==="alisa");
  assert.ok(module);
  assert.equal(module.cards.length,17);
  assert.equal(new Set(module.cards.map(card=>card.name)).size,17);
  assert.equal(module.cards.filter(card=>card.type==="资源书灵").length,4);
  module.cards.forEach(card=>assert.ok(GameEffectRegistry.has(card.effectId),card.effectId));
});

test("Alisa string puppet damages, binds, and stops an entering enemy", () => {
  const puppet={id:1,owner:1,cell:{x:0}};
  const enemy={id:2,owner:2,cell:{x:1},dead:false};
  const event={stopMovement:false},calls=[];
  const api={
    distance:()=>1,
    damage:(...args)=>calls.push(["damage",...args]),
    applyStatus:(...args)=>calls.push(["status",...args]),
    notifyControl:(...args)=>calls.push(["control",...args])
  };
  GameEffectRegistry.invoke("alisa.string-puppet","enemyEntered",{unit:puppet,enemy,event,api});
  assert.equal(puppet.revealed,true);
  assert.equal(event.stopMovement,true);
  assert.deepEqual(calls.map(call=>call[0]),["damage","status","control"]);
  assert.equal(calls[1][2],"alisa.bound");
});

test("Alisa barbed skill puppet pulls an entering survivor before binding", () => {
  const puppet={id:1,owner:1,skillPuppet:true,skillTrapBehavior:{damage:1,range:1.15,pulls:true}};
  const enemy={id:2,owner:2,dead:false};
  const event={stopMovement:false},calls=[];
  const api={
    distance:()=>1,
    damage:(...args)=>calls.push(["damage",...args]),
    moveToward:(...args)=>calls.push(["move",...args]),
    applyStatus:(...args)=>calls.push(["status",...args]),
    notifyControl:(...args)=>calls.push(["control",...args])
  };
  GameEffectRegistry.invoke("alisa.string-puppet","enemyEntered",{unit:puppet,enemy,event,api});
  assert.deepEqual(calls.map(call=>call[0]),["damage","move","status","control"]);
  assert.deepEqual(calls[1].slice(1),[enemy,puppet,1,{forcedOwner:1}]);
  assert.equal(event.stopMovement,true);
});

test("Alisa resource spirits follow every documented production and leaving hook", () => {
  const unit={id:1,owner:1,name:"资源书灵",cell:{r:2,c:2}};
  const side={alisaControlEvents:1};
  const calls=[];
  const api={
    gainInk:(...args)=>calls.push(["ink",...args]),
    assimilateNeutralEdges:(...args)=>calls.push(["assimilate",...args]),
    summonStringPuppet:(...args)=>calls.push(["puppet",...args])
  };
  GameEffectRegistry.invoke("alisa.greedy-bank","turnStart",{unit,side,api});
  GameEffectRegistry.invoke("alisa.greedy-bank","turnEnd",{unit,side,api});
  GameEffectRegistry.invoke("alisa.toxic-spindle","turnEnd",{unit,side,api});
  GameEffectRegistry.invoke("alisa.molting-box","summon",{unit,side,api});
  GameEffectRegistry.invoke("alisa.molting-box","leaving",{unit,side,api});
  assert.deepEqual(calls.filter(call=>call[0]==="ink").map(call=>call[2]),[2,2,2,2,2]);
  assert.deepEqual(calls.find(call=>call[0]==="assimilate"),["assimilate",1,2]);
  assert.deepEqual(calls.find(call=>call[0]==="puppet"),["puppet",1,unit.cell]);
});

test("Alisa marionette dancer cannot attack and reduces adjacent movement to at least one", () => {
  const unit={owner:1},enemy={move:2,permanentMove:0,bonusMove:0,effectMove:0};
  const api={distance:()=>1};
  GameEffectRegistry.invoke("alisa.marionette-dancer","enemyBeforeUnitAct",{unit,enemy,api});
  assert.equal(enemy.effectMove,-1);
  assert.equal(GameEffectRegistry.invoke("alisa.marionette-dancer","preventAttack",{unit,api}),true);
});

test("Alisa iron maiden damages, binds, consumes durability, and stops movement", () => {
  const unit={owner:1,hp:1,revealed:false},enemy={dead:false},event={stopMovement:false};
  const calls=[];
  const api={
    distance:()=>1,
    damage:(...args)=>calls.push(["damage",...args]),
    applyStatus:(...args)=>calls.push(["status",...args]),
    notifyControl:(...args)=>calls.push(["control",...args]),
    destroy:(...args)=>calls.push(["destroy",...args])
  };
  GameEffectRegistry.invoke("alisa.iron-maiden","enemyEntered",{unit,enemy,event,api});
  assert.equal(unit.revealed,true);
  assert.equal(unit.hp,0);
  assert.equal(event.stopMovement,true);
  assert.deepEqual(calls.map(call=>call[0]),["damage","status","control","destroy"]);
});

test("Alisa dollhouse swaps once without recursively triggering entry hooks", () => {
  const unit={owner:1,hp:3,revealed:false},enemy={dead:false},event={stopMovement:false};
  const calls=[];
  const api={
    distance:()=>1,
    swap:(...args)=>{calls.push(["swap",...args]);return true},
    applyStatus:(...args)=>calls.push(["status",...args]),
    destroy:()=>{throw new Error("dollhouse should survive")}
  };
  GameEffectRegistry.invoke("alisa.dollhouse","enemyEntered",{unit,enemy,event,api});
  assert.equal(event.stopMovement,true);
  assert.equal(calls.filter(call=>call[0]==="swap").length,1);
  assert.equal(calls[0][3].triggerEntries,false);
  assert.equal(calls[0][3].controlKind,"trap");
  assert.equal(calls[1][2],"alisa.miniature");
});

test("Alisa toy curse suppresses a unit for three actions and restores its durability cap", () => {
  const unit={attack:3,bonusAttack:0,effectAttack:0,move:4,permanentMove:0,bonusMove:0,effectMove:0,
    paint:2,effectPaint:0,maxHp:7,hp:6};
  GameStatusSystem.apply(unit,"alisa.toy");
  assert.equal(unit.maxHp,1);
  assert.equal(unit.hp,1);
  assert.equal(unit.suppressEffects,true);
  for(let action=0;action<3;action++){
    unit.effectAttack=0;unit.effectMove=0;unit.effectPaint=0;
    GameStatusSystem.invoke(unit,"beforeAction",{movementBeforeStatus:4,paintBeforeStatus:2});
    assert.equal(unit.effectAttack,-3);
    assert.equal(unit.effectMove,0);
    assert.equal(unit.effectPaint,-2);
    GameStatusSystem.invoke(unit,"afterAction");
  }
  assert.equal(GameStatusSystem.has(unit,"alisa.toy"),false);
  assert.equal(unit.maxHp,7);
  assert.equal(unit.suppressEffects,false);
});

test("Alisa ticket machine charges once for each control event", () => {
  const unit={id:7,owner:1},enemy={id:8,dead:false},event={ticketClaims:new Set()};
  let damage=0,ink=0;
  const api={damage:()=>damage++,gainInk:()=>ink++};
  GameEffectRegistry.invoke("alisa.ticket-machine","enemyControlled",{unit,enemy,event,api});
  GameEffectRegistry.invoke("alisa.ticket-machine","enemyControlled",{unit,enemy,event,api});
  assert.equal(damage,1);
  assert.equal(ink,1);
});

test("Alisa marionette twins only summon one copy", () => {
  const source = {id: 1, owner: 1, cell: {r: 2, c: 2}};
  const copy = {id: 2, owner: 1, copyOf: source.id};
  let summons = 0;
  const api = {
    neighbors: () => [{r: 2, c: 3}],
    canSummonToken: () => true,
    summonCopy: () => { summons++; return copy; }
  };
  GameEffectRegistry.invoke("alisa.marionette-twins", "summon", {unit: source, api});
  assert.equal(summons, 1);
  assert.equal(source.twinId, copy.id);
  GameEffectRegistry.invoke("alisa.marionette-twins", "summon", {unit: copy, api});
  assert.equal(summons, 1);
});

test("Alisa marionette twins prefer maximum separation without exceeding five cells", () => {
  const source={id:1,owner:1,twinId:2,cell:{r:0,c:0}};
  const copy={id:2,owner:1,twinId:1,cell:{r:0,c:1}};
  const api={
    units:()=>[source,copy],
    distance:(first,second)=>Math.abs(first.c-second.c)
  };
  const score=cell=>GameEffectRegistry.invoke("alisa.marionette-twins","planScore",{
    unit:source,plan:{cell},api
  });
  assert.deepEqual(score({r:0,c:6}),[1,5]);
  assert.deepEqual(score({r:0,c:5}),[1,4]);
  assert.deepEqual(score({r:0,c:7}),[0,5]);
});

test("Alisa jack box paints and pushes every nearby unit only when destroyed", () => {
  const unit={id:1,owner:1},near={id:2,dead:false},far={id:3,dead:false};
  const calls=[];
  const api={
    paintArea:(...args)=>calls.push(["paint",...args]),
    units:()=>[unit,near,far],
    distance:(_unit,other)=>other===near?1:3,
    pushAway:(...args)=>calls.push(["push",...args])
  };
  GameEffectRegistry.invoke("alisa.jack-box","leaving",{unit,death:false,api});
  assert.equal(calls.length,0);
  GameEffectRegistry.invoke("alisa.jack-box","leaving",{unit,death:true,api});
  assert.deepEqual(calls.map(call=>call[0]),["paint","push"]);
  assert.equal(calls[1][1],near);
  assert.equal(calls[1][3],2);
});

test("Alisa blind snake guard marks every successfully painted cell as poisonous", () => {
  const cell={};
  GameEffectRegistry.invoke("alisa.blind-snake-guard","painted",{unit:{owner:2},cell});
  assert.equal(cell.poisonOwner,2);
});

test("Alisa ouroboros immunity and trap consumption apply the full growth and pull effect", () => {
  const unit={owner:1,maxHp:8,hp:6},blocker={dead:false},enemies=[{id:1},{id:2}];
  const calls=[];
  const api={
    hasTag:(_target,tag)=>tag==="道具",
    remove:(...args)=>calls.push(["remove",...args]),
    units:owner=>owner===2?enemies:[],enemyOwner:()=>2,
    moveToward:(...args)=>calls.push(["pull",...args])
  };
  assert.equal(GameEffectRegistry.invoke("alisa.ouroboros","forcedMoveImmune",{unit,api}),true);
  assert.equal(GameEffectRegistry.invoke("alisa.ouroboros","instantKillImmune",{unit,api}),true);
  assert.equal(GameEffectRegistry.invoke("alisa.ouroboros","canEnterOccupied",{unit,blocker,api}),true);
  assert.equal(GameEffectRegistry.invoke("alisa.ouroboros","enterOccupied",{unit,blocker,api}),true);
  assert.equal(unit.maxHp,10);
  assert.equal(unit.hp,8);
  assert.equal(calls.filter(call=>call[0]==="pull").length,2);
  assert.deepEqual(calls[0],["remove",blocker,false,{suppressLeaving:true}]);
});

test("Alisa snake kiss attacks the nearest legal friendly target", () => {
  const enemy={id:1,owner:2,birth:1},flying={id:2,owner:2,birth:2},ground={id:3,owner:2,birth:3};
  const calls=[];
  const api={
    asUnit:target=>target,
    units:()=>[enemy,flying,ground],
    canForceCombat:(_attacker,target)=>target===ground,
    distance:(_attacker,target)=>target===ground?1.1:1,
    forceCombat:(...args)=>{calls.push(["combat",...args]);return true},
    damage:(...args)=>calls.push(["damage",...args]),
    notifyControl:(...args)=>calls.push(["control",...args])
  };
  GameEffectRegistry.invoke("alisa.snake-kiss","play",{owner:1,target:enemy,api});
  assert.deepEqual(calls.map(call=>call[0]),["combat","control"]);
  assert.deepEqual(calls[0].slice(1),[enemy,ground]);
});

test("Alisa snake kiss self-damages when no friendly target can legally be attacked", () => {
  const enemy={id:1,owner:2,birth:1},ally={id:2,owner:2,birth:2};
  const calls=[];
  const api={
    asUnit:target=>target,units:()=>[enemy,ally],canForceCombat:()=>false,distance:()=>1,
    forceCombat:()=>{throw new Error("illegal combat must not start")},
    damage:(...args)=>calls.push(["damage",...args]),
    notifyControl:(...args)=>calls.push(["control",...args])
  };
  GameEffectRegistry.invoke("alisa.snake-kiss","play",{owner:1,target:enemy,api});
  assert.deepEqual(calls,[
    ["damage",enemy,1,enemy],
    ["control",1,enemy,"status",enemy]
  ]);
});

test("Alisa graft swap only skips the enemy action after a successful exchange", () => {
  const first={},second={skipMoveOnce:false};
  const api={swap:()=>false};
  GameEffectRegistry.invoke("alisa.graft-swap","play",{owner:1,target:{first,second},api});
  assert.equal(second.skipMoveOnce,false);
  api.swap=()=>true;
  GameEffectRegistry.invoke("alisa.graft-swap","play",{owner:1,target:{first,second},api});
  assert.equal(second.skipMoveOnce,true);
});

test("Alisa guillotine destroys a low-durability target and summons one jack box", () => {
  const cell={},enemy={hp:2,cell};
  const calls=[];
  const api={
    asUnit:target=>target,effect:()=>false,
    destroy:target=>calls.push(["destroy",target]),
    summonCard:(...args)=>calls.push(["summon",...args])
  };
  GameEffectRegistry.invoke("alisa.curtain-guillotine","play",{owner:1,target:enemy,api});
  assert.deepEqual(calls,[["destroy",enemy],["summon",1,"惊吓小丑盒",cell]]);
});

test("Alisa substitute puppet reflects lethal damage without treating its escape as enemy control", () => {
  const target={owner:1,tags:["人偶"]},source={owner:2,dead:false},instance={};
  const calls=[];
  const api={
    hasTag:(_target,tag)=>tag==="人偶",consumeReaction:()=>true,units:()=>[],enemyOwner:()=>2,
    damage:(...args)=>calls.push(["damage",...args]),
    randomMove:(...args)=>calls.push(["move",...args]),log:(...args)=>calls.push(["log",...args])
  };
  const result=GameEffectRegistry.invoke("alisa.substitute-puppet","fatalDamage",{
    target,amount:4,source,side:{},instance,api
  });
  assert.equal(result,true);
  assert.deepEqual(calls[0],["damage",source,4,target,{noResponse:true}]);
  assert.deepEqual(calls[1],["move",target]);
});

test("Alisa puppet curse applies toy status and reports one control event", () => {
  const enemy={};
  const calls=[];
  const api={
    asUnit:target=>target,
    applyStatus:(...args)=>calls.push(["status",...args]),
    notifyControl:(...args)=>calls.push(["control",...args])
  };
  GameEffectRegistry.invoke("alisa.puppet-curse","play",{owner:1,target:enemy,api});
  assert.equal(calls[0][2],"alisa.toy");
  assert.deepEqual(calls[1],["control",1,enemy,"status",enemy]);
});

test("Alisa green scale maze only fills originally neutral cells", () => {
  const neutral = {owner: 0, ground: null, well: null};
  const friendly = {owner: 1, ground: null, well: null};
  const puppets = [],logs=[];
  const api = {
    cellsInRadius: () => [neutral, friendly],
    canSummonToken: () => true,
    fillNeutralCircle: () => { neutral.owner = 1; },
    summonStringPuppet: (_owner, cell, options) => {puppets.push({cell,options});return {}},
    log: (message,type) => logs.push({message,type})
  };
  GameEffectRegistry.invoke("alisa.green-scale-maze", "play", {owner: 1, target: {}, api});
  assert.deepEqual(puppets, [{cell:neutral,options:{reportSummon:false}}]);
  assert.deepEqual(logs,[{message:"绿鳞迷宫布置了 1 个「提线假人」。",type:"p"}]);
});

test("skill archive moves a card into the independent zone and preserves its target", () => {
  const instance = {name: "测试牌", handTurns: 0};
  const side = {hand: [instance], discard: [], archiveZone: []};
  const snapshot = {kind: "cell", r: 4, c: 7};
  assert.equal(GameArchiveSystem.archiveHand(side, instance, 2, snapshot), true);
  assert.equal(side.hand.length, 0);
  assert.equal(side.archiveZone.length, 1);
  assert.deepEqual(side.archiveZone[0].targetSnapshot, snapshot);
  assert.equal(GameArchiveSystem.tick(side).length, 0);
  const due = GameArchiveSystem.tick(side);
  assert.equal(due.length, 1);
  assert.equal(GameArchiveSystem.release(side, due[0]), instance);
  assert.equal(side.archiveZone.length, 0);
  assert.equal(side.discard.length, 0);
});

test("cards in the independent archive zone do not prevent refilling the hand", () => {
  const side = {
    hand: [],
    archiveZone: [{instance: {name: "归档牌"}, remaining: 2}],
    draw: Array.from({length: 5}, (_, index) => ({name: `补牌${index + 1}`}))
  };
  const drawn = GameHandSystem.refill(side, 5, current => {
    const instance = current.draw.pop();
    if (!instance) return null;
    current.hand.push(instance);
    return instance;
  });
  assert.equal(drawn, 5);
  assert.equal(GameHandSystem.activeCount(side), 5);
  assert.equal(side.hand.length, 5);
  assert.equal(side.archiveZone.length, 1);
});

test("archive target snapshots resolve cells and live units without retargeting", () => {
  const cell = {r: 3, c: 8};
  const unit = {id: 17, name: "锁定单位"};
  const context = {
    cellAt: (r, c) => r === 3 && c === 8 ? cell : null,
    units: () => [unit],
    side: {discard: []}
  };
  assert.equal(GameArchiveTargetSnapshot.resolve({kind: "cell", r: 3, c: 8}, context), cell);
  assert.equal(GameArchiveTargetSnapshot.resolve({kind: "unit", unitId: 17}, context), unit);
  assert.equal(GameArchiveTargetSnapshot.resolve({kind: "unit", unitId: 99}, context), null);
  assert.deepEqual(GameArchiveTargetSnapshot.resolve({kind:"point",x:12.25,y:8.75},context),{x:12.25,y:8.75});
});

test("archive snapshots preserve exact continuous targets for circular cards", () => {
  const previous=global.GameSpatialEffectProfiles;
  global.GameSpatialEffectProfiles={
    get:name=>name==="噤声"?{target:"point"}:null,
    centerOf:target=>({x:target.x,y:target.y})
  };
  try{
    const snapshot=GameArchiveTargetSnapshot.capture({name:"噤声",target:"cell"},{x:17.125,y:9.875});
    assert.deepEqual(snapshot,{kind:"point",x:17.125,y:9.875});
    assert.equal(GameArchiveTargetSnapshot.describe(snapshot,{}),"坐标 17.13U, 9.88U");
  }finally{
    global.GameSpatialEffectProfiles=previous;
  }
});

test("archive AI selects the first legal card by priority then deck order", () => {
  const cards = [
    {id: 1, name: "高优先级数字", priority: 7, order: 0},
    {id: 2, name: "先检查但非法", priority: 1, order: 0},
    {id: 3, name: "最终选择", priority: 1, order: 1}
  ];
  const defs = new Map([
    ["高优先级数字", {name: "高优先级数字", target: "none"}],
    ["先检查但非法", {name: "先检查但非法", target: "cell"}],
    ["最终选择", {name: "最终选择", target: "cell"}]
  ]);
  const legalTarget = {r: 2, c: 4};
  const plan = GameArchiveCastSystem.createAiPlan({owner: 1, hand: cards}, {
    getDef: instance => defs.get(instance.name),
    findTarget: def => def.name === "最终选择" ? legalTarget : null,
    validateTarget: (_def, _owner, target) => target === legalTarget,
    captureTarget: GameArchiveTargetSnapshot.capture
  });
  assert.equal(plan.instance, cards[2]);
  assert.deepEqual(plan.targetSnapshot, {kind: "cell", r: 2, c: 4});
});

test("archive delay includes a locked optional ink cost", () => {
  const def = {
    cost: 10,
    archiveDelayOption: {snapshotKind: "choice", field: "payOverload", value: true, extraTurns: 3}
  };
  assert.equal(GameArchiveCastSystem.waitTurns(def, {kind: "choice", payload: {payOverload: false}}), 5);
  assert.equal(GameArchiveCastSystem.waitTurns(def, {kind: "choice", payload: {payOverload: true}}), 8);
});

test("an archived discard selection becomes invalid when any locked card leaves discard", () => {
  const first = {id: 1}, second = {id: 2};
  const snapshot = {kind: "instances", instanceIds: [1, 2]};
  const context = {cellAt() {}, units: () => [], side: {discard: [first]}};
  assert.equal(GameArchiveTargetSnapshot.resolve(snapshot, context), null);
  context.side.discard.push(second);
  assert.deepEqual(GameArchiveTargetSnapshot.resolve(snapshot, context), {instances: [first, second]});
});

test("hand refill stops cleanly when no card can be drawn", () => {
  const side = {hand: [], draw: []};
  assert.equal(GameHandSystem.refill(side, 5, () => null), 0);
  assert.equal(side.hand.length, 0);
});

test("singularity releases at most one due card from the same batch per turn", () => {
  const first = {name: "甲"}, second = {name: "乙"};
  const side = {hand: [], discard: [first, second], archiveZone: []};
  GameArchiveSystem.archiveDiscardBatch(side, [first, second], () => 2);
  const firstDue = GameArchiveSystem.tick(side);
  assert.equal(firstDue.length, 1);
  assert.equal(GameArchiveSystem.release(side, firstDue[0]), first);
  const secondDue = GameArchiveSystem.tick(side);
  assert.equal(secondDue.length, 1);
  assert.equal(GameArchiveSystem.release(side, secondDue[0]), second);
});

test("opponent selection preserves explicit mirror matches and supplies a fallback", () => {
  const cards = {sina: [{}], fine: [{}], "20735": [{}]};
  const roles = Object.keys(cards);
  assert.equal(GameOpponentSelection.resolve("20735", "20735", roles, cards), "20735");
  assert.equal(GameOpponentSelection.resolve("20735", null, roles, cards), "sina");
});

test("efficiency order applies all three turn multipliers", () => {
  const side = {};
  const api = {payInk: () => true};
  GameEffectRegistry.invoke("20735.efficiency-order", "play", {
    owner: 1, target: {payOverload: true}, side, archived: false, api
  });
  assert.equal(GameModifierSystem.multiplier(side, "movement"), 2);
  assert.equal(GameModifierSystem.multiplier(side, "paint"), 2);
  assert.equal(GameModifierSystem.multiplier(side, "production"), 2);
});

test("skill-archived efficiency order does not charge its locked overload cost again", () => {
  const side = {};
  let payments = 0;
  const api = {payInk: () => { payments++; return true; }};
  GameEffectRegistry.invoke("20735.efficiency-order", "play", {
    owner: 1, target: {payOverload: true}, side, archived: true, archiveSource: "skill", api
  });
  assert.equal(payments, 0);
  assert.equal(side.skipTurns || 0, 0);
  assert.equal(GameModifierSystem.multiplier(side, "movement"), 1);
  GameModifierSystem.startTurn(side);
  assert.equal(GameModifierSystem.multiplier(side, "movement"), 2);
});

test("drone passive bonuses include another drone at exactly three world units", () => {
  const unit = {id: 1, owner: 1, cell: {x: 0}, birth: 1};
  const partner = {id: 2, owner: 1, cell: {x: 3}, birth: 2};
  const api = {
    units: () => [unit, partner],
    hasTag: candidate => candidate === partner,
    distance: (a, b) => Math.abs(a.x - b.x)
  };
  assert.deepEqual(GameEffectRegistry.invoke("20735.mass-drone", "statModifiers", {unit, api}), {attack: 1, paint: 1});
  partner.cell.x = 4;
  assert.equal(GameEffectRegistry.invoke("20735.mass-drone", "statModifiers", {unit, api}), null);
});

test("painting drone generates two square world units of continuous ink when enabled", () => {
  const unit = {id: 1, owner: 1, cell: {x: 0}, birth: 1};
  const partner = {id: 2, owner: 1, cell: {x: 3}, birth: 2};
  const painted = [], links = [];
  const api = {
    units: () => [unit, partner],
    hasTag: candidate => candidate === partner,
    distance: (a, b) => Math.abs(a.x - b.x),
    paintArea: (target, owner, area, context) => painted.push({target, owner, area, context}),
    showDroneLink: (from, to) => links.push([from, to])
  };
  GameEffectRegistry.invoke("20735.painting-delta", "afterUnitAct", {unit, api});
  assert.equal(painted.length, 1);
  assert.equal(painted[0].target, unit);
  assert.equal(painted[0].area, 2);
  assert.equal(painted[0].context.radiusU, 1.5);
  assert.deepEqual(links[0], [unit, partner]);
});

test("repair drone heals only up to the target's original durability", () => {
  const unit = {id: 1, owner: 1, cell: {x: 0}, birth: 1};
  const target = {id: 2, owner: 1, cell: {x: 1}, hp: 2, maxHp: 5, birth: 2};
  const api = {
    units: () => [unit, target],
    hasTag: () => false,
    distance: () => 1,
    baseStats: () => ({hp: 3}),
    showDroneLink() {}
  };
  GameEffectRegistry.invoke("20735.repair-omega", "afterUnitAct", {unit, api});
  assert.equal(target.hp, 3);
  GameEffectRegistry.invoke("20735.repair-omega", "afterUnitAct", {unit, api});
  assert.equal(target.hp, 3);
});

test("purifier protocol keeps its permanent durability when cooling ends", () => {
  const unit = {name: "净化单元·Mk-II", maxHp: 5, hp: 5, cooling: true, protocolProgress: 3};
  const api = {log() {}};
  GameEffectRegistry.invoke("20735.purifier-mk2", "blockedPaint", {unit, count: 1, api});
  assert.equal(unit.maxHp, 8);
  assert.equal(unit.hp, 8);
  unit.maxHp -= 2;
  unit.hp = Math.min(unit.hp, unit.maxHp);
  assert.equal(unit.maxHp, 6);
  assert.equal(unit.hp, 6);
});

test("cooling status removes its temporary durability after the unit acts", () => {
  const unit = {
    id: 1, name: "测试书灵", move: 4, paint: 2, maxHp: 3, hp: 3,
    permanentMove: 0, bonusMove: 0, effectMove: 0, effectPaint: 0
  };
  const side = {cooledUnitIds: new Set(), coolingProtocolComplete: false};
  const logs = [];
  const api = {asUnit: target => target, gainInk() {}, log: message => logs.push(message)};
  GameEffectRegistry.invoke("20735.emergency-cooling", "play", {owner: 1, target: unit, side, api});
  assert.equal(unit.maxHp, 5);
  assert.equal(unit.hp, 5);
  GameStatusSystem.invoke(unit, "beforeAction", {
    api, movementBeforeStatus: 4, paintBeforeStatus: 2
  });
  assert.equal(unit.effectMove, -4);
  assert.equal(unit.effectPaint, -2);
  GameStatusSystem.invoke(unit, "afterAction", {api});
  assert.equal(unit.maxHp, 3);
  assert.equal(unit.hp, 3);
  assert.equal(unit.permanentMove, 1);
  assert.equal(GameStatusSystem.has(unit, "20735.cooling"), false);
  assert.equal(logs.length, 1);
});

test("target resolver skips illegal automatic targets", () => {
  const targets = [{id: 1, blocked: true}, {id: 2, blocked: false}];
  assert.equal(GameTargetResolver.firstLegal(targets, target => !target.blocked), targets[1]);
});
