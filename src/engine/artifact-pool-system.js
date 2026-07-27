(function createArtifactPoolSystem(global){
  "use strict";

  const COMBAT_GUARANTEE=Object.freeze(["combat","build","map-item"]);

  function content(){
    if(!global.GameOuterLoopContent)throw new Error("Outer-loop content must load before artifact pool rules.");
    return global.GameOuterLoopContent;
  }

  function hash(seed,text){
    let value=Number(seed)>>>0;
    for(const character of String(text))value=Math.imul(value^character.charCodeAt(0),16777619)>>>0;
    return value>>>0;
  }

  function tagsFor(definition){return definition?.activeTags||definition?.tags||[];}
  function hasAnyTag(definition,tags){return tags.some(tag=>tagsFor(definition).includes(tag));}
  function sourceAllowed(definition,source){
    const sources=definition?.acquisition||[];
    return !source||!sources.length||sources.includes(source);
  }

  function eligible(run,definition,{source=null,allowRemembrance=false,requiredAnyTags=null,rarities=null,excludeIds=[]}={}){
    if(!definition?.enabled||excludeIds.includes(definition.id))return false;
    if(definition.skillRole&&definition.skillRole!==run?.role)return false;
    if(definition.requiredFacility){
      const required=Math.max(0,Number(definition.requiredFacility.level)||0);
      const actual=Math.max(0,Number(run?.facilityLevels?.[definition.requiredFacility.id])||0);
      if(actual<required)return false;
    }
    const owned=run?.artifacts?.find(item=>item.id===definition.id);
    if(owned&&Math.max(1,Number(owned.level)||1)>=(definition.maxLevel||1))return false;
    if(!sourceAllowed(definition,source))return false;
    if(!allowRemembrance&&definition.poolGroup==="remembrance")return false;
    if(requiredAnyTags?.length&&!hasAnyTag(definition,requiredAnyTags))return false;
    if(rarities?.length&&!rarities.includes(definition.rarity))return false;
    if(source==="elite"&&!definition.combatEligible)return false;
    return true;
  }

  function synergyWeight(run,definition){
    let weight=100;
    const tags=tagsFor(definition),owned=(run?.artifacts||[]).map(item=>content().artifactFor(item.id)).filter(Boolean);
    const overlap=owned.reduce((count,item)=>count+(tagsFor(item).some(tag=>tags.includes(tag))?1:0),0);
    weight+=Math.min(40,overlap*20);
    if(definition.roleTags?.includes(run?.role))weight+=35;
    const samePrimary=owned.filter(item=>item.primaryMechanic===definition.primaryMechanic).length;
    weight-=samePrimary*30;
    return Math.max(10,weight);
  }

  function rank(run,definitions,salt){
    return [...definitions].map(definition=>{
      const roll=(hash(run?.seed,`${salt}:${definition.id}:${run?.route?.currentColumnIndex||0}`)+1)/4294967297;
      const score=-Math.log(roll)/synergyWeight(run,definition);
      return {definition,score};
    }).sort((left,right)=>left.score-right.score||left.definition.id.localeCompare(right.definition.id)).map(entry=>entry.definition);
  }

  function candidates(run,{source=null,count=3,salt="artifact",guarantees=[],allowRemembrance=false,rarities=null,excludeIds=[]}={}){
    const pool=content().artifacts.filter(definition=>eligible(run,definition,{source,allowRemembrance,rarities,excludeIds}));
    const ranked=rank(run,pool,`${salt}:${source||"any"}`),chosen=[];
    for(const guarantee of guarantees){
      const tags=Array.isArray(guarantee)?guarantee:guarantee?.anyTags||[];
      const match=rank(run,ranked.filter(definition=>!chosen.includes(definition)&&hasAnyTag(definition,tags)),`${salt}:guarantee:${chosen.length}`)[0];
      if(match)chosen.push(match);
    }
    for(const definition of ranked){
      if(chosen.length>=count)break;
      if(!chosen.includes(definition))chosen.push(definition);
    }
    return chosen.slice(0,count);
  }

  function deterministicArtifact(run,salt="artifact",source=null){
    return candidates(run,{source,count:1,salt})[0]||null;
  }

  function eliteArtifact(run,salt="elite-artifact"){
    return candidates(run,{source:"elite",count:1,salt,guarantees:[COMBAT_GUARANTEE]})[0]||null;
  }

  function startingArtifacts(run,count=3){
    return candidates(run,{source:"start",count,salt:"starting-artifacts",guarantees:[COMBAT_GUARANTEE,COMBAT_GUARANTEE]});
  }

  function shopArtifacts(run,count=2){
    const first=candidates(run,{source:"shop",count:1,salt:"shop-artifact-combat",guarantees:[COMBAT_GUARANTEE]})[0]||null;
    const excludeIds=first?[first.id]:[];
    let second=candidates(run,{source:"shop",count:1,salt:"shop-artifact-diverse",excludeIds})[0]||null;
    if(first&&second&&first.primaryMechanic===second.primaryMechanic){
      second=candidates(run,{source:"shop",count:3,salt:"shop-artifact-diverse-alt",excludeIds})
        .find(definition=>definition.primaryMechanic!==first.primaryMechanic)||second;
    }
    return [first,second].filter(Boolean).slice(0,count);
  }

  function anchorArtifact(run,salt="anchor-artifact"){
    return candidates(run,{source:"anchor",count:1,salt,rarities:["普通"],guarantees:[COMBAT_GUARANTEE]})[0]||
      candidates(run,{source:"event",count:1,salt:`${salt}:fallback`,rarities:["普通"],guarantees:[COMBAT_GUARANTEE]})[0]||null;
  }

  function interfloorArtifacts(run,salt="interfloor-artifacts"){
    return candidates(run,{source:"anchor",count:3,salt,rarities:["普通"],guarantees:[["combat","map-item"],["build"]]});
  }

  function midBossArtifacts(run,salt="mid-boss-artifacts"){
    const roleSkillId=global.GameRoleSkillAugmentationSystem?.artifactId(run?.role);
    const roleSkill=content().artifactFor(roleSkillId);
    const skillCandidate=roleSkill&&eligible(run,roleSkill,{source:"boss"})?roleSkill:null;
    const rare=skillCandidate||candidates(run,{source:"boss",count:1,salt:`${salt}:rare`,rarities:["罕见"],guarantees:[COMBAT_GUARANTEE]})[0]||
      candidates(run,{source:"elite",count:1,salt:`${salt}:rare-fallback`,rarities:["罕见"],guarantees:[COMBAT_GUARANTEE]})[0]||null;
    const common=candidates(run,{source:"anchor",count:2,salt:`${salt}:common`,rarities:["普通"],excludeIds:rare?[rare.id]:[],guarantees:[COMBAT_GUARANTEE]});
    return [rare,...common].filter(Boolean).slice(0,3);
  }

  global.GameArtifactPoolSystem=Object.freeze({
    COMBAT_GUARANTEE,tagsFor,hasAnyTag,eligible,candidates,deterministicArtifact,
    startingArtifacts,eliteArtifact,shopArtifacts,anchorArtifact,interfloorArtifacts,midBossArtifacts
  });
})(typeof window==="undefined"?globalThis:window);
