(function createChapterBossSystem(global){
  "use strict";

  const DEFINITIONS=Object.freeze({
    sina:Object.freeze({id:"sina-return-eye",role:"sina",name:"归航风眼",title:"茜娜的路线检验",effectText:"敌方初始书灵移动 +1U；检验能否在高机动压力下保留回塔路线。",examiner:"路线必须允许离开，也必须允许返回。"}),
    fine:Object.freeze({id:"fine-boundary-review",role:"fine",name:"边界复核",title:"菲涅的防线检验",effectText:"敌方初始书灵各获得 1 层护盾；检验公开边界下的持续推进。",examiner:"防御不是拒绝变量，而是让风险保持可说明。"}),
    "20735":Object.freeze({id:"20735-zero-queue",role:"20735",name:"零号队列",title:"20735的流程检验",effectText:"敌方初始获得 3 墨水并同步提高 3 墨水上限；检验构筑能否应对提前执行的稳定流程。",examiner:"记录行动顺序，但不替当前观察者作决定。"}),
    alisa:Object.freeze({id:"alisa-closed-stage",role:"alisa",name:"闭幕机关",title:"阿丽莎的控制检验",effectText:"敌方初始书灵耐久上限与当前耐久 +1；检验能否在控制链闭合前找到出口。",examiner:"舞台可以设下机关，但观众必须看得见出口。"})
  });

  function context(run,boss){
    if(!run||!boss||run.selfProof?.finalTrial||run.observationDepth==="trace")return null;
    return DEFINITIONS[run.currentOpponentId]||null;
  }

  function applyBattleStart(battle,definition,{log=()=>{}}={}){
    if(!battle||!definition)return false;
    battle.chapterBoss=definition;
    const enemyUnits=battle.units.filter(unit=>!unit.dead&&unit.owner===2);
    if(definition.role==="sina")enemyUnits.forEach(unit=>unit.permanentMove=(unit.permanentMove||0)+1);
    if(definition.role==="fine")enemyUnits.forEach(unit=>unit.shield=(unit.shield||0)+1);
    if(definition.role==="20735")global.GameBattleOpeningResourceSystem.grant(battle.enemy,6);
    if(definition.role==="alisa")enemyUnits.forEach(unit=>{unit.maxHp+=1;unit.hp+=1;});
    log(`角色检验「${definition.name}」：${definition.effectText}`,"b");
    return true;
  }

  function forRole(role){return DEFINITIONS[role]||null}
  global.GameChapterBossSystem=Object.freeze({DEFINITIONS,context,applyBattleStart,forRole});
})(typeof window==="undefined"?globalThis:window);
