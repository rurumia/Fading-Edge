(function createRelicV033Runtime(global){
  "use strict";

  function runtime(battle){
    battle.relicV033||={turnKey:"",cardsPlayed:0,frenzyPlays:0,offRolePlays:0,tags:[],discardCharges:0,
      archiveCount:0,archiveCharges:0,needleCharges:0,embers:0,incubatorNames:[],
      triggered:{},wellIds:[],damagedUnitIds:[],temporaryBuffs:0};
    return battle.relicV033;
  }
  function owned(run,id){
    const item=run?.artifacts?.find(candidate=>candidate.id===id);
    return item?{...item,definition:global.GameOuterLoopContent?.artifactFor(id)}:null;
  }
  function routeReveal(run){const compass=owned(run,"thread-compass");return compass?[2,3,3][Math.min(2,compass.level-1)]:0;}
  function freeRouteIntel(run){return Boolean(owned(run,"route-seal"));}
  function afterRouteIntel(run){
    const seal=owned(run,"route-seal");if(!seal)return false;
    if(seal.level>=2)global.GameRunRouteSystem?.revealHiddenEdges(run.route,{floor:global.GameRunRouteSystem.currentFloor(run.route)?.id,count:1});
    if(seal.level>=3)run.relicWaxInk=Math.max(1,Number(run.relicWaxInk)||0);
    return true;
  }
  function afterRest(run,context={}){
    const result={currency:0,revealed:false},knife=owned(run,"brass-card-knife");
    if(knife&&context.removedCard)run.relicSharpen=Math.max(Number(run.relicSharpen)||0,[1,2,4][knife.level-1]);
    const map=owned(run,"folded-star-map");
    if(map&&context.choice==="scout"){
      result.currency=[15,20,20][map.level-1];run.currency+=result.currency;
      result.revealed=Boolean(global.GameRunRouteSystem?.revealHiddenEdges(run.route,{floor:global.GameRunRouteSystem.currentFloor(run.route)?.id,count:1})?.length);
      if(map.level>=2)run.relicSurveyAttack=[0,.1,.2][map.level-1];
    }
    return result;
  }
  function afterRouteNode(run,node){
    const astrolabe=owned(run,"triune-astrolabe");if(!astrolabe||!node)return false;
    const floor=Number(node.floor)||1;run.relicAstrolabe||={floors:{},chosenFloors:[]};
    const types=run.relicAstrolabe.floors[floor]||[];
    if(!types.includes(node.type))types.push(node.type);run.relicAstrolabe.floors[floor]=types;
    if(types.length<3||run.relicAstrolabe.chosenFloors.includes(floor)||run.pendingRelicCalibration)return false;
    run.pendingRelicCalibration={floor,sourceId:"triune-astrolabe",level:astrolabe.level,options:["ink","attack","discount"]};
    return run.pendingRelicCalibration;
  }
  function chooseCalibration(run,choices){
    const offer=run?.pendingRelicCalibration,list=[...new Set(Array.isArray(choices)?choices:[choices])],count=offer?.level>=3?2:1;
    if(!offer||list.length!==count||list.some(id=>!offer.options.includes(id)))return false;
    run.relicCalibrationQueue={choices:list,remainingBattles:offer.level===2?2:1,level:offer.level};
    run.relicAstrolabe.chosenFloors.push(offer.floor);run.pendingRelicCalibration=null;return true;
  }
  function prepareBattle(run,effects={}){
    const prepared={...effects};
    const battleKey=run?`${run.id}:${run.battleIndex}:${run.currentOpponentId||"pending"}`:"preview";
    if(run?.relicPreparedBattle?.key===battleKey)return {...prepared,...run.relicPreparedBattle.baseSnapshot,
      ...run.relicPreparedBattle.adjustments};
    const adjustments={};
    if(run?.relicSharpen){adjustments.relicSharpen=run.relicSharpen;run.relicSharpen=0;}
    if(run?.relicSurveyAttack){adjustments.relicInitialAttack=(adjustments.relicInitialAttack||0)+run.relicSurveyAttack;run.relicSurveyAttack=0;}
    if(run?.relicWaxInk){adjustments.startInk=(prepared.startInk||0)+run.relicWaxInk;run.relicWaxInk=0;}
    const queue=run?.relicCalibrationQueue;
    if(queue?.remainingBattles>0){
      const second=queue.remainingBattles===1&&queue.level===2;
      if(queue.choices.includes("ink"))adjustments.startInk=(adjustments.startInk??prepared.startInk??0)+(second?.5:1);
      if(queue.choices.includes("attack"))adjustments.relicInitialAttack=(adjustments.relicInitialAttack||0)+.1;
      if(queue.choices.includes("discount"))adjustments.relicFirstCardDiscount=.5;
      queue.remainingBattles--;if(queue.remainingBattles<=0)run.relicCalibrationQueue=null;
    }
    if(run)run.relicPreparedBattle={key:battleKey,baseSnapshot:{
      primedInk:Number(prepared.primedInk)||0,deckUnchanged:Boolean(prepared.deckUnchanged)
    },adjustments};
    return {...prepared,...adjustments};
  }
  function entries(battle,hookId,context={}){
    return global.GameRelicMechanismSystem?.entries(battle?.outerEffects?.relicHooks,hookId,context)||[];
  }
  function entry(battle,hookId,sourceId,context={}){
    return entries(battle,hookId,context).find(item=>item.sourceId===sourceId)||null;
  }
  function levelValue(item,key){return global.GameRelicMechanismSystem?.levelValue(item,key)||0;}
  function unitFor(battle,id){return battle?.units?.find(unit=>unit.id===id)||null;}
  function living(battle,owner=1){return (battle?.units||[]).filter(unit=>!unit.dead&&unit.owner===owner);}
  function addAttack(unit,sourceId,value,expiresAtRound=null){
    if(!unit||!value)return false;
    unit.relicAttackModifiers||={};
    const current=unit.relicAttackModifiers[sourceId]||{value:0,expiresAtRound:null};
    current.value=Math.round((current.value+value)*10)/10;
    current.expiresAtRound=expiresAtRound;
    unit.relicAttackModifiers[sourceId]=current;
    return true;
  }
  function setAttack(unit,sourceId,value,expiresAtRound=null){
    if(!unit)return false;
    unit.relicAttackModifiers||={};
    unit.relicAttackModifiers[sourceId]={value:Math.round(value*10)/10,expiresAtRound};
    return true;
  }
  function clearExpired(battle){
    living(battle,1).forEach(unit=>Object.entries(unit.relicAttackModifiers||{}).forEach(([id,modifier])=>{
      if(modifier.expiresAtRound!=null&&modifier.expiresAtRound<battle.round)delete unit.relicAttackModifiers[id];
    }));
  }
  function gainInk(battle,amount,label){
    const half=Math.max(0,Number(amount)||0)*2;
    if(!half)return;
    if(typeof global.gainInk==="function")global.gainInk(1,half,label);
    else battle.player.ink=Math.min(battle.player.cap,battle.player.ink+half);
  }
  function nearest(units,cell,count){
    return [...units].sort((a,b)=>global.hexDistance(a.cell,cell)-global.hexDistance(b.cell,cell)||a.id-b.id).slice(0,count);
  }
  function modifierTotal(battle,unit){
    clearExpired(battle);
    let total=Object.values(unit?.relicAttackModifiers||{}).reduce((sum,item)=>sum+(Number(item.value)||0),0);
    const crystal=entry(battle,"unitStatsResolved","crystal-ruler",{owner:unit?.owner,stat:"attack"});
    if(crystal&&unit?.owner===1&&global.continuousRegionTouchesUnit?.("crystal",unit,1))total+=levelValue(crystal,"attack");
    const baton=entry(battle,"unitStatsResolved","broken-string-baton",{owner:unit?.owner,stat:"attack"});
    if(baton&&unit?.owner===1){
      const groups=new Map();
      living(battle,1).filter(candidate=>!candidate.bossLocked).forEach(candidate=>{
        const key=candidate.actionLogic||candidate.ai||"avoid";groups.set(key,(groups.get(key)||0)+1);
      });
      const count=groups.size,ownCount=groups.get(unit.actionLogic||unit.ai||"avoid")||0;
      if(baton.sourceLevel===1&&count>=3)total+=.1;
      if(baton.sourceLevel===2)total+=count>=4?.2:count>=2?.1:0;
      if(baton.sourceLevel>=3)total+=ownCount===1?.3:.1;
    }
    return Math.round(total*10)/10;
  }
  function cardRole(definition){
    return (global.GameContentModules?.characters||[]).find(module=>module.cards?.some(card=>card.name===definition?.name))?.role?.id||null;
  }
  function cardCost(battle,side,instance,definition,cost){
    if(!battle||side?.owner!==1)return cost;
    const state=runtime(battle);
    let discount=0;
    const frenzy=Boolean(battle.global>=battle.frenzyStart);
    const silent=entry(battle,"cardCostResolved","silent-calibration-ring",{owner:1,frenzy});
    if(silent&&frenzy){
      if(state.frenzyPlays===0)discount+=silent.sourceLevel>=3?1:.5;
      else if(state.frenzyPlays===1&&silent.sourceLevel>=2)discount+=.5;
    }
    const invitation=entry(battle,"cardCostResolved","blank-invitation",{owner:1});
    if(invitation&&cardRole(definition)&&cardRole(definition)!==battle.player.role&&
      state.offRolePlays<(Number(levelValue(invitation,"uses"))||1))discount+=.5;
    if(state.balanceDiscount){discount+=.5;state.balanceDiscountPreview=true;}
    if(battle.outerEffects?.relicFirstCardDiscount&&state.cardsPlayed===0)discount+=battle.outerEffects.relicFirstCardDiscount;
    return Math.max(0,Math.round((cost-discount)*2)/2);
  }
  function summonHatchling(battle,near,sourceLevel){
    if(typeof global.summonUnit!=="function")return null;
    const cells=global.cellsRadius(near,3).filter(cell=>!cell.ground&&!cell.well&&!cell.mapItem);
    const target=cells.sort((a,b)=>global.hexDistance(a,near)-global.hexDistance(b,near)||a.r-b.r||a.c-b.c)[0];
    if(!target)return null;
    const stats={attack:[.4,.6,.8][sourceLevel-1]||.4,hp:sourceLevel>=2?2:1,move:2,paint:2,ai:"expand"};
    const unit=global.summonUnit(1,"空页幼体",target,stats,{tags:["造物","扩张"],
      sourceInstance:{name:"空页孵化匣",actionLogic:"expand"}});
    if(unit&&sourceLevel>=3)unit.shield++;
    return unit;
  }
  function onBattleStart(battle){
    runtime(battle);
    const initial=living(battle,1).filter(unit=>unit.initial);
    const defense=entry(battle,"battleStart","small-defense-core",{owner:1});
    if(defense)initial.forEach(unit=>unit.shield=Math.min(2,(unit.shield||0)+1));
    const embers=entry(battle,"battleStart","final-page-embers",{owner:1});
    if(embers)initial.forEach(unit=>setAttack(unit,"final-page-embers-cost",-.2));
    const sharpen=Number(battle.outerEffects?.relicSharpen)||0;
    if(sharpen)runtime(battle).sharpenCharges=sharpen;
    const initialAttack=Number(battle.outerEffects?.relicInitialAttack)||0;
    if(initialAttack)initial.forEach(unit=>addAttack(unit,"triune-survey-calibration",initialAttack));
  }
  function onTurnStart(battle,context){
    if(context.owner!==1)return;
    const state=runtime(battle);state.turnKey=`${battle.round}:${context.ownerTurn}`;
    state.cardsPlayed=0;state.frenzyPlays=0;state.tags=[];state.offRolePlays=0;state.balanceDiscountPreview=false;
    state.frenzySummonedThisTurn=false;state.frenzySummonPending=false;
    clearExpired(battle);
    const nail=entry(battle,"turnStart","anchor-nail",context);
    if(nail)living(battle,1).forEach(unit=>{
      if(unit.relicAnchorEligible&&unit.relicMovedRound!==battle.round-1){
        const cap=nail.sourceLevel===2?5:3;unit.relicAnchor=Math.min(cap,(unit.relicAnchor||0)+1);
        const amount=nail.sourceLevel>=3?.2:.1;setAttack(unit,"anchor-nail",unit.relicAnchor*amount);
        if(nail.sourceLevel>=3&&unit.relicAnchor===cap&&!unit.relicAnchorShielded){unit.shield++;unit.relicAnchorShielded=true;}
      }
      unit.relicAnchorEligible=true;
    });
  }
  function onCardPlayed(battle,context){
    if(context.owner!==1)return;
    const state=runtime(battle);state.cardsPlayed++;
    if(context.frenzy||battle.frenzy)state.frenzyPlays++;
    if(state.balanceDiscountPreview){state.balanceDiscount=false;state.balanceDiscountPreview=false;}
    const invitation=entry(battle,"cardCostResolved","blank-invitation",{owner:1});
    const definition=global.CARD_MAP?.get?.(context.cardName)||null;
    if(invitation&&cardRole(definition)&&cardRole(definition)!==battle.player.role)state.offRolePlays++;
    const silent=entry(battle,"cardPlayed","silent-calibration-ring",context);
    if(silent&&(context.frenzy||battle.global>=battle.frenzyStart)&&state.frenzyPlays===1&&!state.frenzySummonedThisTurn){
      const summonEntry=entry(battle,"unitSummoned","silent-calibration-ring",context);
      state.frenzySummonPending=true;state.frenzySummonAttack=levelValue(summonEntry||silent,"attack")||.2;
    }
    const tongue=entry(battle,"cardPlayed","echoing-pen-tongue",context);
    if(!tongue||state.tagSequenceTriggered)return;
    const tag=(context.cardTags||[]).find(value=>!["效果卡","书灵","协议"].includes(value));
    if(tag&&!state.tags.includes(tag))state.tags.push(tag);
    if(state.tags.length<3)return;
    state.tagSequenceTriggered=true;
    const amount=levelValue(tongue,"attack")||.1;
    const targets=tongue.sourceLevel>=2?living(battle,1):living(battle,1).sort((a,b)=>global.attackFor(a)-global.attackFor(b)||a.id-b.id).slice(0,2);
    targets.forEach(unit=>addAttack(unit,"echoing-pen-tongue",amount,battle.round+1));
  }
  function onUnitSummoned(battle,context){
    if(context.owner!==1)return;
    const unit=unitFor(battle,context.unitId);if(!unit)return;
    const state=runtime(battle),cardSummon=!context.initial&&!context.copy&&!context.temporary;
    const vial=entry(battle,"unitSummoned","sealed-ink-vial",context);
    if(vial&&cardSummon&&!state.vialUsed&&vial.sourceLevel>=3){state.vialUsed=true;addAttack(unit,"sealed-ink-vial",.1);}
    const ticket=entry(battle,"unitSummoned","puppet-ticket",context);
    if(ticket&&(context.copy||context.temporary)&&state.temporaryBuffs<(levelValue(ticket,"uses")||1)){
      state.temporaryBuffs++;unit.shield++;addAttack(unit,"puppet-ticket",levelValue(ticket,"attack")||.3);
    }
    const defense=entry(battle,"unitSummoned","small-defense-core",context);
    if(defense&&cardSummon&&(state.defenseSummons||0)<(levelValue(defense,"uses")||0)){
      state.defenseSummons=(state.defenseSummons||0)+1;unit.shield++;addAttack(unit,"small-defense-core",levelValue(defense,"attack"));
    }
    if(state.sharpenCharges>0&&cardSummon){state.sharpenCharges--;addAttack(unit,"brass-card-knife",.2);}
    if(state.archiveCharges>0&&cardSummon){state.archiveCharges--;addAttack(unit,"archive-key",state.archiveAttack||.2);}
    if(state.discardCharges>0&&cardSummon){state.discardCharges--;addAttack(unit,"aether-filter",state.discardAttack||.2);}
    if(state.needleCharges>0&&cardSummon){state.needleCharges--;unit.shield++;addAttack(unit,"glass-binding-needle",state.needleAttack||.3);}
    if(state.frenzySummonPending&&cardSummon){state.frenzySummonPending=false;state.frenzySummonedThisTurn=true;addAttack(unit,"silent-calibration-ring",state.frenzySummonAttack||.2);}
    const ember=entry(battle,"unitSummoned","final-page-embers",context);
    if(ember&&cardSummon&&state.embers) addAttack(unit,"final-page-embers",Math.min(1,state.embers*.2));
    const incubator=entry(battle,"unitSummoned","blank-page-incubator",context);
    if(incubator&&cardSummon&&unit.name!=="空页幼体"&&!state.incubated){
      if(!state.incubatorNames.includes(unit.name))state.incubatorNames.push(unit.name);
      if(state.incubatorNames.length>=(levelValue(incubator,"threshold")||3)){
        state.incubated=true;summonHatchling(battle,unit.cell,incubator.sourceLevel);
      }
    }
  }
  function onUnitRemoved(battle,context){
    if(context.owner!==1)return;
    const state=runtime(battle),reason=context.reason||"";
    const needle=entry(battle,"unitRemoved","glass-binding-needle",context);
    if(needle&&reason==="sacrificed"){
      state.needleCharges=Math.min(levelValue(needle,"capacity")||1,state.needleCharges+1);
      state.needleAttack=levelValue(needle,"attack")||.3;
    }
    const ember=entry(battle,"unitRemoved","final-page-embers",context);
    if(ember&&["destroyed","sacrificed"].includes(reason))state.embers=Math.min(5,state.embers+1);
  }
  function onDiscard(battle,context){
    if(context.owner!==1||!context.voluntary)return;
    const filter=entry(battle,"cardDiscarded","aether-filter",context);if(!filter)return;
    const state=runtime(battle),limit=levelValue(filter,"uses")||1;
    if(state.discardsThisTurn>=limit)return;
    state.discardsThisTurn=(state.discardsThisTurn||0)+1;state.discardCharges++;
    state.discardAttack=filter.sourceLevel>=3?.4:.2;
  }
  function onArchived(battle,context){
    if(context.owner!==1)return;const key=entry(battle,"cardArchived","archive-key",context);if(!key)return;
    const state=runtime(battle),threshold=levelValue(key,"threshold")||3;
    state.archiveCount++;if(state.archiveCount>=threshold){state.archiveCount=0;state.archiveCharges=Math.min(2,state.archiveCharges+1);state.archiveAttack=levelValue(key,"attack")||.2;}
  }
  function onMoved(battle,context){
    const unit=unitFor(battle,context.unitId);if(unit){unit.relicMovedRound=battle.round;unit.relicAnchor=0;delete unit.relicAttackModifiers?.["anchor-nail"];}
    if(context.owner!==2||context.reason!=="action"||context.from?.c<=30||context.to?.c>30)return;
    const bell=entry(battle,"unitMoved","boundary-bell",context);if(!bell)return;
    const state=runtime(battle),scope=bell.sourceLevel>=3?`round:${battle.round}`:"battle";
    if(state.triggered[`bell:${scope}`])return;state.triggered[`bell:${scope}`]=true;
    nearest(living(battle,1),context.to,2).forEach(target=>{addAttack(target,"boundary-bell",.3,battle.round+1);if(bell.sourceLevel>=2)target.shield++;});
  }
  function onWell(battle,context){
    if(context.owner!==1)return;const pump=entry(battle,"wellControlChanged","countercurrent-ink-pump",context);if(!pump)return;
    const state=runtime(battle),limit=levelValue(pump,"uses")||1;if(state.wellIds.includes(context.wellId)||state.wellIds.length>=limit)return;
    state.wellIds.push(context.wellId);gainInk(battle,1,"逆流墨泵");
    const well=battle.wells.find(item=>item.id===context.wellId),amount=levelValue(pump,"attack")||.2;
    nearest(living(battle,1),well?.cell||{r:15,c:30},2).forEach(unit=>addAttack(unit,"countercurrent-ink-pump",amount));
  }
  function onDamage(battle,context){
    if(context.owner!==1||!(context.amount>0)||context.lethal)return;const spool=entry(battle,"unitDamaged","repair-spool",context);if(!spool)return;
    const state=runtime(battle),limit=levelValue(spool,"uses")||1;if(state.damagedUnitIds.includes(context.unitId)||state.damagedUnitIds.length>=limit)return;
    state.damagedUnitIds.push(context.unitId);addAttack(unitFor(battle,context.unitId),"repair-spool",levelValue(spool,"attack")||.1);
  }
  function onArea(battle,context){
    if(context.owner!==1)return;const dial=entry(battle,"continuousAreaResolved","rain-eroded-dial",context);if(!dial)return;
    const state=runtime(battle),threshold=levelValue(dial,"threshold")||80,scope=`dial:${battle.round}`;
    if(context.area<threshold||state.triggered[scope])return;state.triggered[scope]=true;
    const targets=context.shape?living(battle,1).filter(unit=>{
      const body=global.unitWorldCircle(unit);return global.GameContinuousGeometry.intersectsCircle(context.shape,body.center,body.radius);
    }):living(battle,1);
    targets.forEach(unit=>addAttack(unit,"rain-eroded-dial",levelValue(dial,"attack")||.2,battle.round+1));
    if(dial.sourceLevel>=3&&!state.dialShielded&&targets.length){targets[0].shield++;state.dialShielded=true;}
  }
  function onTurnEnd(battle,context){
    if(context.owner!==1)return;const state=runtime(battle);state.discardsThisTurn=0;state.tagSequenceTriggered=false;
    const scale=entry(battle,"turnEnd","ink-scale",context);
    if(scale){
      const half=battle.player.cap/2,trigger=battle.player.ink===0||(scale.sourceLevel>=2&&battle.player.ink===half);
      if(trigger){living(battle,1).forEach(unit=>setAttack(unit,"ink-scale",levelValue(scale,"attack")||.1,battle.round+1));if(scale.sourceLevel>=3)state.balanceDiscount=true;}
    }
    if(entry(battle,"turnEnd","aether-filter",context)?.sourceLevel<2)state.discardCharges=0;
    if(entry(battle,"turnEnd","glass-binding-needle",context)?.sourceLevel<2)state.needleCharges=0;
  }
  function handle(battle,hookId,context={}){
    if(!battle)return false;
    const handlers={battleStart:onBattleStart,turnStart:onTurnStart,cardPlayed:onCardPlayed,
      unitSummoned:onUnitSummoned,unitRemoved:onUnitRemoved,cardDiscarded:onDiscard,cardArchived:onArchived,
      unitMoved:onMoved,wellControlChanged:onWell,unitDamaged:onDamage,continuousAreaResolved:onArea,turnEnd:onTurnEnd};
    handlers[hookId]?.(battle,context);return true;
  }
  global.GameRelicV033Runtime=Object.freeze({runtime,handle,cardCost,modifierTotal,addAttack,setAttack,
    owned,routeReveal,freeRouteIntel,afterRouteIntel,afterRest,afterRouteNode,chooseCalibration,prepareBattle});
})(typeof window==="undefined"?globalThis:window);
