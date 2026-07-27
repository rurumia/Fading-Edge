(function register20735AIStrategy(global) {
  "use strict";

  const tier = Object.freeze({
    "超维归档：奇点": 10, "效率优化指令": 9, "区域净化协议": 9,
    "防御矩阵": 8, "涂装无人机·Δ型": 8, "拦截无人机·Σ型": 8,
    "修复无人机·Ω型": 7, "量产无人机": 7, "净化单元·Mk-II": 7,
    "循环泵站": 6, "维护子机-α": 6, "应急发电机": 5,
    "备用能源调配": 6, "系统维护": 5, "紧急冷却": 5,
    "标准巡逻兵·A型": 5, "废料堆": 2
  });

  global.GameAIStrategyRegistry.register("20735", {
    cardScore({def, context}) {
      let synergy=0;
      if(def.tags?.includes("无人机"))synergy=context.droneOwn===0?5:context.droneOwn<3?8:2;
      if(def.type.includes("资源")&&context.phase<.45)synergy+=4;
      if(def.name==="区域净化协议")synergy=context.areaDelta<0?8:2;
      if(def.name==="防御矩阵")synergy=context.enemyUnits.length>=2?5:1;
      if(def.name==="效率优化指令")synergy=context.ownUnits.length*2;
      if(def.name==="超维归档：奇点")synergy=context.side.discard.length>=2?8:-8;
      return [tier[def.name]||3,synergy,-def.cost];
    },
    targetScore({def, target, play, context}) {
      if(def.name==="区域净化协议")return GameAreaPurgeTargeting.scoreArray(
        play?.purgeMetrics||GameAreaPurgeTargeting.evaluate(context.owner,target)
      );
      if(def.name==="防御矩阵"){
        const wellDistance=context.distanceToWells(target,context.contestedWells);
        return [-context.distanceToEnemy(target)+Math.max(0,6-wellDistance)*1.5,
          context.targetFriendly(target)?1:0];
      }
      if(def.target==="summon"){
        const droneDistance=context.distanceToFriendlyTag(target,"无人机");
        const enemyDistance=context.distanceToEnemy(target);
        if(def.tags?.includes("无人机"))return [-droneDistance,-enemyDistance];
        return def.type.includes("资源")?[enemyDistance]:[-enemyDistance];
      }
      if(def.name==="系统维护"||def.name==="备用能源调配"){
        const missing=Math.max(0,(target?.maxHp||0)-(target?.hp||0));
        return [target?.resource?4:missing,missing];
      }
      return [0];
    },
    keepScore({def}) {
      return tier[def.name]||3;
    },
    shouldUseSkill({plan, context}) {
      return Boolean(plan)&&context.global%4===1;
    }
  });
})(window);
