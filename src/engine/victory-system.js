"use strict";

/* =========================================================
   浸润、墨井与胜负
========================================================= */

function infiltration(){
  const snap=new Map(B.cells.map(c=>[key(c.r,c),c.owner]));
  const changes=[];

  for(const c of B.cells){
    if(c.crystal)continue;
    const ns=neighbors(c);
    let p=0,e=0;
    ns.forEach(n=>{
      const o=snap.get(key(n.r,n.c));
      if(o===1)p++;else if(o===2)e++;
    });
    if(p>=5&&e<5)changes.push([c,1]);
    else if(e>=5&&p<5)changes.push([c,2]);
  }

  changes.forEach(([c,o])=>paintCell(c,o,{kind:"infiltration",source:"map"}));
  if(B.spatial?.paint)GameContinuousInfiltration.resolve(B.spatial.paint);
  if(changes.length)addLog(`浸润改变了 ${changes.length} 个格子。`,"b");
}

function updateWells(){
  B.wells.forEach(w=>{
    let surrounded=0;
    if(B.spatial?.paint&&typeof GameWellControlSystem!=="undefined"){
      const position=GameBattlefieldAdapter.cellToWorld(w.cell);
      w.ringControl=GameWellControlSystem.ringControl(B.spatial.paint,position,{regions:B.spatial.regions});
      surrounded=GameWellControlSystem.controllingOwner(w.ringControl);
    }else{
      const ns=neighbors(w.cell);
      const captureCount=Math.ceil(ns.length*.66);
      const playerCount=ns.filter(c=>c.owner===1).length;
      const enemyCount=ns.filter(c=>c.owner===2).length;
      surrounded=ns.length&&playerCount>=captureCount?1:ns.length&&enemyCount>=captureCount?2:0;
    }
    if(!surrounded){w.pending=0;return}

    if(w.owner===0){
      if(w.pending===surrounded){
        const previousOwner=w.owner;
        w.owner=surrounded;w.pending=0;
        addLog(`墨井被${ownerName(surrounded)}占领。`,"b");
        GameBattleRelicBridge?.emit(B,"wellControlChanged",{wellId:w.id,previousOwner,owner:surrounded,cause:"surrounded"});
      }else w.pending=surrounded;
    }else if(w.owner!==surrounded){
      const previousOwner=w.owner;
      w.owner=0;w.pending=surrounded;
      addLog("墨井被敌对阵营包围，转为中立。","b");
      GameBattleRelicBridge?.emit(B,"wellControlChanged",{wellId:w.id,previousOwner,owner:0,cause:"surrounded"});
    }
  });
}

function counts(){
  if(B.spatial?.paint){
    const area=B.spatial.paint.measure();
    return {p:area.player,e:area.enemy,n:area.neutral};
  }
  let p=0,e=0,n=0;
  B.cells.forEach(c=>{
    if(c.owner===1)p++;else if(c.owner===2)e++;else n++;
  });
  return {p,e,n};
}

function checkVictory(){
  if(GameElitBossSystem?.checkVictory(B)){endBattle(1,"终雨稳定性终检完成");return true}
  if(B.isElitBoss)return false;
  const c=counts();
  if(c.p>RULES.total*.8){endBattle(1,"玩家区域严格超过 80%");return true}
  if(c.e>RULES.total*.8){endBattle(2,"敌人区域严格超过 80%");return true}
  return false;
}

function settleBattle(){
  const c=counts();
  endBattle(c.p>=c.e?1:2,`第 ${B.settlementLimit} 行动面积结算`);
}

let battleResultState=null;

function battleResultMarkup(state){
  const {winner,reason,counts:c}=state;
  return `
    <div class="result-big">${winner===1?"战斗胜利":"战斗失败"}</div>
    <h3>${reason}</h3>
    <div class="battle-result-scores">
      <p>玩家：${c.p.toFixed(1)} U²（${(c.p/RULES.total*100).toFixed(2)}%）</p>
      <p>敌人：${c.e.toFixed(1)} U²（${(c.e/RULES.total*100).toFixed(2)}%）</p>
      <p>中立：${c.n.toFixed(1)} U²</p>
    </div>
    ${winner===1
      ?`<button onclick="${typeof outerRunState!=="undefined"&&outerRunState?"resolveOuterBattleResult(1)":"showRewards()"}">${B?.isBoss?"完成 Boss 战":"选择奖励"}</button>`
      :`<button onclick="${typeof outerRunState!=="undefined"&&outerRunState?"resolveOuterBattleResult(2)":"clearBattleResult();closeModal();enterRoom()"}">${typeof outerRunState!=="undefined"&&outerRunState?"结束本次观测":"返回房间地图"}</button>`}
    <button onclick="clearBattleResult();closeModal();showScreen('menu')">返回主菜单</button>
  `;
}

function showBattleResult(){
  if(!battleResultState&&B?.resultSnapshot)battleResultState=B.resultSnapshot;
  if(!battleResultState)return false;
  const dock=document.getElementById("battleResultDock");
  if(dock)dock.hidden=true;
  openModal(battleResultMarkup(battleResultState));
  document.getElementById("modal").classList.add("battle-result-open");
  return true;
}

function minimizeBattleResult(){
  const modal=document.getElementById("modal"),dock=document.getElementById("battleResultDock");
  if(!B?.ended||!battleResultState||!modal.classList.contains("battle-result-open"))return false;
  modal.classList.remove("open","battle-result-open");
  modalAction=null;
  if(typeof hideUnitHoverCard==="function")hideUnitHoverCard();
  if(dock){
    // The battlefield viewport clips children. Keep the collapsed result at page level.
    if(dock.parentElement!==document.body)document.body.appendChild(dock);
    const {winner,reason,counts:c}=battleResultState;
    dock.innerHTML=`<b>${winner===1?"战斗胜利":"战斗失败"}</b><span>${reason}</span>`+
      `<small>玩家 ${(c.p/RULES.total*100).toFixed(1)}% · 敌人 ${(c.e/RULES.total*100).toFixed(1)}%</small>`+
      `<em>点击展开结算</em>`;
    dock.hidden=false;
  }
  return true;
}

function restoreBattleResult(){
  const restored=showBattleResult();
  if(!restored&&B?.ended&&B.resultSnapshot){battleResultState=B.resultSnapshot;return showBattleResult()}
  return restored;
}

function clearBattleResult(){
  battleResultState=null;
  if(B)B.resultSnapshot=null;
  const dock=document.getElementById("battleResultDock");
  if(dock){dock.hidden=true;dock.innerHTML=""}
  document.getElementById("modal")?.classList.remove("battle-result-open");
}

function endBattle(winner,reason){
  if(B.ended)return;
  B.ended=true;B.busy=true;
  const c=counts();
  setTimeout(()=>{
    battleResultState={winner,reason,counts:c};
    B.resultSnapshot=battleResultState;
    showBattleResult();
  },300);
}

function showRewards(){
  clearBattleResult();
  const outerRewards=typeof outerRewardDefinitions==="function"?outerRewardDefinitions():null;
  const own=outerRewards?[]:shuffle(CARDS[run.role],B.rng).slice(0,2);
  const enemy=outerRewards?[]:shuffle(CARDS[opponentRole(run.role)],B.rng)
    .filter(x=>!own.some(y=>y.name===x.name)).slice(0,1);
  const rewards=outerRewards||[...own,...enemy];
  const eliteRelic=outerRewards&&typeof outerEliteArtifactRewardDefinition==="function"?outerEliteArtifactRewardDefinition():null;

  openModal(`
    <h1>${eliteRelic?"处理精英战利品":"选择一张奖励卡"}</h1>
    ${eliteRelic?eliteRelic.definition?`<section class="elite-relic-reward"><article data-artifact-id="${eliteRelic.definition.id}" data-artifact-level="${artifactRewardResultLevel(eliteRelic.definition)}" tabindex="0">${artifactIconMarkup(eliteRelic.definition,"",artifactRewardResultLevel(eliteRelic.definition))}<div><span>精英战利品 · ${artifactRewardLevelLabel(eliteRelic.definition)}</span><b>${eliteRelic.definition.name}</b><small>${eliteRelic.definition.description}</small></div></article><div class="elite-relic-actions"><button class="primary-command" onclick="claimEliteArtifactReward()">拿走</button><button onclick="declineEliteArtifactReward()">不要</button></div></section>`:`<section class="elite-relic-reward"><p class="settlement-reward">所有遗珍均已满级，可改为拿走 ${eliteRelic.reward.currency} 塔币。</p><div class="elite-relic-actions"><button class="primary-command" onclick="claimEliteArtifactReward()">收下塔币</button><button onclick="declineEliteArtifactReward()">不要</button></div></section>`:""}
    <div class="reward-grid ${eliteRelic?"reward-grid-locked":""}" ${eliteRelic?'aria-hidden="true"':""}>
      ${rewards.map(d=>cardVisual(d,{
        className:"reward-card",
        attributes:eliteRelic?'aria-disabled="true"':`onclick="takeReward('${d.name.replaceAll("'","\\'")}')" tabindex="0"`
      })).join("")}
    </div>
    ${outerRewards&&!eliteRelic?`<button class="reward-skip" onclick="skipOuterReward()">跳过奖励</button>`:""}
  `);
}

function takeReward(name){
  const d=CARD_MAP.get(name);
  if(typeof outerRunState!=="undefined"&&outerRunState?.phase==="reward"){
    completeOuterReward(name);
    return;
  }
  const deck=run.decks[run.role];
  deck.push(makeInstance(d,deck.length));
  run.rewards++;run.battles++;
  clearBattleResult();closeModal();enterRoom();
}

