(function createShopInventorySystem(global){
  "use strict";

  function keyFor(run){
    const node=global.GameOuterLoopSystem?.currentRouteNode(run);
    const floor=global.GameRunRouteSystem?.currentFloor(run?.route)?.id||node?.floor||1;
    return node?.id||`floor-${floor}-shop-${run?.route?.currentColumnIndex||0}`;
  }
  function ensure(run){
    run.shopStocks||={};
    run.shopServiceState||={usedShopIds:[],totalUses:0};
    if(run.shopStock?.cards&&!Object.keys(run.shopStocks).length)run.shopStocks.legacy=run.shopStock;
    return run.shopStocks;
  }
  function get(run,shopId=keyFor(run)){return ensure(run)[shopId]||null;}
  function set(run,stock,shopId=keyFor(run)){
    ensure(run)[shopId]=stock;
    run.shopStock=stock;
    run.activeShopId=shopId;
    return stock;
  }
  function activate(run,shopId=keyFor(run)){
    const stock=get(run,shopId);
    if(stock){run.shopStock=stock;run.activeShopId=shopId;}
    return stock;
  }
  function serviceCost(run){return (Number(run?.shopServiceState?.totalUses)||0)>0?55:35;}
  function serviceUsed(run,shopId=keyFor(run)){return ensure(run)&&run.shopServiceState.usedShopIds.includes(shopId);}
  function markServiceUsed(run,shopId=keyFor(run)){
    ensure(run);
    if(serviceUsed(run,shopId))return false;
    run.shopServiceState.usedShopIds.push(shopId);
    run.shopServiceState.totalUses++;
    run.shopServiceUsed=true;
    return true;
  }

  global.GameShopInventorySystem=Object.freeze({keyFor,ensure,get,set,activate,serviceCost,serviceUsed,markServiceUsed});
})(typeof window==="undefined"?globalThis:window);
