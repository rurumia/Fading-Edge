(function createFrenzyPlanner(global) {
  "use strict";

  const HIGH_INK_RATIO = 0.65;
  const MAX_PENDING_SKILL_ARCHIVES = 1;

  function ordered(instances) {
    return [...instances].sort((left,right)=>left.priority-right.priority||left.order-right.order);
  }

  function choosePlay(instances,evaluate) {
    for(const instance of ordered(instances)){
      const plan=evaluate(instance);
      if(plan)return plan;
    }
    return null;
  }

  function sacrificeCandidates(instances) {
    return [...instances].filter(instance=>!instance.protected&&!instance.archive)
      .sort((left,right)=>right.priority-left.priority||right.order-left.order);
  }

  function comesBefore(left,right) {
    return left.priority<right.priority||
      (left.priority===right.priority&&left.order<right.order);
  }

  function shouldUseArchive({archivePlan,playablePlan,ink=0,cap=0,pendingSkillArchives=0}={}) {
    if(!archivePlan||pendingSkillArchives>=MAX_PENDING_SKILL_ARCHIVES)return false;

    const inkRatio=cap>0?ink/cap:1;
    if(inkRatio>=HIGH_INK_RATIO)return false;
    if(!playablePlan)return true;

    const archiveInstance=archivePlan.instance;
    const playableInstance=playablePlan.inst;
    if(!archiveInstance||!playableInstance||archiveInstance===playableInstance)return false;

    const archiveCost=Number(archivePlan.def?.cost)||0;
    return archiveCost>ink&&comesBefore(archiveInstance,playableInstance);
  }

  global.GameFrenzyPlanner=Object.freeze({
    ordered,choosePlay,sacrificeCandidates,shouldUseArchive,
    HIGH_INK_RATIO,MAX_PENDING_SKILL_ARCHIVES
  });
})(window);
