(function createFrenzyPlanner(global) {
  "use strict";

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

  global.GameFrenzyPlanner=Object.freeze({ordered,choosePlay,sacrificeCandidates});
})(window);
