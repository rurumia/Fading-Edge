(function createArtifactInspectorView(global){
  "use strict";

  const controller=global.GameHoverCardView.createController({
    id:"artifactInspector",className:"artifact-inspector",defaultWidth:340,defaultHeight:360
  });
  function definitionFor(id){return global.GameOuterLoopContent?.artifactFor(id)||null;}
  function ownedLevel(id){
    const state=typeof outerRunState!=="undefined"?outerRunState:null;
    return Math.max(1,Number(state?.artifacts?.find(item=>item.id===id)?.level)||1);
  }
  function levelsFor(definition){
    if(definition.levelDescriptions?.length)return [...definition.levelDescriptions];
    if((definition.maxLevel||1)<=1)return [definition.description];
    return [definition.description,"I 级效果按 II 级校准数值结算。","I 级效果按 III 级校准数值结算。"];
  }
  function icon(definition){
    if(definition.art?.asset)return `<div class="artifact-inspector-art" style="background-image:url('${definition.art.asset}')"></div>`;
    const index=Number(definition.art?.index)||0;
    const sheet=definition.art?.sheet||"images/outer-loop/artifacts-atlas.png";
    return `<div class="artifact-inspector-art atlas" style="background-image:url('${sheet}');--artifact-x:${index%4};--artifact-y:${Math.floor(index/4)}"></div>`;
  }
  function ensure(){return controller.ensure();}
  function render(target){
    const id=target?.dataset?.artifactId,definition=definitionFor(id);
    if(!definition)return "";
    const current=Math.max(1,Number(target.dataset.artifactLevel)||ownedLevel(id));
    const levels=levelsFor(definition);
    return `${icon(definition)}<div class="artifact-inspector-copy"><span>${definition.rarity} · ${definition.maxLevel>1?"可校准":"不可校准"}</span><h2>${definition.name}</h2><div class="artifact-inspector-levels">${levels.map((copy,index)=>`<section class="${index+1===current?"current":""}"><b>${["I","II","III"][index]||index+1}${index+1===current?" · 当前等级":""}</b><p>${copy}</p></section>`).join("")}</div></div>`;
  }
  function show(target,event=null){
    return controller.show(render(target),{target,event,placement:event?"pointer":"below"});
  }
  function hide(){controller.hide();}
  function inspectTarget(origin){
    const direct=origin?.closest?.("[data-artifact-id]");
    if(direct)return direct;
    const codex=origin?.closest?.(".codex-artifact-grid .seen");
    if(!codex)return null;
    const name=codex.querySelector("b")?.textContent;
    const definition=global.GameOuterLoopContent?.artifacts?.find(item=>item.name===name);
    if(!definition)return null;
    codex.dataset.artifactId=definition.id;
    codex.dataset.artifactLevel="1";
    codex.tabIndex=0;
    return codex;
  }

  controller.bind({targetFor:inspectTarget,render});

  global.GameArtifactInspectorView=Object.freeze({show,hide,levelsFor});
})(typeof window==="undefined"?globalThis:window);
