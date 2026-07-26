(function registerSinaAIStrategy(global) {
  "use strict";

  const tier = Object.freeze({
    "全体升空！": 10, "紧急着陆指令": 9, "精准俯冲": 9,
    "羽翼泵动站": 8, "天鹅湖休息区": 8, "乱序风暴": 8,
    "护卫大天鹅": 7, "冲锋白雀": 7, "重力白鹅": 7,
    "幻影孔雀": 6, "侦查隼·B型": 6, "铁喙啄木鸟": 6,
    "小天鹅信使": 5, "湖光集结": 5, "轻盈之舞": 5,
    "莽撞突击": 4, "白羽防护罩": 4
  });

  global.GameAIStrategyRegistry.register("sina", {
    cardScore({def, context}) {
      const flying=context.flyingOwn,grounded=context.groundedOwn;
      let synergy=0;
      if(def.name==="全体升空！")synergy=grounded>=2?8:-8;
      if(def.name==="紧急着陆指令"||def.name==="精准俯冲")synergy=flying*3;
      if(def.name==="乱序风暴")synergy=flying*4;
      if(def.name==="羽翼泵动站")synergy=context.hasOwn(def.name)?-5:grounded+2;
      if(def.name==="天鹅湖休息区")synergy=flying+(context.phase<.55?2:0);
      if(def.type.includes("资源")&&context.phase<.4)synergy+=3;
      return [tier[def.name]||3,synergy,-def.cost];
    },
    targetScore({def, target, context}) {
      if(def.target!=="summon")return [0];
      const distance=context.distanceToEnemy(target);
      return def.type.includes("资源")?[distance,context.targetFriendly(target)?1:0]:[-distance];
    },
    keepScore({def, context}) {
      return (tier[def.name]||3)+(def.type.includes("资源")&&context.phase<.5?3:0);
    },
    shouldUseSkill({target, context}) {
      return Boolean(target)&&context.enemyTurn%3===1&&context.groundedOwn>=2;
    }
  });
})(window);
