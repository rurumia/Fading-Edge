(function createTerritoryProgressView(global){
  "use strict";

  const COLORS=Object.freeze({player:"蓝色玩家区域",neutral:"黄色中立区域",enemy:"红色敌方区域"});

  function finiteArea(value){
    const number=Number(value);
    return Number.isFinite(number)&&number>0?number:0;
  }

  function labelPositions(percentages,minGap=13){
    const gap=Math.max(8,Math.min(20,Number(minGap)||13));
    const low=6,high=94;
    const positions=[
      percentages.player/2,
      percentages.player+percentages.neutral/2,
      percentages.player+percentages.neutral+percentages.enemy/2
    ].map(value=>Math.max(low,Math.min(high,value)));
    for(let index=1;index<positions.length;index++)positions[index]=Math.max(positions[index],positions[index-1]+gap);
    if(positions.at(-1)>high){
      const shift=positions.at(-1)-high;
      for(let index=0;index<positions.length;index++)positions[index]-=shift;
    }
    if(positions[0]<low){
      const shift=low-positions[0];
      for(let index=0;index<positions.length;index++)positions[index]+=shift;
    }
    return Object.freeze({player:positions[0],neutral:positions[1],enemy:positions[2]});
  }

  function model(territory,minGap){
    const areas={
      player:finiteArea(territory?.player??territory?.p),
      neutral:finiteArea(territory?.neutral??territory?.n),
      enemy:finiteArea(territory?.enemy??territory?.e)
    };
    let total=areas.player+areas.neutral+areas.enemy;
    if(total<=0){areas.neutral=1;total=1;}
    const percentages={
      player:areas.player/total*100,
      neutral:areas.neutral/total*100,
      enemy:areas.enemy/total*100
    };
    return Object.freeze({
      areas:Object.freeze(areas),total,
      percentages:Object.freeze(percentages),
      labels:Object.freeze(Object.fromEntries(Object.entries(percentages).map(([key,value])=>[key,`${value.toFixed(1)}%`]))),
      labelPositions:labelPositions(percentages,minGap)
    });
  }

  function render(root,territory,round=0){
    if(!root)return null;
    const width=Math.max(230,Number(root.clientWidth)||360);
    const state=model(territory,Math.max(10,4200/width));
    const order=["player","neutral","enemy"];
    root.innerHTML=`
      <div class="territory-progress-header"><b>战场占领</b><span>第 ${Math.max(0,Number(round)||0)} 轮</span></div>
      <div class="territory-progress-track" role="img" aria-label="玩家 ${state.labels.player}，中立 ${state.labels.neutral}，敌方 ${state.labels.enemy}">
        ${order.map(key=>`<span class="territory-progress-segment ${key}" style="width:${state.percentages[key].toFixed(4)}%" title="${COLORS[key]} ${state.labels[key]}"></span>`).join("")}
        ${order.map(key=>`<span class="territory-progress-label ${key}" style="--label-left:${state.labelPositions[key].toFixed(3)}%">${state.labels[key]}</span>`).join("")}
      </div>`;
    return state;
  }

  global.GameTerritoryProgressView=Object.freeze({COLORS,model,labelPositions,render});
})(typeof window==="undefined"?globalThis:window);
