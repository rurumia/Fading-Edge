(function createBattleRelicBridge(global){
  "use strict";

  let activeBattle=null;

  function hooks(battle){return battle?.outerEffects?.relicHooks||{};}
  function context(battle,extra={}){
    return {boss:Boolean(battle?.isBoss),elite:Boolean(battle?.isElite),
      frenzy:Boolean(battle&&battle.global>=battle.frenzyStart),
      combatTier:battle?.combatTier||1,battleKey:String(battle?.seed??"battle"),...extra};
  }
  function nextId(battle,hookId,sourceId="event"){
    battle.relicTransactionSequence=(battle.relicTransactionSequence||0)+1;
    return `battle:${battle.seed}:${hookId}:${sourceId}:${battle.relicTransactionSequence}`;
  }
  function emit(battle,hookId,extra={},options={}){
    if(!battle||!global.GameRelicMechanismSystem)return false;
    const merged=context(battle,extra);
    const result=global.GameRelicMechanismSystem.commitHook(battle,hooks(battle),hookId,{
      transactionId:options.transactionId||nextId(battle,hookId,extra.sourceId||extra.unitId||extra.cardId),
      context:merged,originRelicId:options.originRelicId,chainDepth:options.chainDepth||0,
      initialValue:options.initialValue,validator:options.validator
    },options.apply,options.afterCommit);
    global.GameRelicV033Runtime?.handle(battle,hookId,merged);
    return result;
  }
  function cardCost(battle,side,instance,definition,extra={}){
    battle=battle||activeBattle;
    if(!definition)return 0;
    const wholeCost=(Number(definition.cost)||0)/2;
    const resolved=global.GameRelicMechanismSystem?.applyNumber(hooks(battle),"cardCostResolved",wholeCost,context(battle,{
      owner:side?.owner,cardId:instance?.id,cardTags:definition.tags||[],temporaryCopy:Boolean(instance?.temporary),
      copySource:instance?.copySource||null,...extra
    }))??wholeCost;
    const v033=global.GameRelicV033Runtime?.cardCost(battle,side,instance,definition,resolved)??resolved;
    return Math.max(0,Math.round(v033*2));
  }
  function fixedAttack(value){return Math.max(0,Math.round((Number(value)||0)*10)/10);}
  function unitAttack(battle,unit,value){
    const resolved=global.GameRelicMechanismSystem?.applyNumber(hooks(battle),"unitStatsResolved",value,context(battle,{
      owner:unit?.owner,unitTags:unit?.tags||[],sourceCardId:unit?.sourceCardId||unit?.cardName,
      temporary:Boolean(unit?.temporary),copy:Boolean(unit?.copyOf),positionState:unit?.positionState||null,stat:"attack"
    }))??value;
    return fixedAttack(resolved+(global.GameRelicV033Runtime?.modifierTotal(battle,unit)||0));
  }

  function setActiveBattle(battle){activeBattle=battle||null;return activeBattle;}
  global.GameBattleRelicBridge=Object.freeze({hooks,context,emit,cardCost,fixedAttack,unitAttack,setActiveBattle});
})(typeof window==="undefined"?globalThis:window);
