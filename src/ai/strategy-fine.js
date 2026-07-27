(function registerFineAIStrategy(global) {
  "use strict";

  const tier = Object.freeze({
    "真理之墙": 10, "墨水凝固者": 9, "结晶共鸣": 9,
    "“保持安静”": 8, "噤声": 8, "最终论文：永恒结晶": 8,
    "真理馆长": 7, "奥术记录仪": 7, "禁锢墨水瓶": 7,
    "图书馆活化石像": 6, "禁咒守卫": 6, "真理循环装置": 6,
    "流动书架": 5, "沉思蜡烛": 5, "索引重排": 5,
    "逻辑重构": 4, "奥术结晶界": 8
  });

  global.GameAIStrategyRegistry.register("fine", {
    cardScore({def, context}) {
      const hasCrystal=context.crystalArea>1;
      let synergy=0;
      if(def.name==="真理之墙"||def.name==="墨水凝固者")synergy=hasCrystal?1:7;
      if(["结晶共鸣","真理馆长","奥术结晶界"].includes(def.name))synergy=hasCrystal?6:-6;
      if(def.name==="最终论文：永恒结晶")synergy=context.phase>.45?6:1;
      if(["“保持安静”","噤声","索引重排"].includes(def.name))synergy=context.enemyUnits.length*2;
      if(def.type.includes("资源")&&context.phase<.45)synergy+=3;
      return [tier[def.name]||3,synergy,-def.cost];
    },
    targetScore({def, target, context}) {
      if(def.target==="summon"){
        const safe=context.distanceToEnemy(target);
        const crystal=context.targetInRegion("crystal",target)?4:0;
        return [def.type.includes("资源")?safe:-safe,crystal];
      }
      if(def.target==="own"){
        const missing=Math.max(0,(target?.maxHp||0)-(target?.hp||0));
        return [missing*2+(target?.resource?2:0),context.unitValue(target)];
      }
      return [0];
    },
    keepScore({def, context}) {
      return (tier[def.name]||3)+(context.crystalArea>1&&def.tags?.includes("结晶")?4:0);
    },
    shouldUseSkill({target, context}) {
      return Boolean(target)&&context.enemyTurn%3===1&&context.ownUnits.length>=2;
    }
  });
})(window);
