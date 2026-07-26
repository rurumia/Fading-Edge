(function createDiscardSelectionView(global) {
  "use strict";

  function picker(def, instances, rule, getDef, formatInk) {
    const rows = instances.map(instance => {
      const candidate = getDef(instance);
      return `<label class="archive-choice">
        <input type="checkbox" value="${instance.id}" onchange="toggleCardDiscardPick(${instance.id},this.checked)">
        <span><b>${candidate.name}</b><small>${candidate.type} · ${formatInk(candidate.cost)} 墨水</small></span>
      </label>`;
    }).join("");
    return `<h1>弃置手牌</h1>
      <p>「${def.name}」需要弃置 ${rule.count} 张其他手牌，确认后才会正式使用。</p>
      <div class="archive-choice-list">${rows || "<p>没有可弃置的其他手牌。</p>"}</div>
      <p id="cardDiscardPickStatus" class="small">已选择 0/${rule.count}</p>
      <button id="confirmCardDiscardButton" onclick="confirmCardDiscardPick()" disabled>确认弃牌</button>
      <button onclick="cancelCardDiscardPick()">取消</button>`;
  }

  global.GameDiscardSelectionView = Object.freeze({picker});
})(window);
