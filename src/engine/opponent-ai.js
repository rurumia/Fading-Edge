"use strict";

/* =========================================================
   敌方意图与狂热
========================================================= */

function refillIntents(){
  const aiContext=GameAIStrategyPlanner.createContext(B.enemy.role,2);
  while(B.intents.length<3){
    const s=B.enemy;
    const reservedIds=new Set(B.intents.map(x=>x.instanceId));
    const reservedSummons=new Set(B.intents
      .filter(x=>x.cardTarget==="summon"&&x.target)
      .map(x=>key(x.target.r,x.target.c)));
    const candidates=s.hand.filter(x=>!x.archive&&!reservedIds.has(x.id)&&getDef(x).target!=="reaction")
      .map(inst=>GameAIStrategyPlanner.planInstance(s,inst,2,reservedSummons,aiContext))
      .filter(Boolean);
    if(!candidates.length)break;
    const viable=candidates.filter(x=>x.valid);
    viable.sort((a,b)=>GameAIStrategyPlanner.compareCandidates(s.role,2,a,b,aiContext));
    const chosen=viable[0]||candidates
      .sort((a,b)=>a.inst.priority-b.inst.priority||a.inst.order-b.inst.order)[0];
    const {inst,d,target}=chosen;
    const preview=GameIntentPreviewSystem.describe({def:d,target,meaningful:chosen.valid,context:aiContext});
    B.intents.push({
      instanceId:inst.id,
      name:d.name,
      cardTarget:d.target,
      target,
      targetHint:describeIntentTarget(d,target),
      meaningful:chosen.valid,
      blockedReason:chosen.reason||"",
      ...preview,
      ink:-d.cost
    });
  }
}

function lockIntentTarget(d,owner,reservedSummons=new Set()){
  return GameAIStrategyPlanner.bestPlay(side(owner).role,d,owner,reservedSummons)?.target;
}

function refreshSummonIntents(){
  const reservedSummons=new Set();
  const aiContext=GameAIStrategyPlanner.createContext(B.enemy.role,2);
  for(const intent of B.intents){
    const inst=B.enemy.hand.find(instance=>instance.id===intent.instanceId);
    const d=inst&&getDef(inst);
    const currentKey=intent.target&&key(intent.target.r,intent.target.c);
    const summonConflict=d?.target==="summon"&&currentKey&&reservedSummons.has(currentKey);
    let currentValid=!!d&&!summonConflict&&validateLockedIntent(d,2,intent.target);
    let play=currentValid?CardAI.analyze(d,2,intent.target):null;
    if(!play?.meaningful)currentValid=false;
    if(!currentValid){
      const play=d&&GameAIStrategyPlanner.bestPlay(B.enemy.role,d,2,reservedSummons,aiContext);
      intent.target=play?.target;
      currentValid=Boolean(play);
    }
    const execution=d&&inst?GameAIStrategyPlanner.executionDetails(B.enemy,inst,d,intent.target):
      {executable:false,reason:"意图牌已离开手牌"};
    intent.meaningful=Boolean(currentValid&&execution.executable);
    intent.blockedReason=execution.reason||"";
    intent.targetHint=describeIntentTarget(d||{target:intent.cardTarget},intent.target);
    Object.assign(intent,GameIntentPreviewSystem.describe({
      def:d,target:intent.target,meaningful:intent.meaningful,context:aiContext
    }));
    if(d?.target==="summon"&&intent.target)reservedSummons.add(key(intent.target.r,intent.target.c));
  }
  B.intents=B.intents.map((intent,index)=>({intent,index}))
    .sort((left,right)=>Number(right.intent.meaningful)-Number(left.intent.meaningful)||left.index-right.index)
    .map(entry=>entry.intent);
  B.dirty=true;
}

function shouldEnemyArchive(globalAction){
  return globalAction%4===1;
}

function describeIntentTarget(d,target){
  if(d.target==="none")return "无目标";
  if(d.target==="overloadChoice")return target?.payOverload?"支付过载费用":"承受跳过回合";
  if(d.target==="discardArchive")return target?.instances?.length?`归档 ${target.instances.length} 张弃牌`:"当前无合法弃牌";
  if(target===undefined)return "当前无合法目标";
  if(d.target==="summon")return `召唤至 ${target.r},${target.c}`;
  if(d.name==="精准俯冲")return `${target.unit.name} → ${target.cell.r},${target.cell.c}`;
  if(d.name==="逻辑重构")return `${target.first.name} ↔ ${target.second.name}`;
  if(d.name==="移花接木")return `${target.first.name} ↔ ${target.second.name}`;
  if(target?.id)return `${target.name}（${target.cell.r},${target.cell.c}）`;
  if(target?.r!==undefined)return `区域 ${target.r},${target.c}`;
  return "锁定目标";
}

function validateLockedIntent(d,owner,target){
  if(d.name==="精准俯冲"){
    if(!target||!validateTarget(d,owner,target.unit))return false;
    const c=target.cell,u=target.unit;
    const crushable=u.name==="重力白鹅"&&c?.ground&&c.ground.owner!==owner&&c.ground.hp<=2;
    return !!c&&!c.well&&!c.spellBlocked&&(!c.ground||crushable);
  }
  if(d.name==="逻辑重构"){
    if(!target)return false;
    const {first,second}=target;
    return validateTarget(d,owner,first)&&!!second&&!second.dead&&!second.eternal&&
      second.owner===owner&&second!==first&&second.height===first.height&&
      first.cell.owner===owner&&second.cell.owner===owner&&!second.cell.spellBlocked;
  }
  return validateTarget(d,owner,target);
}

async function enemyAction(){
  try{
    performEnemyAction();
  }catch(error){
    reportTurnError("敌方操作阶段",error);
  }
  await resolveTurn(2);
}

function performEnemyAction(){
  refreshSummonIntents();
  if(tryEnemySkill())return;
  const intent=B.intents.shift();
  const s=B.enemy;
  if(!intent){
    addLog("敌人没有可执行意图，结束回合。","e");
    return;
  }
  const inst=s.hand.find(x=>x.id===intent.instanceId);
  if(!inst){
    addLog(`敌人意图「${intent.name}」失效，执行双牺牲。`,"e");
    enemySacrifice();
    enemySacrifice();
    refillIntents();
    return;
  }

  const d=getDef(inst);
  const target=intent.target;
  const execution=GameAIStrategyPlanner.executionDetails(s,inst,d,target);
  const {discardRule,discardInstances,resolvedCost}=execution;

  if(intent.meaningful&&execution.executable&&validateLockedIntent(d,2,target)){
    payInk(s,resolvedCost??d.cost);
    removeHandCard(s,inst);s.discard.push(inst);
    if(discardRule){
      const discarded=GameDiscardSelectionSystem.commit(s,inst,discardRule,discardInstances);
      discarded.forEach(card=>GameBattleRelicBridge?.emit(B,"cardDiscarded",{owner:2,cardId:card.id,cardTags:getDef(card)?.tags||[],reason:"cost",voluntary:false}));
      discarded.forEach(instance=>addLog(`敌人因${discardRule.reason}弃置「${instance.name}」。`,"s"));
    }
    drawTo(s,5);
    markCardPlayed(s,d);
    executeCard(d,2,target,{sourceInstance:inst});
    GameBattleRelicBridge?.emit(B,"cardPlayed",{owner:2,cardId:inst.id,cardName:d.name,cardTags:d.tags||[],archived:false});
    refundSpellSystems(2,d);
    addLog(`敌人执行意图「${d.name}」。`,"e");
  }else{
    const reason=execution.reason||intent.blockedReason||"目标已经失效";
    addLog(`敌人意图「${d.name}」因${reason}无法执行，执行双牺牲。`,"e");
    enemySacrifice(inst);
    enemySacrifice();
  }

  refillIntents();
}

function tryEnemySkill(){
  const s=B.enemy,skill=roleDef(s.role)?.skill,handler=skill&&ROLE_SKILLS[skill.id];
  if(!handler||s.skillCd>0)return false;
  if(skill.id==="archive"){
    const plan=createArchiveAiPlan(s);
    if(!GameAIStrategyPlanner.shouldUseSkill(s.role,2,{skill,plan})||!handler.execute(plan,s))return false;
    s.skillCd=skill.cooldown;
    B.intents=B.intents.filter(intent=>intent.instanceId!==plan.instance.id);
    drawTo(s,5);
    refillIntents();
    addLog(`敌人按优先级归档「${plan.def.name}」，并锁定发动目标。`,"e");
    return true;
  }
  if(!handler.aiTarget)return false;
  const target=handler.aiTarget(s);
  if(!target)return false;
  if(!GameAIStrategyPlanner.shouldUseSkill(s.role,2,{skill,target})||!handler.execute(target,s))return false;
  s.skillCd=skill.cooldown;
  B.intents=B.intents.filter(intent=>intent.instanceId!==target.id);
  refillIntents();
  addLog(`敌人使用角色技能「${skill.name}」。`,"e");
  return true;
}

function enemySacrifice(preferred=null){
  const s=B.enemy;
  const reservedIds=new Set(B.intents.map(x=>x.instanceId));
  let inst=preferred&&s.hand.includes(preferred)?preferred:
    GameAIStrategyPlanner.sacrificeCandidates(s.role,2,
      s.hand.filter(x=>!x.protected&&!x.archive&&!reservedIds.has(x.id)))[0];
  if(!inst)return;
  removeHandCard(s,inst);s.discard.push(inst);
  gainInk(s,1,"牺牲");
  const def=getDef(inst);
  if(def?.effectId)GameEffectRegistry.invoke(def.effectId,"sacrificed",{instance:inst,side:s,api:GAME_API});
  drawTo(s,5);
}

function performFrenzyAction(){
  const s=B.player;
  const chosen=GameFrenzyPlanner.choosePlay(s.hand,inst=>{
    const plan=GameAIStrategyPlanner.planInstance(s,inst,1);
    if(!plan?.valid||!validateLockedIntent(plan.d,1,plan.target))return null;
    return plan;
  });
  const skill=roleDef(s.role)?.skill,handler=skill&&ROLE_SKILLS[skill.id];
  if(skill?.id==="archive"&&handler&&s.skillCd<=0){
    const plan=createArchiveAiPlan(s);
    const pendingSkillArchives=(s.archiveZone||[]).filter(entry=>entry.source==="skill").length;
    const shouldArchive=GameFrenzyPlanner.shouldUseArchive({
      archivePlan:plan,playablePlan:chosen,ink:s.ink,cap:s.cap,pendingSkillArchives
    });
    if(shouldArchive&&handler.execute(plan,s)){
      s.skillCd=skill.cooldown;
      drawTo(s,5);
      addLog(`狂热按优先级归档「${plan.def.name}」，并锁定发动目标。`,"p");
      return true;
    }
  }

  if(chosen){
    const {inst:playable,d,play,discardRule,discardInstances,resolvedCost}=chosen,target=play.target;
    payInk(s,resolvedCost??d.cost);
    removeHandCard(s,playable);s.discard.push(playable);
    if(discardRule){
      const discarded=GameDiscardSelectionSystem.commit(s,playable,discardRule,discardInstances);
      discarded.forEach(card=>GameBattleRelicBridge?.emit(B,"cardDiscarded",{owner:1,cardId:card.id,cardTags:getDef(card)?.tags||[],reason:"cost",voluntary:false}));
      discarded.forEach(instance=>addLog(`玩家因${discardRule.reason}弃置「${instance.name}」。`,"s"));
    }
    drawTo(s,5);
    markCardPlayed(s,d);
    executeCard(d,1,target,{sourceInstance:playable});
    GameBattleRelicBridge?.emit(B,"cardPlayed",{owner:1,cardId:playable.id,cardName:d.name,cardTags:d.tags||[],archived:false,frenzy:true});
    refundSpellSystems(1,d);
    addLog(`狂热自动打出「${d.name}」。`,"p");
  }else{
    const candidates=GameFrenzyPlanner.sacrificeCandidates(s.hand);
    if(candidates[0]){
      for(let i=0;i<2&&candidates[i];i++){
        const x=candidates[i];
        if(!s.hand.includes(x))continue;
        removeHandCard(s,x);s.discard.push(x);gainInk(s,1,"狂热牺牲");
        const def=getDef(x);
        if(def?.effectId)GameEffectRegistry.invoke(def.effectId,"sacrificed",{instance:x,side:s,api:GAME_API});
        drawTo(s,5);
      }
    }else addLog("狂热没有可出牌或可牺牲卡，直接结束回合。","s");
  }
  return true;
}

async function frenzyAction(){
  try{
    performFrenzyAction();
  }catch(error){
    reportTurnError("狂热自动出牌",error);
    addLog("狂热自动出牌发生异常，本次行动已跳过并继续结算。","s");
    B.selected=null;B.targetStep=0;B.targetData=null;
  }
  await resolveTurn(1);
}

function findAutoTarget(d,owner){
  return GameAIStrategyPlanner.bestPlay(side(owner).role,d,owner)?.target;
}

window.GameOpponentIntentRules=Object.freeze({shouldEnemyArchive});

