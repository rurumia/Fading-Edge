(function createBattleOpeningResourceSystem(global){
  "use strict";

  function amount(value){return Math.max(0,Number(value)||0);}
  function increaseCap(side,halfUnits){
    if(!side)return false;
    const bonus=amount(halfUnits);
    if(!bonus)return false;
    side.cap=Math.max(0,Number(side.cap)||0,Number(side.ink)||0)+bonus;
    return bonus;
  }
  function grant(side,halfUnits){
    if(!side)return false;
    const bonus=increaseCap(side,halfUnits);
    if(!bonus)return false;
    side.ink=Math.min(side.cap,Math.max(0,Number(side.ink)||0)+bonus);
    side.openingInkCapBonus=(Number(side.openingInkCapBonus)||0)+bonus;
    return {ink:bonus,cap:bonus};
  }
  function grantWhole(side,ink){return grant(side,amount(ink)*2);}

  global.GameBattleOpeningResourceSystem=Object.freeze({increaseCap,grant,grantWhole});
})(typeof window==="undefined"?globalThis:window);
