(function createEnemyEnhancementSystem(global){
  "use strict";

  const PROTOCOLS=Object.freeze([
    {id:"blue-pressure",name:"蓝墨增压",effectText:"敌方初始获得 3 墨水，初始书灵各获得 1 层护盾。",effect:{ink:6,shield:1}},
    {id:"silent-shell",name:"静默双层装订",effectText:"敌方初始获得 1 墨水，初始书灵各获得 2 层护盾。",effect:{ink:2,shield:2}},
    {id:"reserve-cap",name:"备用墨槽",effectText:"敌方初始获得 2 墨水，墨水上限提高 2。",effect:{ink:4,cap:4}},
    {id:"reinforced-binding",name:"强化书脊",effectText:"敌方初始获得 2 墨水，初始书灵耐久上限与当前耐久提高 1。",effect:{ink:4,hp:1}}
  ]);

  function hash(seed,text){
    let value=Number(seed)>>>0;
    for(const character of String(text))value=Math.imul(value^character.charCodeAt(0),16777619)>>>0;
    return value;
  }
  function context(run,elite){
    if(!run||!elite)return null;
    const node=global.GameOuterLoopSystem?.currentRouteNode(run);
    const protocol=PROTOCOLS[hash(run.seed,node?.id||`elite-${run.battleIndex}`)%PROTOCOLS.length];
    return {active:true,...protocol,effect:{...protocol.effect}};
  }
  function applyBattleStart(battle,protocol,{log=()=>{}}={}){
    if(!battle?.isElite||!protocol?.active)return false;
    const effect=protocol.effect||{};
    battle.enemy.cap+=Number(effect.cap)||0;
    battle.enemy.ink=Math.min(battle.enemy.cap,battle.enemy.ink+(Number(effect.ink)||0));
    battle.units.filter(unit=>!unit.dead&&unit.owner===2).forEach(unit=>{
      unit.shield+=Number(effect.shield)||0;
      const hp=Number(effect.hp)||0;
      if(hp){unit.maxHp+=hp;unit.hp+=hp;}
    });
    battle.enemyEnhancement={id:protocol.id,name:protocol.name,effectText:protocol.effectText};
    log(`敌方强化协议「${protocol.name}」：${protocol.effectText}`,"b");
    return battle.enemyEnhancement;
  }

  global.GameEnemyEnhancementSystem=Object.freeze({PROTOCOLS,context,applyBattleStart});
})(typeof window==="undefined"?globalThis:window);
