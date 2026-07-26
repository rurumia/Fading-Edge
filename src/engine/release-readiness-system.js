(function createReleaseReadinessSystem(global){
  "use strict";

  const TARGETS=Object.freeze({normalMinutes:[8,12],settlementRateMax:.15,roleWinSpreadMax:.12,shopPurchases:[1,2]});

  function ensure(profile){
    if(!profile.releaseMetrics||typeof profile.releaseMetrics!=="object")profile.releaseMetrics={battles:[],shops:[]};
    if(!Array.isArray(profile.releaseMetrics.battles))profile.releaseMetrics.battles=[];
    if(!Array.isArray(profile.releaseMetrics.shops))profile.releaseMetrics.shops=[];
    return profile.releaseMetrics;
  }

  function recordBattle(profile,record){
    const metrics=ensure(profile);
    metrics.battles.push({
      role:String(record?.role||"unknown"),opponentRole:String(record?.opponentRole||"unknown"),
      won:Boolean(record?.won),actions:Math.max(0,Number(record?.actions)||0),
      durationMs:Math.max(0,Number(record?.durationMs)||0),boss:Boolean(record?.boss),elite:Boolean(record?.elite),
      temporaryItemsTriggered:Math.max(0,Number(record?.temporaryItemsTriggered)||0)
    });
    metrics.battles=metrics.battles.slice(-120);
    return metrics.battles.at(-1);
  }

  function recordShop(profile,purchases){
    const metrics=ensure(profile),count=Math.max(0,Number(purchases)||0);
    metrics.shops.push({purchases:count});metrics.shops=metrics.shops.slice(-60);
    return count;
  }

  function average(values){return values.length?values.reduce((sum,value)=>sum+value,0)/values.length:0}
  function between(value,[min,max]){return value>=min&&value<=max}

  function report(profile){
    const metrics=ensure(profile),normal=metrics.battles.filter(item=>!item.boss&&!item.elite);
    const averageMinutes=average(normal.map(item=>item.durationMs/60000));
    const settlementRate=normal.length?normal.filter(item=>item.actions>=90).length/normal.length:0;
    const roles={};
    for(const item of normal){
      const row=roles[item.role]||(roles[item.role]={wins:0,battles:0,rate:0});
      row.battles++;if(item.won)row.wins++;
    }
    for(const row of Object.values(roles))row.rate=row.battles?row.wins/row.battles:0;
    const qualified=Object.values(roles).filter(row=>row.battles>=5).map(row=>row.rate);
    const roleWinSpread=qualified.length>=2?Math.max(...qualified)-Math.min(...qualified):0;
    const averageShopPurchases=average(metrics.shops.map(item=>item.purchases));
    return Object.freeze({
      samples:{normalBattles:normal.length,shops:metrics.shops.length,qualifiedRoles:qualified.length},
      averageMinutes,settlementRate,roleWinSpread,averageShopPurchases,roles,
      gates:{
        duration:normal.length>=8&&between(averageMinutes,TARGETS.normalMinutes),
        settlement:normal.length>=8&&settlementRate<TARGETS.settlementRateMax,
        roleSpread:qualified.length===4&&roleWinSpread<=TARGETS.roleWinSpreadMax,
        shop:metrics.shops.length>=5&&between(averageShopPurchases,TARGETS.shopPurchases)
      }
    });
  }

  global.GameReleaseReadinessSystem=Object.freeze({TARGETS,ensure,recordBattle,recordShop,report});
})(typeof window==="undefined"?globalThis:window);
