"use strict";

const INK_WELL_INCOME=2;

function advanceFlightStatus(unit,land=landUnit){
  if(unit.flying<=0)return false;
  unit.flying--;
  if(unit.flying<=0&&!land(unit)){
    // A full ground layer can temporarily leave no legal landing cell.
    // Keep the timer alive so the unit retries on the next owned turn.
    unit.flying=1;
    return false;
  }
  return true;
}

window.GameFlightStatus=Object.freeze({advance:advanceFlightStatus});

function reportTurnError(stage,error){
  console.error(`[TurnEngine] ${stage}`,error);
}

function updateTurnUI(stage="回合界面刷新"){
  try{updateUI()}catch(error){reportTurnError(stage,error)}
}

function drawTurnBattle(stage="战场绘制"){
  try{drawBattle()}catch(error){reportTurnError(stage,error)}
}

/* =========================================================
   回合流程
========================================================= */

async function startTurn(owner){
  if(B.ended)return;
  B.current=owner;
  B.busy=true;
  B.selected=null;B.targetStep=0;B.targetData=null;

  const s=side(owner);
  s.sacrifices=0;s.spellRefunds=0;s.landedThisTurn=false;
  s.overclockArchiveUsed=false;
  GameRoleSkillAugmentationSystem.tickOverclockCooldown(s);
  s.playedAggressive=false;s.bonusPlayAfterSacrifice=false;
  s.freeSacrifices=0;
  GameModifierSystem.startTurn(s);
  B.speed=GamePresentationSettingsSystem.battleSpeed(presentationSettings,{frenzy:B.global>=B.frenzyStart});
  if(owner===2&&typeof refreshSummonIntents==="function")refreshSummonIntents();

  if(s.skipNext||s.skipTurns>0){
    s.skipNext=false;
    if(s.skipTurns>0)s.skipTurns--;
    addLog(`${ownerName(owner)}的行动回合被跳过。`,"s");
    updateTurnUI("跳过回合界面刷新");
    await sleep(300/B.speed);
    await resolveTurn(owner);
    return;
  }

  if(s.skillCd>0)s.skillCd--;

  try{B.wells.filter(w=>w.owner===owner).forEach(()=>gainInk(s,INK_WELL_INCOME,"墨井"))}
  catch(error){reportTurnError(`${ownerName(owner)}墨井产出`,error)}
  try{processTurnStartResources(owner)}catch(error){reportTurnError(`${ownerName(owner)}回合开始资源结算`,error)}
  try{GameTraceBossSystem?.applyTurnStart(B,owner,{gainInk,log:addLog})}catch(error){reportTurnError("第二周目预案校正",error)}
  s.ownerTurnNumber=(s.ownerTurnNumber||0)+1;
  try{GameRelicV032Runtime?.applyTurnStart(B,owner,s.ownerTurnNumber,{log:addLog})}
  catch(error){reportTurnError(`${ownerName(owner)}遗珍回合开始结算`,error)}
  try{processStatuses(owner)}catch(error){reportTurnError(`${ownerName(owner)}状态推进`,error)}
  try{drawTo(s,5)}catch(error){reportTurnError(`${ownerName(owner)}补牌`,error)}

  const automated=owner===2||B.global>=B.frenzyStart;
  try{
    if(GameMapItemRuntime.prepareTurn(owner,{automated}))return;
  }catch(error){reportTurnError(`${ownerName(owner)}临时物品选择`,error)}

  B.busy=false;
  updateTurnUI("回合开始界面刷新");

  if(owner===2){
    B.busy=true;
    await sleep(700/B.speed);
    await enemyAction();
  }else if(B.global>=B.frenzyStart){
    if(GamePresentationSettingsSystem.requiresFrenzyStep(presentationSettings,{frenzy:true,owner})){
      B.awaitingFrenzyStep=true;
      addLog("狂热计划已锁定，等待逐行动确认。","s");
      updateTurnUI("狂热逐行动确认");
    }else{
      B.busy=true;
      addLog("狂热自动逻辑接管玩家操作。","s");
      await sleep(500/B.speed);
      await frenzyAction();
    }
  }
}

async function advanceFrenzyStep(){
  if(!B||B.ended||B.current!==1||B.global<B.frenzyStart||B.busy)return false;
  B.awaitingFrenzyStep=false;
  B.busy=true;
  updateTurnUI("执行狂热行动");
  await frenzyAction();
  return true;
}

function processTurnStartResources(owner){
  const s=side(owner);
  B.units.filter(u=>!u.dead&&u.owner===owner).forEach(u=>{
    s.activeProductionUnit=u;
    switch(u.name){
      case "小天鹅信使":gainInk(s,u.height===2?6:4,u.name);break;
      case "羽翼泵动站":gainInk(s,4,u.name);break;
      case "流动书架":gainInk(s,u.deployedFriendly?6:4,u.name);break;
      case "沉思蜡烛":gainInk(s,continuousRegionTouchesUnit("crystal",u)?8:4,u.name);break;
      case "真理循环装置":gainInk(s,4,u.name);break;
      case "图书馆活化石像":
        if(continuousRegionTouchesUnit("study",u))u.hp=Math.min(u.maxHp,u.hp+1);
        break;
      case "最终论文：永恒结晶":
        u.shield++;gainInk(s,4,u.name);break;
    }
    invokeUnitEffect(u,"turnStart");
    s.activeProductionUnit=null;
  });
}

function processStatuses(owner){
  B.units.filter(u=>!u.dead&&u.owner===owner).forEach(u=>{
    u.rooted=false;u.bonusMove=0;u.bonusAttack=0;
    u.effectMove=0;u.effectAttack=0;u.effectPaint=0;
    if(u.flying>0)GameFlightStatus.advance(u);
    if(u.duration>0){
      u.duration--;
      if(u.duration<=0)removeUnit(u,false);
    }
  });
}

async function submitAction(){
  if(B.busy||B.current!==1||B.ended)return;
  B.busy=true;
  updateTurnUI("行动提交界面刷新");
  try{
    await resolveTurn(1);
  }catch(error){
    reportTurnError("玩家回合推进",error);
    if(!B.ended){
      B.current=1;B.busy=false;B.selected=null;B.targetStep=0;B.targetData=null;
      updateTurnUI("玩家回合恢复界面刷新");
    }
  }
}

async function resolveTurn(owner){
  setPhase(`${ownerName(owner)}书灵运算阶段`);

  const units=B.units
    .filter(u=>!u.dead&&u.owner===owner)
    .sort((a,b)=>a.birth-b.birth);

  for(const u of units){
    if(u.dead)continue;
    try{
      await unitAct(u);
      while(!u.dead&&u.extraActions>0){
        u.extraActions--;
        await unitAct(u);
      }
    }catch(error){
      u.extraActions=0;
      reportTurnError(`书灵「${u.name}」运算`,error);
    }
    drawTurnBattle(`书灵「${u.name}」结算绘制`);
    await sleep(90/B.speed);
  }

  try{processEndResources(owner)}catch(error){reportTurnError(`${ownerName(owner)}回合结束资源结算`,error)}
  side(owner).alisaControlEvents=0;
  try{processArchiveEnd(owner)}catch(error){reportTurnError(`${ownerName(owner)}归档结算`,error)}
  try{infiltration()}catch(error){reportTurnError("浸润结算",error)}
  try{updateWells()}catch(error){reportTurnError("墨井结算",error)}
  try{cleanupDead()}catch(error){reportTurnError("离场清理",error)}
  try{GameElitBossSystem?.applyTurnEnd(B,owner,{damage,log:addLog})}catch(error){reportTurnError("终雨检验结算",error)}
  try{GameRelicV032Runtime?.applyTurnEnd(B,owner,side(owner).ownerTurnNumber)}
  catch(error){reportTurnError(`${ownerName(owner)}遗珍回合结束结算`,error)}

  B.global++;
  if(B.global%2===0){
    B.round++;
    B.player.cap+=2;
    B.enemy.cap+=2;
    try{GameMapItemRuntime.endRound()}catch(error){reportTurnError("临时物品轮末结算",error)}
  }

  if(owner===2&&checkVictory())return;
  if(B.global>=B.settlementLimit){
    settleBattle();return;
  }

  if(B.global===B.frenzyStart)addLog("狂热将在下一回合开始。","s");
  if(B.global===B.fastFrenzyStart&&presentationSettings.frenzyMode==="fast")addLog("狂热进入快速结算，演算速度固定为 4×。","s");

  updateTurnUI("回合交接界面刷新");
  await sleep(180/B.speed);
  await startTurn(enemyOf(owner));
}

function processEndResources(owner){
  const s=side(owner);
  B.units.filter(u=>!u.dead&&u.owner===owner).forEach(u=>{
    s.activeProductionUnit=u;
    if(u.name==="湖光集结"&&B.units.some(x=>!x.dead&&x.owner===owner&&x.height===2))
      gainInk(s,6,u.name);
    if(u.name==="天鹅湖休息区"){
      gainInk(s,6,u.name);
      if(u.restBonus){gainInk(s,4,"降落奖励");u.restBonus=false}
      if(s.landedThisTurn)u.restBonus=true;
    }
    if(u.name==="真理馆长"){
      const area=continuousRegionArea("crystal",owner);
      gainInk(s,Math.min(8,Math.floor(area/5)*2),u.name);
    }
    invokeUnitEffect(u,"turnEnd");
    s.activeProductionUnit=null;
  });
}

function markCardPlayed(s,def){
  if(def.type.includes("进攻")||def.type.includes("效果"))s.playedAggressive=true;
}

function archiveAutoTarget(def,owner,options={}){
  const s=side(owner);
  if(def.target==="none")return null;
  if(def.target==="overloadChoice")return {payOverload:options.archiving||s.ink>=6};
  if(def.target==="discardArchive"){
    const seen=new Set();
    const instances=[...s.discard].sort((a,b)=>getDef(b).cost-getDef(a).cost||a.order-b.order)
      .filter(instance=>!seen.has(instance.name)&&seen.add(instance.name)).slice(0,3);
    return {instances};
  }
  if(def.target==="summon"){
    return GameTargetResolver.bestLegal(B.cells,target=>validateTarget(def,owner,target),
      (a,b)=>owner===1?b.c-a.c:a.c-b.c||a.r-b.r);
  }
  if(def.target==="own"||def.target==="groundOwn"||def.target==="flying"){
    return GameTargetResolver.bestLegal(B.units,target=>validateTarget(def,owner,target),
      (a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.birth-b.birth);
  }
  if(def.target==="enemy"){
    return GameTargetResolver.bestLegal(B.units,target=>validateTarget(def,owner,target),
      (a,b)=>a.hp-b.hp||a.birth-b.birth);
  }
  if(def.target==="constructSwap")return findAutoTarget(def,owner);
  if(def.target==="cell"){
    return GameTargetResolver.bestLegal(B.cells,target=>validateTarget(def,owner,target),
      (a,b)=>Math.abs(a.c-30)-Math.abs(b.c-30)||a.r-b.r);
  }
  return findAutoTarget(def,owner);
}

function createArchiveAiPlan(s){
  return GameArchiveCastSystem.createAiPlan(s,{
    getDef,
    findTarget:(def,owner)=>archiveAutoTarget(def,owner,{archiving:true}),
    validateTarget,
    captureTarget:GameArchiveTargetSnapshot.capture
  });
}

function resolveStoredArchiveTarget(entry,owner){
  return GameArchiveTargetSnapshot.resolve(entry.targetSnapshot,{
    cellAt,
    cellAtWorld:point=>GameBattlefieldAdapter.worldToCell(point,B.cells),
    units:()=>B.units.filter(unit=>!unit.dead),
    side:side(owner)
  });
}

function processArchiveEnd(owner){
  const s=side(owner),due=GameArchiveSystem.tick(s);
  due.forEach(entry=>{
    const instance=GameArchiveSystem.release(s,entry),def=getDef(instance);
    const target=entry.source==="skill"
      ?resolveStoredArchiveTarget(entry,owner)
      :archiveAutoTarget(def,owner);
    const targetValid=def.target==="none"||validateTarget(def,owner,target);
    const discardRule=discardRuleForCard(def,target);
    const discardInstances=discardRule?GameDiscardSelectionSystem.choose(s,instance,discardRule):[];
    const canDiscard=!discardRule||GameDiscardSelectionSystem.validate(s,instance,discardRule,discardInstances);
    if(targetValid&&canDiscard){
      if(discardRule){
        const discarded=GameDiscardSelectionSystem.commit(s,instance,discardRule,discardInstances);
        discarded.forEach(card=>addLog(`${ownerName(owner)}因${discardRule.reason}弃置「${card.name}」。`,"s"));
      }
      markCardPlayed(s,def);
      executeCard(def,owner,target,{sourceInstance:instance,archived:true,archiveSource:entry.source});
      refundSpellSystems(owner,def);
      if(entry.source==="skill"&&GameRoleSkillAugmentationSystem.releasedArchiveRecycles(B,owner))s.draw.unshift(instance);
      else s.discard.push(instance);
      if(owner===1&&entry.source==="skill"&&GameRoleSkillAugmentationSystem.artifactLevel(B,"20735")>=2)gainInk(s,1,"并行归档核");
      addLog(`${ownerName(owner)}的归档牌「${def.name}」在锁定目标免费发动。`,owner===1?"p":"e");
    }else if(!targetValid&&entry.source==="skill"&&GameRoleSkillAugmentationSystem.invalidArchiveReturns(B,owner)){
      s.hand.push(instance);
      addLog(`归档牌「${def.name}」的锁定目标失效，校验回退使其返回手牌。`,"s");
    }else{
      s.discard.push(instance);
      if(!targetValid)addLog(`归档牌「${def.name}」的锁定目标已失效，进入弃牌堆且未产生效果。`,"s");
      else addLog(`归档牌「${def.name}」没有足够的可弃手牌，进入弃牌堆且未产生效果。`,"s");
    }
    drawTo(s,5);
  });
}

