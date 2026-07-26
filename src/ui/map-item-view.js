(function createMapItemView(global){
  "use strict";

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

  global.GameMapItemView=Object.freeze({copyPicker,itemDetail});
})(window);
