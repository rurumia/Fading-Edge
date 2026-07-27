(function createMapItemView(global){
  "use strict";

  function atlasArt(frame){
    const columns=global.GameMapItemSystem?.atlasColumns||4;
    const rows=global.GameMapItemSystem?.atlasRows||4;
    return {
      image:global.GameMapItemSystem?.atlasUrl||"images/battle_map_items_atlas.png",
      grid:{columns,rows,column:frame%columns,row:Math.floor(frame/columns)}
    };
  }

  function temporaryDefinition(definition){
    return {
      role:"neutral",name:definition.name,cost:0,type:"临时战场物品",
      text:definition.description,keywords:["持续占领","触发后消耗"],art:atlasArt(definition.frame)
    };
  }

  function beastDefinition(unit,current){
    return {
      role:"neutral",name:unit.name,cost:0,type:"战场墨兽",
      text:"缓慢移动且没有攻击性。每次行动后清除附近的敌方墨迹；由来源阵营引导，但不视为普通书灵。",
      stats:{attack:current.attack,hp:`${current.hp}/${current.maxHp}`,move:current.move,paint:current.paint},
      keywords:["墨迹清除","不争抢物品"],art:atlasArt(global.GameMapItemSystem?.beastFrame||9)
    };
  }

  function copyPicker(cards){
    return `<h1>复印机</h1>
      <p>选择一张构筑卡牌。复制卡仅在本场战斗中存在，并放到牌堆顶。</p>
      <div class="map-copy-list">${cards.map(card=>`<button onclick="confirmMapItemCopy('${card.name.replaceAll("'","\\'")}')">
        <b>${card.name}</b><span>${card.type} · ${formatInk(card.cost)} 墨水</span>
      </button>`).join("")}</div>`;
  }

  function itemDetail(definition,item){
    const progress=item.claimantUnitId?`${item.progress}/${item.required}`:"未被占领";
    return `<b>${definition.name}</b><br>${definition.description}<br>持续占领：${progress}`;
  }

  function itemHoverCard(definition,item,claimant=null){
    const owner=claimant&&typeof global.ownerName==="function"?global.ownerName(claimant.owner):"";
    const footer=`<span class="card-stat"><b>占领</b> ${item.progress}/${item.required}</span>${claimant?`<span class="card-keyword">${owner} · ${claimant.name}</span>`:"<span class=\"card-keyword\">尚未占领</span>"}`;
    return global.cardVisual(temporaryDefinition(definition),{
      className:"unit-hover-game-card map-item-game-card",footerHtml:footer,costHtml:"物",roleLabel:"公共战场"
    });
  }

  function beastHoverCard(unit,current){
    const footer=`<span class="card-stat"><b>攻</b> ${current.attack}</span><span class="card-stat"><b>耐</b> ${current.hp}/${current.maxHp}</span><span class="card-stat"><b>移</b> ${current.move}</span><span class="card-stat"><b>涂</b> ${current.paint}</span><span class="card-stat"><b>盾</b> ${Math.max(0,Number(unit.shield)||0)}</span>`;
    return global.cardVisual(beastDefinition(unit,current),{
      className:"unit-hover-game-card map-item-game-card",footerHtml:footer,costHtml:"兽",
      roleLabel:typeof global.ownerName==="function"?`${global.ownerName(unit.owner)}引导`:"战场单位"
    });
  }

  global.GameMapItemView=Object.freeze({copyPicker,itemDetail,itemHoverCard,beastHoverCard,temporaryDefinition,beastDefinition});
})(window);
