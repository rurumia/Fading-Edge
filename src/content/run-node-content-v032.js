(function registerRunNodeContentV032(global){
  "use strict";

  const EMERGENCY_PROTOCOLS=Object.freeze([
    Object.freeze({id:"unstable-rain",name:"不稳定投影",description:"临时物品刷新间隔缩短 1 回合，敌方开局获得 2 墨水并同步提高 2 墨水上限。"}),
    Object.freeze({id:"compressed-margin",name:"压缩页边",description:"敌方初始书灵各获得 1 层护盾，面积结算提前 4 个行动。"}),
    Object.freeze({id:"counterflow-wells",name:"逆流墨井",description:"敌方开局获得 3 墨水并同步提高 3 墨水上限，首次占领墨井时再获得 1 墨水。"})
  ]);

  const COMMISSIONS=Object.freeze([
    Object.freeze({id:"claim-well",title:"固定一口墨井",description:"下一场战斗占领至少 1 口墨井。",metric:"wellsClaimed",target:1,reward:{currency:28}}),
    Object.freeze({id:"consume-item",title:"验证临时投影",description:"下一场战斗由玩家触发至少 1 件临时物品。",metric:"temporaryItemsTriggered",target:1,reward:{currency:25}}),
    Object.freeze({id:"hold-deck",title:"保持卡组页码",description:"接下来 2 个节点不向永久卡组加入新牌。",metric:"cardsAdded",target:0,nodeLimit:2,reward:{upgrade:true}}),
    Object.freeze({id:"calibrate-relic",title:"完成一次校准",description:"抵达本层出口前升级 1 件锚印遗珍。",metric:"artifactsUpgraded",target:1,untilFloorExit:true,reward:{currency:30}})
  ]);

  const CACHE_CHOICES=Object.freeze([
    Object.freeze({id:"artifact",title:"提取普通遗珍",description:"从当前合法池取得一件普通锚印遗珍。",kind:"artifact"}),
    Object.freeze({id:"upgrade",title:"校准已有遗珍",description:"免费将一件可校准遗珍提升一级。",kind:"upgrade"}),
    Object.freeze({id:"currency",title:"回收塔币",description:"回收 32 塔币，用于后续构筑。",kind:"currency",currency:32})
  ]);

  global.GameRunNodeContentV032=Object.freeze({EMERGENCY_PROTOCOLS,COMMISSIONS,CACHE_CHOICES});
})(typeof window==="undefined"?globalThis:window);
