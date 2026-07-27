(function createRouteMapView(global){
  "use strict";

  const DEFAULT_MARKS=Object.freeze({battle:"战",elite:"精",event:"事",shop:"商",rest:"整",boss:"首"});

  function escapeHtml(value){
    return String(value??"").replace(/[&<>"']/g,character=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[character]);
  }

  function selectorEscape(value){
    if(global.CSS?.escape)return global.CSS.escape(String(value));
    return String(value).replace(/[^a-zA-Z0-9_-]/g,character=>`\\${character}`);
  }

  function nodeState(route,node,availableIds){
    if(route.completedNodeIds.includes(node.id))return "completed";
    if(route.selectedNodeId===node.id)return "selected";
    if(availableIds.has(node.id))return "available";
    if(node.columnIndex<=route.currentColumnIndex)return "abandoned";
    return "locked";
  }

  function visibilityCopy(route,node,options){
    const visibility=global.GameRunRouteSystem.nodeVisibility(route,node.id,{
      revealDistance:options.revealDistance,fullIntel:options.fullIntel
    });
    const enhancement=visibility==="full"&&typeof options.enhancementFor==="function"?options.enhancementFor(node):null;
    if(visibility==="full")return {
      visibility,title:node.title,detail:enhancement?`${node.label} · ${enhancement.name}`:`${node.label} · ${node.risk}`,
      reward:enhancement?enhancement.effectText:node.reward
    };
    if(visibility==="type")return {visibility,title:node.label,detail:node.risk,reward:"具体奖励尚未解析"};
    if(visibility==="risk")return {
      visibility,title:["battle","emergency","elite","boss"].includes(node.type)?"战斗风险":"运营节点",
      detail:"只能确认风险轮廓",reward:"继续靠近以解析记录"
    };
    return {visibility,title:"未解析记录",detail:"星图尚未覆盖此处",reward:"节点内容与奖励未知"};
  }

  function nodeMarkup(route,node,availableIds,options){
    const state=nodeState(route,node,availableIds),copy=visibilityCopy(route,node,options);
    const interactive=state==="available"&&!route.selectedNodeId;
    const mark=options.marks?.[node.type]||DEFAULT_MARKS[node.type]||"·";
    return `<button type="button" class="route-node ${state} visibility-${copy.visibility}" data-node-id="${escapeHtml(node.id)}" data-type="${escapeHtml(node.type)}" data-mark="${escapeHtml(mark)}" style="grid-row:${node.lane+1}" ${interactive?`onclick="${options.selectHandler}('${escapeHtml(node.id)}')"`:"disabled"}>
      <b>${escapeHtml(copy.title)}</b><span>${escapeHtml(copy.detail)}</span><small>${escapeHtml(copy.reward)}</small>
    </button>`;
  }

  function renderV2(route,options){
    const floor=global.GameRunRouteSystem.currentFloor(route)||route.floors.at(-1);
    const columns=route.columns.slice(floor.startColumnIndex,floor.endColumnIndex+1);
    const availableIds=new Set(global.GameRunRouteSystem.availableNodes(route).map(node=>node.id));
    const graph=`<div class="route-graph" data-floor="${floor.id}" style="--route-columns:${columns.length}">
      <svg class="route-connections" aria-hidden="true"></svg>
      ${columns.map(column=>`<section class="route-column ${column.index<route.currentColumnIndex?"completed":column.index===route.currentColumnIndex?"current":"locked"}" data-column="${column.index}">
        <span class="route-column-act">${column.preparation?"战前整备":column.bossKind==="mid"?"中层检验":column.bossKind==="final"?"最终检验":`路径 ${column.floorColumnIndex+1}`}</span>
        ${column.nodes.map(node=>nodeMarkup(route,node,availableIds,options)).join("")}
      </section>`).join("")}
    </div>`;
    return {floor,markup:graph,currentColumnIndex:route.currentColumnIndex};
  }

  function renderLegacy(route,options){
    const availableIds=new Set(global.GameRunRouteSystem.availableNodes(route).map(node=>node.id));
    return {
      floor:route.acts.find(item=>item.id===(global.GameRunRouteSystem.currentColumn(route)?.act||3))||route.acts.at(-1),
      currentColumnIndex:route.currentColumnIndex,
      markup:`<div class="route-legacy-grid">${route.columns.map((column,columnIndex)=>`<section class="route-column ${columnIndex<route.currentColumnIndex?"completed":columnIndex===route.currentColumnIndex?"current":"locked"}" data-column="${columnIndex}">
        <span class="route-column-act">旧路线 ${columnIndex+1}</span>
        ${column.nodes.map((node,index)=>nodeMarkup(route,{...node,lane:index*2,columnIndex},availableIds,options)).join("")}
      </section>`).join("")}</div>`
    };
  }

  function pathData(route){
    const pairs=new Set();
    const history=route.history||[];
    for(let index=1;index<history.length;index++)pairs.add(`${history[index-1].nodeId}->${history[index].nodeId}`);
    return pairs;
  }

  function drawEdges(container,route){
    if(!container||!global.GameRunRouteSystem.isV2(route))return;
    const graph=container.querySelector(".route-graph"),svg=graph?.querySelector(".route-connections");
    if(!graph||!svg)return;
    const floor=Number(graph.dataset.floor),graphRect=graph.getBoundingClientRect();
    const availableIds=new Set(global.GameRunRouteSystem.availableNodes(route).map(node=>node.id));
    const revealed=new Set(route.revealedEdgeIds||[]),traversed=pathData(route);
    const paths=[];
    for(const edge of route.edges){
      const from=global.GameRunRouteSystem.findNode(route,edge.from),to=global.GameRunRouteSystem.findNode(route,edge.to);
      if(!from||!to||from.floor!==floor||to.floor!==floor)continue;
      if(edge.hidden&&!revealed.has(edge.id))continue;
      const fromElement=graph.querySelector(`[data-node-id="${selectorEscape(edge.from)}"]`);
      const toElement=graph.querySelector(`[data-node-id="${selectorEscape(edge.to)}"]`);
      if(!fromElement||!toElement)continue;
      const fromRect=fromElement.getBoundingClientRect(),toRect=toElement.getBoundingClientRect();
      const x1=fromRect.right-graphRect.left,y1=fromRect.top+fromRect.height/2-graphRect.top;
      const x2=toRect.left-graphRect.left,y2=toRect.top+toRect.height/2-graphRect.top;
      const bend=Math.max(18,(x2-x1)*0.45);
      const key=`${edge.from}->${edge.to}`;
      const state=traversed.has(key)?"traversed":from.id===route.currentNodeId&&availableIds.has(to.id)?"available":"inactive";
      paths.push(`<path class="route-edge ${state}${edge.hidden?" hidden-edge":""}" d="M ${x1} ${y1} C ${x1+bend} ${y1}, ${x2-bend} ${y2}, ${x2} ${y2}" />`);
    }
    svg.setAttribute("viewBox",`0 0 ${graph.scrollWidth} ${graph.scrollHeight}`);
    svg.innerHTML=paths.join("");
  }

  let activeContainer=null,activeRoute=null;

  function render(container,route,options={}){
    const normalizedOptions={marks:DEFAULT_MARKS,selectHandler:"selectOuterRouteNode",revealDistance:0,fullIntel:false,...options};
    const result=global.GameRunRouteSystem.isV2(route)?renderV2(route,normalizedOptions):renderLegacy(route,normalizedOptions);
    activeContainer=container;
    activeRoute=route;
    container.innerHTML=result.markup;
    if(global.GameRunRouteSystem.isV2(route))requestAnimationFrame(()=>drawEdges(container,route));
    return result;
  }

  function centerCurrentColumn(container,columnIndex){
    const column=container?.querySelector(`.route-column[data-column="${Number(columnIndex)}"]`);
    if(!column)return false;
    const left=Math.max(0,column.offsetLeft-(container.clientWidth-column.offsetWidth)/2);
    container.scrollTo({left,behavior:"auto"});
    return true;
  }

  function resetVerticalViewport(container){
    const shell=container?.closest(".route-shell");
    const screen=container?.closest(".route-screen");
    if(shell)shell.scrollTop=0;
    if(screen)screen.scrollTop=0;
    global.scrollTo?.({top:0,left:0,behavior:"auto"});
  }

  let resizeFrame=0;
  if(typeof global.addEventListener==="function")global.addEventListener("resize",()=>{
    global.cancelAnimationFrame?.(resizeFrame);
    resizeFrame=global.requestAnimationFrame?.(()=>{
      if(activeContainer&&activeRoute){
        centerCurrentColumn(activeContainer,activeRoute.currentColumnIndex);
        drawEdges(activeContainer,activeRoute);
      }
    })||0;
  });

  global.GameRouteMapView=Object.freeze({render,drawEdges,centerCurrentColumn,resetVerticalViewport});
})(typeof window==="undefined"?globalThis:window);
