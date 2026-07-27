(function createInterfloorRewardSystem(global){
  "use strict";

  function keyFor(run,kind,floor){return `${run.id}:anchor:${kind}:${floor}`;}
  function begin(run,{kind="floor",floor=1,nextFloor=Math.min(3,floor+1)}={}){
    if(!run)return false;
    const key=keyFor(run,kind,floor);
    run.anchorRewardHistory||=[];
    if(run.anchorRewardHistory.some(item=>item.key===key))return false;
    if(run.anchorReward?.key===key)return run.anchorReward;
    const source=kind==="start"?"start":kind==="midBoss"?"boss":"anchor";
    const definitions=kind==="midBoss"
      ? global.GameArtifactPoolSystem?.midBossArtifacts(run,`${key}:candidates`)
      : kind==="start"
        ? global.GameArtifactPoolSystem?.startingArtifacts(run,3)
        : global.GameArtifactPoolSystem?.interfloorArtifacts(run,`${key}:candidates`);
    const candidates=(definitions||[]).map(definition=>definition.id);
    if(!candidates.length)return false;
    run.anchorReward={key,kind,floor,nextFloor,candidates,claimed:false,enemyScalePreview:nextFloor===2?"敌方进入第 2 级战斗强度。":nextFloor===3?"敌方进入第 3 级战斗强度；中层 Boss 已固定公开。":"本次观测即将开始。"};
    run.phase="anchor";
    return run.anchorReward;
  }
  function claim(run,artifactId){
    const reward=run?.anchorReward;
    if(!reward||reward.claimed||!reward.candidates.includes(artifactId))return false;
    if(!global.GameOuterProgressionSystem?.addArtifact(run,artifactId))return false;
    finish(run,reward,{artifactId,claimed:true,declined:false});
    return true;
  }
  function decline(run){
    const reward=run?.anchorReward;
    if(!reward||reward.claimed||reward.declined)return false;
    finish(run,reward,{artifactId:null,claimed:false,declined:true});
    return true;
  }
  function finish(run,reward,result){
    run.anchorRewardHistory||=[];
    run.anchorRewardHistory.push({...reward,...result});
    run.anchorReward=null;
    run.phase="route";
  }
  function normalize(raw){
    if(!raw||typeof raw!=="object"||!Array.isArray(raw.candidates))return null;
    return {...raw,candidates:[...new Set(raw.candidates.map(String))],claimed:Boolean(raw.claimed)};
  }

  global.GameInterfloorRewardSystem=Object.freeze({begin,claim,decline,normalize,keyFor});
})(typeof window==="undefined"?globalThis:window);
