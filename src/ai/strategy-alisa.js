(function registerAlisaAIStrategy(global) {
  "use strict";

  const tier = Object.freeze({
    "谢幕断头台": 10, "人偶诅咒": 9, "移花接木": 9,
    "毒牙铁处女": 8, "微缩娃娃屋": 8, "自动售票机": 8,
    "盲眼蛇卫": 7, "蛇吻": 7, "提线双子": 7,
    "禁忌拼图：缝合巨怪“衔尾”": 9, "绿鳞迷宫": 8,
    "提线舞女": 6, "惊吓小丑盒": 6, "贪婪储蓄罐": 6,
    "纺毒灵枢": 5, "蛇蜕魔盒": 5, "替罪木偶戏": 1
  });

  global.GameAIStrategyRegistry.register("alisa", {
    cardScore({def, context}) {
      let synergy=0;
      if(def.name==="谢幕断头台")synergy=context.enemyLowHp*8;
      if(def.name==="人偶诅咒")synergy=context.enemyUnits.length?6:0;
      if(def.tags?.includes("陷阱"))synergy=context.trapOwn<2?7:2;
      if(def.name==="自动售票机")synergy=context.trapOwn*3+context.puppetOwn;
      if(["蛇吻","移花接木"].includes(def.name))synergy=context.enemyUnits.length*2;
      if(def.name==="禁忌拼图：缝合巨怪“衔尾”")synergy=context.phase>.35?8:1;
      if(def.type.includes("资源")&&context.phase<.4)synergy+=3;
      return [tier[def.name]||3,synergy,-def.cost];
    },
    targetScore({def, target, context}) {
      if(def.name==="绿鳞迷宫")return [context.controlNear(target,0,6),-context.distanceToEnemy(target)];
      if(def.name==="移花接木"){
        const construct=context.unitValue(target?.first);
        const enemy=context.unitValue(target?.second);
        const distance=target?.first&&target?.second?hexDistance(target.first.cell,target.second.cell):0;
        return [enemy*2-construct,distance,target?.second?.hp||0];
      }
      if(def.target==="summon"){
        const distance=context.distanceToEnemy(target);
        if(def.tags?.includes("陷阱"))return [-Math.abs(distance-3),context.targetFriendly(target)?1:0];
        return def.type.includes("资源")?[distance]:[-distance];
      }
      if(def.name==="蛇吻")return [target?.attack||0,-(target?.hp||0)];
      if(def.name==="人偶诅咒")return [
        (target?.attack||0)+(target?.move||0)+(target?.paint||0),target?.hp||0
      ];
      if(def.name==="谢幕断头台")return [-(target?.hp||0)];
      if(def.target==="enemy")return [target?.attack||0,-(target?.hp||0)];
      return [0];
    },
    keepScore({def, context}) {
      return (tier[def.name]||3)+(def.name==="自动售票机"&&context.trapOwn?4:0);
    },
    shouldUseSkill({target, context}) {
      return Boolean(target)&&context.enemyTurn%3===1&&context.puppetOwn<3;
    }
  });
})(window);
