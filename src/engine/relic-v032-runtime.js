(function createRelicV032Runtime(global){
  "use strict";

  function hooks(run){return global.GameOuterProgressionSystem?.combinedEffects(run).relicHooks||{};}
  function deckUnchanged(run){return JSON.stringify(run?.initialDeckSnapshot||[])===JSON.stringify(run?.deck||[]);}
  function prepareBattle(run,effects={}){
    const prepared={...effects,deckUnchanged:deckUnchanged(run),primedInk:Math.max(0,Number(run?.relicPrimedInk)||0)};
    if(run)run.relicPrimedInk=0;
    return prepared;
  }
  function restEntries(run,context){return global.GameRelicMechanismSystem?.entries(hooks(run),"restResolved",context)||[];}
  function restCalibrationDiscount(run,context){
    return restEntries(run,context).reduce((total,entry)=>total+Math.max(0,Number(
      global.GameRelicMechanismSystem.levelValue(entry,"calibrationDiscount")
    )||0),0);
  }
  function afterRest(run,context){
    for(const entry of restEntries(run,context)){
      if(entry.action!=="primeNextBattleInk")continue;
      run.relicPrimedInk=Math.max(Number(run.relicPrimedInk)||0,
        Math.max(0,Number(global.GameRelicMechanismSystem.levelValue(entry,"ink"))||0));
    }
    return run.relicPrimedInk||0;
  }
  function applyBattleStart(battle,{gainInk,log}={}){
    if(!battle)return [];
    const applied=[];
    const context={boss:Boolean(battle.isBoss),elite:Boolean(battle.isElite),deckUnchanged:Boolean(battle.outerEffects?.deckUnchanged)};
    for(const entry of global.GameRelicMechanismSystem.entries(battle.outerEffects?.relicHooks,"battleStart",context)){
      let amount=0;
      if(entry.action==="consumePrimedInk")amount=Math.max(0,Number(battle.outerEffects?.primedInk)||0);
      if(entry.action==="gainInk")amount=Math.max(0,Number(global.GameRelicMechanismSystem.levelValue(entry,"ink"))||
        Number(global.GameRelicMechanismSystem.levelValue(entry,"value"))||0);
      if(!amount)continue;
      if(global.GameBattleOpeningResourceSystem)global.GameBattleOpeningResourceSystem.grantWhole(battle.player,amount);
      else if(typeof gainInk==="function")gainInk(battle.player,amount*2,global.GameOuterLoopContent?.artifactFor(entry.sourceId)?.name||"锚印遗珍");
      else{battle.player.cap+=amount*2;battle.player.ink=Math.min(battle.player.cap,battle.player.ink+amount*2);}
      applied.push({sourceId:entry.sourceId,ink:amount});
    }
    if(applied.length&&typeof log==="function")log(`遗珍开局资源：获得 ${applied.reduce((sum,item)=>sum+item.ink,0)} 墨水，并同步提高等量墨水上限。`,"p");
    global.GameBattleRelicBridge?.emit(battle,"battleStart",context,{transactionId:`battle:${battle.seed}:relic-start`});
    return applied;
  }
  function applyTurnStart(battle,owner,ownerTurn,{log}={}){
    if(!battle)return false;
    global.GameBattleRelicBridge?.emit(battle,"turnStart",{owner,ownerTurn},{transactionId:`battle:${battle.seed}:turn-start:${owner}:${ownerTurn}`});
    if(owner!==1)return false;
    for(const entry of global.GameRelicMechanismSystem.entries(battle.outerEffects?.relicHooks,"turnStart",{owner,ownerTurn})){
      if(entry.action!=="revokeTemporaryCap")continue;
      const turn=Math.max(0,Number(global.GameRelicMechanismSystem.levelValue(entry,"turn"))||0);
      if(!turn||ownerTurn!==turn||!battle.player.relicTemporaryCap)continue;
      battle.player.cap=Math.max(0,battle.player.cap-battle.player.relicTemporaryCap);
      battle.player.ink=Math.min(battle.player.ink,battle.player.cap);
      battle.player.relicTemporaryCap=0;
      if(typeof log==="function")log("冷启动拨片的临时墨水上限已经撤销。","s");
      return true;
    }
    return false;
  }
  function applyTurnEnd(battle,owner,ownerTurn){
    return global.GameBattleRelicBridge?.emit(battle,"turnEnd",{owner,ownerTurn},{
      transactionId:`battle:${battle.seed}:turn-end:${owner}:${ownerTurn}`
    })||false;
  }
  function revealTicketIntel(run,entries){
    const ticket=entries.find(entry=>entry.action==="forfeitReward");
    if(!ticket||ticket.sourceLevel<2||!global.GameRunRouteSystem?.isV2(run?.route))return false;
    const future=run.route.columns.slice(run.route.currentColumnIndex).flatMap(column=>column.nodes)
      .find(node=>node.type==="event"&&!run.route.revealedNodeIds.includes(node.id));
    if(future){run.route.revealedNodeIds.push(future.id);return {nodeId:future.id};}
    if(ticket.sourceLevel>=3){
      const edges=global.GameRunRouteSystem.revealHiddenEdges(run.route,{floor:global.GameRunRouteSystem.currentFloor(run.route)?.id,count:1});
      return edges.length?{edgeId:edges[0].id}:false;
    }
    return false;
  }
  function pendingUpgradeDiscount(run){return Math.max(0,Number(run?.pendingArtifactUpgradeDiscount)||0);}
  function consumePendingUpgradeDiscount(run){const value=pendingUpgradeDiscount(run);if(run)run.pendingArtifactUpgradeDiscount=0;return value;}
  function afterDiscountedShopPurchase(run,entry){
    const amount=Math.max(0,Number(global.GameRelicMechanismSystem.levelValue(entry,"calibrationDiscount"))||0);
    if(amount)run.pendingArtifactUpgradeDiscount=Math.max(pendingUpgradeDiscount(run),amount);
    return amount;
  }

  global.GameRelicV032Runtime=Object.freeze({
    deckUnchanged,prepareBattle,restCalibrationDiscount,afterRest,applyBattleStart,applyTurnStart,applyTurnEnd,
    revealTicketIntel,pendingUpgradeDiscount,consumePendingUpgradeDiscount,afterDiscountedShopPurchase
  });
})(typeof window==="undefined"?globalThis:window);
