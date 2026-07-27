(function createRunResourceView(global){
  "use strict";

  const DEFINITIONS=Object.freeze({
    anchors:{label:"预计锚点",asset:"images/ui/run-resources/existence-anchor.png",description:"本次观测回塔后获得的永久建设资源。基础评分最多提供 200，观测深度倍率从 1.0 倍提高至 2.0 倍，最高难度单局最多 400。"},
    memories:{label:"预计回想",asset:"images/ui/run-resources/memory-recall.png",description:"本次观测回塔后写入当前角色的记忆回想。完成 Boss、完整观测、高评分与高难度会提高数量。"},
    currency:{label:"塔币",asset:"images/ui/run-resources/tower-coin.png",description:"仅在本次观测内流通，可用于商店、事件和遗珍校准；回塔时剩余塔币会折算为结算评分。"},
    research:{label:"研究",asset:"images/ui/run-resources/research-note.png",description:"通过事件、委托和角色内容取得，回塔后写入法师塔资源，用于设施与研究流程。"},
    fragments:{label:"残页",asset:"images/ui/run-resources/archive-fragment.png",description:"用于在正式档案台复原尚未发现的事件记录，回塔结算后永久保留。"}
  });
  const controller=global.GameHoverCardView.createController({
    id:"runResourceInspector",className:"run-resource-inspector",defaultWidth:320,defaultHeight:180
  });

  function values(run,profile=null){
    const effects=global.GameOuterProgressionSystem?.combinedEffects(run)||{};
    const minimum=profile&&(profile.facilities?.aetherRefinery||0)<1?60:0;
    const score=global.GameRunSettlementScoreSystem?.score(run,{effects,minimumAnchors:minimum})||{anchorGain:0,memoryGain:0};
    return {anchors:score.anchorGain,memories:score.memoryGain,currency:Math.max(0,Number(run?.currency)||0),
      research:Math.max(0,Number(run?.research)||0),fragments:Math.max(0,Number(run?.fragments)||0),score};
  }
  function icon(id,className=""){
    const definition=DEFINITIONS[id];
    return definition?`<img class="run-resource-icon ${className}" src="${definition.asset}" alt="">`:"";
  }
  function renderStrip(run,profile=null){
    const current=values(run,profile);
    return `<div class="run-resource-strip" aria-label="本次观测资源">${Object.entries(DEFINITIONS).map(([id,definition])=>
      `<button type="button" class="run-resource-chip" data-run-resource="${id}" aria-label="${definition.label} ${current[id]}">${icon(id)}<span>${definition.label}</span><b>${current[id]}</b></button>`
    ).join("")}</div>`;
  }
  function render(target){
    const id=target?.dataset?.runResource,definition=DEFINITIONS[id];
    if(!definition)return "";
    const current=values(typeof outerRunState!=="undefined"?outerRunState:null,typeof profileState!=="undefined"?profileState:null);
    const detail=id==="anchors"?`<small>基础评分 ${current.score.rawScore} / ${current.score.baseMaxAnchors} · 难度倍率 ×${current.score.difficultyMultiplier.toFixed(1)} · 本局上限 ${current.score.maxAnchors}${current.score.minimumApplied?" · 已应用首次建塔保底":""}</small>`:"";
    return `<header>${icon(id,"large")}<div><span>${definition.label}</span><b>${current[id]}</b></div></header><p>${definition.description}</p>${detail}`;
  }
  function show(target){return controller.show(render(target),{target,placement:"below"});}
  function hide(){controller.hide();}
  function targetFor(origin){return origin?.closest?.("[data-run-resource]")||null;}
  controller.bind({targetFor,render,placement:"below"});

  global.GameRunResourceView=Object.freeze({DEFINITIONS,values,icon,renderStrip,show,hide});
})(typeof window==="undefined"?globalThis:window);
