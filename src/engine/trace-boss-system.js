(function createTraceBossSystem(global){
  "use strict";

  const DEFINITION=Object.freeze({
    id:"second-cycle-protocol",
    name:"第二周目预案",
    subtitle:"深层追溯最终战",
    asset:"images/trace/second-cycle-protocol.png",
    rules:Object.freeze([
      "敌方初始墨水上限与墨水提高 2。",
      "敌方初始书灵额外获得 1 层护盾。",
      "每第三个敌方回合，预案获得 1 墨水，并为当前耐久最低的敌方书灵补充 1 层护盾。"
    ])
  });

  function activeFor(run,boss){
    return Boolean(run&&boss&&run.observationDepth==="trace");
  }

  function context(run,boss){
    return activeFor(run,boss)?{active:true,id:DEFINITION.id,name:DEFINITION.name,asset:DEFINITION.asset}:null;
  }

  function applyBattleStart(battle,{log=()=>{}}={}){
    if(!battle?.isTraceBoss)return false;
    battle.enemy.cap+=4;
    battle.enemy.ink=Math.min(battle.enemy.cap,battle.enemy.ink+4);
    battle.units.filter(unit=>!unit.dead&&unit.owner===2).forEach(unit=>unit.shield++);
    log("深层追溯：第二周目预案已载入。敌方墨水与上限提高 2，初始书灵额外获得 1 层护盾。","b");
    return true;
  }

  function enemyTurnNumber(battle){
    return Math.floor((Math.max(0,Number(battle?.global)||0)+1)/2);
  }

  function applyTurnStart(battle,owner,{gainInk=()=>{},log=()=>{}}={}){
    if(!battle?.isTraceBoss||owner!==2)return false;
    const turn=enemyTurnNumber(battle);
    if(turn%3!==0)return false;
    gainInk(battle.enemy,2,"预案校正");
    const target=battle.units.filter(unit=>!unit.dead&&unit.owner===2)
      .sort((a,b)=>a.hp-b.hp||a.birth-b.birth)[0];
    if(target)target.shield++;
    log(`第二周目预案完成第 ${turn} 次校正${target?`，为「${target.name}」补充 1 层护盾`:""}。`,"b");
    return {turn,targetId:target?.id||null};
  }

  global.GameTraceBossSystem=Object.freeze({DEFINITION,activeFor,context,applyBattleStart,applyTurnStart,enemyTurnNumber});
})(typeof window==="undefined"?globalThis:window);
