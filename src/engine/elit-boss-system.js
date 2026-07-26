(function createElitBossSystem(global){
  "use strict";

  const DEFINITION=Object.freeze({
    id:"elit-final-rain-warden",name:"终雨守望者 · 艾丽特",subtitle:"法师塔内部稳定性终检",
    asset:"images/self-proof/elit-final-rain.png",
    rules:Object.freeze(["蓝雨落区至少提前一轮公开。","伞域位置与下一步移动路线始终公开。","稳定蓝玫瑰锚会留下永久稳定区。","完成四锚后，在终雨中维持两处不相邻稳定区三轮。"])
  });
  const ANCHOR_POINTS=Object.freeze([
    Object.freeze({x:15,y:8}),Object.freeze({x:45,y:8}),Object.freeze({x:15,y:22}),Object.freeze({x:45,y:22})
  ]);
  const UMBRELLA_PATH=Object.freeze([{x:20,y:15},{x:30,y:9},{x:40,y:15},{x:30,y:21}].map(Object.freeze));
  const RAIN_POINTS=Object.freeze([{x:12,y:6},{x:25,y:8},{x:39,y:7},{x:50,y:11},{x:17,y:19},{x:31,y:17},{x:44,y:22},{x:27,y:25}].map(Object.freeze));

  function context(run,boss){return global.GameSelfProofSystem?.isFinalTrial(run,boss)?{active:true,id:DEFINITION.id,name:DEFINITION.name,asset:DEFINITION.asset}:null}
  function createState(battle){
    return {
      phase:1,phaseName:"请入伞下",anchors:ANCHOR_POINTS.map((point,index)=>({id:`rose-${index+1}`,point:{...point},stable:false,progress:0})),
      umbrella:{path:UMBRELLA_PATH.map(point=>({...point})),index:0,radius:7,active:true},
      forecast:[],resolvedRainCount:0,maintenanceRounds:0,completed:false,role:battle?.player?.role||null,
      finalCheckLabel:finalCheckLabel(battle?.player?.role),startedAtGlobal:Number(battle?.global)||0
    };
  }
  function finalCheckLabel(role){
    return ({sina:"连接两处不相邻锚位并保留出口",fine:"让两处独立稳定区共同承雨，再主动开放一处",20735:"按公开顺序响应雨区，并处理计划外落区",alisa:"以换位与控制保护目标，并保留对方行动"})[role]||"维持两处不相邻稳定区";
  }
  function rainCount(battle){
    const depth=Math.max(0,Math.min(10,Number(battle?.challengeDepth)||0));
    const narrative=battle?.outerEffects?.narrativeMode;
    return Math.max(2,Math.min(4,2+(depth>=4?1:0)+(depth>=8?1:0)-(narrative?1:0)));
  }
  function nextForecast(battle){
    const state=battle.elitBoss;
    const count=rainCount(battle),offset=(battle.seed+state.resolvedRainCount*3+state.phase*5)%RAIN_POINTS.length;
    state.forecast=Array.from({length:count},(_,index)=>({id:`rain-${state.resolvedRainCount}-${index}`,center:{...RAIN_POINTS[(offset+index*2)%RAIN_POINTS.length]},radius:3.3,fatal:index===count-1&&state.phase===3}));
    return state.forecast;
  }
  function applyBattleStart(battle,{log=()=>{}}={}){
    if(!battle?.isElitBoss)return false;
    battle.elitBoss=createState(battle);
    battle.settlementLimit=Math.max(battle.settlementLimit,120);
    nextForecast(battle);
    log("终雨检验开始：蓝雨、伞域路线与四处蓝玫瑰锚已经全部公开。","b");
    return battle.elitBoss;
  }
  function protectedByUmbrella(state,point){
    if(!state.umbrella.active)return false;
    const center=state.umbrella.path[state.umbrella.index];
    return Math.hypot(point.x-center.x,point.y-center.y)<=state.umbrella.radius;
  }
  function protectedByStableAnchor(state,point){return state.anchors.some(anchor=>anchor.stable&&Math.hypot(point.x-anchor.point.x,point.y-anchor.point.y)<=4.4)}
  function resolveRain(battle,{damage=()=>{},log=()=>{}}={}){
    const state=battle.elitBoss;
    for(const zone of state.forecast){
      const shape=global.GameContinuousGeometry.circle(zone.center,zone.radius);
      battle.spatial?.paint?.apply({shape,owner:-1,mode:"neutralize",strength:.72,kind:"effect",source:"elit-rain"});
      for(const unit of battle.units||[]){
        if(unit.dead||protectedByUmbrella(state,global.GameBattlefieldAdapter.unitPosition(unit))||protectedByStableAnchor(state,global.GameBattlefieldAdapter.unitPosition(unit)))continue;
        const point=global.GameBattlefieldAdapter.unitPosition(unit);
        if(global.GameContinuousGeometry.containsPoint(shape,point))damage(unit,zone.fatal?2:1,null,{effect:true});
      }
    }
    for(const anchor of state.anchors.filter(item=>item.stable)){
      battle.spatial?.paint?.apply({shape:global.GameContinuousGeometry.circle(anchor.point,4.4),owner:1,strength:1,kind:"effect",source:"rose-anchor",skipRegionChecks:true});
    }
    state.resolvedRainCount++;
    log(`蓝雨结算了 ${state.forecast.length} 处公开落区；永久稳定区不受清除影响。`,"b");
  }
  function evaluateAnchors(battle,{log=()=>{}}={}){
    const state=battle.elitBoss,needed=state.phase===1?.5:.6;
    for(const anchor of state.anchors){
      if(anchor.stable)continue;
      const shape=global.GameContinuousGeometry.circle(anchor.point,3.8);
      const ratio=battle.spatial?.paint?.analyze(shape,1).friendlyStrongRatio||0;
      anchor.progress=ratio>=needed?anchor.progress+1:Math.max(0,anchor.progress-1);
      if(anchor.progress>=2){anchor.stable=true;log(`蓝玫瑰锚「${anchor.id}」已稳定，永久稳定区形成。`,"p");}
    }
  }
  function nonAdjacentPair(anchors){
    const stable=anchors.filter(anchor=>anchor.stable);
    for(let i=0;i<stable.length;i++)for(let j=i+1;j<stable.length;j++){
      const a=Number(stable[i].id.at(-1))-1,b=Number(stable[j].id.at(-1))-1;
      if(a+b===3)return [stable[i],stable[j]];
    }
    return null;
  }
  function updatePhase(battle,{log=()=>{}}={}){
    const state=battle.elitBoss,stable=state.anchors.filter(anchor=>anchor.stable).length;
    if(state.phase===1&&stable>=1){state.phase=2;state.phaseName="伞不可能遮住一切";state.umbrella.radius=5.5;log("终雨检验进入第二阶段：伞域缩小，并沿公开路线移动。","b");}
    else if(state.phase===2&&stable>=3){state.phase=3;state.phaseName="终雨检验";state.umbrella.active=false;log(`终雨检验进入第三阶段：伞已收起。角色终检：${state.finalCheckLabel}。`,"b");}
  }
  function applyTurnEnd(battle,owner,{damage=()=>{},log=()=>{}}={}){
    if(!battle?.isElitBoss||battle.elitBoss?.completed)return false;
    const state=battle.elitBoss;
    evaluateAnchors(battle,{log});
    updatePhase(battle,{log});
    if(owner===2){
      resolveRain(battle,{damage,log});
      if(state.umbrella.active)state.umbrella.index=(state.umbrella.index+1)%state.umbrella.path.length;
      if(state.phase===3){
        state.maintenanceRounds=nonAdjacentPair(state.anchors)?state.maintenanceRounds+1:0;
        if(state.maintenanceRounds>=3){state.completed=true;log("四处锚位与角色终检均已完成。艾丽特提交稳定性检验报告。","p");}
      }
      nextForecast(battle);
    }
    battle.dirty=true;
    return state;
  }
  function checkVictory(battle){return Boolean(battle?.isElitBoss&&battle.elitBoss?.completed)}

  global.GameElitBossSystem=Object.freeze({DEFINITION,ANCHOR_POINTS,UMBRELLA_PATH,RAIN_POINTS,context,createState,applyBattleStart,applyTurnEnd,checkVictory,nextForecast,nonAdjacentPair,finalCheckLabel});
})(typeof window==="undefined"?globalThis:window);
