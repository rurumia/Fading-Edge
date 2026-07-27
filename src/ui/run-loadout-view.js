(function createRunLoadoutView(global) {
  "use strict";

  const RUN_SCREEN_IDS = Object.freeze([
    "routeScreen", "anchorScreen", "cacheScreen", "commissionScreen", "room", "restScreen", "eventScreen", "shopScreen", "battle", "summaryScreen"
  ]);
  const runScreens = new Set(RUN_SCREEN_IDS);

  function currentRun() {
    return typeof outerRunState !== "undefined" ? outerRunState : null;
  }

  function currentDeck(state = currentRun()) {
    if (!state || typeof run === "undefined") return [];
    return run.decks?.[state.role] || [];
  }

  function artifactEntries(state = currentRun(), artifactFor = id => global.GameOuterLoopContent?.artifactFor(id)) {
    return (state?.artifacts || []).map((owned, index) => ({
      owned,
      index,
      definition: artifactFor(owned.id)
    })).filter(entry => entry.definition);
  }

  function previewArtifacts(state = currentRun(), artifactFor) {
    return artifactEntries(state, artifactFor).slice(0, 3);
  }

  function artifactIcon(definition, className = "", level = 1) {
    const inspect=`data-artifact-id="${definition.id}" data-artifact-level="${level}" tabindex="0"`;
    if (definition.art?.asset) {
      return `<span class="run-relic-icon ${className}" ${inspect} style="background-image:url('${definition.art.asset}');background-size:cover;background-position:center"></span>`;
    }
    const index = Number(definition.art?.index) || 0;
    return `<span class="run-relic-icon ${className}" ${inspect} style="--artifact-x:${index % 4};--artifact-y:${Math.floor(index / 4)}"></span>`;
  }

  function activeScreenId() {
    return global.document?.querySelector(".screen.active")?.id || null;
  }

  function sync(screenId = activeScreenId()) {
    const dock = global.document?.getElementById("runLoadoutDock");
    if (!dock) return false;
    global.document.querySelectorAll(".screen.has-run-loadout-dock").forEach(screen => screen.classList.remove("has-run-loadout-dock"));
    const state = currentRun();
    const visible = Boolean(state && runScreens.has(screenId));
    dock.hidden = !visible;
    global.document.body?.classList.toggle("run-loadout-active", visible);
    if (!visible) {
      close();
      return false;
    }
    global.document.getElementById(screenId)?.classList.add("has-run-loadout-dock");
    const deck = currentDeck(state);
    const artifacts = artifactEntries(state);
    const previews = artifacts.slice(0, 3);
    const roleName = typeof ROLE_NAME !== "undefined" ? ROLE_NAME[state.role] : state.role;
    dock.innerHTML = `
      <div class="run-loadout-identity"><span>本次观测</span><b>${roleName}</b></div>
      ${global.GameRunResourceView?.renderStrip(state,typeof profileState!=="undefined"?profileState:null)||""}
      <div class="run-loadout-actions">
        <button type="button" class="run-loadout-action" onclick="GameRunLoadoutView.openDeck()"><span>卡牌构筑</span><b>${deck.length}</b></button>
        <button type="button" class="run-loadout-action" onclick="GameRunLoadoutView.openArtifacts()"><span>锚印遗珍</span><b>${artifacts.length}</b></button>
        <div class="run-relic-preview" aria-label="最先获得的锚印遗珍">
          ${previews.length ? previews.map(entry => `<button type="button" title="${entry.definition.name}" aria-label="查看${entry.definition.name}" data-artifact-id="${entry.definition.id}" data-artifact-level="${entry.owned.level}" onclick="GameRunLoadoutView.openArtifacts()">${artifactIcon(entry.definition,"",entry.owned.level)}</button>`).join("") : `<span class="run-relic-empty">尚未获得</span>`}
          ${artifacts.length > 3 ? `<span class="run-relic-more" title="另有 ${artifacts.length - 3} 件">+${artifacts.length - 3}</span>` : ""}
        </div>
      </div>`;
    return true;
  }

  function showPanel(title, html, mode) {
    const overlay = global.document?.getElementById("runLoadoutOverlay");
    if (!overlay) return false;
    global.document.getElementById("runLoadoutTitle").textContent = title;
    global.document.getElementById("runLoadoutContent").innerHTML = html;
    overlay.dataset.mode = mode;
    overlay.hidden = false;
    overlay.querySelector(".run-loadout-panel-header button")?.focus();
    return true;
  }

  function openDeck() {
    const state = currentRun();
    const deck = currentDeck(state);
    if (!state) return false;
    const protectedCount = deck.filter(card => card.protected).length;
    const augment=global.GameRoleSkillAugmentationSystem?.definition(state.skillAugmentId);
    const cards = deck.map((card, index) => {
      const definition = typeof getDef === "function" ? getDef(card) : null;
      if (!definition) return "";
      const actionLogic = definition.target === "summon"
        ? global.GameSpiritActionStrategies.normalize(card.actionLogic, definition.stats?.ai || "avoid")
        : null;
      const actionDefinition = actionLogic ? global.GameSpiritActionStrategies.definition(actionLogic) : null;
      return cardVisual(definition, {
        className: "run-loadout-card",
        actions: `${actionDefinition ? `<label class="run-card-action-logic"><span>行动逻辑</span><select aria-label="${definition.name}的行动逻辑" onchange="GameRunLoadoutView.setActionLogic(${index},this.value)">${global.GameSpiritActionStrategies.options().map(option=>`<option value="${option.id}" ${option.id===actionLogic?"selected":""}>${option.name}</option>`).join("")}</select><small>${actionDefinition.description}</small></label>` : ""}<footer class="run-loadout-card-state"><span>顺位 ${index + 1}</span><span>自动优先级 ${Number(card.priority) || 0}</span><span>${card.protected ? "构筑保护" : "未保护"}</span></footer>`
      });
    }).join("");
    return showPanel("当前卡牌构筑", `
      <div class="run-skill-augment-snapshot"><span>本局技能校准 · 已锁定</span><b>${augment?.name||"标准技能"}</b><small>${augment?.description||"使用角色技能的基础规则。"}</small></div>
      <div class="run-loadout-summary"><span>${deck.length} 张卡牌</span><span>${protectedCount} 张已保护</span></div>
      <div class="run-loadout-card-grid">${cards || `<p class="run-loadout-empty">当前构筑中没有卡牌。</p>`}</div>`, "deck");
  }

  function openArtifacts() {
    const state = currentRun();
    if (!state) return false;
    const artifacts = artifactEntries(state);
    const content = artifacts.length ? artifacts.map(entry => {
      const definition = entry.definition;
      const level = Math.max(1, Number(entry.owned.level) || 1);
      return `<article class="run-relic-entry" data-artifact-id="${definition.id}" data-artifact-level="${level}" tabindex="0">
        ${artifactIcon(definition, "run-relic-detail-icon",level)}
        <div><span class="eyebrow">第 ${entry.index + 1} 件 · ${definition.rarity || "锚印"}</span><h2>${definition.name}${definition.maxLevel > 1 ? ` · ${"I".repeat(level)}` : ""}</h2><p>${definition.description}</p></div>
      </article>`;
    }).join("") : `<div class="run-loadout-empty"><b>尚未获得锚印遗珍</b><span>本次观测中获得的遗珍会按取得顺序记录在这里。</span></div>`;
    return showPanel("当前锚印遗珍", `<div class="run-relic-list">${content}</div>`, "artifacts");
  }

  function setActionLogic(index, value) {
    const state = currentRun();
    const deck = currentDeck(state);
    const card = deck[index];
    const definition = card && typeof getDef === "function" ? getDef(card) : null;
    if (!card || definition?.target !== "summon") return false;
    card.actionLogic = global.GameSpiritActionStrategies.normalize(value, definition.stats?.ai || "avoid");
    if (typeof B !== "undefined" && B?.player && B.player.role === state.role) {
      const zones = [B.player.draw, B.player.hand, B.player.discard, B.player.archiveZone].filter(Array.isArray);
      zones.flat().filter(instance => instance.name === card.name && instance.order === card.order)
        .forEach(instance => { instance.actionLogic = card.actionLogic; });
    }
    if (typeof persistOuterLoop === "function") persistOuterLoop();
    openDeck();
    return true;
  }

  function close() {
    const overlay = global.document?.getElementById("runLoadoutOverlay");
    if (!overlay || overlay.hidden) return false;
    overlay.hidden = true;
    delete overlay.dataset.mode;
    return true;
  }

  function handleBackdrop(event) {
    if (event.target === event.currentTarget) close();
  }

  global.document?.addEventListener("keydown", event => {
    if (event.key === "Escape") close();
  });

  global.GameRunLoadoutView = Object.freeze({
    RUN_SCREEN_IDS, artifactEntries, previewArtifacts, sync, openDeck, openArtifacts, setActionLogic, close, handleBackdrop
  });
  sync();
})(typeof window === "undefined" ? globalThis : window);
