(function createAIStrategyPlanner(global) {
  "use strict";

  function targetCell(target) {
    return target?.cell || target?.unit?.cell || (target?.r !== undefined ? target : null);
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
      distanceToFriendlyTag:(target,tag)=>cellDistance(target,ownUnits.filter(unit=>hasTag(unit,tag)))
    };
  }

  function bestPlay(role,def,owner,reservedSummons=new Set(),providedContext=null) {
    const strategy=global.GameAIStrategyRegistry.get(role);
    const context=providedContext||createContext(role,owner);
    const plays=CardAI.playsFor(def,owner,reservedSummons);
    plays.sort((left,right)=>{
      const leftScore=strategy.targetScore({def,target:left.target,play:left,context})||[0];
      const rightScore=strategy.targetScore({def,target:right.target,play:right,context})||[0];
      return global.GameAIStrategyRegistry.compareScores(leftScore,rightScore)||CardAI.compareImpact(left,right);
    });
    return plays[0];
  }

  function compareCandidates(role,owner,left,right,providedContext=null) {
    const strategy=global.GameAIStrategyRegistry.get(role);
    const context=providedContext||createContext(role,owner);
    const leftScore=strategy.cardScore({def:left.d,instance:left.inst,play:left.play,context})||[0];
    const rightScore=strategy.cardScore({def:right.d,instance:right.inst,play:right.play,context})||[0];
    return global.GameAIStrategyRegistry.compareScores(leftScore,rightScore)||
      CardAI.compareImpact(left.play,right.play)||left.inst.priority-right.inst.priority||left.inst.order-right.inst.order;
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

  global.GameAIStrategyPlanner=Object.freeze({createContext,bestPlay,compareCandidates,shouldUseSkill,sacrificeCandidates});
})(window);
