(function createBossChallengeEnhancementSystem(global){
  "use strict";

  const MIN_DEPTH=6;
  const ENHANCEMENTS=Object.freeze([
    Object.freeze({
      id:"ink-tide-preheat",name:"墨潮预热",
      effectText:"Boss 初始额外获得 8 墨水，并同步提高 8 墨水上限。",
      effect:Object.freeze({ink:8})
    }),
    Object.freeze({
      id:"double-layer-guard",name:"双层护页",
      effectText:"Boss 开场时在场的书灵各获得 2 层护盾。",
      effect:Object.freeze({shield:2})
    }),
    Object.freeze({
      id:"regenerative-binding",name:"再生装订",
      effectText:"Boss 开场时在场的书灵耐久上限与当前耐久提高 2。",
      effect:Object.freeze({hp:2})
    }),
    Object.freeze({
      id:"corrosive-scale",name:"侵染刻度",
      effectText:"Boss 开场时在场的书灵攻击力提高 0.4、涂墨提高 0.5。",
      effect:Object.freeze({attack:.4,paint:.5})
    }),
    Object.freeze({
      id:"stolen-reservoir",name:"容器征用",
      effectText:"Boss 初始获得 4 墨水并同步提高 4 墨水上限，征用容器再提高 4 墨水上限；玩家墨水上限降低 2。",
      effect:Object.freeze({enemyCap:4,ink:4,playerCap:-2})
    }),
    Object.freeze({
      id:"final-margin-compression",name:"终局压缩",
      effectText:"本场面积结算提前 10 个行动。",
      effect:Object.freeze({settlement:-10})
    })
  ]);

  function clampDepth(value){return Math.max(0,Math.min(10,Math.floor(Number(value)||0)));}
  function hash(seed,text){
    let value=Number(seed)>>>0;
    for(const character of String(text))value=Math.imul(value^character.charCodeAt(0),16777619)>>>0;
    return value;
  }
  function selectedNode(run){return global.GameOuterLoopSystem?.currentRouteNode(run)||null;}
  function context(run,isBoss,node=selectedNode(run)){
    const depth=clampDepth(run?.challengeDepth);
    if(!run||!isBoss||depth<MIN_DEPTH)return null;
    const battleKey=node?.id||`battle-${Math.max(0,Number(run.battleIndex)||0)}`;
    const definition=ENHANCEMENTS[hash(run.seed,`boss:${battleKey}`)%ENHANCEMENTS.length];
    return Object.freeze({active:true,kind:"boss",depth,...definition,effect:{...definition.effect}});
  }
  function roundStat(value){return Math.round((Number(value)||0)*10)/10;}
  function applyBattleStart(battle,enhancement,{log=()=>{}}={}){
    if(!battle?.isBoss||!enhancement?.active)return false;
    const effect=enhancement.effect||{};
    battle.enemy.cap=Math.max(2,battle.enemy.cap+(Number(effect.enemyCap)||0));
    global.GameBattleOpeningResourceSystem.grant(battle.enemy,Number(effect.ink)||0);
    battle.player.cap=Math.max(2,battle.player.cap+(Number(effect.playerCap)||0));
    battle.player.ink=Math.min(battle.player.ink,battle.player.cap);
    battle.units.filter(unit=>!unit.dead&&unit.owner===2).forEach(unit=>{
      unit.shield+=(Number(effect.shield)||0);
      const hp=Number(effect.hp)||0;
      if(hp){unit.maxHp+=hp;unit.hp+=hp;}
      unit.attack=roundStat(unit.attack+(Number(effect.attack)||0));
      unit.paint=roundStat(unit.paint+(Number(effect.paint)||0));
    });
    if(effect.settlement)battle.settlementLimit=Math.max(30,battle.settlementLimit+Number(effect.settlement));
    battle.bossEnhancement={id:enhancement.id,name:enhancement.name,effectText:enhancement.effectText};
    log(`Boss 专属强化 · ${enhancement.name}：${enhancement.effectText}`,"b");
    return battle.bossEnhancement;
  }

  global.GameBossChallengeEnhancementSystem=Object.freeze({MIN_DEPTH,ENHANCEMENTS,context,applyBattleStart});
})(typeof window==="undefined"?globalThis:window);
