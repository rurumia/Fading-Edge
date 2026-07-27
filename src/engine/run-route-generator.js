(function createRunRouteGenerator(global) {
  "use strict";

  const FLOOR_SPECS = Object.freeze([
    Object.freeze({
      id:1,title:"第一层 · 落笔层",shortTitle:"落笔层",summary:"确定第一条构筑方向。",
      columns:Object.freeze([
        Object.freeze({count:3,types:Object.freeze(["battle","battle","battle"])}),
        Object.freeze({count:4,types:Object.freeze(["event","rest","shop","event"])}),
        Object.freeze({count:3,types:Object.freeze(["battle","elite","event"])}),
        Object.freeze({count:4,types:Object.freeze(["event","shop","rest","cache"])})
      ])
    }),
    Object.freeze({
      id:2,title:"第二层 · 定界层",shortTitle:"定界层",summary:"完成第一套组合并通过中层检验。",
      columns:Object.freeze([
        Object.freeze({count:3,types:Object.freeze(["battle","emergency","battle"])}),
        Object.freeze({count:4,types:Object.freeze(["event","shop","rest","event"])}),
        Object.freeze({count:4,types:Object.freeze(["battle","elite","battle","emergency"])}),
        Object.freeze({count:3,types:Object.freeze(["battle","event","commission"])}),
        Object.freeze({count:3,types:Object.freeze(["shop","rest","cache"]),preparation:true}),
        Object.freeze({count:1,types:Object.freeze(["boss"]),bossKind:"mid"})
      ])
    }),
    Object.freeze({
      id:3,title:"第三层 · 塔心层",shortTitle:"塔心层",summary:"完成终局构筑并通过稳定试验。",
      columns:Object.freeze([
        Object.freeze({count:4,types:Object.freeze(["battle","elite","battle","emergency"])}),
        Object.freeze({count:4,types:Object.freeze(["event","shop","rest","event"])}),
        Object.freeze({count:3,types:Object.freeze(["battle","elite","battle"])}),
        Object.freeze({count:4,types:Object.freeze(["event","shop","rest","event"])}),
        Object.freeze({count:3,types:Object.freeze(["event","rest","commission"])}),
        Object.freeze({count:3,types:Object.freeze(["shop","rest","cache"]),preparation:true}),
        Object.freeze({count:1,types:Object.freeze(["boss"]),bossKind:"final"})
      ])
    })
  ]);

  const LANES = Object.freeze({
    1:Object.freeze([2]),
    2:Object.freeze([1,3]),
    3:Object.freeze([0,2,4]),
    4:Object.freeze([0,1,3,4]),
    5:Object.freeze([0,1,2,3,4])
  });

  const TITLE_POOLS = Object.freeze({
    battle:Object.freeze(["未定边界","漂移回廊","回声卷轴","失焦门厅","星轨侧廊","墨迹断层","逆写阶梯","纸月回廊"]),
    emergency:Object.freeze(["骤雨检验","坍缩页边","逆流墨井","错写回廊"]),
    elite:Object.freeze(["边界重压","静默检验","逆流守门","稳定阈值","折返锋面","过载装订"]),
    event:Object.freeze(["未命名的门廊","边界测量","雾中的空白基座","未寄出的邀请","摇晃的观测窗","反写批注","缺页会客室"]),
    shop:Object.freeze(["茜斯忒的临时商店","迁移中的货架","无灯交换所"]),
    rest:Object.freeze(["无风平台","暂稳锚室","未点燃的壁炉","低温校准间"]),
    cache:Object.freeze(["落笔锚藏","折页锚藏","未登记藏室"]),
    commission:Object.freeze(["边界委托台","待办记录页","临时测量席"]),
    boss:Object.freeze(["定界守门检验","塔心稳定试验"])
  });

  function seeded(seed) {
    let state=Number(seed)>>>0;
    return function random(){
      state=(state+0x6D2B79F5)|0;
      let value=Math.imul(state^state>>>15,1|state);
      value=value+Math.imul(value^value>>>7,61|value)^value;
      return ((value^value>>>14)>>>0)/4294967296;
    };
  }

  function shuffled(values,random){
    const result=[...values];
    for(let index=result.length-1;index>0;index--){
      const target=Math.floor(random()*(index+1));
      [result[index],result[target]]=[result[target],result[index]];
    }
    return result;
  }

  function titleFor(type,random,offset){
    const pool=TITLE_POOLS[type];
    return pool[(Math.floor(random()*pool.length)+offset)%pool.length];
  }

  function createColumns(seed,typeMeta){
    const random=seeded((Number(seed)>>>0)^0x72a4f19b);
    const columns=[];
    const floors=[];
    let globalIndex=0;
    for(const floorSpec of FLOOR_SPECS){
      const startColumnIndex=globalIndex;
      floorSpec.columns.forEach((columnSpec,floorColumnIndex)=>{
        const lanes=LANES[columnSpec.count];
        const types=columnSpec.count>1?shuffled(columnSpec.types,random):[...columnSpec.types];
        const nodes=lanes.map((lane,optionIndex)=>{
          const type=types[optionIndex];
          const meta=typeMeta[type];
          return {
            id:`route-f${floorSpec.id}-c${floorColumnIndex}-l${lane}-${type}`,
            type,floor:floorSpec.id,act:floorSpec.id,lane,columnIndex:globalIndex,floorColumnIndex,
            title:titleFor(type,random,globalIndex+optionIndex),label:meta.label,risk:meta.risk,reward:meta.reward,
            storyId:null,bossKind:columnSpec.bossKind||null,finalBoss:columnSpec.bossKind==="final",
            preparation:Boolean(columnSpec.preparation)
          };
        });
        columns.push({
          id:`floor-${floorSpec.id}-column-${floorColumnIndex}`,index:globalIndex,act:floorSpec.id,floor:floorSpec.id,
          floorColumnIndex,preparation:Boolean(columnSpec.preparation),bossKind:columnSpec.bossKind||null,nodes
        });
        globalIndex++;
      });
      floors.push({
        id:floorSpec.id,title:floorSpec.title,shortTitle:floorSpec.shortTitle,summary:floorSpec.summary,
        startColumnIndex,endColumnIndex:globalIndex-1,columnCount:floorSpec.columns.length
      });
    }
    return {columns,floors,random};
  }

  function nearestTargets(source,targets,random,count){
    return [...targets]
      .map(target=>({target,score:Math.abs(source.lane-target.lane)+random()*0.35}))
      .sort((left,right)=>left.score-right.score||left.target.id.localeCompare(right.target.id))
      .slice(0,count)
      .map(entry=>entry.target);
  }

  function connectPair(edges,fromColumn,toColumn,random,{wide=false,transition=false}={}){
    if(toColumn.nodes.length===1){
      fromColumn.nodes.forEach(source=>edges.push({id:`edge-${source.id}-${toColumn.nodes[0].id}`,from:source.id,to:toColumn.nodes[0].id,hidden:false}));
      return;
    }
    if(fromColumn.nodes.length===1&&transition){
      toColumn.nodes.forEach(target=>edges.push({id:`edge-${fromColumn.nodes[0].id}-${target.id}`,from:fromColumn.nodes[0].id,to:target.id,hidden:false}));
      return;
    }
    const incoming=new Map(toColumn.nodes.map(node=>[node.id,0]));
    fromColumn.nodes.forEach((source,index)=>{
      const count=wide&&index===0?toColumn.nodes.length:Math.min(toColumn.nodes.length,random()<0.34?3:2);
      nearestTargets(source,toColumn.nodes,random,count).forEach(target=>{
        edges.push({id:`edge-${source.id}-${target.id}`,from:source.id,to:target.id,hidden:false});
        incoming.set(target.id,incoming.get(target.id)+1);
      });
    });
    for(const target of toColumn.nodes){
      if(incoming.get(target.id)>0)continue;
      const source=[...fromColumn.nodes].sort((a,b)=>Math.abs(a.lane-target.lane)-Math.abs(b.lane-target.lane)||a.id.localeCompare(b.id))[0];
      edges.push({id:`edge-${source.id}-${target.id}`,from:source.id,to:target.id,hidden:false});
      incoming.set(target.id,1);
    }
  }

  function createEdges(columns,floors,random){
    const edges=[];
    for(let index=0;index<columns.length-1;index++){
      const fromColumn=columns[index],toColumn=columns[index+1];
      const sameFloor=fromColumn.floor===toColumn.floor;
      const firstPair=fromColumn.floorColumnIndex===0&&sameFloor;
      connectPair(edges,fromColumn,toColumn,random,{wide:firstPair,transition:!sameFloor});
    }
    for(const floor of floors){
      const pairs=[];
      for(let columnIndex=floor.startColumnIndex;columnIndex<floor.endColumnIndex;columnIndex++){
        const fromColumn=columns[columnIndex],toColumn=columns[columnIndex+1];
        if(toColumn.nodes.length===1)continue;
        for(const source of fromColumn.nodes)for(const target of toColumn.nodes){
          if(Math.abs(source.lane-target.lane)<2)continue;
          if(edges.some(edge=>edge.from===source.id&&edge.to===target.id))continue;
          pairs.push({source,target});
        }
      }
      if(pairs.length){
        const {source,target}=pairs[Math.floor(random()*pairs.length)];
        edges.push({id:`edge-hidden-${source.id}-${target.id}`,from:source.id,to:target.id,hidden:true});
      }
    }
    return edges;
  }

  function generate(seed,typeMeta){
    const normalizedSeed=Number(seed)>>>0;
    const {columns,floors,random}=createColumns(normalizedSeed,typeMeta);
    const edges=createEdges(columns,floors,random);
    return {
      schemaVersion:2,seed:normalizedSeed,
      acts:floors.map(floor=>({id:floor.id,title:floor.title,summary:floor.summary})),
      floors,columns,edges,
      currentFloorIndex:0,currentColumnIndex:0,currentNodeId:null,selectedNodeId:null,
      completedNodeIds:[],revealedNodeIds:[],revealedEdgeIds:[],relicRevealedNodeIds:[],relicRevealActs:[],history:[]
    };
  }

  global.GameRunRouteGenerator=Object.freeze({FLOOR_SPECS,generate});
})(typeof window==="undefined"?globalThis:window);
