(function createRoleSkillAugmentationSystem(global){
  "use strict";

  const FACILITY_ID="aetherRefinery";
  const BOSS_RELIC_UNLOCK_LEVEL=4;
  const STANDARD=Object.freeze({id:null,name:"标准技能",description:"使用角色技能的基础规则。",unlockLevel:0});
  const AUGMENTS=Object.freeze({
    sina:Object.freeze([
      Object.freeze({id:"sina-stored-gale",role:"sina",name:"留羽回墨",unlockLevel:1,
        description:"「起风」改为固定持续2个己方回合。仅由技能起飞的书灵在飞行行动时储存本应涂出的面积，降落时在落点铺出等量己方墨迹。"}),
      Object.freeze({id:"sina-linked-gale",role:"sina",name:"并翼气流",unlockLevel:2,
        description:"「起风」还会使目标3U内最近的另一名地面己方书灵飞行1个己方回合。"}),
      Object.freeze({id:"sina-reverse-gale",role:"sina",name:"逆风回航",unlockLevel:3,
        description:"「起风」可以选择飞行中的己方书灵，使其立即在当前位置附近降落；对地面书灵使用时仍正常起飞。"})
    ]),
    fine:Object.freeze([
      Object.freeze({id:"fine-margin-annotation",role:"fine",name:"越界批注",unlockLevel:1,
        description:"己方精研区内的己方墨迹视为己方半场：可在其上召唤书灵，也会被「奥术结晶界」结晶。该规则不改变敌方召唤半场。"}),
      Object.freeze({id:"fine-continuous-annotation",role:"fine",name:"续页批注",unlockLevel:2,
        description:"「精读」可放置在与既有己方精研区相接的新位置，即使新区域没有接触己方墨迹；可沿连续批注逐步延伸。"}),
      Object.freeze({id:"fine-mirrored-index",role:"fine",name:"镜像索引",unlockLevel:3,
        description:"「精读」同时在战场中线另一侧生成一个镜像精研区；镜像区不重复提供施放时护盾。"})
    ]),
    "20735":Object.freeze([
      Object.freeze({id:"20735-overclock-bypass",role:"20735",name:"超频旁路",unlockLevel:1,
        description:"技能区增加「超频归档」：支付卡牌基础费用的150%进行归档，基础冷却2回合；完成后不结束行动，可继续出牌或使用普通归档。"}),
      Object.freeze({id:"20735-validation-return",role:"20735",name:"校验回退",unlockLevel:2,
        description:"由角色技能归档的卡牌到期时若锁定目标失效，该牌返回手牌，而非进入弃牌堆。"}),
      Object.freeze({id:"20735-cyclic-index",role:"20735",name:"循环索引",unlockLevel:3,
        description:"由角色技能归档的卡牌成功发动后进入抽牌堆底，而非弃牌堆。"})
    ]),
    alisa:Object.freeze([
      Object.freeze({id:"alisa-hidden-stage",role:"alisa",name:"暗线布景",unlockLevel:1,
        description:"「牵丝戏」还可放置在接触己方墨迹的中立空位，不改变敌方的召唤规则。"}),
      Object.freeze({id:"alisa-barbed-thread",role:"alisa",name:"倒刺牵线",unlockLevel:2,
        description:"由「牵丝戏」放置的提线假人触发后，将尚未被摧毁的敌人向假人牵引1U，再结束其移动。"}),
      Object.freeze({id:"alisa-twin-stage",role:"alisa",name:"双偶对台",unlockLevel:3,
        description:"「牵丝戏」会在相邻合法位置额外放置1个提线假人，但基础冷却提高到2回合。"})
    ])
  });
  const BY_ID=new Map(Object.values(AUGMENTS).flat().map(item=>[item.id,item]));
  const SKILL_ARTIFACT_IDS=Object.freeze({
    sina:"stormglass-feather-vial",
    fine:"annotated-crystal-lens",
    "20735":"parallel-archive-core",
    alisa:"marionette-encore-bell"
  });

  function definitions(role){return AUGMENTS[role]||Object.freeze([]);}
  function definition(id){return id?BY_ID.get(id)||null:STANDARD;}
  function facilityLevel(profile){return Math.max(0,Math.min(4,Number(profile?.facilities?.[FACILITY_ID])||0));}
  function options(profile,role){
    const level=facilityLevel(profile);
    return [STANDARD,...definitions(role).map(item=>({...item,unlocked:level>=item.unlockLevel}))];
  }
  function isUnlocked(profile,role,id){
    if(!id)return true;
    const item=BY_ID.get(id);
    return Boolean(item&&item.role===role&&facilityLevel(profile)>=item.unlockLevel);
  }
  function normalizeSelection(role,id){
    const item=BY_ID.get(String(id||""));
    return item?.role===role?item.id:null;
  }
  function selected(profile,role){return normalizeSelection(role,profile?.selectedSkillAugments?.[role]);}
  function select(profile,role,id){
    if(!profile||!isUnlocked(profile,role,id))return false;
    profile.selectedSkillAugments||={};
    profile.selectedSkillAugments[role]=normalizeSelection(role,id);
    return true;
  }
  function normalizeSelections(raw,roles,profile){
    return Object.fromEntries((roles||Object.keys(AUGMENTS)).map(role=>{
      const id=normalizeSelection(role,raw?.[role]);
      return [role,isUnlocked(profile,role,id)?id:null];
    }));
  }
  function active(battle,id,owner=1){return owner===1&&battle?.skillAugmentId===id;}
  function artifactId(role){return SKILL_ARTIFACT_IDS[role]||null;}
  function artifactLevel(battle,role=battle?.player?.role){
    return battle?.skillArtifact?.id===artifactId(role)?Math.max(0,Math.min(3,Number(battle.skillArtifact.level)||0)):0;
  }
  function artifactState(run){
    const id=artifactId(run?.role),owned=id&&run?.artifacts?.find(item=>item.id===id);
    return owned?{id,level:Math.max(1,Math.min(3,Number(owned.level)||1))}:null;
  }
  function skillCooldown(battle,role,base){
    if(role==="alisa"&&active(battle,"alisa-twin-stage"))return 2;
    return Math.max(0,Number(base)||0);
  }
  function studyRadius(battle,owner,base=1.5){
    let radius=base;
    const level=owner===1?artifactLevel(battle,"fine"):0;
    if(level)radius+=[0,.25,.4,.5][level];
    return radius;
  }
  function studyShields(battle,owner){
    let shields=1;
    if(owner===1&&artifactLevel(battle,"fine")>=2)shields++;
    return shields;
  }
  function archiveWait(battle,owner,base){
    let reduction=0;
    if(owner===1&&artifactLevel(battle,"20735")>=1)reduction++;
    return Math.max(1,(Number(base)||0)-reduction);
  }
  function archiveDrawLimit(){return 5;}
  function invalidArchiveReturns(battle,owner){return active(battle,"20735-validation-return",owner);}
  function releasedArchiveRecycles(battle,owner){return active(battle,"20735-cyclic-index",owner);}
  function overclockCost(cardCost){return Math.max(0,Math.ceil((Number(cardCost)||0)*1.5));}
  function overclockCooldown(battle,owner=1){
    const relicReduction=active(battle,"20735-overclock-bypass",owner)&&artifactLevel(battle,"20735")>=1?1:0;
    return Math.max(1,2-relicReduction);
  }
  function overclockReady(battle,side){
    return Boolean(side&&active(battle,"20735-overclock-bypass",side.owner)&&
      !side.overclockArchiveUsed&&(Number(side.overclockArchiveCd)||0)<=0);
  }
  function beginOverclockCooldown(battle,side){
    if(!side)return 0;
    side.overclockArchiveUsed=true;
    side.overclockArchiveCd=overclockCooldown(battle,side.owner);
    return side.overclockArchiveCd;
  }
  function tickOverclockCooldown(side){
    if(!side)return 0;
    side.overclockArchiveCd=Math.max(0,(Number(side.overclockArchiveCd)||0)-1);
    return side.overclockArchiveCd;
  }
  function canPlaceAlisaPuppet(battle,owner,cell,{paintSample=()=>0,neighborCells=()=>[]}={}){
    if(!cell)return false;
    if(cell.owner===owner)return true;
    if(!active(battle,"alisa-hidden-stage",owner)||cell.owner!==0)return false;
    return paintSample(cell)>0.05||neighborCells(cell).some(candidate=>candidate.owner===owner||paintSample(candidate)>0.05);
  }
  function alisaTrapDamage(battle,unit){
    return 1;
  }
  function alisaTrapPulls(battle,unit){return Boolean(unit?.skillPuppet&&active(battle,"alisa-barbed-thread",unit.owner));}
  function alisaTrapRange(battle,unit,base=1.15){
    return unit?.skillPuppet&&artifactLevel(battle,"alisa")>=2?base+.35:base;
  }
  function alisaTrapBehavior(battle,unit){
    return Object.freeze({
      damage:alisaTrapDamage(battle,unit),
      range:alisaTrapRange(battle,unit),
      pulls:alisaTrapPulls(battle,unit)
    });
  }
  function bossRelicUnlocked(profile){return facilityLevel(profile)>=BOSS_RELIC_UNLOCK_LEVEL;}

  global.GameRoleSkillAugmentationSystem=Object.freeze({
    FACILITY_ID,BOSS_RELIC_UNLOCK_LEVEL,STANDARD,AUGMENTS,SKILL_ARTIFACT_IDS,
    definitions,definition,facilityLevel,options,isUnlocked,normalizeSelection,selected,select,normalizeSelections,
    active,artifactId,artifactLevel,artifactState,skillCooldown,studyRadius,studyShields,
    archiveWait,archiveDrawLimit,invalidArchiveReturns,releasedArchiveRecycles,overclockCost,overclockCooldown,
    overclockReady,beginOverclockCooldown,tickOverclockCooldown,
    canPlaceAlisaPuppet,alisaTrapDamage,alisaTrapPulls,alisaTrapRange,alisaTrapBehavior,bossRelicUnlocked
  });
})(typeof window==="undefined"?globalThis:window);
