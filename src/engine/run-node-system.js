(function createRunNodeSystem(global){
  "use strict";

  const ECONOMY=Object.freeze({
    battle:Object.freeze({1:30,2:34,3:38}),
    emergency:Object.freeze({1:45,2:50,3:55}),
    elite:Object.freeze({1:55,2:65,3:75}),
    boss:Object.freeze({1:0,2:45,3:0})
  });

  function hash(seed,text){
    let value=Number(seed)>>>0;
    for(const character of String(text))value=Math.imul(value^character.charCodeAt(0),16777619)>>>0;
    return value>>>0;
  }
  function content(){return global.GameRunNodeContentV032;}
  function currencyFor(node){return ECONOMY[node?.type]?.[Number(node?.floor)||1]||0;}
  function emergencyProtocol(run,node){
    const list=content()?.EMERGENCY_PROTOCOLS||[];
    return list.length?list[hash(run?.seed,node?.id||"emergency")%list.length]:null;
  }
  function cacheChoices(run,node){
    const base=[...(content()?.CACHE_CHOICES||[])];
    const canUpgrade=global.GameOuterProgressionSystem?.canUpgradeArtifact(run);
    return base.filter(choice=>choice.kind!=="upgrade"||canUpgrade).map(choice=>({...choice,nodeId:node?.id||null}));
  }
  function resolveCache(run,node,choiceId){
    if(!run||run.phase!=="cache"||run.cacheHistory?.some(item=>item.nodeId===node?.id))return false;
    const choice=cacheChoices(run,node).find(item=>item.id===choiceId);
    if(!choice)return false;
    let result={nodeId:node.id,choiceId};
    if(choice.kind==="currency"){
      run.currency+=choice.currency;
      result.currency=choice.currency;
    }else if(choice.kind==="upgrade"){
      const upgrade=global.GameOuterProgressionSystem.upgradeArtifact(run,null,true);
      if(!upgrade)return false;
      result.upgrade=upgrade;
      noteMetric(run,"artifactsUpgraded",1);
    }else{
      const definition=global.GameArtifactPoolSystem?.anchorArtifact(run,`cache:${node.id}`);
      if(!definition||!global.GameOuterProgressionSystem.addArtifact(run,definition.id))return false;
      result.artifactId=definition.id;
    }
    run.cacheHistory||=[];
    run.cacheHistory.push(result);
    return result;
  }
  function commissionFor(run,node){
    const list=content()?.COMMISSIONS||[];
    return list.length?list[hash(run?.seed,node?.id||"commission")%list.length]:null;
  }
  function acceptCommission(run,node){
    if(!run||run.phase!=="commission"||!node)return false;
    run.route.commissions||=[];
    if(run.route.commissions.some(item=>item.nodeId===node.id))return false;
    const definition=commissionFor(run,node);
    if(!definition)return false;
    const current=Number(run.commissionMetrics?.[definition.metric])||0;
    const commission={
      id:`${node.id}:${definition.id}`,nodeId:node.id,definitionId:definition.id,title:definition.title,
      description:definition.description,metric:definition.metric,target:definition.target,startValue:current,
      acceptedAt:run.route.completedNodeIds.length,status:"active",remainingNodes:definition.nodeLimit||null,
      floor:node.floor,reward:{...definition.reward},untilFloorExit:Boolean(definition.untilFloorExit)
    };
    run.route.commissions.push(commission);
    return commission;
  }
  function noteMetric(run,metric,amount=1){
    if(!run||!metric)return [];
    run.commissionMetrics||={};
    run.commissionMetrics[metric]=(Number(run.commissionMetrics[metric])||0)+(Number(amount)||0);
    return evaluate(run);
  }
  function evaluate(run,{nodeCompleted=false,floorExit=false}={}){
    const settled=[];
    for(const commission of run?.route?.commissions||[]){
      if(commission.status!=="active")continue;
      if(nodeCompleted&&Number.isFinite(commission.remainingNodes))commission.remainingNodes--;
      const current=Number(run.commissionMetrics?.[commission.metric])||0;
      const delta=current-commission.startValue;
      const succeeded=commission.target===0?delta===0&&(commission.remainingNodes||0)<=0:delta>=commission.target;
      const expired=(Number.isFinite(commission.remainingNodes)&&commission.remainingNodes<=0)||
        (floorExit&&commission.untilFloorExit);
      if(succeeded){
        commission.status="completed";
        if(commission.reward.currency)run.currency+=commission.reward.currency;
        if(commission.reward.upgrade)global.GameOuterProgressionSystem?.upgradeArtifact(run,null,true);
        settled.push({...commission,outcome:"completed"});
      }else if(expired){
        commission.status="failed";
        settled.push({...commission,outcome:"failed"});
      }
    }
    return settled;
  }

  global.GameRunNodeSystem=Object.freeze({ECONOMY,currencyFor,emergencyProtocol,cacheChoices,resolveCache,commissionFor,acceptCommission,noteMetric,evaluate});
})(typeof window==="undefined"?globalThis:window);
