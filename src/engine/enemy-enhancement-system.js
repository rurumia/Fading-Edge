(function createEnemyEnhancementSystem(global){
  "use strict";

  const PROTOCOLS=Object.freeze([
    {id:"blue-pressure",name:"蓝墨增压",effectText:"敌方初始获得 3 墨水并同步提高 3 墨水上限，初始书灵各获得 1 层护盾。",effect:{ink:6,shield:1}},
    {id:"silent-shell",name:"静默双层装订",effectText:"敌方初始获得 1 墨水并同步提高 1 墨水上限，初始书灵各获得 2 层护盾。",effect:{ink:2,shield:2}},
    {id:"reserve-cap",name:"备用墨槽",effectText:"敌方初始获得 2 墨水并同步提高 2 墨水上限，备用墨槽再提高 2 墨水上限。",effect:{ink:4,cap:4}},
    {id:"reinforced-binding",name:"强化书脊",effectText:"敌方初始获得 2 墨水并同步提高 2 墨水上限，初始书灵耐久上限与当前耐久提高 1。",effect:{ink:4,hp:1}}
  ]);
  const EMERGENCY_EFFECTS=Object.freeze({
    "unstable-rain":Object.freeze({ink:4,itemSchedule:-1}),
    "compressed-margin":Object.freeze({shield:1,settlement:-4}),
    "counterflow-wells":Object.freeze({ink:6,wellInk:2})
  });

  function hash(seed,text){
    let value=Number(seed)>>>0;
    for(const character of String(text))value=Math.imul(value^character.charCodeAt(0),16777619)>>>0;
    return value;
  }
  function context(run,elite,emergency=false){
    if(!run||(!elite&&!emergency))return null;
    const node=global.GameOuterLoopSystem?.currentRouteNode(run);
    if(emergency){
      const protocol=global.GameRunNodeSystem?.emergencyProtocol(run,node);
      return protocol?{active:true,kind:"emergency",...protocol,effect:{...(EMERGENCY_EFFECTS[protocol.id]||{})}}:null;
    }
    const protocol=PROTOCOLS[hash(run.seed,node?.id||`elite-${run.battleIndex}`)%PROTOCOLS.length];
    return {active:true,kind:"elite",...protocol,effect:{...protocol.effect}};
  }
  function applyBattleStart(battle,protocol,{log=()=>{}}={}){
    if(!battle?.isElite&&!battle?.isEmergency||!protocol?.active)return false;
    const effect=protocol.effect||{};
    battle.enemy.cap+=Number(effect.cap)||0;
    global.GameBattleOpeningResourceSystem.grant(battle.enemy,Number(effect.ink)||0);
    battle.units.filter(unit=>!unit.dead&&unit.owner===2).forEach(unit=>{
      unit.shield+=Number(effect.shield)||0;
      const hp=Number(effect.hp)||0;
      if(hp){unit.maxHp+=hp;unit.hp+=hp;}
    });
    if(effect.settlement)battle.settlementLimit=Math.max(30,battle.settlementLimit+effect.settlement);
    if(effect.itemSchedule)battle.emergencyItemSchedule=effect.itemSchedule;
    if(effect.wellInk)battle.emergencyWellInk=effect.wellInk;
    battle.enemyEnhancement={id:protocol.id,name:protocol.name,effectText:protocol.effectText};
    log(`敌方${protocol.kind==="emergency"?"紧急":"强化"}协议「${protocol.name}」：${protocol.effectText}`,"b");
    return battle.enemyEnhancement;
  }

  global.GameEnemyEnhancementSystem=Object.freeze({PROTOCOLS,EMERGENCY_EFFECTS,context,applyBattleStart});
})(typeof window==="undefined"?globalThis:window);
