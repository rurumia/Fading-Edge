(function createRunSettlementScoreSystem(global){
  "use strict";

  const BASE_MAX_ANCHORS=200;
  const MAX_ANCHORS=400;
  const CAPS=Object.freeze({
    route:38,combat:49,exploration:30,relics:24,economy:16,territory:24,completion:19
  });
  const LABELS=Object.freeze({
    route:"路线推进",combat:"战斗表现",exploration:"节点探索",relics:"遗珍构筑",
    economy:"剩余塔币",territory:"累计占领",completion:"完成观测"
  });

  function clamp(value,min,max){return Math.max(min,Math.min(max,Number(value)||0));}
  function rounded(value,cap){return Math.round(clamp(value,0,cap));}
  function routeHistory(run){return Array.isArray(run?.route?.history)?run.route.history:[];}
  function battleHistory(run){return Array.isArray(run?.battleHistory)?run.battleHistory:[];}
  function routeScore(run){
    if(run?.mode!=="route")return rounded(battleHistory(run).length/4*CAPS.route,CAPS.route);
    const total=Math.max(1,run.route?.columns?.length||17);
    return rounded(routeHistory(run).length/total*CAPS.route,CAPS.route);
  }
  function combatScore(run){
    let value=0;
    for(const battle of battleHistory(run)){
      if(!battle.won)continue;
      value+=5;
      if(battle.emergency)value+=3;
      if(battle.elite)value+=3;
      if(battle.midBoss)value+=4;
      if(battle.finalBoss)value+=8;
    }
    return rounded(value,CAPS.combat);
  }
  function explorationScore(run){
    const history=routeHistory(run);
    if(run?.mode!=="route")return rounded((run?.eventsCompleted||0)*3,CAPS.exploration);
    const distinct=new Set(history.map(item=>item.type));
    return rounded(Math.min(16,history.length)+Math.min(14,distinct.size*3),CAPS.exploration);
  }
  function relicScore(run){
    const relics=Array.isArray(run?.artifacts)?run.artifacts:[];
    const levels=relics.reduce((total,item)=>total+Math.max(0,(Number(item.level)||1)-1),0);
    return rounded(Math.min(15,relics.length*2)+Math.min(9,levels*3),CAPS.relics);
  }
  function economyScore(run){return rounded((Number(run?.currency)||0)/10,CAPS.economy);}
  function totalPlayerArea(run){
    return Math.round(battleHistory(run).reduce((total,battle)=>total+Math.max(0,Number(battle.playerArea)||0),0)*10)/10;
  }
  function territoryScore(run){return rounded(totalPlayerArea(run)/260,CAPS.territory);}
  function completionScore(run){return run?.outcome==="victory"?CAPS.completion:0;}
  function difficultyMultiplier(run){return Math.round((1+clamp(run?.challengeDepth,0,10)/10)*10)/10;}
  function relicSettlementBonus(run,effects){
    const deckUnchanged=JSON.stringify(run?.initialDeckSnapshot||[])===JSON.stringify(run?.deck||[]);
    return Math.max(0,Number(global.GameRelicMechanismSystem?.applyNumber(
      effects?.relicHooks,"battleEnd",0,{boss:true,won:run?.outcome==="victory",deckUnchanged}
    ))||0);
  }
  function memoryGain(run,effects,score){
    const battles=battleHistory(run);
    const bossWins=battles.filter(item=>item.won&&item.boss).length;
    const settlementContext={outcome:run?.outcome,eventsAtLeast3:(run?.eventsCompleted||0)>=3};
    const relicMemory=Math.max(0,Number(global.GameRelicMechanismSystem?.applyNumber(
      effects?.relicHooks,"settlement",0,settlementContext
    ))||0);
    const earned=(battles.length?1:0)+Math.min(2,bossWins)+(run?.outcome==="victory"?1:0)+
      (score>=120?1:0)+(run?.outcome==="victory"&&(run?.challengeDepth||0)>=6?1:0);
    return Math.max(0,Math.round(earned+(Number(effects?.memoryGain)||0)+relicMemory));
  }
  function score(run,{effects={},minimumAnchors=0}={}){
    const values={
      route:routeScore(run),combat:combatScore(run),exploration:explorationScore(run),relics:relicScore(run),
      economy:economyScore(run),territory:territoryScore(run),completion:completionScore(run)
    };
    const components=Object.entries(CAPS).map(([id,cap])=>Object.freeze({id,label:LABELS[id],value:values[id],cap}));
    const rawScore=components.reduce((total,item)=>total+item.value,0);
    const relicMultiplier=clamp(effects.anchorMultiplier||1,1,1.3);
    const difficulty=difficultyMultiplier(run);
    const relicBonus=relicSettlementBonus(run,effects);
    const baseAnchors=Math.min(BASE_MAX_ANCHORS,Math.round(rawScore*relicMultiplier+relicBonus));
    const currentMaxAnchors=Math.min(MAX_ANCHORS,Math.round(BASE_MAX_ANCHORS*difficulty));
    const scoredAnchors=Math.min(currentMaxAnchors,Math.round(baseAnchors*difficulty));
    const anchorGain=Math.min(currentMaxAnchors,Math.max(scoredAnchors,Math.max(0,Number(minimumAnchors)||0)));
    return Object.freeze({
      version:2,baseMaxAnchors:BASE_MAX_ANCHORS,maxAnchors:currentMaxAnchors,absoluteMaxAnchors:MAX_ANCHORS,
      components:Object.freeze(components),rawScore,multiplier:relicMultiplier,difficultyMultiplier:difficulty,relicBonus,baseAnchors,
      scoredAnchors,minimumApplied:anchorGain>scoredAnchors,anchorGain,memoryGain:memoryGain(run,effects,rawScore),
      metrics:Object.freeze({completedNodes:routeHistory(run).length,battles:battleHistory(run).length,
        wins:battleHistory(run).filter(item=>item.won).length,artifacts:run?.artifacts?.length||0,
        currency:Math.max(0,Number(run?.currency)||0),playerArea:totalPlayerArea(run)})
    });
  }

  global.GameRunSettlementScoreSystem=Object.freeze({BASE_MAX_ANCHORS,MAX_ANCHORS,CAPS,LABELS,score,totalPlayerArea,difficultyMultiplier});
})(typeof window==="undefined"?globalThis:window);
