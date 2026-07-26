(function createDisorderStormSystem(global){
  "use strict";

  const DEFAULT_RADIUS_U=3;
  const DEFAULT_AREA_U2=25;

  function distance(first,second){
    return Math.hypot(first.x-second.x,first.y-second.y);
  }

  function legalCandidates(cells,{pointForCell,blockedAt=()=>false,radiusU=DEFAULT_RADIUS_U,widthU=60,heightU=30}={}){
    if(typeof pointForCell!=="function")return [];
    return (Array.isArray(cells)?cells:[]).filter(cell=>!cell.air&&!cell.ground&&!cell.well&&!cell.spellBlocked).filter(cell=>{
      const point=pointForCell(cell);
      return point&&point.x>=radiusU&&point.x<=widthU-radiusU&&point.y>=radiusU&&point.y<=heightU-radiusU&&
        !blockedAt(point,cell);
    });
  }

  function chooseCandidate(candidates,reserved,rng=Math.random,minSeparationU=DEFAULT_RADIUS_U*2){
    if(!candidates.length)return null;
    const start=Math.min(candidates.length-1,Math.floor(Math.max(0,Math.min(.999999999,Number(rng())||0))*candidates.length));
    const ordered=candidates.slice(start).concat(candidates.slice(0,start));
    for(const separation of [minSeparationU,minSeparationU/2,0]){
      const match=ordered.find(candidate=>reserved.every(point=>distance(candidate.point,point)>=separation));
      if(match)return match;
    }
    return null;
  }

  function resolve(battle,options={}){
    if(!battle)return [];
    const pointForCell=options.pointForCell;
    const pointForUnit=options.pointForUnit||((unit)=>pointForCell(unit.cell));
    const radiusU=options.radiusU||DEFAULT_RADIUS_U;
    const areaU2=options.areaU2||DEFAULT_AREA_U2;
    const units=(battle.units||[]).filter(unit=>!unit.dead&&unit.height===2&&!(options.unitBlocked?.(unit)))
      .sort((left,right)=>(left.birth||0)-(right.birth||0)||(left.id||0)-(right.id||0));
    const reserved=[];
    const results=[];
    for(const unit of units){
      const candidates=legalCandidates(battle.cells,{...options,pointForCell,radiusU}).map(cell=>({cell,point:pointForCell(cell)}));
      const destination=chooseCandidate(candidates,reserved,options.rng,radiusU*2);
      if(!destination||!options.moveAndLand?.(unit,destination.cell))continue;
      const point=pointForUnit(unit);
      reserved.push(point);
      options.paint?.(unit,{center:point,radiusU,areaU2});
      results.push(Object.freeze({unitId:unit.id,cell:destination.cell,center:point}));
    }
    return results;
  }

  global.GameDisorderStormSystem=Object.freeze({DEFAULT_RADIUS_U,DEFAULT_AREA_U2,legalCandidates,chooseCandidate,resolve});
})(typeof window==="undefined"?globalThis:window);
