(function createMapItemSystem(global){
  "use strict";

  const REQUIRED_ROUNDS=3;
  const DEFINITIONS=Object.freeze([
    {id:"ink-bottle",name:"墨瓶",frame:0,description:"激活后立刻获得 3-7 墨水。"},
    {id:"ink-bomb",name:"墨水炸弹",frame:1,description:"向随机中立区域投掷大范围染色炸弹，并对范围内敌方书灵造成 2 点伤害。"},
    {id:"recycler",name:"回收机",frame:2,description:"下回合获得两次不占用行动的额外牺牲。"},
    {id:"fine-circle",name:"菲涅的法阵",frame:3,description:"将附近的小片己方墨迹结晶化。"},
    {id:"weapon-module",name:"武装强化模块",frame:4,description:"激活者永久获得 2 攻击与 3 耐久。"},
    {id:"shelter-umbrella",name:"庇护伞",frame:5,description:"激活者获得 3 层奥术护盾。"},
    {id:"warp-beacon",name:"折跃信标",frame:6,description:"下回合将激活者传送至任意空位，并永久获得 1 移动力。"},
    {id:"copier",name:"复印机",frame:7,description:"选择一张构筑卡牌，生成一张仅本场战斗存在的复制卡。"},
    {id:"release-beast",name:"放出“猛兽”？",frame:8,description:"在对方半场放出一只缓慢清除敌方墨迹的坚硬猛兽。"}
  ]);
  const BY_ID=new Map(DEFINITIONS.map(definition=>[definition.id,definition]));

  function relicHooks(battle){return battle?.outerEffects?.relicHooks||{}}
  function hookEntries(battle,hookId,context={}){
    return global.GameRelicMechanismSystem?.entries(relicHooks(battle),hookId,context)||[];
  }
  function hookNumber(battle,hookId,value,context={}){
    return global.GameRelicMechanismSystem?.applyNumber(relicHooks(battle),hookId,value,context)??value;
  }
  function activeCap(battle){
    return Math.max(0,Math.min(12,Math.round(hookNumber(battle,"temporaryItemCap",3,{boss:Boolean(battle?.isBoss),elite:Boolean(battle?.isElite)})+
      (Number(battle?.challengeTemporaryItemCap)||0))));
  }
  function nextInterval(rng,battle){
    const base=3+Math.floor(rng()*3);
    return Math.max(1,Math.round(hookNumber(battle,"temporaryItemSchedule",base,{round:battle?.round||0})+(Number(battle?.emergencyItemSchedule)||0)));
  }

  function initialize(battle,rng=battle.rng,context={}){
    battle.temporaryItems=[];
    battle.mapItemState={sequence:1,activeCap:activeCap(battle),nextSpawnRound:battle.round+nextInterval(rng,battle),waitingForSlot:false,pendingReplacement:false,randomSpawnCount:0,claimUses:{},consumedUses:{}};
    [battle.player,battle.enemy].forEach(side=>{
      side.mapItemChoices=[];
      side.pendingRecyclerSacrifices=0;
      side.freeSacrifices=0;
    });
    spawnOpeningItems(battle,context,rng);
    if(battle.temporaryItems.length>=battle.mapItemState.activeCap){
      battle.mapItemState.waitingForSlot=true;
      battle.mapItemState.nextSpawnRound=null;
    }
    return battle.mapItemState;
  }

  function spawnCount(playerArea,enemyArea,total=1800){
    const ratio=Math.abs(playerArea-enemyArea)/Math.max(1,total);
    return ratio>=.3?3:ratio>=.12?2:1;
  }

  function disadvantagedOwner(playerArea,enemyArea,rng){
    if(playerArea===enemyArea)return rng()<.5?1:2;
    return playerArea<enemyArea?1:2;
  }

  function ownersForCount(count,playerArea,enemyArea,rng){
    if(count<=0)return [];
    const losing=disadvantagedOwner(playerArea,enemyArea,rng);
    if(count===1)return [losing];
    const owners=rng()<.5?[1,2]:[2,1];
    while(owners.length<count)owners.push(owners.length%2===0?losing:(losing===1?2:1));
    return owners;
  }

  function spawnCell(battle,halfOwner,advantageOwner,rng,distance,position=null){
    const existing=battle.temporaryItems||[];
    const candidates=battle.cells.filter(cell=>{
      const inHalf=halfOwner===1?cell.c<30:cell.c>=30;
      if(!inHalf||cell.ground||cell.well||cell.mapItem||cell.crystal||cell.spellBlocked)return false;
      return existing.every(item=>distance(cell,item.cell)>=4)&&
        battle.wells.every(well=>distance(cell,well.cell)>=3);
    });
    const preferCenter=position==="center"||(position!=="edge"&&halfOwner===advantageOwner);
    return candidates.map(cell=>{
      const edgeDistance=halfOwner===1?cell.c:60-cell.c;
      const centerDistance=Math.abs(cell.c-30);
      return {cell,score:(preferCenter?centerDistance:edgeDistance)+rng()*4};
    }).sort((left,right)=>left.score-right.score||left.cell.r-right.cell.r||left.cell.c-right.cell.c)[0]?.cell||null;
  }

  function createItem(battle,definition,cell,options={}){
    if(!definition||!cell)return null;
    const required=global.GameRelicMechanismSystem?.levelValue(options,"required")||options.required||REQUIRED_ROUNDS;
    const item={
      id:`temporary-item-${battle.mapItemState.sequence++}`,
      typeId:definition.id,cell,spawnRound:battle.round,
      claimantUnitId:null,claimOwner:0,progress:0,
      required:Math.max(1,Math.round(Number(required)||REQUIRED_ROUNDS)),
      mark:options.mark||null,sourceRelicId:options.sourceId||null
    };
    cell.mapItem=item;
    battle.temporaryItems.push(item);
    return item;
  }

  function resolveHalf(half,battle,rng,playerArea=0,enemyArea=0){
    if(half==="player"||half===1)return 1;
    if(half==="enemy"||half===2)return 2;
    if(half==="advantaged")return playerArea>=enemyArea?1:2;
    if(half==="disadvantaged")return disadvantagedOwner(playerArea,enemyArea,rng);
    return rng()<.5?1:2;
  }

  function spawnOpeningItems(battle,{distance}={},rng=battle.rng){
    if(typeof distance!=="function")return [];
    const created=[];
    for(const spec of hookEntries(battle,"temporaryItemOpeningSpawn",{boss:Boolean(battle.isBoss),elite:Boolean(battle.isElite)})){
      const definition=BY_ID.get(spec.typeId);
      const count=Math.max(0,Math.round(Number(spec.count)||1));
      for(let index=0;index<count&&battle.temporaryItems.length<activeCap(battle);index++){
        const halfOwner=resolveHalf(spec.half,battle,rng);
        const cell=spawnCell(battle,halfOwner,0,rng,distance,spec.position||"center");
        const item=createItem(battle,definition,cell,spec);
        if(item)created.push(item);
      }
    }
    return created;
  }

  function definitionPool(battle,context){
    let pool=[...DEFINITIONS];
    for(const rule of hookEntries(battle,"temporaryItemPool",context)){
      if(rule.includeTypeIds?.length)pool=pool.filter(definition=>rule.includeTypeIds.includes(definition.id));
      if(rule.excludeTypeIds?.length)pool=pool.filter(definition=>!rule.excludeTypeIds.includes(definition.id));
    }
    return pool.length?pool:[...DEFINITIONS];
  }

  function spawn(battle,{playerArea,enemyArea,total=1800,distance},rng=battle.rng){
    battle.mapItemState.activeCap=activeCap(battle);
    const remaining=Math.max(0,battle.mapItemState.activeCap-(battle.temporaryItems?.length||0));
    if(remaining<=0){
      battle.mapItemState.waitingForSlot=true;
      battle.mapItemState.nextSpawnRound=null;
      return [];
    }
    const replacing=Boolean(battle.mapItemState.pendingReplacement);
    const baseCount=replacing?1:spawnCount(playerArea,enemyArea,total);
    const modifiedCount=Math.max(0,Math.round(hookNumber(battle,"temporaryItemCount",baseCount,{
      round:battle.round,playerArea,enemyArea,boss:Boolean(battle.isBoss),elite:Boolean(battle.isElite),firstRandomSpawn:!battle.mapItemState.randomSpawnCount
    })));
    const count=Math.min(remaining,replacing?1:modifiedCount);
    const advantageOwner=playerArea===enemyArea?0:playerArea>enemyArea?1:2;
    let halfOwners=ownersForCount(count,playerArea,enemyArea,rng);
    const placementContext={round:battle.round,playerArea,enemyArea,odd:count%2===1};
    const placementRules=hookEntries(battle,"temporaryItemPlacement",placementContext);
    for(const rule of placementRules){
      const half=resolveHalf(rule.half,battle,rng,playerArea,enemyArea);
      if(rule.applyTo==="all")halfOwners=halfOwners.map(()=>half);
      else if(halfOwners.length)halfOwners[0]=half;
    }
    const spawnContext={round:battle.round,playerArea,enemyArea,spawnIndex:battle.mapItemState.randomSpawnCount||0};
    const pool=definitionPool(battle,spawnContext);
    const definitions=[...pool];
    const fixedTypes=hookEntries(battle,"temporaryItemPool",spawnContext)
      .filter(rule=>rule.once!=="battle"||!battle.mapItemState.randomSpawnCount)
      .flatMap(rule=>Array.from({length:Math.max(0,Math.round(Number(rule.fixedCount)||0))},()=>({typeId:rule.fixedTypeId,mark:rule.mark,sourceId:rule.sourceId}))).filter(item=>item.typeId);
    const created=[];
    for(let index=0;index<halfOwners.length;index++){
      const halfOwner=halfOwners[index];
      const placement=placementRules.find(rule=>rule.applyTo==="all"||index===0)?.position||null;
      const cell=spawnCell(battle,halfOwner,advantageOwner,rng,distance,placement);
      if(!cell)continue;
      const fixedSpec=fixedTypes.shift(),fixed=BY_ID.get(fixedSpec?.typeId);
      const definition=fixed||definitions.splice(Math.floor(rng()*definitions.length),1)[0]||pool[Math.floor(rng()*pool.length)];
      const placementRule=placementRules.find(rule=>rule.applyTo==="all"||index===0);
      const item=createItem(battle,definition,cell,fixedSpec||{mark:placementRule?.mark,sourceId:placementRule?.sourceId});
      if(item)created.push(item);
    }
    battle.mapItemState.pendingReplacement=false;
    if(created.length)battle.mapItemState.randomSpawnCount=(battle.mapItemState.randomSpawnCount||0)+1;
    if(battle.temporaryItems.length>=battle.mapItemState.activeCap){
      battle.mapItemState.waitingForSlot=true;
      battle.mapItemState.nextSpawnRound=null;
    }else{
      battle.mapItemState.waitingForSlot=false;
      battle.mapItemState.nextSpawnRound=battle.round+nextInterval(rng,battle);
    }
    hookEntries(battle,"temporaryItemSpawned",{round:battle.round,count:created.length});
    return created;
  }

  function eligibleUnits(battle,item,distance,hasTag){
    return battle.units.filter(unit=>!unit.dead&&!hasTag(unit,"陷阱")&&distance(unit.cell,item.cell)<=1)
      .sort((left,right)=>distance(left.cell,item.cell)-distance(right.cell,item.cell)||left.birth-right.birth);
  }

  function advanceClaims(battle,{distance,hasTag}){
    const activated=[];
    for(const item of [...battle.temporaryItems]){
      const candidates=eligibleUnits(battle,item,distance,hasTag);
      const current=candidates.find(unit=>unit.id===item.claimantUnitId);
      const claimant=current||candidates[0]||null;
      if(!claimant){
        item.claimantUnitId=null;item.claimOwner=0;item.progress=0;
        continue;
      }
      if(item.claimantUnitId===claimant.id)item.progress++;
      else{
        item.claimantUnitId=claimant.id;item.claimOwner=claimant.owner;item.progress=1;
        {
          const territory=battle.spatial?.paint?.measure?.()||{player:0,enemy:0};
          const rules=hookEntries(battle,"temporaryItemClaim",{phase:"begin",typeId:item.typeId,owner:claimant.owner,
            mark:item.mark,markedBy:item.mark,playerDisadvantaged:territory.player<territory.enemy});
          for(const rule of rules){
            if(rule.action!=="reduceRequired")continue;
            if(rule.mark&&item.mark!==rule.mark)continue;
            const used=battle.mapItemState.claimUses[rule.sourceId]||0;
            const limit=Math.max(0,Math.round(global.GameRelicMechanismSystem?.levelValue(rule,"uses")||1));
            if(used>=limit)continue;
            const minimum=global.GameRelicMechanismSystem?.levelValue(rule,"min")||rule.min||1;
            item.required=Math.max(Number(minimum)||1,item.required+(Number(rule.value)||0));
            battle.mapItemState.claimUses[rule.sourceId]=used+1;
            break;
          }
        }
      }
      const required=Math.max(1,Math.round(hookNumber(battle,"temporaryItemClaim",item.required,{
        phase:"required",typeId:item.typeId,owner:claimant.owner
      })));
      if(item.progress<required)continue;
      item.resolvedRequired=required;
      battle.temporaryItems.splice(battle.temporaryItems.indexOf(item),1);
      if(item.cell.mapItem===item)item.cell.mapItem=null;
      activated.push({item,unit:claimant});
    }
    if(activated.length&&battle.mapItemState?.waitingForSlot){
      battle.mapItemState.waitingForSlot=false;
      battle.mapItemState.pendingReplacement=true;
      battle.mapItemState.nextSpawnRound=battle.round+nextInterval(battle.rng,battle);
    }
    return activated;
  }

  function due(battle){return Number.isFinite(battle.mapItemState.nextSpawnRound)&&battle.round>=battle.mapItemState.nextSpawnRound}
  function get(id){return BY_ID.get(id)||null}

  global.GameMapItemSystem=Object.freeze({
    definitions:()=>DEFINITIONS,get,initialize,spawnCount,ownersForCount,spawn,
    advanceClaims,due,activeCap,spawnOpeningItems,requiredRounds:REQUIRED_ROUNDS,atlasUrl:"images/battle_map_items_atlas.png",
    atlasColumns:4,atlasRows:4,beastFrame:9
  });
})(window);
