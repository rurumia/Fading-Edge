(function createObservationChallengeSystem(global){
  "use strict";

  const RULES=Object.freeze([
    {id:"enemy-reserve",depth:1,name:"敌方储备",description:"敌方初始墨水与墨水上限提高 2。",conflicts:[]},
    {id:"enemy-cap",depth:2,name:"扩张额度",description:"敌方初始墨水上限提高 2。",conflicts:[]},
    {id:"opening-guard",depth:3,name:"开场防护",description:"敌方初始书灵各获得 1 层护盾。",conflicts:[]},
    {id:"short-record",depth:4,name:"缩短记录",description:"面积结算提前 6 个行动。",conflicts:["long-record"]},
    {id:"player-cap",depth:5,name:"有限容器",description:"玩家初始墨水上限降低 2。",conflicts:["cold-start-pick"]},
    {id:"scarce-items",depth:6,name:"稀薄投影",description:"临时物品基础上限降低 1，最低为 1。",conflicts:["torn-page-counter"]},
    {id:"enemy-surge",depth:7,name:"敌方增压",description:"敌方额外获得 2 墨水并同步提高 2 墨水上限。",conflicts:[]},
    {id:"dense-rain",depth:8,name:"密集终雨",description:"终雨检验每轮额外公开 1 个落区。",conflicts:["narrative-rain"]},
    {id:"reinforced-spirits",depth:9,name:"强化装订",description:"敌方初始书灵耐久上限与当前耐久提高 1。",conflicts:[]},
    {id:"final-margin",depth:10,name:"最终页边",description:"面积结算再提前 8 个行动。",conflicts:["long-record"]}
  ]);

  const PUZZLES=Object.freeze([
    {id:"puzzle-open-well",name:"一口未归属墨井",role:"sina",turns:3,objective:"在三次玩家行动内启动中部墨井占领。"},
    {id:"puzzle-crystal-gap",name:"结晶缺口",role:"fine",turns:4,objective:"保住两处独立结晶区并留下一个可通行缺口。"},
    {id:"puzzle-archive-order",name:"归档次序",role:"20735",turns:4,objective:"按公开顺序释放两张归档牌，不能浪费目标。"},
    {id:"puzzle-puppet-exit",name:"人偶出口",role:"alisa",turns:3,objective:"完成一次换位救援并保留敌方下一次行动。"},
    {id:"puzzle-two-fronts",name:"互不相邻",role:"common",turns:5,objective:"同时维持两块互不相邻的己方区域。"},
    {id:"puzzle-item-cap",name:"满额刷新",role:"common",turns:4,objective:"触发一件临时物品后等待替补物品按计划刷新。"},
    {id:"puzzle-rain-route",name:"伞域路线",role:"common",turns:5,objective:"沿公开伞域路线保护两名书灵避开蓝雨。"},
    {id:"puzzle-last-anchor",name:"最后的蓝玫瑰",role:"common",turns:6,objective:"稳定最后一处玫瑰锚并完成一轮终雨维护。"}
  ]);

  function clampDepth(value){return Math.max(0,Math.min(10,Math.floor(Number(value)||0)))}
  function unlocked(profile){return (Number(profile?.facilities?.astralObservatory)||0)>=3||Boolean(profile?.selfProof?.towerStable)}
  function normalizeDepth(profile,value){return unlocked(profile)?clampDepth(value):0}
  function rulesForDepth(depth){const value=clampDepth(depth);return RULES.filter(rule=>rule.depth<=value)}
  function conflictMatrix(depth){
    const active=rulesForDepth(depth);
    return active.flatMap(rule=>rule.conflicts.map(target=>({ruleId:rule.id,targetId:target,resolution:"挑战规则优先；所有修正仍在出发前公开。"})));
  }
  function applyBattleStart(battle,{log=()=>{}}={}){
    const depth=clampDepth(battle?.challengeDepth);
    if(!battle||!depth)return false;
    if(depth>=1)global.GameBattleOpeningResourceSystem.grant(battle.enemy,2);
    if(depth>=2)battle.enemy.cap+=2;
    if(depth>=3)battle.units.filter(unit=>!unit.dead&&unit.owner===2).forEach(unit=>unit.shield++);
    if(depth>=4)battle.settlementLimit=Math.max(30,battle.settlementLimit-6);
    if(depth>=5){battle.player.cap=Math.max(2,battle.player.cap-2);battle.player.ink=Math.min(battle.player.ink,battle.player.cap);}
    if(depth>=6)battle.challengeTemporaryItemCap=-1;
    if(depth>=7)global.GameBattleOpeningResourceSystem.grant(battle.enemy,2);
    if(depth>=9)battle.units.filter(unit=>!unit.dead&&unit.owner===2).forEach(unit=>{unit.maxHp++;unit.hp++;});
    if(depth>=10)battle.settlementLimit=Math.max(30,battle.settlementLimit-8);
    battle.enemy.ink=Math.min(battle.enemy.ink,battle.enemy.cap);
    log(`观测深度 ${depth}：已载入 ${rulesForDepth(depth).length} 条公开覆写。`,"b");
    return {depth,rules:rulesForDepth(depth)};
  }
  function weeklySeed(date=new Date()){
    const utc=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()));
    const day=utc.getUTCDay()||7;
    utc.setUTCDate(utc.getUTCDate()+4-day);
    const yearStart=new Date(Date.UTC(utc.getUTCFullYear(),0,1));
    const week=Math.ceil((((utc-yearStart)/86400000)+1)/7);
    return (utc.getUTCFullYear()*100+week)>>>0;
  }

  global.GameObservationChallengeSystem=Object.freeze({RULES,PUZZLES,clampDepth,unlocked,normalizeDepth,rulesForDepth,conflictMatrix,applyBattleStart,weeklySeed});
})(typeof window==="undefined"?globalThis:window);
