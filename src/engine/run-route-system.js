(function createRunRouteSystem(global) {
  "use strict";

  const SCHEMA_VERSION=2;
  const TYPE_META=Object.freeze({
    battle:Object.freeze({label:"普通检验",risk:"标准对局",reward:"卡牌奖励 · 塔币"}),
    emergency:Object.freeze({label:"紧急检验",risk:"敌方获得公开紧急协议",reward:"四选一卡牌 · 较多塔币"}),
    elite:Object.freeze({label:"精英检验",risk:"敌方获得强化协议",reward:"强化卡牌奖励 · 锚印遗珍"}),
    event:Object.freeze({label:"事件",risk:"结果取决于选择",reward:"资源、卡牌或路线调整"}),
    shop:Object.freeze({label:"商店",risk:"消耗塔币",reward:"购买卡牌、遗珍与服务"}),
    rest:Object.freeze({label:"休整",risk:"只能选择一项整备",reward:"精简、校准或路线情报"}),
    cache:Object.freeze({label:"锚藏",risk:"在两项公开收益中选择",reward:"遗珍、校准或塔币"}),
    commission:Object.freeze({label:"委托",risk:"需要在后续节点完成目标",reward:"塔币、校准或额外候选"}),
    boss:Object.freeze({label:"Boss检验",risk:"公开的层末检验协议",reward:"层间记录或观测结算"})
  });

  const LEGACY_ACTS=Object.freeze([
    Object.freeze({id:1,title:"第一幕 · 落笔",summary:"让第一条可重复路线留在塔中。"}),
    Object.freeze({id:2,title:"第二幕 · 定界",summary:"在漂移空间中建立防御与补给边界。"}),
    Object.freeze({id:3,title:"第三幕 · 稳定试验",summary:"证明新塔能够承受一次完整观测。"})
  ]);

  function unique(values){return [...new Set(Array.isArray(values)?values:[])];}
  function isV2(route){return Number(route?.schemaVersion)>=2&&Array.isArray(route?.edges)&&Array.isArray(route?.floors);}
  function isCombat(node){return ["battle","emergency","elite","boss"].includes(node?.type);}

  function generate(seed){
    if(!global.GameRunRouteGenerator)throw new Error("Run route generator must load before the route state system.");
    return global.GameRunRouteGenerator.generate(seed,TYPE_META);
  }

  function findNode(route,nodeId){
    if(!nodeId)return null;
    for(const column of route?.columns||[]){
      const node=column.nodes?.find(candidate=>candidate.id===nodeId);
      if(node)return node;
    }
    return null;
  }

  function currentColumn(route){return route?.columns?.[route.currentColumnIndex]||null;}
  function currentFloor(route){
    const floorId=currentColumn(route)?.floor||findNode(route,route?.currentNodeId)?.floor||1;
    return route?.floors?.find(floor=>floor.id===floorId)||route?.acts?.find(act=>act.id===floorId)||null;
  }
  function selectedNode(route){return findNode(route,route?.selectedNodeId)||null;}

  function outgoingEdges(route,nodeId,{includeHidden=false}={}){
    if(!isV2(route))return [];
    const revealed=new Set(route.revealedEdgeIds||[]);
    return route.edges.filter(edge=>edge.from===nodeId&&(includeHidden||!edge.hidden||revealed.has(edge.id)));
  }

  function successors(route,nodeId,options={}){
    return outgoingEdges(route,nodeId,options).map(edge=>findNode(route,edge.to)).filter(Boolean);
  }

  function availableNodes(route){
    if(!route||routeComplete(route))return [];
    if(route.selectedNodeId){
      const selected=selectedNode(route);
      return selected?[selected]:[];
    }
    const column=currentColumn(route);
    if(!column)return [];
    if(!isV2(route))return column.nodes||[];
    if(!route.currentNodeId)return column.nodes||[];
    const allowed=new Set(successors(route,route.currentNodeId).map(node=>node.id));
    return (column.nodes||[]).filter(node=>allowed.has(node.id));
  }

  function selectNode(route,nodeId){
    if(!route||routeComplete(route))return false;
    if(route.selectedNodeId)return route.selectedNodeId===nodeId;
    if(!availableNodes(route).some(node=>node.id===nodeId))return false;
    route.selectedNodeId=nodeId;
    return true;
  }

  function completeSelectedNode(route,outcome={}){
    const node=selectedNode(route);
    if(!node)return false;
    if(!route.completedNodeIds.includes(node.id))route.completedNodeIds.push(node.id);
    route.history.push({
      nodeId:node.id,type:node.type,act:node.act,floor:node.floor||node.act,lane:node.lane??null,
      columnIndex:route.currentColumnIndex,...outcome
    });
    route.currentNodeId=node.id;
    route.selectedNodeId=null;
    route.currentColumnIndex+=1;
    if(isV2(route))route.currentFloorIndex=Math.max(0,Math.min(route.floors.length-1,(currentFloor(route)?.id||route.floors.length)-1));
    return true;
  }

  function routeComplete(route){return Boolean(route&&route.currentColumnIndex>=(route.columns?.length||0));}

  function normalizeLegacy(raw,seed){
    if(!raw||!Array.isArray(raw.columns))return generate(seed);
    const columns=raw.columns.map((column,index)=>({
      id:String(column?.id||`column-${index}`),index,act:Number(column?.act)||1,
      nodes:(Array.isArray(column?.nodes)?column.nodes:[]).filter(node=>TYPE_META[node?.type]).map((node,optionIndex)=>({
        ...node,id:String(node.id||`legacy-${index}-${optionIndex}-${node.type}`),act:Number(node.act)||Number(column?.act)||1,
        columnIndex:index,...TYPE_META[node.type],title:String(node.title||TYPE_META[node.type].label)
      }))
    }));
    const route={
      schemaVersion:1,seed:Number(raw.seed??seed)>>>0,acts:LEGACY_ACTS.map(act=>({...act})),columns,
       currentFloorIndex:0,currentColumnIndex:Math.max(0,Math.min(columns.length,Number(raw.currentColumnIndex)||0)),
      currentNodeId:null,selectedNodeId:null,completedNodeIds:[],relicRevealedNodeIds:[],relicRevealActs:[],history:[]
    };
    route.completedNodeIds=unique(raw.completedNodeIds).filter(id=>findNode(route,id));
    const selected=findNode(route,raw.selectedNodeId);
    if(selected&&columns[route.currentColumnIndex]?.nodes?.some(node=>node.id===selected.id))route.selectedNodeId=selected.id;
    route.relicRevealedNodeIds=unique(raw.relicRevealedNodeIds).filter(id=>findNode(route,id));
    route.relicRevealActs=unique(raw.relicRevealActs).map(Number).filter(id=>id>=1&&id<=3);
    route.history=(Array.isArray(raw.history)?raw.history:[]).filter(item=>findNode(route,item?.nodeId));
    return route;
  }

  function normalizeV2(raw,seed){
    if(!Array.isArray(raw?.columns)||!Array.isArray(raw?.edges)||!Array.isArray(raw?.floors))return generate(seed);
    const columns=raw.columns.map((column,index)=>({
      id:String(column?.id||`column-${index}`),index,act:Number(column?.act)||Number(column?.floor)||1,
      floor:Number(column?.floor)||Number(column?.act)||1,floorColumnIndex:Math.max(0,Number(column?.floorColumnIndex)||0),
      preparation:Boolean(column?.preparation),bossKind:column?.bossKind||null,
      nodes:(Array.isArray(column?.nodes)?column.nodes:[]).filter(node=>TYPE_META[node?.type]).map((node,optionIndex)=>({
        ...node,id:String(node.id||`route-v2-${index}-${optionIndex}-${node.type}`),
        floor:Number(node.floor)||Number(column?.floor)||1,act:Number(node.act)||Number(column?.floor)||1,
        lane:Math.max(0,Math.min(4,Number(node.lane)||0)),columnIndex:index,
        floorColumnIndex:Math.max(0,Number(node.floorColumnIndex)||Number(column?.floorColumnIndex)||0),
        ...TYPE_META[node.type],title:String(node.title||TYPE_META[node.type].label),
        bossKind:node.bossKind||column?.bossKind||null,finalBoss:Boolean(node.finalBoss||node.bossKind==="final")
      }))
    }));
    const draft={columns};
    const nodeIds=new Set(columns.flatMap(column=>column.nodes.map(node=>node.id)));
    const edges=(Array.isArray(raw.edges)?raw.edges:[]).filter(edge=>nodeIds.has(edge?.from)&&nodeIds.has(edge?.to)).map((edge,index)=>({
      id:String(edge.id||`edge-${index}-${edge.from}-${edge.to}`),from:edge.from,to:edge.to,hidden:Boolean(edge.hidden)
    }));
    if(!columns.length||!edges.length)return generate(seed);
    const route={
      schemaVersion:SCHEMA_VERSION,seed:Number(raw.seed??seed)>>>0,
      acts:(Array.isArray(raw.acts)?raw.acts:raw.floors).map(item=>({...item})),
      floors:raw.floors.map((floor,index)=>({
        id:Number(floor.id)||index+1,title:String(floor.title||`第${index+1}层`),shortTitle:String(floor.shortTitle||floor.title||`第${index+1}层`),
        summary:String(floor.summary||""),startColumnIndex:Math.max(0,Number(floor.startColumnIndex)||0),
        endColumnIndex:Math.max(0,Number(floor.endColumnIndex)||0),columnCount:Math.max(1,Number(floor.columnCount)||1)
      })),
      columns:draft.columns,edges,
       currentFloorIndex:0,currentColumnIndex:Math.max(0,Math.min(columns.length,Number(raw.currentColumnIndex)||0)),
      currentNodeId:nodeIds.has(raw.currentNodeId)?raw.currentNodeId:null,
      selectedNodeId:null,completedNodeIds:unique(raw.completedNodeIds).filter(id=>nodeIds.has(id)),
      revealedNodeIds:unique(raw.revealedNodeIds).filter(id=>nodeIds.has(id)),
      revealedEdgeIds:unique(raw.revealedEdgeIds).filter(id=>edges.some(edge=>edge.id===id)),
      relicRevealedNodeIds:unique(raw.relicRevealedNodeIds).filter(id=>nodeIds.has(id)),
      relicRevealActs:unique(raw.relicRevealActs).map(Number).filter(id=>id>=1&&id<=3),
      history:(Array.isArray(raw.history)?raw.history:[]).filter(item=>nodeIds.has(item?.nodeId))
    };
    route.currentFloorIndex=Math.max(0,Math.min(route.floors.length-1,(currentFloor(route)?.id||1)-1));
    const selected=findNode(route,raw.selectedNodeId);
    if(selected&&availableNodes({...route,selectedNodeId:null}).some(node=>node.id===selected.id))route.selectedNodeId=selected.id;
    return route;
  }

  function normalize(raw,seed){
    if(!raw||typeof raw!=="object")return generate(seed);
    return Number(raw.schemaVersion)>=2?normalizeV2(raw,seed):normalizeLegacy(raw,seed);
  }

  function revealHiddenEdges(route,{floor=null,count=1}={}){
    if(!isV2(route))return [];
    const revealed=new Set(route.revealedEdgeIds||[]);
    const candidates=route.edges.filter(edge=>{
      if(!edge.hidden||revealed.has(edge.id))return false;
      const source=findNode(route,edge.from);
      return floor==null||source?.floor===Number(floor);
    }).sort((left,right)=>left.id.localeCompare(right.id));
    const chosen=candidates.slice(0,Math.max(0,Number(count)||0));
    route.revealedEdgeIds.push(...chosen.map(edge=>edge.id));
    route.revealedNodeIds.push(...chosen.map(edge=>edge.to));
    route.revealedEdgeIds=unique(route.revealedEdgeIds);
    route.revealedNodeIds=unique(route.revealedNodeIds);
    return chosen;
  }

  function addAdjacentEdge(route,{fromNodeId=null,maxLaneDistance=2}={}){
    if(!isV2(route))return null;
    const source=findNode(route,fromNodeId||route.currentNodeId);
    const nextColumn=route.columns[source?.columnIndex+1];
    if(!source||!nextColumn)return null;
    const connected=new Set(outgoingEdges(route,source.id).map(edge=>edge.to));
    const candidates=[...nextColumn.nodes]
      .filter(node=>!connected.has(node.id))
      .sort((left,right)=>Math.abs(left.lane-source.lane)-Math.abs(right.lane-source.lane)||left.id.localeCompare(right.id));
    const laneLimit=Math.max(1,Number(maxLaneDistance)||2);
    const target=candidates.find(node=>Math.abs(node.lane-source.lane)<=laneLimit)||candidates[0];
    if(!target)return null;
    const edge={id:`edge-relic-${source.id}-${target.id}`,from:source.id,to:target.id,hidden:false,relic:true};
    route.edges.push(edge);
    if(!route.revealedNodeIds.includes(target.id))route.revealedNodeIds.push(target.id);
    return edge;
  }

  function nodeVisibility(route,nodeId,{revealDistance=0,fullIntel=false}={}){
    const node=findNode(route,nodeId);
    if(!node)return "hidden";
    if(!isV2(route)){
      if(fullIntel||route.completedNodeIds.includes(node.id)||route.selectedNodeId===node.id)return "full";
      const distance=node.columnIndex-route.currentColumnIndex;
      return distance<=Math.max(0,revealDistance)?"full":"hidden";
    }
    if(fullIntel||route.completedNodeIds.includes(node.id)||route.selectedNodeId===node.id||
      route.revealedNodeIds.includes(node.id)||route.relicRevealedNodeIds.includes(node.id))return "full";
    const distance=node.columnIndex-route.currentColumnIndex;
    if(distance<=0)return "full";
    if(distance<=Math.max(0,Number(revealDistance)||0))return "full";
    if(distance===1)return "type";
    if(distance===2)return "risk";
    return "hidden";
  }

  function enumeratePaths(route,{limit=10000}={}){
    if(!route?.columns?.length)return [];
    if(!isV2(route))return route.columns.reduce((paths,column)=>{
      const next=[];
      for(const path of paths)for(const node of column.nodes)next.push([...path,node]);
      return next.slice(0,limit);
    },[[]]);
    const paths=[];
    const first=route.columns[0]?.nodes||[];
    function walk(node,path){
      if(paths.length>=limit)return;
      if(node.finalBoss||node.columnIndex===route.columns.length-1){paths.push([...path,node]);return;}
      for(const next of successors(route,node.id,{includeHidden:true}))walk(next,[...path,node]);
    }
    first.forEach(node=>walk(node,[]));
    return paths;
  }

  function pathDistribution(route){
    const states=new Map();
    for(const node of route.columns[0]?.nodes||[])states.set(node.id,new Map([[isCombat(node)?1:0,1]]));
    for(let columnIndex=0;columnIndex<route.columns.length-1;columnIndex++){
      const nextStates=new Map();
      for(const node of route.columns[columnIndex].nodes){
        const counts=states.get(node.id);
        if(!counts)continue;
        for(const target of successors(route,node.id,{includeHidden:true})){
          if(target.columnIndex!==columnIndex+1)continue;
          const targetCounts=nextStates.get(target.id)||new Map();
          for(const [battleCount,pathCount] of counts){
            const nextBattleCount=battleCount+(isCombat(target)?1:0);
            targetCounts.set(nextBattleCount,(targetCounts.get(nextBattleCount)||0)+pathCount);
          }
          nextStates.set(target.id,targetCounts);
        }
      }
      states.clear();
      for(const [id,counts] of nextStates)states.set(id,counts);
    }
    const distribution=new Map();
    for(const counts of states.values())for(const [battleCount,pathCount] of counts){
      distribution.set(battleCount,(distribution.get(battleCount)||0)+pathCount);
    }
    return distribution;
  }

  function validateLegacy(route){
    const issues=[];
    if(!route?.columns?.length)issues.push("route-column-count");
    const paths=enumeratePaths(route,{limit:100000});
    for(const path of paths){
      const battles=path.filter(isCombat).length;
      if(battles<6||battles>7)issues.push("battle-count");
      if(path.at(-1)?.type!=="boss")issues.push("missing-final-boss");
    }
    return {valid:issues.length===0,issues:unique(issues),paths:paths.length,schemaVersion:1};
  }

  function validate(route){
    if(!isV2(route))return validateLegacy(route);
    const issues=[];
    if(route.floors.length!==3)issues.push("floor-count");
    if(route.columns.length!==17)issues.push("route-column-count");
    const nodeIds=new Set(route.columns.flatMap(column=>column.nodes.map(node=>node.id)));
    const incoming=new Map([...nodeIds].map(id=>[id,0]));
    for(const edge of route.edges){
      const source=findNode(route,edge.from),target=findNode(route,edge.to);
      if(!source||!target){issues.push("invalid-edge-target");continue;}
      if(target.columnIndex!==source.columnIndex+1)issues.push("edge-skips-column");
      incoming.set(target.id,(incoming.get(target.id)||0)+1);
    }
    route.columns.forEach((column,columnIndex)=>column.nodes.forEach(node=>{
      if(columnIndex>0&&(incoming.get(node.id)||0)<1)issues.push("unreachable-node");
      if(columnIndex<route.columns.length-1){
        const visible=outgoingEdges(route,node.id).length;
        const nextCount=route.columns[columnIndex+1].nodes.length;
        const expectedMinimum=nextCount===1?1:2;
        if(visible<expectedMinimum||visible>4)issues.push("invalid-outdegree");
      }
    }));
    const finalNodes=route.columns.at(-1)?.nodes||[];
    if(finalNodes.length!==1||!finalNodes[0].finalBoss)issues.push("missing-final-boss");
    const midBosses=route.columns.flatMap(column=>column.nodes).filter(node=>node.bossKind==="mid");
    if(midBosses.length!==1)issues.push("missing-mid-boss");
    const distribution=pathDistribution(route);
    for(const battleCount of distribution.keys())if(battleCount<7||battleCount>9)issues.push("battle-count");
    const paths=[...distribution.values()].reduce((sum,count)=>sum+count,0);
    if(!paths)issues.push("no-complete-path");
    return {valid:issues.length===0,issues:unique(issues),paths,battleCounts:Object.fromEntries(distribution),schemaVersion:SCHEMA_VERSION};
  }

  global.GameRunRouteSystem=Object.freeze({
    SCHEMA_VERSION,TYPE_META,ACTS:LEGACY_ACTS,isV2,generate,normalize,findNode,currentColumn,currentFloor,
    availableNodes,selectedNode,selectNode,completeSelectedNode,routeComplete,outgoingEdges,successors,
    revealHiddenEdges,addAdjacentEdge,nodeVisibility,enumeratePaths,validate
  });
})(typeof window==="undefined"?globalThis:window);
