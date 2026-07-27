(function createMapItemRuntime(global){
  "use strict";

  const BEAST_EFFECT_ID="map.wandering-beast";

  if(!GameEffectRegistry.has(BEAST_EFFECT_ID))GameEffectRegistry.register(BEAST_EFFECT_ID,{
    planScore({unit,plan,api}){
      const enemy=api.enemyOwner(unit.owner);
      return [plan.cell.owner===enemy?3:plan.cell.owner===0?2:1,
        unit.owner===1?plan.cell.c:-plan.cell.c];
    },
    afterUnitAct({unit,api}){
      const enemy=api.enemyOwner(unit.owner);
      const cleared=api.cellsInRadius(unit,1).filter(cell=>cell.owner===enemy);
      cleared.forEach(cell=>api.neutralize(cell,{source:"map-item",unit}));
      if(unit.relicClearThreshold&&!unit.relicClearRewarded){
        unit.relicCleared=(unit.relicCleared||0)+cleared.length;
        if(unit.relicCleared>=unit.relicClearThreshold){
          unit.relicClearRewarded=true;
          if(unit.relicClearInk)api.gainInk(unit.owner,unit.relicClearInk,"褪笼铜钥");
        }
      }
    }
  });

  function initialize(battle){
    const state=GameMapItemSystem.initialize(battle,battle.rng,{distance:hexDistance});
    for(const entry of GameRelicMechanismSystem.entries(battle.outerEffects?.relicHooks,"battleStart",{
      boss:Boolean(battle.isBoss),elite:Boolean(battle.isElite)
    })){
      if(entry.action==="spawnNeutralBeast")releaseBeast(entry.owner==="enemy"?2:1,{
        minEnemyDistance:battle.isBoss?Math.max(0,Number(entry.bossEnemyDistance)||0):0,relicEntry:entry
      });
    }
    return state;
  }

  function addChoice(owner,choice){
    const s=side(owner);
    s.mapItemChoices??=[];
    s.mapItemChoices.push(choice);
  }

  function bombTarget(){
    const neutral=B.cells.filter(cell=>cell.owner===0&&!cell.crystal);
    return neutral.map(cell=>({cell,coverage:cellsRadius(cell,3).filter(candidate=>candidate.owner===0).length,
      roll:B.rng()})).sort((left,right)=>right.coverage-left.coverage||left.roll-right.roll)[0]?.cell||null;
  }

  function releaseBeast(owner,{minEnemyDistance=0,relicEntry=null}={}){
    const enemy=enemyOf(owner);
    const enemyUnits=B.units.filter(unit=>!unit.dead&&unit.owner===enemy);
    const candidates=B.cells.filter(cell=>(enemy===1?cell.c<30:cell.c>=30)&&
      !cell.ground&&!cell.well&&!cell.mapItem&&!continuousRegionAt("spellBlock",cell)&&
      enemyUnits.every(unit=>hexDistance(cell,unit.cell)>=minEnemyDistance));
    const target=shuffle(candidates,B.rng).sort((left,right)=>{
      const leftEnemy=left.owner===enemy?0:1,rightEnemy=right.owner===enemy?0:1;
      return leftEnemy-rightEnemy||Math.abs(left.c-30)-Math.abs(right.c-30);
    })[0];
    if(!target)return null;
    const beast=summonUnit(owner,"游荡墨兽",target,{attack:0,hp:15,move:2,paint:1,ai:"expand"},{
      allowAnyHalf:true,resource:false,tags:["中立","猛兽"],effectId:BEAST_EFFECT_ID
    });
    if(beast){
      beast.neutralBeast=true;beast.mapSpriteFrame=GameMapItemSystem.beastFrame;
      if(relicEntry){
        beast.relicSourceId=relicEntry.sourceId;
        beast.shield+=Math.max(0,Number(GameRelicMechanismSystem.levelValue(relicEntry,"shield"))||0);
        beast.relicClearThreshold=Math.max(0,Number(GameRelicMechanismSystem.levelValue(relicEntry,"clearThreshold"))||0);
        beast.relicClearInk=Math.max(0,Number(GameRelicMechanismSystem.levelValue(relicEntry,"ink"))||0);
      }
    }
    return beast;
  }

  function activate(item,unit){
    const definition=GameMapItemSystem.get(item.typeId),s=side(unit.owner);
    switch(item.typeId){
      case "ink-bottle":{
        const amount=3+Math.floor(B.rng()*5);
        GAME_API.gainInk(unit.owner,amount,definition.name);
        break;
      }
      case "ink-bomb":{
        const target=bombTarget();
        if(target){
          paintContinuousArea(target,unit.owner,28,{radiusU:3,style:"burst",source:"map-item",seed:B.global+unit.id});
          B.units.filter(other=>!other.dead&&other.owner!==unit.owner&&
            GAME_API.distance(other,target)<=3).forEach(other=>GAME_API.damage(other,2,unit));
        }
        break;
      }
      case "recycler":s.pendingRecyclerSacrifices=(s.pendingRecyclerSacrifices||0)+2;break;
      case "fine-circle":crystallizeInkInCircle(item.cell,2,{owner:unit.owner,source:"map-item"});break;
      case "weapon-module":unit.attack+=2;unit.maxHp+=3;unit.hp+=3;break;
      case "shelter-umbrella":unit.shield+=3;break;
      case "warp-beacon":addChoice(unit.owner,{kind:"warp",unitId:unit.id,itemName:definition.name});break;
      case "copier":addChoice(unit.owner,{kind:"copy",itemName:definition.name,sourceMark:item.mark});break;
      case "release-beast":releaseBeast(unit.owner);break;
    }
    addLog(`${ownerName(unit.owner)}的「${unit.name}」激活了临时物品「${definition.name}」。`,unit.owner===1?"p":"e");
    resolveConsumedRelics(item,unit);
    B.mapItemState.consumedCount=(B.mapItemState.consumedCount||0)+1;
    B.dirty=true;
  }

  function resolveConsumedRelics(item,unit){
    const context={typeId:item.typeId,owner:unit.owner,mark:item.mark,round:B.round,battleKey:String(B.seed)};
    const hooks=GameRelicMechanismSystem.entries(B.outerEffects?.relicHooks,"temporaryItemConsumed",context);
    for(const entry of hooks){
      const used=B.mapItemState.consumedUses[entry.sourceId]||0;
      const limit=Math.max(0,Math.round(GameRelicMechanismSystem.levelValue(entry,"uses")||1));
      if(used>=limit)continue;
      if(entry.action==="gainInk"){
        const recipient=entry.owner===1?1:entry.owner===2?2:unit.owner===2&&entry.sourceId==="double-sided-rain-tag"?1:unit.owner;
        const ink=Math.max(0,Number(GameRelicMechanismSystem.levelValue(entry,"ink"))||0);
        if(ink)GAME_API.gainInk(recipient,ink,GameOuterLoopContent?.artifactFor(entry.sourceId)?.name||"锚印遗珍");
      }
      if(entry.action==="setNextInterval")B.mapItemState.nextSpawnRound=B.round+Math.max(1,Number(entry.interval)||1);
      const delta=Number(GameRelicMechanismSystem.levelValue(entry,"nextIntervalDelta"))||0;
      if(delta&&Number.isFinite(B.mapItemState.nextSpawnRound))B.mapItemState.nextSpawnRound=Math.max(B.round+1,B.mapItemState.nextSpawnRound+delta);
      B.mapItemState.consumedUses[entry.sourceId]=used+1;
    }
    GameRelicMechanismSystem.commitHook(B,B.outerEffects?.relicHooks,"temporaryItemConsumed",{
      transactionId:`battle:${B.seed}:item:${item.id}:consumed`,context
    });
  }

  function endRound(){
    if(!B?.mapItemState)return;
    const activated=GameMapItemSystem.advanceClaims(B,{distance:hexDistance,hasTag});
    activated.forEach(entry=>{
      activate(entry.item,entry.unit);
      GameRelicMechanismSystem.entries(B.outerEffects?.relicHooks,"temporaryItemClaim",{
        phase:"complete",typeId:entry.item.typeId,owner:entry.unit.owner
      });
    });
    if(GameMapItemSystem.due(B)){
      const territory=counts();
      const created=GameMapItemSystem.spawn(B,{
        playerArea:territory.p,enemyArea:territory.e,total:territory.p+territory.e+territory.n,distance:hexDistance
      },B.rng);
      if(created.length)addLog(`战场刷新了 ${created.length} 个临时物品：${created.map(item=>GameMapItemSystem.get(item.typeId).name).join("、")}。`,"s");
    }
    B.dirty=true;
  }

  function constructedCards(s){
    const deck=run.decks[s.role]||[];
    if(deck.length)return deck.map((instance,index)=>({instance,index,def:getDef(instance)})).filter(entry=>entry.def);
    return (CARDS[s.role]||[]).map((def,index)=>({instance:null,index,def}));
  }

  function copyCard(s,name){
    const entry=constructedCards(s).find(candidate=>candidate.def.name===name);
    if(!entry)return false;
    const copy=makeInstance(entry.def,entry.instance?.order??entry.index);
    copy.priority=entry.instance?.priority??entry.index%10;
    copy.temporary=true;
    copy.copySource=s.mapItemChoices?.[0]?.sourceMark||null;
    s.draw.push(copy);
    addLog(`${ownerName(s.owner)}的复印机将「${entry.def.name}」复制到牌堆顶。`,s.owner===1?"p":"e");
    return true;
  }

  function legalWarpCell(unit,cell){
    if(!unit||unit.dead||!cell||cell.well||cell.mapItem||continuousRegionAt("spellBlock",cell))return false;
    if(unit.height===2)return !cell.air;
    return canEnterCell(unit,cell);
  }

  function autoWarpCell(unit){
    const enemy=enemyOf(unit.owner);
    return B.cells.filter(cell=>legalWarpCell(unit,cell)).map(cell=>({
      cell,score:(cell.owner===enemy?20:cell.owner===0?10:0)-nearestDistance(cell,
        B.units.filter(other=>!other.dead&&other.owner===enemy))
    })).sort((left,right)=>right.score-left.score||left.cell.r-right.cell.r||left.cell.c-right.cell.c)[0]?.cell||null;
  }

  function resolveChoice(s,choice,{automated=false}={}){
    if(choice.kind==="copy"){
      const entry=constructedCards(s).sort((left,right)=>(left.instance?.priority??left.index%10)-
        (right.instance?.priority??right.index%10)||(left.instance?.order??left.index)-(right.instance?.order??right.index))[0];
      if(entry)copyCard(s,entry.def.name);
      return true;
    }
    if(choice.kind==="warp"){
      const unit=B.units.find(candidate=>!candidate.dead&&candidate.id===choice.unitId);
      if(!unit)return true;
      const target=autoWarpCell(unit);
      if(target&&moveUnit(unit,target,{paint:false,triggerStudy:false,updateFacing:false,teleport:true})){
        unit.permanentMove++;
        addLog(`${ownerName(s.owner)}的「${unit.name}」通过折跃信标传送，并永久获得 1 移动力。`,s.owner===1?"p":"e");
      }
      return true;
    }
    return false;
  }

  function openPlayerChoice(s){
    while(s.mapItemChoices.length){
      const choice=s.mapItemChoices[0];
      if(choice.kind==="warp"){
        const unit=B.units.find(candidate=>!candidate.dead&&candidate.id===choice.unitId);
        if(!unit){s.mapItemChoices.shift();continue}
        B.selected={kind:"mapItemWarp",unitId:unit.id};
        B.busy=false;
        document.getElementById("selectionInfo").innerHTML=`<b>折跃信标</b><br>为「${unit.name}」选择地图上的任意合法空位。`;
        updateUI();
        return true;
      }
      if(choice.kind==="copy"){
        B.selected={kind:"mapItemCopy"};
        B.busy=false;
        const cards=constructedCards(s).map(entry=>entry.def);
        modalAction={kind:"mapItemCopy"};
        updateUI();openModal(GameMapItemView.copyPicker(cards));
        modalAction={kind:"mapItemCopy"};
        return true;
      }
      s.mapItemChoices.shift();
    }
    return false;
  }

  function prepareTurn(owner,{automated=false}={}){
    const s=side(owner),recycler=s.pendingRecyclerSacrifices||0;
    s.pendingRecyclerSacrifices=0;
    if(owner===1)s.freeSacrifices=(s.freeSacrifices||0)+recycler;
    else for(let index=0;index<recycler;index++)enemySacrifice();
    if(automated){
      while(s.mapItemChoices?.length){
        const choice=s.mapItemChoices.shift();
        resolveChoice(s,choice,{automated:true});
      }
      return false;
    }
    return openPlayerChoice(s);
  }

  function continuePlayerChoices(){
    closeModal();modalAction=null;B.selected=null;
    if(openPlayerChoice(B.player))return;
    B.busy=false;updateUI();
  }

  function confirmCopy(name){
    if(B.selected?.kind!=="mapItemCopy"||B.player.mapItemChoices?.[0]?.kind!=="copy")return false;
    if(!copyCard(B.player,name))return false;
    B.player.mapItemChoices.shift();
    continuePlayerChoices();
    return true;
  }

  function finishWarp(cell){
    if(B.selected?.kind!=="mapItemWarp"||B.player.mapItemChoices?.[0]?.kind!=="warp")return false;
    const unit=B.units.find(candidate=>!candidate.dead&&candidate.id===B.selected.unitId);
    if(!legalWarpCell(unit,cell)){
      addLog("折跃目标非法，请选择地图上的空白位置。","s");return false;
    }
    if(!moveUnit(unit,cell,{paint:false,triggerStudy:false,updateFacing:false,teleport:true}))return false;
    unit.permanentMove++;
    addLog(`玩家的「${unit.name}」通过折跃信标传送，并永久获得 1 移动力。`,"p");
    B.player.mapItemChoices.shift();
    continuePlayerChoices();
    return true;
  }

  global.confirmMapItemCopy=confirmCopy;
  global.finishMapItemWarp=finishWarp;
  global.GameMapItemRuntime=Object.freeze({initialize,endRound,prepareTurn,legalWarpCell,activate,releaseBeast});
})(window);
