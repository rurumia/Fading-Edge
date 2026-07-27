(function createAIStrategyPlanner(global) {
  "use strict";

  function targetCell(target) {
    return target?.cell || target?.unit?.cell || (target?.r !== undefined ? target : null);
  }

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, Number(value) || 0));
  }

  function unitValue(unit) {
    if (!unit) return 0;
    return Math.max(0, unit.attack || 0) * 3 + Math.max(0, unit.move || 0) * 1.5 +
      Math.max(0, unit.paint || 0) * 2 + Math.max(0, unit.hp || 0) +
      Math.max(0, unit.shield || 0) * 2 + (unit.resource ? 4 : 0);
  }

  function createContext(role, owner) {
    const ownUnits=B.units.filter(unit=>!unit.dead&&unit.owner===owner);
    const enemyUnits=B.units.filter(unit=>!unit.dead&&unit.owner!==owner);
    const territory=counts();
    const ownArea=owner===1?territory.p:territory.e;
    const enemyArea=owner===1?territory.e:territory.p;
    const cellDistance=(target,units)=>{
      const cell=targetCell(target);
      return cell&&units.length?nearestDistance(cell,units):99;
    };
    const distanceToWells=(target,wells)=>cellDistance(target,wells||[],well=>well.cell);
    const threatAt=target=>{
      const cell=targetCell(target);
      if(!cell)return 0;
      return enemyUnits.reduce((risk,unit)=>{
        const distance=hexDistance(cell,unit.cell);
        const reach=Math.max(1,(unit.move||0)+(unit.permanentMove||0)+1);
        if(distance>reach+2)return risk;
        const pressure=distance<=reach?2:distance===reach+1?1:.5;
        return risk+Math.max(1,unit.attack||0)*pressure;
      },0);
    };
    return {
      role,owner,side:side(owner),enemySide:side(enemyOf(owner)),
      global:B.global,round:B.round,phase:B.global/Math.max(1,B.settlementLimit),
      enemyTurn:Math.floor((B.global+1)/2),ownUnits,enemyUnits,
      ownArea,enemyArea,areaDelta:ownArea-enemyArea,
      flyingOwn:ownUnits.filter(unit=>unit.height===2).length,
      groundedOwn:ownUnits.filter(unit=>unit.height===1).length,
      droneOwn:ownUnits.filter(unit=>hasTag(unit,"无人机")).length,
      trapOwn:ownUnits.filter(unit=>hasTag(unit,"陷阱")).length,
      puppetOwn:ownUnits.filter(unit=>hasTag(unit,"人偶")).length,
      enemyLowHp:enemyUnits.filter(unit=>unit.hp<=2).length,
      crystalArea:continuousRegionArea("crystal",owner),
      wells:B.wells||[],
      ownWells:(B.wells||[]).filter(well=>well.owner===owner),
      contestedWells:(B.wells||[]).filter(well=>well.owner!==owner),
      hasOwn:name=>ownUnits.some(unit=>unit.name===name),
      targetFriendly:target=>targetCell(target)?.owner===owner,
      targetInRegion:(type,target)=>{
        const cell=targetCell(target);
        return Boolean(cell&&continuousRegionAt(type,cell));
      },
      controlNear:(target,controlledBy,radius)=>{
        const cell=targetCell(target);
        return cell?cellsRadius(cell,radius).filter(candidate=>candidate.owner===controlledBy).length:0;
      },
      verticalControl:(target,controlledBy,width=10)=>{
        const cell=targetCell(target);
        if(!cell)return 0;
        const center=GameBattlefieldAdapter.cellToWorld(cell);
        return B.cells.filter(candidate=>candidate.owner===controlledBy&&
          Math.abs(GameBattlefieldAdapter.cellToWorld(candidate).x-center.x)<=width/2).length;
      },
      distanceToEnemy:target=>cellDistance(target,enemyUnits),
      distanceToFriendly:target=>cellDistance(target,ownUnits),
      distanceToWells,
      threatAt,
      unitValue,
      distanceToFriendlyTag:(target,tag)=>cellDistance(target,ownUnits.filter(unit=>hasTag(unit,tag)))
    };
  }

  function sharedTargetScore(def,target,play,context) {
    const impact=Number(play?.score?.[1])||0;
    if(def.target!=="summon")return [clamp(impact,-30,30),Number(play?.territory)||0,-(Number(play?.waste)||0)];
    const cell=targetCell(target);
    if(!cell)return [-999];
    const resource=def.type.includes("资源");
    const stats=def.stats||{};
    const enemyDistance=context.distanceToEnemy(cell);
    const friendlyDistance=context.distanceToFriendly(cell);
    const wellDistance=context.distanceToWells(cell,context.contestedWells);
    const threat=context.threatAt(cell);
    const futurePaint=Math.max(0,Number(play?.territory)||0);
    const wellValue=(stats.paint||0)>0&&wellDistance<99?Math.max(0,7-wellDistance):0;
    const friendlyGround=cell.owner===context.owner?1:0;
    const support=resource&&friendlyDistance<99?Math.max(0,5-friendlyDistance):0;
    const survivability=Math.max(1,stats.hp||3)+(stats.attack||0);
    const riskPenalty=threat*(resource?2.2:Math.max(.45,1.4-survivability*.08));
    const utility=futurePaint*.3+wellValue*(resource ? .35 : 1)+friendlyGround*1.5+
      support*.8-riskPenalty;
    return [utility,-threat,wellValue,futurePaint,resource?enemyDistance:-enemyDistance];
  }

  function targetDecisionScore(strategy,def,target,play,context) {
    const roleScore=strategy.targetScore({def,target,play,context})||[0];
    const shared=sharedTargetScore(def,target,play,context);
    return [
      (Number(roleScore[0])||0)+(Number(shared[0])||0),
      (Number(roleScore[1])||0)+(Number(shared[1])||0),
      ...roleScore.slice(2),...shared.slice(2),...(play?.score||[])
    ];
  }

  function cardDecisionScore(strategy,candidate,context) {
    const roleScore=strategy.cardScore({
      def:candidate.d,instance:candidate.inst,play:candidate.play,context
    })||[0];
    const tier=Number(roleScore[0])||0;
    const synergy=Number(roleScore[1])||0;
    const impact=clamp(candidate.play?.score?.[1],-24,24);
    const dynamic=tier*4+synergy*2+impact;
    return [dynamic,candidate.play?.meaningful?1:0,impact,tier,synergy,-candidate.d.cost];
  }

  function bestPlay(role,def,owner,reservedSummons=new Set(),providedContext=null) {
    const strategy=global.GameAIStrategyRegistry.get(role);
    const context=providedContext||createContext(role,owner);
    const plays=CardAI.playsFor(def,owner,reservedSummons);
    plays.sort((left,right)=>{
      const leftScore=targetDecisionScore(strategy,def,left.target,left,context);
      const rightScore=targetDecisionScore(strategy,def,right.target,right,context);
      return global.GameAIStrategyRegistry.compareScores(leftScore,rightScore)||CardAI.compareImpact(left,right);
    });
    return plays[0];
  }

  function compareCandidates(role,owner,left,right,providedContext=null) {
    const strategy=global.GameAIStrategyRegistry.get(role);
    const context=providedContext||createContext(role,owner);
    const leftScore=cardDecisionScore(strategy,left,context);
    const rightScore=cardDecisionScore(strategy,right,context);
    return global.GameAIStrategyRegistry.compareScores(leftScore,rightScore)||
      CardAI.compareImpact(left.play,right.play)||left.inst.priority-right.inst.priority||left.inst.order-right.inst.order;
  }

  function executionDetails(sideState,instance,def,target) {
    if(!sideState||!instance||!def||target===undefined&&def.target!=="none")
      return {executable:false,reason:"没有合法目标",discardRule:null,discardInstances:[]};
    const discardRule=discardRuleForCard(def,target);
    const discardInstances=discardRule?GameDiscardSelectionSystem.choose(sideState,instance,discardRule):[];
    const canDiscard=!discardRule||GameDiscardSelectionSystem.validate(
      sideState,instance,discardRule,discardInstances
    );
    const resolvedCost=global.GameBattleRelicBridge?.cardCost(null,sideState,instance,def)||def.cost;
    if(sideState.ink<resolvedCost)return {executable:false,reason:"墨水不足",discardRule,discardInstances,resolvedCost};
    if(!canDiscard)return {executable:false,reason:"无法支付弃牌成本",discardRule,discardInstances,resolvedCost};
    return {executable:true,reason:"",discardRule,discardInstances,resolvedCost};
  }

  function planInstance(sideState,instance,owner,reservedSummons=new Set(),providedContext=null) {
    if(!instance||instance.archive)return null;
    const def=getDef(instance);
    if(!def||def.target==="reaction")return null;
    const context=providedContext||createContext(sideState.role,owner);
    const play=bestPlay(sideState.role,def,owner,reservedSummons,context);
    const execution=executionDetails(sideState,instance,def,play?.target);
    return {inst:instance,d:def,play,target:play?.target,valid:Boolean(play)&&execution.executable,...execution};
  }

  function shouldUseSkill(role,owner,details={}) {
    const strategy=global.GameAIStrategyRegistry.get(role);
    return Boolean(strategy.shouldUseSkill({...details,context:createContext(role,owner)}));
  }

  function sacrificeCandidates(role,owner,instances) {
    const strategy=global.GameAIStrategyRegistry.get(role);
    const context=createContext(role,owner);
    return [...instances].sort((left,right)=>{
      const leftKeep=strategy.keepScore({def:getDef(left),instance:left,context})||0;
      const rightKeep=strategy.keepScore({def:getDef(right),instance:right,context})||0;
      return leftKeep-rightKeep||right.priority-left.priority||right.order-left.order;
    });
  }

  global.GameAIStrategyPlanner=Object.freeze({
    createContext,bestPlay,compareCandidates,shouldUseSkill,sacrificeCandidates,
    sharedTargetScore,targetDecisionScore,cardDecisionScore,executionDetails,planInstance
  });
})(window);
