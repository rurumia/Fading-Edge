"use strict";

/* =========================================================
   战斗初始化
========================================================= */

function createCells(){
  const cells=[],map=new Map();
  for(let r=0;r<RULES.rows;r++){
    for(let c=0;c<rowLength(r);c++){
      const x={
        r,c,owner:0,crystal:false,studied:false,
        permanentCrystal:false,permanentStudied:false,
        spellBlocked:false,ground:null,air:null,well:null
      };
      cells.push(x);map.set(key(r,c),x);
    }
  }
  return {cells,map};
}

function createSide(owner,role,deck,rng){
  const draw=shuffle(deck.map(x=>({...x,id:uid++})),rng);
  return {
    owner,role,ink:RULES.initialInk,cap:RULES.initialCap,
    draw,hand:[],discard:[],archiveZone:[],skillCd:0,overclockArchiveCd:0,
    sacrifices:0,spellRefunds:0,landedThisTurn:false,
    skipNext:false,skipTurns:0,playedAggressive:false,bonusPlayAfterSacrifice:false,
    cooledUnitIds:new Set(),coolingProtocolComplete:false
  };
}

function startBattle(){
  clearBattleResult?.();
  closeModal?.();
  const prepared=typeof prepareOuterBattle==="function"?prepareOuterBattle(run.opponentRole):null;
  if(prepared===false)return;
  const context=prepared||((typeof currentOuterBattleContext==="function"&&currentOuterBattleContext())||null);
  const seed=context?.seed??(Date.now()&0x7fffffff);
  const rng=seeded(seed);
  const map=createCells();
  const enemyRole=opponentRole(run.role);

  B={
    seed,rng,startedAt:Date.now(),
    cells:map.cells,cellMap:map.map,
    wells:[],units:[],
    player:createSide(1,run.role,run.decks[run.role],rng),
    enemy:createSide(2,enemyRole,defaultDeck(enemyRole),rng),
    current:1,
    global:0,round:0,birth:0,
    busy:false,ended:false,
    selected:null,targetStep:0,targetData:null,archivePreview:null,droneLinks:[],
    intents:[],
    frenzyStart:battleSettings.frenzy,
    fastFrenzyStart:battleSettings.frenzy+20,
    settlementLimit:battleSettings.settlement,
    speed:GamePresentationSettingsSystem.battleSpeed(presentationSettings),
    awaitingFrenzyStep:false,
    isBoss:Boolean(context?.boss),
    isElite:Boolean(context?.elite),
    isEmergency:Boolean(context?.emergency),
    combatTier:Math.max(1,Math.min(4,Number(context?.combatTier)||1)),
    enemyEnhancement:context?.enemyEnhancement||null,
    bossEnhancement:context?.bossEnhancement||null,
    chapterBoss:context?.chapterBoss||null,
    isTraceBoss:Boolean(context?.traceBoss?.active),
    traceBossId:context?.traceBoss?.id||null,
    isElitBoss:Boolean(context?.elitBoss?.active),
    elitBossId:context?.elitBoss?.id||null,
    challengeDepth:Math.max(0,Math.min(10,Number(context?.challengeDepth)||0)),
    startProtocol:context?.protocol||null,
    skillAugmentId:context?.skillAugmentId||null,
    skillArtifact:context?.skillArtifact||null,
    skillAugmentRuntime:{firstSkillUsed:false,firstRelicSkillUsed:false,firstNormalArchiveContinued:false},
    outerEffects:{...(context?.outerEffects||{})},
    camera:{scale:1,ox:0,oy:0},
    dirty:true
  };
  GameBattleRelicBridge?.setActiveBattle(B);
  const continuousRegions=GameContinuousRegions.create();
  B.spatial={
    regions:continuousRegions,
    paint:GamePaintField.create({regions:continuousRegions})
  };
  generateWells();
  spawnInitialUnits();
  if(B.isBoss){
    GameBattleOpeningResourceSystem.grant(B.enemy,10);
    B.units.filter(unit=>unit.owner===2).forEach(unit=>unit.shield++);
    addLog("Boss规则：敌方初始获得 5 墨水并同步提高 5 墨水上限，三名初始书灵各获得 1 层护盾。","b");
    const tierBonus=Math.max(0,B.combatTier-2);
    if(tierBonus){
      GameBattleOpeningResourceSystem.grant(B.enemy,tierBonus*4);
      B.units.filter(unit=>unit.owner===2).forEach(unit=>{
        unit.attack=Math.round((unit.attack+tierBonus*.2)*10)/10;
        unit.maxHp+=tierBonus;unit.hp+=tierBonus;
      });
      addLog(`层级 Boss 校正：敌方额外获得 ${tierBonus*2} 墨水并同步提高上限，初始书灵攻击力 +${(tierBonus*.2).toFixed(1)}、耐久 +${tierBonus}。`,"b");
    }
  }
  GameTraceBossSystem?.applyBattleStart(B,{log:addLog});
  GameElitBossSystem?.applyBattleStart(B,{log:addLog});
  GameChapterBossSystem?.applyBattleStart(B,B.chapterBoss,{log:addLog});
  GameObservationChallengeSystem?.applyBattleStart(B,{log:addLog});
  GameEnemyEnhancementSystem?.applyBattleStart(B,context?.enemyEnhancement,{log:addLog});
  GameBossChallengeEnhancementSystem?.applyBattleStart(B,context?.bossEnhancement,{log:addLog});
  GameMapItemRuntime.initialize(B);
  const outerEffects=B.outerEffects||{};
  if(outerEffects.narrativeMode){
    B.settlementLimit+=10;
    addLog("叙事模式：初始资源提高，面积结算延后 10 个行动。","p");
  }
  if(outerEffects.initialCap)B.player.cap+=outerEffects.initialCap*2;
  const relicCap=GameRelicMechanismSystem?.applyNumber(outerEffects.relicHooks,"battleSetup",0,{owner:1})||0;
  if(relicCap){B.player.cap+=relicCap*2;B.player.relicTemporaryCap=(B.player.relicTemporaryCap||0)+relicCap*2;}
  if(outerEffects.startInk)GameBattleOpeningResourceSystem.grantWhole(B.player,outerEffects.startInk);
  if(outerEffects.openingShield)B.units.filter(unit=>unit.owner===1).forEach(unit=>unit.shield+=outerEffects.openingShield);
  GameRelicV032Runtime?.applyBattleStart(B,{log:addLog});
  if(outerEffects.initialCap||outerEffects.startInk||outerEffects.openingShield){
    addLog(`外循环构筑：墨水 +${outerEffects.startInk||0}，上限 +${(outerEffects.initialCap||0)+(outerEffects.startInk||0)}，初始护盾 +${outerEffects.openingShield||0}。`,"p");
  }
  drawTo(B.player,5);
  drawTo(B.enemy,5);
  refillIntents();

  showScreen("battle");
  const protocolPanel=document.getElementById("enemyProtocolPanel");
  if(protocolPanel){
    const publicRules=[B.enemyEnhancement&&`<b>敌方${B.isEmergency?"紧急":"强化"}协议 · ${B.enemyEnhancement.name}</b><div>${B.enemyEnhancement.effectText}</div>`,B.bossEnhancement&&`<b>Boss 专属强化 · ${B.bossEnhancement.name}</b><div>${B.bossEnhancement.effectText}</div>`,B.chapterBoss&&`<b>角色检验 · ${B.chapterBoss.name}</b><div>${B.chapterBoss.effectText}</div>`].filter(Boolean);
    protocolPanel.hidden=!publicRules.length;
    protocolPanel.innerHTML=publicRules.join("");
  }
  syncBattleSettingControls();
  setupCanvas();
  centerCamera();
  startTurn(1);
}

function generateWells(){
  const ranges=[[5,18],[22,38],[42,55]];
  ranges.forEach((range,i)=>{
    let cell;
    do{
      const r=4+Math.floor(B.rng()*22);
      const c=range[0]+Math.floor(B.rng()*(range[1]-range[0]+1));
      cell=cellAt(r,Math.min(c,rowLength(r)-1));
    }while(!cell||cell.well);
    const well={id:i,cell,owner:0,pending:0};
    cell.well=well;
    B.wells.push(well);
  });
}

function spawnInitialUnits(){
  const p=[[13,4],[15,4],[14,7]];
  const e=[[13,55],[15,55],[14,52]];
  const defs=[
    ["Spreader",{attack:1,hp:3,move:2,paint:2,ai:"avoid"}],
    ["Resource",{attack:1,hp:4,move:2,paint:1,ai:"expand"}],
    ["Fighter",{attack:3,hp:2,move:2,paint:1,ai:"aggressive"}]
  ];
  defs.forEach((d,i)=>{
    summonUnit(1,d[0],cellAt(...p[i]),d[1],{initial:true});
    summonUnit(2,d[0],cellAt(...e[i]),d[1],{initial:true});
  });
}

