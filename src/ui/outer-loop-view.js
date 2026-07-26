"use strict";

const OUTER_PROFILE_KEY = "fading-edge.profile.v1";
const OUTER_RUN_KEY = "fading-edge.run.v1";

const OUTER_CONTENT = GameOuterLoopContent;
const NARRATIVE_KNOWLEDGE = GameNarrativeKnowledgeSystem;
const OUTER_EVENTS = [...OUTER_CONTENT.storyEvents, ...OUTER_CONTENT.genericEvents, ...OUTER_CONTENT.roleEvents, ...(OUTER_CONTENT.relicEvents || [])];

let profileState = loadOuterProfile();
let outerRunState = loadOuterRun();
let pendingFoundationChapterId = null;
let pendingFoundationContinuation = null;
let activeNarrativeSession = null;
let activeNarrativeEntry = null;
let activeNarrativeOptions = null;
let narrativeAutoTimer = 0;

function safeStorageRead(key) {
  try { return JSON.parse(localStorage.getItem(key) || "null"); }
  catch { return null; }
}

function safeStorageWrite(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

const manualSaveManager = GameSaveSystem.createManager({storage: localStorage});

const PRESENTATION_OPTION_LABELS={
  colorPattern:"色觉辅助纹理",strongBoundaries:"强化阵营边界",reducedFlashing:"降低闪烁",
  vibration:"操作震动",motionBlur:"动态模糊",reducedMotion:"减少动态"
};
const BINDING_LABELS={endTurn:"结束回合",cancel:"取消 / 暂停",centerField:"战场居中",frenzyStep:"执行狂热行动",
  slower:"降低速度",faster:"提高速度",targetUp:"目标上移",targetDown:"目标下移",targetLeft:"目标左移",targetRight:"目标右移",confirmTarget:"确认目标",
  card1:"手牌 1",card2:"手牌 2",card3:"手牌 3",card4:"手牌 4",card5:"手牌 5"};
const BINDING_CODES=["Enter","Escape","Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","KeyF","KeyN","BracketLeft","BracketRight","Digit1","Digit2","Digit3","Digit4","Digit5","KeyQ","KeyE","KeyR"];

function openPresentationSettings(){
  const settings=GamePresentationSettingsSystem.normalize(profileState.presentationSettings);
  const speedButtons=GamePresentationSettingsSystem.SPEEDS.map(value=>`<button class="${settings.battleSpeed===value?"selected":""}" aria-pressed="${settings.battleSpeed===value}" onclick="updatePresentationOption('battleSpeed',${value})">${value}×</button>`).join("");
  const frenzy=[['continuous','连续推进'],['step','逐行动确认'],['fast','快速结算']].map(([value,label])=>`<button class="${settings.frenzyMode===value?"selected":""}" aria-pressed="${settings.frenzyMode===value}" onclick="updatePresentationOption('frenzyMode','${value}')">${label}</button>`).join("");
  const toggles=Object.entries(PRESENTATION_OPTION_LABELS).map(([key,label])=>`<label class="accessibility-toggle"><input type="checkbox" ${settings[key]?"checked":""} onchange="updatePresentationOption('${key}',this.checked)"><span>${label}</span></label>`).join("");
  const bindings=Object.entries(BINDING_LABELS).map(([action,label])=>`<label><span>${label}</span><select onchange="remapPresentationAction('${action}',this.value)">${BINDING_CODES.map(code=>`<option value="${code}" ${settings.bindings[action]===code?"selected":""}>${code}</option>`).join("")}</select></label>`).join("");
  openModal(`<div class="presentation-settings"><p class="eyebrow">发布候选辅助功能</p><h1>辅助与演出设置</h1><section><h2>演算速度</h2><div class="segmented-setting">${speedButtons}</div><h2>狂热推进</h2><div class="segmented-setting">${frenzy}</div><label class="range-setting"><span>界面字号</span><select onchange="updatePresentationOption('fontScale',Number(this.value))">${GamePresentationSettingsSystem.FONT_SCALES.map(value=>`<option value="${value}" ${settings.fontScale===value?"selected":""}>${Math.round(value*100)}%</option>`).join("")}</select></label></section><section><h2>视觉与反馈</h2><div class="accessibility-grid">${toggles}</div></section><section><h2>剧情播放</h2><label class="accessibility-toggle"><input type="checkbox" ${settings.narrativeAutoPlay?"checked":""} onchange="updatePresentationOption('narrativeAutoPlay',this.checked)"><span>默认自动播放</span></label></section><section><h2>按键重映射</h2><div class="binding-grid">${bindings}</div></section><footer><button onclick="closeModal()">完成</button></footer></div>`);
}

function updatePresentationOption(key,value){
  profileState.presentationSettings=GamePresentationSettingsSystem.normalize({...profileState.presentationSettings,[key]:value});
  applyPresentationSettings(profileState.presentationSettings);
  openPresentationSettings();
}

function remapPresentationAction(action,code){
  profileState.presentationSettings=GamePresentationSettingsSystem.remap(profileState.presentationSettings,action,code);
  applyPresentationSettings(profileState.presentationSettings);
  openPresentationSettings();
}

function outerRuntimeSnapshot() {
  return {
    role: run.role,
    opponentRole: run.opponentRole,
    protocol: run.protocol,
    cycleComplete: Boolean(run.cycleComplete),
    decks: Object.fromEntries(ROLE_IDS.map(id => [id, id === run.role ? serializeDeck(id) : []]))
  };
}

function openSaveManager() {
  const slots = manualSaveManager.list();
  openModal(`<div class="save-manager"><p class="eyebrow">本地存档</p><h1>存档管理</h1><div class="save-slot-list">
    ${slots.map(item => `<section class="save-slot"><div><b>槽位 ${item.slot}${item.recoveredFromBackup?" · 已从备份恢复":""}</b><span>${item.empty ? "空存档" : `${new Date(item.savedAt).toLocaleString("zh-CN")} · ${item.role ? ROLE_NAME[item.role] : "大厅"} · ${item.runs} 次观测`}</span></div>
      <div><button onclick="writeManualSave(${item.slot})">${item.empty ? "保存" : "覆盖"}</button><button ${item.empty ? "disabled" : ""} onclick="loadManualSave(${item.slot})">读取</button><button ${item.empty ? "disabled" : ""} onclick="deleteManualSave(${item.slot})">删除</button></div></section>`).join("")}
    </div><button onclick="closeModal()">关闭</button></div>`);
}

function writeManualSave(slot) {
  persistOuterLoop();
  manualSaveManager.save(slot, {profile: profileState, run: outerRunState, runtime: outerRuntimeSnapshot()});
  openSaveManager();
}

function loadManualSave(slot) {
  const saved = manualSaveManager.load(slot);
  if (!saved) return;
  profileState = GameOuterLoopSystem.normalizeProfile(saved.profile, ROLE_IDS);
  outerRunState = GameOuterLoopSystem.normalizeRun(saved.run, ROLE_IDS);
  resetRuntimeRun();
  if (outerRunState) restoreRuntimeFromOuterRun();
  else if (saved.runtime?.role && ROLE_IDS.includes(saved.runtime.role)) {
    run.role = saved.runtime.role;
    run.protocol = saved.runtime.protocol || GameOuterLoopSystem.DEFAULT_PROTOCOL;
    run.decks[run.role] = hydrateDeck(run.role, saved.runtime.decks?.[run.role]);
    run.cycleComplete = Boolean(saved.runtime.cycleComplete);
  }
  persistOuterLoop();
  closeModal();
  if (outerRunState) continueOuterJourney();
  else showScreen("menu");
}

function deleteManualSave(slot) {
  manualSaveManager.remove(slot);
  openSaveManager();
}

function confirmNewGame() {
  openModal(`<div class="confirm-new-game"><p class="eyebrow">重新开始</p><h1>清空当前进度？</h1><p>这会清除自动存档中的永久档案、当前观测和卡组状态。三个手动存档槽不会被删除。</p><div class="modal-actions"><button onclick="closeModal()">取消</button><button class="danger-command" onclick="startNewGame()">确认从头开始</button></div></div>`);
}

function startNewGame() {
  safeStorageWrite(OUTER_PROFILE_KEY, null);
  safeStorageWrite(OUTER_RUN_KEY, null);
  profileState = GameOuterLoopSystem.createProfile(ROLE_IDS);
  outerRunState = null;
  resetRuntimeRun();
  closeModal();
  updateMainMenuState();
  showScreen("menu");
}

function loadOuterProfile() {
  return GameOuterLoopSystem.normalizeProfile(safeStorageRead(OUTER_PROFILE_KEY), ROLE_IDS);
}

function loadOuterRun() {
  return GameOuterLoopSystem.normalizeRun(safeStorageRead(OUTER_RUN_KEY), ROLE_IDS);
}

function serializeDeck(role = run.role) {
  return (run.decks[role] || []).map(card => ({
    name: card.name,
    priority: Number(card.priority) || 0,
    protected: Boolean(card.protected),
    order: Number(card.order) || 0,
    actionLogic: card.actionLogic || null
  }));
}

function hydrateDeck(role, data) {
  const source = Array.isArray(data) && data.length ? data : CARDS[role].map(card => ({name: card.name}));
  return source.map((saved, index) => {
    const def = CARD_MAP.get(saved.name) || CARDS[role][index % CARDS[role].length];
    const instance = makeInstance(def, index);
    instance.priority = Number(saved.priority) || 0;
    instance.protected = Boolean(saved.protected);
    instance.actionLogic = def.target === "summon"
      ? GameSpiritActionStrategies.normalize(saved.actionLogic, def.stats?.ai || "avoid")
      : null;
    instance.order = index;
    return instance;
  });
}

function persistOuterLoop() {
  if (outerRunState && run.role === outerRunState.role) outerRunState.deck = serializeDeck();
  safeStorageWrite(OUTER_PROFILE_KEY, profileState);
  safeStorageWrite(OUTER_RUN_KEY, outerRunState);
  updateMainMenuState();
  window.GameRunLoadoutView?.sync();
}

function resetRuntimeRun() {
  run.role = null;
  run.opponentRole = null;
  run.protocol = GameOuterLoopSystem.DEFAULT_PROTOCOL;
  run.decks = Object.fromEntries(ROLE_IDS.map(id => [id, []]));
  run.rewards = 0;
  run.battles = 0;
  run.cycleComplete = false;
}

function beginOuterJourney() {
  if (outerRunState && outerRunState.phase !== "hall") {
    continueOuterJourney();
    return;
  }
  outerRunState = null;
  safeStorageWrite(OUTER_RUN_KEY, null);
  resetRuntimeRun();
  showScreen("roles");
  const chapter = GameTowerFoundationSystem.next(profileState,"prologue");
  if (chapter) openFoundationChapter(chapter);
}

function openFoundationChapter(chapter, continuation = null) {
  if (!chapter) return false;
  pendingFoundationChapterId = chapter.id;
  pendingFoundationContinuation = continuation;
  openNarrativePlayback({...chapter,speaker:chapter.eyebrow},{asset:chapter.asset,assetPosition:chapter.assetPosition,
    progress:`${chapter.order} / ${GameTowerFoundationContent.chapters.length}`,finishLabel:"记入档案",onFinish:completeFoundationChapter});
  return true;
}

function openNarrativePlayback(entry,options={}){
  clearTimeout(narrativeAutoTimer);
  activeNarrativeEntry=entry;
  activeNarrativeOptions=options;
  activeNarrativeSession=GameNarrativePlaybackSystem.create(entry,{read:Boolean(options.read)});
  renderNarrativePlayback();
}

function cancelNarrativeAutoPlayback(){clearTimeout(narrativeAutoTimer)}

function renderNarrativePlayback(){
  if(!activeNarrativeSession||!activeNarrativeEntry)return;
  const options=activeNarrativeOptions||{},complete=GameNarrativePlaybackSystem.complete(activeNarrativeSession);
  const auto=Boolean(profileState.presentationSettings?.narrativeAutoPlay);
  openModal(`<article class="foundation-chapter narrative-playback">${options.asset?`<img src="${options.asset}" alt="" style="object-position:${options.assetPosition||"center"}">`:""}<div><p class="eyebrow">${activeNarrativeEntry.eyebrow||activeNarrativeEntry.speaker||"法师塔记录"}</p><h1>${activeNarrativeEntry.title}</h1><div class="narrative-line-history" aria-live="polite">${GameNarrativePlaybackSystem.visible(activeNarrativeSession).map(line=>`<p>${line}</p>`).join("")}</div><details><summary>本段摘要</summary><p>${GameNarrativePlaybackSystem.summary(activeNarrativeEntry)}</p></details><footer><span>${options.progress||`${activeNarrativeSession.cursor} / ${activeNarrativeSession.lines.length}`}</span><div class="narrative-controls"><button onclick="openNarrativeHistory()">历史</button><button onclick="toggleNarrativeAuto()">${auto?"停止自动":"自动播放"}</button>${complete?`<button class="primary-command" onclick="finishActiveNarrative()">${options.finishLabel||"关闭"}</button>`:`<button onclick="skipActiveNarrative()">跳过</button><button class="primary-command" onclick="advanceActiveNarrative()">继续</button>`}</div></footer></div></article>`);
  if(auto&&!complete){
    clearTimeout(narrativeAutoTimer);
    narrativeAutoTimer=setTimeout(advanceActiveNarrative,profileState.presentationSettings.narrativeDelay||2200);
  }
}

function advanceActiveNarrative(){
  clearTimeout(narrativeAutoTimer);
  if(GameNarrativePlaybackSystem.advance(activeNarrativeSession))renderNarrativePlayback();
}

function skipActiveNarrative(){GameNarrativePlaybackSystem.skip(activeNarrativeSession);renderNarrativePlayback()}
function toggleNarrativeAuto(){
  profileState.presentationSettings=GamePresentationSettingsSystem.normalize({...profileState.presentationSettings,narrativeAutoPlay:!profileState.presentationSettings?.narrativeAutoPlay});
  applyPresentationSettings(profileState.presentationSettings);renderNarrativePlayback();
}
function finishActiveNarrative(){
  clearTimeout(narrativeAutoTimer);
  profileState.narrativeHistory=GameNarrativePlaybackSystem.appendHistory(profileState.narrativeHistory,activeNarrativeEntry);
  const finish=activeNarrativeOptions?.onFinish;
  if(typeof finish==="function")finish();else{persistOuterLoop();closeModal();}
}
function openNarrativeHistory(){
  clearTimeout(narrativeAutoTimer);
  const rows=(profileState.narrativeHistory||[]).slice().reverse();
  openModal(`<div class="narrative-history"><p class="eyebrow">永久档案</p><h1>剧情历史</h1><div>${rows.length?rows.map(item=>`<section><b>${item.title}</b><span>${item.speaker}</span><p>${item.summary}</p></section>`).join(""):"<p>尚无已完成的剧情记录。</p>"}</div><button onclick="${activeNarrativeSession?"renderNarrativePlayback()":"closeModal()"}">${activeNarrativeSession?"返回当前剧情":"关闭"}</button></div>`);
}

function completeFoundationChapter() {
  const chapterId = pendingFoundationChapterId;
  const continuation = pendingFoundationContinuation;
  if (!chapterId || !GameTowerFoundationSystem.complete(profileState,chapterId)) return;
  pendingFoundationChapterId = null;
  pendingFoundationContinuation = null;
  persistOuterLoop();
  closeModal();
  if (typeof continuation === "function") continuation();
}

function updateMainMenuState() {
  const continueButton = document.getElementById("continueRunButton");
  const profile = document.getElementById("menuProfileSummary");
  if (continueButton) {
    continueButton.hidden = !outerRunState || outerRunState.phase === "hall";
    continueButton.textContent = outerRunState?.phase === "battle" ? "继续当前战斗" : "继续本次观测";
  }
  if (profile) {
    profile.textContent = `存在锚点 ${profileState.resources.anchors} · 研究 ${profileState.resources.research} · 残页 ${profileState.resources.fragments} · 已完成观测 ${profileState.stats.runs} 次`;
  }
}

function outerOnRoleChosen(role) {
  if (outerRunState && outerRunState.role !== role) return;
  run.protocol = profileState.unlockedProtocols.includes(run.protocol)
    ? run.protocol
    : GameOuterLoopSystem.DEFAULT_PROTOCOL;
  renderProtocolSelection();
}

function renderProtocolSelection() {
  const root = document.getElementById("protocolOptions");
  if (!root) return;
  root.innerHTML = OUTER_CONTENT.availableProtocols(run.role, profileState.unlockedProtocols).map(protocol => {
    const unlocked = protocol.unlocked;
    const selected = run.protocol === protocol.id;
    return `<button type="button" class="protocol-option ${selected ? "selected" : ""}"
      ${unlocked ? `onclick="selectStartProtocol('${protocol.id}')"` : "disabled"}
      aria-pressed="${selected}">
      <b>${protocol.name}${unlocked ? "" : " · 未解锁"}</b>
      <span>${protocol.description}</span>
    </button>`;
  }).join("");
}

function selectStartProtocol(protocolId) {
  if (!profileState.unlockedProtocols.includes(protocolId)) return;
  run.protocol = protocolId;
  renderProtocolSelection();
}

function enterMageHall() {
  if (!run.role || !run.decks[run.role]?.length) return;
  showScreen("hall");
  renderMageHall();
}

function renderMageHall() {
  const role = run.role ? roleDef(run.role) : null;
  const portrait = document.getElementById("hallRolePortrait");
  if (portrait) portrait.innerHTML = role ? rolePortrait(role.id, "hall-portrait") : "";
  document.getElementById("hallRoleName").textContent = role?.name || "尚未选择角色";
  document.getElementById("hallProtocol").textContent = OUTER_CONTENT.protocolFor(run.protocol).name;
  document.getElementById("hallAnchors").textContent = profileState.resources.anchors;
  document.getElementById("hallMemory").textContent = role ? profileState.memories[role.id] || 0 : 0;
  document.getElementById("hallResearch").textContent = profileState.resources.research;
  document.getElementById("hallFragments").textContent = profileState.resources.fragments;
  const foundation = GameTowerFoundationSystem.progress(profileState);
  document.getElementById("foundationObjective").textContent = foundation.objective.title;
  document.getElementById("foundationObjectiveDetail").textContent = foundation.objective.detail;
  document.getElementById("foundationProgress").textContent = `${foundation.completed} / ${foundation.total}`;
  const trace = GameTraceEvidenceSystem.progress(profileState);
  document.getElementById("traceObjective").textContent = trace.objective.title;
  document.getElementById("traceObjectiveDetail").textContent = trace.objective.detail;
  document.getElementById("traceProgress").textContent = `${trace.completed} / ${trace.total}`;
  const selfProof=GameSelfProofSystem.progress(profileState);
  document.getElementById("selfProofObjective").textContent=selfProof.objective.title;
  document.getElementById("selfProofObjectiveDetail").textContent=selfProof.objective.detail;
  document.getElementById("selfProofProgress").textContent=`${selfProof.completed} / ${selfProof.total}`;
  document.getElementById("genesisBlueprintButton").hidden=profileState.selfProof?.genesisProject?.status!=="planned";
  renderObservationSettings();
  document.getElementById("hallFacilityGrid").innerHTML = OUTER_CONTENT.facilities.map(def => {
    const level = profileState.facilities[def.id] || 0;
    return `<button type="button" class="hall-facility ${level ? "repaired" : ""}" onclick="openHallFacility('${def.id}')"><img src="${def.asset}" alt=""><span><b>${def.name}</b><small>${level ? `等级 ${level} · ${def.levels[level - 1]}` : "等待建设"}</small></span></button>`;
  }).join("");
  const start = document.getElementById("hallStartButton");
  start.textContent = outerRunState && outerRunState.phase !== "hall"
    ? "继续本次观测"
    : run.cycleComplete ? "开始下一次观测" : "开始本次观测";
  const rooms = document.getElementById("hallRoomSummary");
  rooms.innerHTML = OUTER_CONTENT.rooms.map(room => {
    const stage = GameOuterProgressionSystem.roomStage(profileState, room.id);
    const view = NARRATIVE_KNOWLEDGE.roomPresentation(profileState, room, ROLE_NAME[room.id]);
    const stageName = view.identityKnown ? room.stages[stage - 1] : view.stageName;
    return `<button type="button" class="room-stage-${stage}" onclick="openHallRoom('${room.id}')"><b>${view.name}</b><small>${view.organization} · ${stageName}</small></button>`;
  }).join("");
}

function renderObservationSettings() {
  const settings = {...GameTraceEvidenceSystem.normalizeSettings(profileState.observationSettings, profileState),
    challengeDepth:GameObservationChallengeSystem.normalizeDepth(profileState,profileState.observationSettings?.challengeDepth)};
  profileState.observationSettings = settings;
  const modeRoot = document.getElementById("observationModeOptions");
  const depthRoot = document.getElementById("observationDepthOptions");
  if (modeRoot) modeRoot.innerHTML = GameTraceEvidenceSystem.MODES.map(item => `
    <button type="button" class="${settings.mode === item.id ? "selected" : ""}" aria-pressed="${settings.mode === item.id}"
      onclick="selectObservationSetting('mode','${item.id}')"><b>${item.name}</b><span>${item.description}</span></button>`).join("");
  if (depthRoot) depthRoot.innerHTML = GameTraceEvidenceSystem.availableDepths(profileState).map(item => `
    <button type="button" class="${settings.depth === item.id ? "selected" : ""}" aria-pressed="${settings.depth === item.id}"
      ${item.unlocked ? `onclick="selectObservationSetting('depth','${item.id}')"` : "disabled"}><b>${item.name}${item.unlocked ? "" : " · 未解锁"}</b><span>${item.description}</span></button>`).join("");
  const challenge=document.getElementById("challengeDepthInput");
  if(challenge){challenge.value=settings.challengeDepth;challenge.disabled=!GameObservationChallengeSystem.unlocked(profileState);}
  previewChallengeDepth(settings.challengeDepth);
}

function selectObservationSetting(kind, value) {
  const candidate = {...profileState.observationSettings, [kind]: value};
  const normalized = GameTraceEvidenceSystem.normalizeSettings(candidate, profileState);
  if (normalized[kind] !== value) return false;
  profileState.observationSettings = {...normalized,challengeDepth:profileState.observationSettings?.challengeDepth||0};
  persistOuterLoop();
  renderMageHall();
  return true;
}

function previewChallengeDepth(value){
  const depth=GameObservationChallengeSystem.clampDepth(value);
  const label=document.getElementById("challengeDepthValue");
  if(label)label.textContent=depth;
}

function selectChallengeDepth(value){
  const depth=GameObservationChallengeSystem.normalizeDepth(profileState,value);
  profileState.observationSettings={...profileState.observationSettings,challengeDepth:depth};
  persistOuterLoop();
  renderObservationSettings();
  return depth;
}

function openChallengeArchive(){
  const challenge=GameObservationChallengeSystem;
  const depth=profileState.observationSettings?.challengeDepth||0;
  const weekly=challenge.weeklySeed();
  openModal(`<div class="challenge-archive"><p class="eyebrow">离线挑战 · 每周 seed ${weekly}</p><h1>观测深度 ${depth}</h1><div class="challenge-rule-list">${challenge.RULES.map(rule=>`<section class="${rule.depth<=depth?"active":""}"><b>${rule.depth} · ${rule.name}</b><span>${rule.description}</span>${rule.conflicts.length?`<small>冲突：${rule.conflicts.join("、")}</small>`:""}</section>`).join("")}</div><h2>固定残局</h2><div class="puzzle-list">${challenge.PUZZLES.map(item=>`<section><b>${item.name}</b><span>${item.objective}</span><small>${item.role==="common"?"通用":ROLE_NAME[item.role]} · ${item.turns} 次行动</small></section>`).join("")}</div><button onclick="closeModal()">关闭</button></div>`);
}

function openHallFacility(facilityId) {
  const def = OUTER_CONTENT.facilityFor(facilityId);
  if (!def) return;
  const level = profileState.facilities[facilityId] || 0;
  const cost = GameOuterProgressionSystem.facilityCost(profileState, facilityId);
  const action = facilityId === "centralHall" && level ? `<button onclick="openSaveManager()">存档管理</button>`
    : facilityId === "battleSandbox" && level ? `<button onclick="openBattleArchive()">战斗档案</button>`
    : facilityId === "aetherRefinery" && level ? `<button ${profileState.resources.research < 2 ? "disabled" : ""} onclick="convertHallResearch()">2 研究 → ${10 + (level - 1) * 2} 锚点</button>` : "";
  openModal(`<div class="facility-detail"><img src="${def.asset}" alt="${def.name}"><div><p class="eyebrow">设施等级 ${level} / ${def.maxLevel}</p><h1>${def.name}</h1><ol>${def.levels.map((text, index) => `<li class="${index < level ? "unlocked" : ""}">${index < level ? "已启用" : `等级 ${index + 1}`} · ${text}</li>`).join("")}</ol><p>升级资源：存在锚点 ${profileState.resources.anchors}</p><div class="modal-actions"><button onclick="closeModal()">关闭</button>${action}${cost == null ? "<button disabled>已满级</button>" : `<button ${profileState.resources.anchors < cost ? "disabled" : ""} onclick="upgradeHallFacility('${facilityId}')">升级 · ${cost} 锚点</button>`}</div></div></div>`);
}

function openGenesisBlueprint(){
  if(profileState.selfProof?.genesisProject?.status!=="planned")return false;
  const blueprint=GameSelfProofContent.BLUEPRINT;
  openModal(`<div class="genesis-blueprint"><img class="genesis-blueprint-art" src="${blueprint.asset}" alt=""><p class="eyebrow">${blueprint.status} · 后续工程入口</p><h1>${blueprint.name}</h1><p>当前只确认项目边界，不代表引擎已经建造或启动。</p><h2>已确认方向</h2><ul>${blueprint.confirmed.map(item=>`<li>${item}</li>`).join("")}</ul><h2>未知模块</h2><ul>${blueprint.unknown.map(item=>`<li>${item}</li>`).join("")}</ul><h2>未来工程位</h2><div class="blueprint-slots">${blueprint.futureSlots.map(item=>`<span>${item} · 空白</span>`).join("")}</div><button onclick="closeModal()">关闭蓝图</button></div>`);
  return true;
}

function upgradeHallFacility(facilityId) {
  if (!GameOuterProgressionSystem.upgradeFacility(profileState, facilityId)) return;
  persistOuterLoop();
  renderMageHall();
  openHallFacility(facilityId);
}

function convertHallResearch() {
  if (!GameOuterProgressionSystem.convertResearch(profileState)) return;
  persistOuterLoop();
  renderMageHall();
  openHallFacility("aetherRefinery");
}

function openBattleArchive() {
  const rows = profileState.battleArchive.slice().reverse();
  openModal(`<div class="battle-archive-view"><p class="eyebrow">战场沙盘</p><h1>最近战斗档案</h1><div class="battle-archive-list">${rows.length ? rows.map(item => `<div><b>${ROLE_NAME[item.role]} 对 ${ROLE_NAME[item.opponentId]}</b><span>${item.won ? "胜利" : "失败"} · seed ${item.seed}</span></div>`).join("") : "<p>尚无战斗记录。</p>"}</div><button onclick="closeModal()">关闭</button></div>`);
}

function formalArchiveTabs(active){
  return `<nav class="formal-archive-tabs">${[["runs","观测复盘"],["codex","图鉴"],["achievements","成就"],["challenges","挑战记录"],["story","剧情回看"]].map(([id,label])=>`<button class="${active===id?"selected":""}" onclick="openFormalArchive('${id}')">${label}</button>`).join("")}</nav>`;
}

function openFormalArchive(tab="runs"){
  GameFormalArchiveSystem.evaluateAchievements(profileState);
  persistOuterLoop();
  const progress=GameFormalArchiveSystem.progress(profileState);
  let body="";
  if(tab==="runs"){
    const rows=(profileState.runArchive||[]).slice().reverse();
    body=`<div class="formal-run-list">${rows.length?rows.map(item=>`<button onclick="openArchivedRun('${item.id}')"><span><b>${ROLE_NAME[item.role]||item.role} · ${item.outcome==="victory"?"观测完成":"观测中断"}</b><small>seed ${item.seed} · 深度 ${item.challengeDepth} · ${item.battleCount} 战</small></span><strong>${item.endingId?GameSelfProofContent.endingFor(item.endingId)?.name||item.endingId:"查看"}</strong></button>`).join(""):"<p>完成一次观测后，这里会保存路线、构筑与战斗结果。</p>"}</div>`;
  }else if(tab==="codex"){
    const seenRoles=new Set((profileState.battleArchive||[]).flatMap(item=>[item.role,item.opponentId]));
    const cards=ROLE_IDS.flatMap(role=>(CARDS[role]||[]).map(card=>({role,card,seen:seenRoles.has(role)})));
    const discoveredEvents=new Set(profileState.discoveredEventIds||[]);
    const knownEventCount=OUTER_EVENTS.filter(item=>discoveredEvents.has(item.id)).length;
    body=`<div class="codex-summary"><span>角色 ${seenRoles.size} / ${ROLE_IDS.length}</span><span>卡牌 ${cards.filter(item=>item.seen).length} / ${cards.length}</span><span>遗珍 ${profileState.ownedArtifacts.length} / ${OUTER_CONTENT.artifacts.length}</span><span>事件 ${knownEventCount} / ${OUTER_EVENTS.length}</span></div><div class="codex-restoration"><span>残页可用于恢复一项尚未发现的事件记录。当前残页：${profileState.resources.fragments}</span><button ${profileState.resources.fragments<1||knownEventCount>=OUTER_EVENTS.length?"disabled":""} onclick="restoreFormalEventRecord()">消耗 1 残页复原</button></div><h2>角色与检验</h2><div class="codex-grid codex-role-grid">${ROLE_IDS.map(role=>`<section class="${seenRoles.has(role)?"seen":"locked"}"><b>${seenRoles.has(role)?ROLE_NAME[role]:"未登记角色"}</b><span>${seenRoles.has(role)?`${CARDS[role].length} 张卡牌 · 角色检验「${GameChapterBossSystem.forRole(role)?.name}」`:"在正式观测中相遇后登记"}</span></section>`).join("")}</div><h2>卡牌记录</h2><div class="codex-grid codex-card-grid">${cards.map(({role,card,seen})=>`<section class="${seen?"seen":"locked"}"><b>${seen?card.name:"未登记卡牌"}</b><span>${seen?`${ROLE_NAME[role]} · ${card.cost/2} 墨水 · ${card.type}<br>${card.text}`:"与对应角色交战后登记"}</span></section>`).join("")}</div><h2>锚印遗珍</h2><div class="codex-grid codex-artifact-grid">${OUTER_CONTENT.artifacts.map(item=>{const seen=profileState.ownedArtifacts.includes(item.id);return `<section class="${seen?"seen":"locked"}"><b>${seen?item.name:"未登记遗珍"}</b><span>${seen?`${item.rarity||"记录"} · ${item.description}`:"通过事件、精英或商店取得后登记"}</span></section>`}).join("")}</div><h2>事件记录</h2><div class="codex-grid codex-event-grid">${OUTER_EVENTS.map(item=>{const seen=discoveredEvents.has(item.id);return `<section class="${seen?"seen":"locked"}"><b>${seen?item.title:"未复原事件"}</b><span>${seen?item.copy:"完成该事件，或消耗残页复原记录"}</span></section>`}).join("")}</div>`;
  }else if(tab==="achievements"){
    body=`<div class="archive-counts"><span>已完成 ${progress.unlocked} / ${progress.total}</span></div><div class="achievement-grid">${progress.rows.map(item=>`<section class="${item.unlocked?"unlocked":"locked"}"><b>${item.unlocked?item.name:"未完成记录"}</b><span>${item.description}</span></section>`).join("")}</div>`;
  }else if(tab==="challenges"){
    const rows=(profileState.challengeRecords||[]).slice().reverse();
    body=`<div class="challenge-record-list">${rows.length?rows.map(item=>`<section><b>观测深度 ${item.depth} · ${item.won?"完成":"中断"}</b><span>${ROLE_NAME[item.role]} · seed ${item.seed}</span><small>${new Date(item.completedAt).toLocaleString("zh-CN")}</small></section>`).join(""):"<p>以挑战深度 1-10 完成或中断观测后生成记录。</p>"}</div><button onclick="openChallengeArchive()">查看规则与固定残局</button>`;
  }else{
    const rows=(profileState.narrativeHistory||[]).slice().reverse();
    body=`<div class="narrative-history"><div>${rows.length?rows.map(item=>`<section><b>${item.title}</b><span>${item.speaker}</span><p>${item.summary}</p></section>`).join(""):"<p>尚无已完成剧情记录。</p>"}</div></div>`;
  }
  openModal(`<div class="formal-archive"><p class="eyebrow">法师塔正式档案台</p><h1>观测、图鉴与证明</h1>${formalArchiveTabs(tab)}<div class="formal-archive-body">${body}</div><button onclick="closeModal()">关闭档案台</button></div>`);
}

function restoreFormalEventRecord(){
  const restored=GameFormalArchiveSystem.restoreEventRecord(profileState,OUTER_EVENTS.map(item=>item.id));
  if(!restored)return false;
  persistOuterLoop();openFormalArchive("codex");return true;
}

function openArchivedRun(runId){
  const item=GameFormalArchiveSystem.runFor(profileState,runId);if(!item)return;
  const losses=item.battleHistory.filter(row=>!row.won).length;
  openModal(`<div class="archived-run-detail"><p class="eyebrow">观测复盘 · seed ${item.seed}</p><h1>${ROLE_NAME[item.role]} · ${item.outcome==="victory"?"观测完成":"观测中断"}</h1><div class="summary-grid"><div><span>战斗</span><b>${item.battleCount}</b></div><div><span>事件</span><b>${item.eventCount}</b></div><div><span>最终卡组</span><b>${item.finalDeck.length}</b></div><div><span>遗珍</span><b>${item.artifacts.length}</b></div></div><h2>路线复盘</h2><div class="summary-route">${item.routeHistory.map(row=>`<span class="route-result ${row.won===false?"lost":"won"}">${GameRunRouteSystem.TYPE_META[row.type]?.label||row.type}</span>`).join("")||"无路线记录"}</div><p>${losses?`失败分析：记录在第 ${item.battleHistory.findIndex(row=>!row.won)+1} 场战斗中断；可检查当时构筑、遗珍与公开敌方规则。`:"本次路线没有失败战斗。"}</p><div class="modal-actions"><button onclick="openFormalArchive('runs')">返回</button><button class="primary-command" onclick="replayArchivedSeed('${item.id}')">以此 seed 开始观测</button></div></div>`);
}

function replayArchivedSeed(runId){
  const record=GameFormalArchiveSystem.runFor(profileState,runId);if(!record||!ROLE_IDS.includes(record.role))return false;
  resetRuntimeRun();run.role=record.role;run.protocol=record.protocol;run.decks[record.role]=hydrateDeck(record.role,record.initialDeck);
  outerRunState=GameOuterLoopSystem.createRun({role:record.role,protocol:record.protocol,deck:serializeDeck(record.role),seed:record.seed,mode:"route",observationMode:record.observationMode,observationDepth:record.observationDepth,challengeDepth:record.challengeDepth});
  GameSelfProofSystem.prepareRun(profileState,outerRunState);
  outerRunState.facilityLevels=Object.fromEntries(GameOuterLoopSystem.FACILITY_IDS.map(id=>[id,profileState.facilities[id]||0]));
  closeModal();persistOuterLoop();renderRouteMap();return true;
}

function openHallRoom(roomId) {
  const room = OUTER_CONTENT.roomFor(roomId);
  if (!room) return;
  const stage = GameOuterProgressionSystem.roomStage(profileState, roomId);
  const view = NARRATIVE_KNOWLEDGE.roomPresentation(profileState, room, ROLE_NAME[room.id]);
  const memoryEntries = OUTER_CONTENT.memories.filter(item => item.role === roomId && profileState.unlockedMemories.includes(item.id));
  const dialogues = OUTER_CONTENT.towerDialogues.filter(item => item.room === roomId && profileState.readDialogues.includes(item.id));
  const available = OUTER_CONTENT.towerDialogues.filter(item => item.room === roomId && !profileState.readDialogues.includes(item.id) && (item.condition?.minRuns || 0) <= profileState.stats.runs);
  openModal(`<div class="room-archive room-stage-${stage}"><img src="${room.asset}" alt="${view.name}"><div><p class="organization-tag">${view.organization}</p><p class="eyebrow">${view.identityKnown ? `环境阶段 ${stage} / 4 · ${room.stages[stage - 1]}` : view.stageName}</p><h1>${view.name}</h1><p>${view.function}</p><div class="archive-tabs">${available.length ? `<h2>可阅读记录</h2>${available.map(item => `<button onclick="readOptionalDialogue('${item.id}','${roomId}')">${item.title}</button>`).join("")}` : ""}<h2>记忆回想</h2>${memoryEntries.length ? memoryEntries.map(item => `<button onclick="openArchiveEntry('${item.id}')">${item.index}. ${item.title}</button>`).join("") : "<p class=\"small\">完成更多观测后解锁。</p>"}<h2>已读对话</h2>${dialogues.length ? dialogues.map(item => `<button onclick="openArchiveEntry('${item.id}')">${item.title}</button>`).join("") : "<p class=\"small\">暂无可回看的房间对话。</p>"}</div><button onclick="closeModal()">关闭</button></div></div>`);
}

function readOptionalDialogue(entryId, roomId) {
  const entry = OUTER_CONTENT.towerDialogues.find(item => item.id === entryId && item.room === roomId);
  if (!entry || profileState.readDialogues.includes(entryId) || (entry.condition?.minRuns || 0) > profileState.stats.runs) return;
  NARRATIVE_KNOWLEDGE.recordDialogue(profileState, entryId);
  persistOuterLoop();
  openArchiveEntry(entryId);
}

function openArchiveEntry(entryId) {
  const entry = OUTER_CONTENT.memories.find(item => item.id === entryId) || OUTER_CONTENT.towerDialogues.find(item => item.id === entryId) || OUTER_CONTENT.mainDialogues.find(item => item.id === entryId);
  if (!entry) return;
  const room=entry.room&&OUTER_CONTENT.roomFor(entry.room);
  openNarrativePlayback({...entry,speaker:entry.speaker || ROLE_NAME[entry.role] || "法师塔记录"},
    {asset:entry.asset||room?.asset,assetPosition:entry.assetPosition,read:true,finishLabel:"关闭"});
}

function openMemoryArchive() {
  const unlocked = OUTER_CONTENT.memories.filter(item => profileState.unlockedMemories.includes(item.id));
  const proofs = OUTER_CONTENT.proofs.filter(item => profileState.unlockedProofs.includes(item.id));
  const knowledge = NARRATIVE_KNOWLEDGE.visibleKnowledge(profileState);
  const traceState = GameTraceEvidenceSystem.ensure(profileState);
  const evidence = GameTraceContent.evidence.filter(item => traceState.evidenceIds.includes(item.id));
  const conclusions = GameTraceContent.conclusions.filter(item => item.requires.some(id => traceState.evidenceIds.includes(id)));
  openModal(`<div class="memory-archive"><p class="eyebrow">永久档案</p><h1>回想与证明</h1><div class="archive-counts"><span>记忆 ${unlocked.length} / ${OUTER_CONTENT.memories.length}</span><span>追溯证据 ${evidence.length} / ${GameTraceContent.evidence.length}</span><span>已复核结论 ${traceState.confirmedConclusionIds.length} / ${GameTraceContent.conclusions.length}</span><span>证明 ${proofs.length} / ${OUTER_CONTENT.proofs.length}</span></div>
    <h2>追溯证据</h2><div class="trace-evidence-grid">${evidence.map(traceEvidenceMarkup).join("") || "<p>建塔稳定后，新的追溯记录会在这里按来源归档。</p>"}</div>
    <h2>待复核与已确认结论</h2><div class="trace-conclusion-list">${conclusions.map(traceConclusionMarkup).join("") || "<p>尚无可以复核的结论。</p>"}</div>
    <h2>已确认事实</h2><div class="archive-list">${knowledge.map(item => `<div class="knowledge-entry"><b>${item.title}</b><span>${item.copy}</span><small>来源：${item.sourceLabel}</small></div>`).join("") || "<p>尚无经过验证的角色资料。</p>"}</div><h2>记忆回想</h2><div class="archive-list">${unlocked.map(item => `<button onclick="openArchiveEntry('${item.id}')"><b>${ROLE_NAME[item.role]}</b><span>${item.title}</span></button>`).join("") || "<p>尚未解锁记忆。</p>"}</div><div class="proof-list">${proofs.map(item => `<span>${ROLE_NAME[item.role]} · ${item.kind}</span>`).join("")}</div><button onclick="closeModal()">关闭</button></div>`);
}

function traceEvidenceMarkup(item) {
  const conflicts = item.conflicts.filter(id => profileState.trace.evidenceIds.includes(id)).map(id => GameTraceContent.evidenceFor(id)?.title).filter(Boolean);
  return `<button type="button" class="trace-evidence ${item.status}" onclick="openTraceEvidence('${item.id}')"><span><b>${item.title}</b><small>${GameTraceContent.SOURCE_LABELS[item.sourceKind]} · ${GameTraceContent.STATUS_LABELS[item.status]}</small></span>${conflicts.length ? `<em>冲突 ${conflicts.length}</em>` : ""}</button>`;
}

function traceConclusionMarkup(item) {
  const confirmed = GameTraceEvidenceSystem.hasConclusion(profileState, item.id);
  const ready = item.requires.every(id => profileState.trace.evidenceIds.includes(id));
  const found = item.requires.filter(id => profileState.trace.evidenceIds.includes(id)).length;
  return `<section class="trace-conclusion ${confirmed ? "confirmed" : ready ? "ready" : "locked"}"><div><b>${item.title}</b><span>${confirmed ? item.copy : `证据 ${found} / ${item.requires.length}`}</span></div>${confirmed ? "<strong>已复核</strong>" : `<button ${ready ? "" : "disabled"} onclick="confirmTraceConclusion('${item.id}')">复核结论</button>`}</section>`;
}

function openTraceEvidence(evidenceId) {
  const item = GameTraceContent.evidenceFor(evidenceId);
  if (!item || !profileState.trace.evidenceIds.includes(evidenceId)) return;
  const conflicts = item.conflicts.map(id => GameTraceContent.evidenceFor(id)).filter(entry => entry && profileState.trace.evidenceIds.includes(entry.id));
  openModal(`<div class="archive-entry-view"><p class="eyebrow">${GameTraceContent.SOURCE_LABELS[item.sourceKind]} · ${GameTraceContent.STATUS_LABELS[item.status]}</p><h1>${item.title}</h1><p>${item.copy}</p><h2>冲突对照</h2>${conflicts.length ? conflicts.map(entry => `<button class="conflict-link" onclick="openTraceEvidence('${entry.id}')"><b>${entry.title}</b><span>${entry.copy}</span></button>`).join("") : "<p class=\"small\">当前档案中没有直接冲突项。</p>"}<button onclick="openMemoryArchive()">返回档案</button></div>`);
}

function confirmTraceConclusion(conclusionId) {
  if (!GameTraceEvidenceSystem.confirmConclusion(profileState, conclusionId)) return false;
  profileState.observationSettings = GameTraceEvidenceSystem.normalizeSettings(profileState.observationSettings, profileState);
  persistOuterLoop();
  openMemoryArchive();
  return true;
}

function startRogueRun() {
  if (run.cycleComplete) {
    prepareNextOuterRun();
    return;
  }
  if (outerRunState && outerRunState.phase !== "hall") {
    continueOuterJourney();
    return;
  }
  if (!run.role) return;
  const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
  outerRunState = GameOuterLoopSystem.createRun({
    role: run.role,
    protocol: run.protocol || GameOuterLoopSystem.DEFAULT_PROTOCOL,
    deck: serializeDeck(),
    seed,
    mode: "route",
    observationMode:profileState.observationSettings.mode,
    observationDepth:profileState.observationSettings.depth,
    challengeDepth:profileState.observationSettings.challengeDepth
  });
  GameSelfProofSystem.prepareRun(profileState,outerRunState);
  outerRunState.facilityLevels = Object.fromEntries(GameOuterLoopSystem.FACILITY_IDS.map(id => [id, profileState.facilities[id] || 0]));
  run.rewards = 0;
  run.battles = 0;
  persistOuterLoop();
  renderRouteMap();
}

function restoreRuntimeFromOuterRun() {
  if (!outerRunState) return false;
  run.role = outerRunState.role;
  run.protocol = outerRunState.protocol;
  run.decks[run.role] = hydrateDeck(run.role, outerRunState.deck);
  run.rewards = outerRunState.battleHistory.filter(item => item.won).length;
  run.battles = outerRunState.battleHistory.length;
  run.opponentRole = outerRunState.currentOpponentId ||
    GameOuterLoopSystem.availableOpponents(outerRunState, ROLE_IDS)[0] || run.role;
  return true;
}

function continueOuterJourney() {
  if (!restoreRuntimeFromOuterRun()) {
    beginOuterJourney();
    return;
  }
  switch (outerRunState.phase) {
    case "route": renderRouteMap(); break;
    case "opponent":
    case "battle": enterOuterEncounter(); break;
    case "reward": enterOuterEncounter(); showRewards(); break;
    case "event": renderOuterEvent(); break;
    case "shop": renderOuterShop(); break;
    case "rest": renderOuterRest(); break;
    case "ending": renderSelfProofEndingChoice(); break;
    case "summary": renderRunSummary(); break;
    case "facility": enterFacilityFlow(); break;
    case "return":
    case "rooms": enterReturnFlow(); break;
    default: finishOuterCycle();
  }
}

const ROUTE_NODE_MARKS = Object.freeze({battle: "战", elite: "精", event: "事", shop: "商", rest: "整", boss: "首"});
const ROUTE_ACT_STORIES = Object.freeze({
  1: {title: "落笔", copy: "琳正在把第一条可重复路线固定进新塔。这里没有旧塔可以修复，每一步都必须第一次成立。"},
  2: {title: "定界", copy: "菲涅提交一份边界测量。报告的署名仍不可读，但每一项数据权限都被清楚划开。"},
  3: {title: "稳定试验", copy: "塔心仍被雾遮住。琳收起一张尚不能展开的蓝图：先让法师塔稳定，再决定它的名称。"}
});

function routeNodeClass(node, columnIndex) {
  if (outerRunState.route.completedNodeIds.includes(node.id)) return "completed";
  if (outerRunState.route.selectedNodeId === node.id) return "selected";
  if (columnIndex === outerRunState.route.currentColumnIndex && !outerRunState.route.selectedNodeId) return "available";
  return "locked";
}

function renderRouteMap() {
  if (!outerRunState || outerRunState.mode !== "route" || outerRunState.phase !== "route") return;
  showScreen("routeScreen");
  const route = outerRunState.route;
  const column = GameRunRouteSystem.currentColumn(route);
  const act = column?.act || 3;
  const actInfo = route.acts.find(item => item.id === act) || route.acts.at(-1);
  const story = ROUTE_ACT_STORIES[act];
  document.getElementById("routeActLabel").textContent = `${actInfo.title} · 节点 ${route.currentColumnIndex + 1} / ${route.columns.length}`;
  document.getElementById("routeActTitle").textContent = "选择下一处观测节点";
  document.getElementById("routeCurrency").textContent = outerRunState.currency;
  document.getElementById("routeProgressText").textContent = `已完成 ${route.completedNodeIds.length} 个节点 · ${outerRunState.battleHistory.length} 场战斗`;
  document.getElementById("routeStoryBanner").innerHTML = `<b>${story.title}</b><span>${story.copy}</span>`;
  document.getElementById("routeActProgress").innerHTML = route.acts.map(item => {
    const status = item.id < act ? "completed" : item.id === act ? "current" : "";
    return `<div class="route-act-step ${status}"><b>${item.title}</b><span>${item.summary}</span></div>`;
  }).join("");
  document.getElementById("routeMap").innerHTML = route.columns.map((item, columnIndex) => {
    const completed = columnIndex < route.currentColumnIndex;
    const current = columnIndex === route.currentColumnIndex;
    const columnClass = completed ? "completed" : current ? "current" : "locked";
    return `<section class="route-column ${columnClass}" data-column="${columnIndex}">
      <span class="route-column-act">${item.act === 1 ? "落笔" : item.act === 2 ? "定界" : "试验"}</span>
      ${item.nodes.map(node => {
        const stateClass = routeNodeClass(node, columnIndex);
        const interactive = stateClass === "available";
        const revealDistance = Math.max(profileState.facilities.astralObservatory || 0, GameOuterProgressionSystem.combinedEffects(outerRunState).routeReveal || 0);
        const revealed = completed || current || outerRunState.routeIntelPurchased || route.relicRevealedNodeIds?.includes(node.id) || columnIndex <= route.currentColumnIndex + revealDistance;
        const enhancement=node.type==="elite"?GameEnemyEnhancementSystem.context({...outerRunState,route:{...outerRunState.route,selectedNodeId:node.id}},true):null;
        return `<button type="button" class="route-node ${stateClass}" data-type="${node.type}" data-mark="${ROUTE_NODE_MARKS[node.type]}"
          ${interactive ? `onclick="selectOuterRouteNode('${node.id}')"` : "disabled"}>
          <b>${revealed ? node.title : "未解析节点"}</b><span>${revealed ? enhancement?`${node.label} · ${enhancement.name}`:`${node.label} · ${node.risk}` : "需要星图观测或路线情报"}</span><small>${revealed ? enhancement?enhancement.effectText:node.reward : "奖励未知"}</small>
        </button>`;
      }).join("")}
    </section>`;
  }).join("");
  requestAnimationFrame(() => document.querySelector(`.route-column[data-column="${route.currentColumnIndex}"]`)?.scrollIntoView({block: "nearest", inline: "center"}));
}

function selectOuterRouteNode(nodeId) {
  if (!outerRunState || !GameOuterLoopSystem.selectRouteNode(outerRunState, nodeId)) return;
  persistOuterLoop();
  switch (outerRunState.phase) {
    case "opponent": enterOuterEncounter(); break;
    case "event": renderOuterEvent(); break;
    case "shop": renderOuterShop(); break;
    case "rest": renderOuterRest(); break;
  }
}

function enterOuterEncounter() {
  enterRoom();
  const node = document.querySelector("#room .room-node");
  const boss = outerRunState && GameOuterLoopSystem.isBossBattle(outerRunState);
  const elite = outerRunState && GameOuterLoopSystem.isEliteBattle(outerRunState);
  const enhancement=GameEnemyEnhancementSystem.context(outerRunState,elite);
  const routeNode = GameOuterLoopSystem.currentRouteNode(outerRunState);
  const elitBoss=GameElitBossSystem.context(outerRunState,boss);
  const traceBoss = elitBoss?null:GameTraceBossSystem.context(outerRunState, boss);
  const chapterBoss=GameChapterBossSystem.context(outerRunState,boss);
  if (node) {
    node.classList.toggle("trace-boss-node", Boolean(traceBoss||elitBoss));
    node.innerHTML = elitBoss
      ? `<img src="${elitBoss.asset}" alt=""><span><b>${elitBoss.name}</b><small>自证期最终战 · 内部稳定性检验</small></span>`
      : traceBoss
      ? `<img src="${traceBoss.asset}" alt=""><span><b>${traceBoss.name}</b><small>深层追溯最终战 · 自动预案</small></span>`
      : chapterBoss
      ? `<b>${chapterBoss.title}</b><span>角色章节 Boss<small>${chapterBoss.name} · ${chapterBoss.effectText}</small></span>`
      : `<b>${routeNode?.title || (boss ? "塔心终局" : `卷轴战场 ${outerRunState.battleIndex + 1}`)}</b><span>${boss ? "Boss 战" : elite ? `精英战斗 · ${enhancement.name}<small>${enhancement.effectText}</small>` : "普通战斗"}</span>`;
  }
  const heading = document.querySelector("#room > h1");
  if (heading) heading.textContent = elitBoss?"自证期 · 终雨检验":traceBoss ? "深层追溯 · 第二周目预案" : `本次观测 · ${boss ? "最终战" : elite ? "精英检验" : `第 ${outerRunState.battleIndex + 1} 场战斗`}`;
  const start = document.getElementById("roomBattleButton");
  if (start) start.textContent = outerRunState.phase === "battle" ? "重新进入当前战斗" : boss ? "确认并挑战 Boss" : "确认对手并进入战斗";
}

function outerAvailableOpponents() {
  if (!outerRunState) return GameOpponentSelection.available(ROLE_IDS, CARDS);
  return GameOuterLoopSystem.availableOpponents(outerRunState, ROLE_IDS);
}

function currentEnemyEnhancementSummary(){
  if(!outerRunState)return "";
  const enhancement=GameEnemyEnhancementSystem.context(outerRunState,GameOuterLoopSystem.isEliteBattle(outerRunState));
  return enhancement?`　强化协议：${enhancement.name}（${enhancement.effectText}）`:"";
}

function prepareOuterBattle(opponentId) {
  if (!outerRunState) return null;
  if (!GameOuterLoopSystem.lockOpponent(outerRunState, opponentId, ROLE_IDS)) return false;
  run.opponentRole = outerRunState.currentOpponentId;
  persistOuterLoop();
  const boss = GameOuterLoopSystem.isBossBattle(outerRunState);
  const elitBoss=GameElitBossSystem.context(outerRunState,boss);
  const chapterBoss=GameChapterBossSystem.context(outerRunState,boss);
  const enemyEnhancement=GameEnemyEnhancementSystem.context(outerRunState,GameOuterLoopSystem.isEliteBattle(outerRunState));
  return {
    seed: GameOuterLoopSystem.battleSeed(outerRunState),
    boss,
    elite: GameOuterLoopSystem.isEliteBattle(outerRunState),
    protocol: outerRunState.protocol,
    outerEffects: GameOuterProgressionSystem.combinedEffects(outerRunState),
    challengeDepth:outerRunState.challengeDepth,
    enemyEnhancement,
    chapterBoss,
    traceBoss:elitBoss?null:GameTraceBossSystem.context(outerRunState,boss),
    elitBoss
  };
}

function currentOuterBattleContext() {
  if (!outerRunState || outerRunState.phase !== "battle") return null;
  const boss = GameOuterLoopSystem.isBossBattle(outerRunState);
  const elitBoss=GameElitBossSystem.context(outerRunState,boss);
  const chapterBoss=GameChapterBossSystem.context(outerRunState,boss);
  const enemyEnhancement=GameEnemyEnhancementSystem.context(outerRunState,GameOuterLoopSystem.isEliteBattle(outerRunState));
  return {
    seed: GameOuterLoopSystem.battleSeed(outerRunState),
    boss,
    elite: GameOuterLoopSystem.isEliteBattle(outerRunState),
    protocol: outerRunState.protocol,
    outerEffects: GameOuterProgressionSystem.combinedEffects(outerRunState),
    challengeDepth:outerRunState.challengeDepth,
    enemyEnhancement,
    chapterBoss,
    traceBoss:elitBoss?null:GameTraceBossSystem.context(outerRunState,boss),
    elitBoss
  };
}

function resolveOuterBattleResult(winner) {
  if (!outerRunState || outerRunState.phase !== "battle") return false;
  const won = winner === 1;
  GameReleaseReadinessSystem.recordBattle(profileState,{
    role:B?.player?.role||outerRunState.role,opponentRole:B?.enemy?.role||outerRunState.currentOpponentId,won,
    actions:B?.global,durationMs:Date.now()-(B?.startedAt||Date.now()),boss:B?.isBoss,elite:B?.isElite,
    temporaryItemsTriggered:B?.mapItemState?.consumedCount||0
  });
  if (!GameOuterLoopSystem.completeBattle(outerRunState, won)) return false;
  run.rewards = outerRunState.battleHistory.filter(item => item.won).length;
  run.battles = outerRunState.battleHistory.length;
  if (outerRunState.phase === "reward") outerRunState.rewardCards = buildOuterRewardNames();
  persistOuterLoop();
  clearBattleResult();
  closeModal();
  if (outerRunState.phase === "reward") showRewards();
  else if(outerRunState.phase==="ending")renderSelfProofEndingChoice();
  else renderRunSummary();
  return true;
}

function renderSelfProofEndingChoice(){
  if(!outerRunState||outerRunState.phase!=="ending")return false;
  openModal(`<div class="ending-choice"><p class="eyebrow">终雨检验通过 · 艾丽特提交塔内报告</p><h1>第三周目琳要如何处理最终预案？</h1><p>三个选择都承认已经确认的事实，也都不会替苏伊蒂未知的动机补写答案。</p><div class="ending-choice-grid">${GameSelfProofSystem.availableEndings(outerRunState).map(ending=>`<button onclick="chooseSelfProofEnding('${ending.id}')"><img src="${ending.asset}" alt=""><b>${ending.name} · ${ending.title}</b><span>${ending.summary}</span></button>`).join("")}</div></div>`);
  return true;
}

function chooseSelfProofEnding(endingId){
  const ending=GameSelfProofSystem.chooseEnding(outerRunState,endingId);
  if(!ending)return false;
  persistOuterLoop();
  closeModal();
  renderRunSummary();
  openModal(`<div class="ending-result"><img src="${ending.asset}" alt=""><p class="eyebrow">${ending.name}结局</p><h1>${ending.title}</h1><p>${ending.copy}</p><p>法师塔稳定性已被证明。确认观测记录后，创世引擎只会进入“空白蓝图”立项状态。</p><button onclick="closeModal()">查看观测结算</button></div>`);
  return true;
}

function buildOuterRewardNames() {
  const own = CARDS[run.role];
  const last = outerRunState.battleHistory.at(-1);
  const enemy = CARDS[last?.opponentId] || [];
  const offset = (outerRunState.seed + outerRunState.battleIndex * 7) % own.length;
  const first = own[offset];
  const second = own[(offset + 5) % own.length];
  const enemyCard = enemy[(offset + 3) % enemy.length];
  const extra = GameOuterProgressionSystem.combinedEffects(outerRunState).rewardCardExtra || 0;
  const fourth = own[(offset + 9) % own.length];
  return [first, second, enemyCard, ...(extra ? [fourth] : [])].filter(Boolean).map(card => card.name);
}

function outerRewardDefinitions() {
  if (!outerRunState || outerRunState.phase !== "reward") return null;
  if (!outerRunState.rewardCards?.length) outerRunState.rewardCards = buildOuterRewardNames();
  return outerRunState.rewardCards.map(name => CARD_MAP.get(name)).filter(Boolean);
}

function artifactIconMarkup(definition,extraClass=""){
  if(!definition)return "";
  if(definition.art?.asset)return `<div class="artifact-icon ${extraClass}" style="background-image:url('${definition.art.asset}');background-size:cover;background-position:center"></div>`;
  return `<div class="artifact-icon ${extraClass}" style="--artifact-x:${definition.art.index%4};--artifact-y:${Math.floor(definition.art.index/4)}"></div>`;
}

function outerEliteArtifactRewardDefinition(){
  if(!outerRunState||outerRunState.phase!=="reward")return null;
  const reward=outerRunState.latestEliteArtifactReward;
  const battle=outerRunState.battleHistory.at(-1);
  if(!battle?.elite||!reward||reward.key!==`${outerRunState.id}:elite:${battle.index}`)return null;
  return {reward,definition:reward.artifactId?OUTER_CONTENT.artifactFor(reward.artifactId):null};
}

function completeOuterReward(cardName = null) {
  if (!outerRunState || !GameOuterProgressionSystem.resolveReward(outerRunState, cardName)) return false;
  if (cardName) {
    const def = CARD_MAP.get(cardName);
    if (!def) return false;
    run.decks[run.role].push(makeInstance(def, run.decks[run.role].length));
  }
  if (!GameOuterLoopSystem.completeReward(outerRunState)) return false;
  outerRunState.rewardCards = [];
  persistOuterLoop();
  closeModal();
  if (outerRunState.phase === "route") renderRouteMap();
  else renderOuterEvent();
  return true;
}

function skipOuterReward() {
  completeOuterReward(null);
}

function currentEvent() {
  const routeNode = GameOuterLoopSystem.currentRouteNode(outerRunState);
  if (routeNode?.storyId) return OUTER_CONTENT.eventFor(routeNode.storyId);
  if (outerRunState?.mode === "route") {
    const routeEvents = OUTER_CONTENT.eventsForRole(outerRunState.role,{trace:outerRunState.observationDepth==="trace"});
    const index = (outerRunState.seed + outerRunState.route.currentColumnIndex * 7) % routeEvents.length;
    return routeEvents[index];
  }
  const id = outerRunState?.eventIds?.[outerRunState.eventsCompleted];
  return OUTER_EVENTS.find(event => event.id === id) || OUTER_EVENTS[outerRunState?.eventsCompleted || 0];
}

function renderOuterEvent() {
  if (!outerRunState || outerRunState.phase !== "event") return;
  showScreen("eventScreen");
  const event = currentEvent();
  document.getElementById("eventProgress").textContent = outerRunState.mode === "route"
    ? `${outerRunState.route.acts.find(item => item.id === GameOuterLoopSystem.currentRouteNode(outerRunState)?.act)?.title || "路线事件"} · 节点 ${outerRunState.route.currentColumnIndex + 1}`
    : `事件 ${outerRunState.eventsCompleted + 1} / 3`;
  document.getElementById("eventTitle").textContent = event.title;
  document.getElementById("eventCopy").textContent = event.copy;
  document.getElementById("eventChoices").innerHTML = event.choices.map((choice, index) => `
    <button type="button" class="choice-row" ${GameOuterProgressionSystem.canApplyEventChoice(outerRunState, event, choice, run.decks[run.role].length) ? "" : "disabled"} onclick="resolveOuterEvent(${index})">
      <b>${choice.label}</b><span>${choice.detail}</span>
    </button>`).join("");
  document.getElementById("eventCurrency").textContent = outerRunState.currency;
}

function resolveOuterEvent(choiceIndex, removeIndex = null) {
  if (!outerRunState || outerRunState.phase !== "event") return;
  const event = currentEvent();
  const choice = event.choices[choiceIndex];
  if (!choice) return;
  if (choice.cost?.removeCard && removeIndex == null) {
    openOuterDeckSelection("事件代价 · 选择要精简的卡牌", index => resolveOuterEvent(choiceIndex, index));
    return;
  }
  const applied = GameOuterProgressionSystem.applyEventChoice(outerRunState, event, choice, {
    deckLength: () => run.decks[run.role].length,
    removeCard: () => removeOuterDeckCard(removeIndex),
    addCard: () => addDeterministicOuterCard(choiceIndex)
  });
  if (!applied) return;
  closeModal();
  GameOuterLoopSystem.completeEvent(outerRunState, {eventId: event.id, choice: choice.label});
  persistOuterLoop();
  if (outerRunState.phase === "route") renderRouteMap();
  else if (outerRunState.phase === "shop") renderOuterShop();
  else enterOuterEncounter();
}

function addDeterministicOuterCard(offset = 0) {
  const cards = CARDS[run.role];
  const index = (outerRunState.seed + outerRunState.eventsCompleted * 5 + offset) % cards.length;
  run.decks[run.role].push(makeInstance(cards[index], run.decks[run.role].length));
  return true;
}

function removeOuterDeckCard(index = null) {
  const deck = run.decks[run.role];
  if (deck.length <= 1) return false;
  const target = index == null ? deck.length - 1 : Number(index);
  if (!Number.isInteger(target) || target < 0 || target >= deck.length) return false;
  deck.splice(target, 1);
  deck.forEach((card, order) => card.order = order);
  return true;
}

function ensureShopStock() {
  GameOuterProgressionSystem.buildShopStock(outerRunState, CARDS[run.role].map(card => card.name));
}

function renderOuterShop() {
  if (!outerRunState || outerRunState.phase !== "shop") return;
  ensureShopStock();
  showScreen("shopScreen");
  document.getElementById("shopCurrency").textContent = outerRunState.currency;
  document.getElementById("shopCards").innerHTML = outerRunState.shopStock.cards.map((item, index) => {
    const def = CARD_MAP.get(item.name);
    return cardVisual(def, {
      className: `shop-card ${item.sold ? "sold" : ""}`,
      actions: `<div class="shop-card-actions"><button ${item.sold || outerRunState.currency < item.cost ? "disabled" : ""}
        onclick="buyOuterShopCard(${index})">${item.sold ? "已售出" : `${item.cost} 塔币`}</button></div>`
    });
  }).join("");
  document.getElementById("shopArtifacts").innerHTML = outerRunState.shopStock.artifacts.map((item, index) => {
    const def = OUTER_CONTENT.artifactFor(item.artifactId);
    return `<article class="artifact-offer ${item.sold ? "sold" : ""}">${artifactIconMarkup(def)}<div><b>${def.name}</b><p>${def.description}</p><span>${def.rarity}锚印遗珍 · 最高 ${def.maxLevel===1?"I":"III"} 级</span></div><button ${item.sold || outerRunState.currency < item.cost ? "disabled" : ""} onclick="buyOuterShopArtifact(${index})">${item.sold ? "已售出" : `${item.cost} 塔币`}</button></article>`;
  }).join("");
  const service = document.getElementById("shopServiceButton");
  const serviceCost = Math.max(10, 35 - (GameOuterProgressionSystem.combinedEffects(outerRunState).serviceDiscount || 0));
  service.disabled = outerRunState.shopServiceUsed || outerRunState.currency < serviceCost || run.decks[run.role].length <= 1;
  service.textContent = outerRunState.shopServiceUsed ? "卡页整理 · 已使用" : `卡页整理 · ${serviceCost} 塔币`;
  const intel = document.getElementById("shopIntelButton");
  const intelCost = GameOuterProgressionSystem.combinedEffects(outerRunState).freeRouteIntel ? 0 : 20;
  intel.disabled = outerRunState.routeIntelPurchased || outerRunState.currency < intelCost;
  intel.textContent = outerRunState.routeIntelPurchased ? "路线情报 · 已取得" : `路线情报 · ${intelCost || "免费"}`;
}

function buyOuterShopCard(index) {
  const item = outerRunState?.shopStock?.cards?.[index];
  if (!item) return;
  const def = CARD_MAP.get(item.name);
  if (!GameOuterProgressionSystem.buyShopItem(outerRunState, item, () => {
    run.decks[run.role].push(makeInstance(def, run.decks[run.role].length));
    return true;
  })) return;
  persistOuterLoop();
  renderOuterShop();
}

function buyOuterShopArtifact(index) {
  const item = outerRunState?.shopStock?.artifacts?.[index];
  if (!GameOuterProgressionSystem.buyShopItem(outerRunState, item)) return;
  persistOuterLoop();
  renderOuterShop();
}

function buyOuterShopService() {
  openOuterDeckSelection("选择要精简的卡牌", index => {
    if (!GameOuterProgressionSystem.buyShopService(outerRunState, () => removeOuterDeckCard(index))) return;
    persistOuterLoop();
    closeModal();
    renderOuterShop();
  });
}

function buyOuterRouteIntel() {
  if (!GameOuterProgressionSystem.buyRouteIntel(outerRunState)) return;
  persistOuterLoop();
  renderOuterShop();
}

function openOuterDeckSelection(title, onSelect) {
  const deck = run.decks[run.role];
  if (deck.length <= 1) return false;
  openModal(`<div class="outer-deck-selection"><h1>${title}</h1><p class="small">本次操作不可撤回。</p><div class="outer-deck-choice-list">${deck.map((card, index) => `<button onclick="outerDeckSelectionCallback(${index})"><b>${getDef(card).name}</b><span>优先级 ${card.priority} · ${card.protected ? "已保护" : "未保护"}</span></button>`).join("")}</div><button onclick="closeModal()">取消</button></div>`);
  window.outerDeckSelectionCallback = onSelect;
  return true;
}

function leaveOuterShop() {
  const purchaseStart=Number(outerRunState?.activeShopPurchaseStart)||0;
  GameReleaseReadinessSystem.recordShop(profileState,Math.max(0,(outerRunState?.purchases?.length||0)-purchaseStart));
  if(outerRunState)outerRunState.activeShopPurchaseStart=outerRunState.purchases?.length||0;
  if (!outerRunState || !GameOuterLoopSystem.completeShop(outerRunState)) return;
  persistOuterLoop();
  if (outerRunState.phase === "route") renderRouteMap();
  else enterOuterEncounter();
}

function openReleaseReadinessReport(){
  const report=GameReleaseReadinessSystem.report(profileState),gate=(label,pass,value,target)=>`<section class="${pass?"pass":"pending"}"><b>${label}</b><span>${value}</span><small>${pass?"达到门禁":"样本不足或未达标"} · 目标 ${target}</small></section>`;
  const roleRows=Object.entries(report.roles).map(([role,row])=>`<span>${ROLE_NAME[role]||role} · ${row.battles} 战 · 胜率 ${(row.rate*100).toFixed(1)}%</span>`).join("");
  openModal(`<div class="release-readiness"><p class="eyebrow">v0.3.0 正式平衡记录</p><h1>本地平衡门禁</h1><p>只统计本机完成的公开战斗结果，不记录手牌、未来随机或剧情选择。</p><div class="release-gate-grid">${gate("普通战时长",report.gates.duration,`${report.averageMinutes.toFixed(1)} 分钟`,`8-12 分钟`)}${gate("90 行动占比",report.gates.settlement,`${(report.settlementRate*100).toFixed(1)}%`,`低于 15%`)}${gate("四角色胜率差",report.gates.roleSpread,`${(report.roleWinSpread*100).toFixed(1)}%`,`不高于 12%`)}${gate("商店有效购买",report.gates.shop,`${report.averageShopPurchases.toFixed(2)} 次`,`平均 1-2 次`)}</div><h2>角色样本</h2><div class="release-role-rows">${roleRows||"尚无普通战样本。"}</div><p class="small">临时物品主导性和永久成长核心决策仍需结合本机记录复核。</p><button onclick="closeModal()">关闭</button></div>`);
}

function renderOuterRest() {
  if (!outerRunState || outerRunState.phase !== "rest") return;
  showScreen("restScreen");
  const node = GameOuterLoopSystem.currentRouteNode(outerRunState);
  document.getElementById("restTitle").textContent = node?.title || "暂稳锚室";
  document.getElementById("restCurrency").textContent = outerRunState.currency;
  const canRemove = run.decks[run.role].length > 1;
  const canUpgrade = GameOuterProgressionSystem.canUpgradeArtifact(outerRunState);
  document.getElementById("restChoices").innerHTML = `
    <button type="button" class="choice-row" ${canRemove ? "" : "disabled"} onclick="resolveOuterRest('remove')">
      <b>整理卡页</b><span>${canRemove ? "选择并移除一张牌。" : "当前卡组无法继续精简。"}</span>
    </button>
    <button type="button" class="choice-row" ${canUpgrade ? "" : "disabled"} onclick="resolveOuterRest('upgrade')">
      <b>校准遗珍</b><span>支付塔币，将一件锚印遗珍提升一级。</span>
    </button>
    <button type="button" class="choice-row" onclick="resolveOuterRest('protect')"><b>优先级保护</b><span>选择一张牌设为构筑保护。</span></button>
    <button type="button" class="choice-row" onclick="resolveOuterRest('scout')">
      <b>路线预览</b><span>校准星图并回收沿途余墨。</span>
    </button>
    <button type="button" class="choice-row" onclick="resolveOuterRest('dialogue')"><b>短暂交谈</b><span>整理一份研究资料。</span></button>`;
}

function resolveOuterRest(choice) {
  if (!outerRunState || outerRunState.phase !== "rest") return;
  if (choice === "remove") return openOuterDeckSelection("休整 · 选择要移除的卡牌", index => finishOuterRest(choice, {removeCard: () => removeOuterDeckCard(index)}));
  if (choice === "protect") return openOuterDeckSelection("休整 · 选择要保护的卡牌", index => finishOuterRest(choice, {protectCard: () => {run.decks[run.role][index].protected = true; return true;}}));
  finishOuterRest(choice);
}

function finishOuterRest(choice, handlers = {}) {
  if (!GameOuterProgressionSystem.resolveRest(outerRunState, choice, handlers)) return;
  if (!GameOuterLoopSystem.completeRest(outerRunState, {choice})) return;
  persistOuterLoop();
  closeModal();
  renderRouteMap();
}

function renderRunSummary() {
  if (!outerRunState || outerRunState.phase !== "summary") return;
  showScreen("summaryScreen");
  const won = outerRunState.outcome === "victory";
  document.getElementById("summaryOutcome").textContent = won ? "本次观测完成" : "观测中断";
  document.getElementById("summaryOutcome").className = `summary-outcome ${won ? "victory" : "defeat"}`;
  document.getElementById("summaryRole").textContent = ROLE_NAME[outerRunState.role];
  const plannedBattles = outerRunState.mode === "route"
    ? outerRunState.route.history.filter(item => ["battle", "elite", "boss"].includes(item.type)).length +
      (outerRunState.outcome === "defeat" ? 1 : 0)
    : 4;
  const plannedEvents = outerRunState.mode === "route"
    ? outerRunState.route.history.filter(item => item.type === "event").length
    : 3;
  document.getElementById("summaryBattles").textContent = outerRunState.mode === "route"
    ? `${outerRunState.battleHistory.length} 场`
    : `${outerRunState.battleHistory.length} / ${plannedBattles}`;
  document.getElementById("summaryEvents").textContent = outerRunState.mode === "route"
    ? `${plannedEvents} 个剧情/事件`
    : `${outerRunState.eventsCompleted} / ${plannedEvents}`;
  document.getElementById("summaryDeck").textContent = `${run.decks[run.role].length} 张`;
  document.getElementById("summaryRoute").innerHTML = outerRunState.mode === "route"
    ? outerRunState.route.history.map(item => {
      const node = GameRunRouteSystem.findNode(outerRunState.route, item.nodeId);
      return `<span class="route-result ${item.won === false ? "lost" : "won"}">${node?.title || item.type} · ${GameRunRouteSystem.TYPE_META[item.type]?.label || item.type}</span>`;
    }).concat(outerRunState.outcome === "defeat" ? [`<span class="route-result lost">${GameOuterLoopSystem.currentRouteNode(outerRunState)?.title || "战斗"} · 中断</span>`] : []).join("")
    : outerRunState.battleHistory.map(item =>
      `<span class="route-result ${item.won ? "won" : "lost"}">${ROLE_NAME[item.opponentId]}${item.boss ? " · Boss" : ""}</span>`).join("");
}

function applyOuterSettlement() {
  if (!outerRunState) return;
  GameOuterLoopSystem.applySettlement(outerRunState, profileState);
  persistOuterLoop();
  enterFacilityFlow();
}

function enterFacilityFlow() {
  renderFacilityRepair();
  const chapter = GameTowerFoundationSystem.next(profileState,"settlement");
  if (chapter) openFoundationChapter(chapter);
}

function renderFacilityRepair() {
  if (!outerRunState || outerRunState.phase !== "facility") return;
  showScreen("facilityScreen");
  document.getElementById("facilityAnchors").textContent = profileState.resources.anchors;
  document.getElementById("facilityReward").textContent = `本局获得 ${outerRunState.settlement.anchorGain} 存在锚点 · ${outerRunState.settlement.memoryGain} 记忆回想 · ${outerRunState.settlement.researchGain} 研究 · ${outerRunState.settlement.fragmentGain} 残页`;
  document.getElementById("facilityDescription").textContent = "本次回塔可建设或升级一项设施，也可以保留锚点。设施变化会永久保存在大厅。";
  document.getElementById("facilityChoices").innerHTML = OUTER_CONTENT.facilities.map(def => {
    const level = profileState.facilities[def.id] || 0;
    const cost = GameOuterProgressionSystem.facilityCost(profileState, def.id);
    return `<button type="button" class="facility-choice" ${cost == null || profileState.resources.anchors < cost ? "disabled" : ""} onclick="repairOuterFacility('${def.id}')"><img src="${def.asset}" alt=""><span><b>${def.name} · ${level}/${def.maxLevel}</b><small>${cost == null ? "已满级" : `${cost} 存在锚点 · ${def.levels[level]}`}</small></span></button>`;
  }).join("");
}

function repairOuterFacility(facilityId = null) {
  if (!outerRunState || !GameOuterLoopSystem.handleFacility(outerRunState, profileState, facilityId)) return;
  persistOuterLoop();
  enterReturnFlow();
}

function skipOuterFacility() {
  if (!outerRunState || outerRunState.phase !== "facility") return;
  outerRunState.facilityHandled = true;
  outerRunState.phase = "return";
  persistOuterLoop();
  enterReturnFlow();
}

function enterReturnFlow() {
  const facilityChapter = GameTowerFoundationSystem.next(profileState,"facility");
  if (facilityChapter) {
    openFoundationChapter(facilityChapter,finishFacilityReturn);
    return;
  }
  finishFacilityReturn();
}

function finishFacilityReturn() {
  GameOuterProgressionSystem.scheduleReturnDialogues(profileState, outerRunState);
  persistOuterLoop();
  renderCharacterRooms();
}

function renderCharacterRooms() {
  if (!outerRunState || !["return", "rooms"].includes(outerRunState.phase)) return;
  GameOuterProgressionSystem.scheduleReturnDialogues(profileState, outerRunState);
  showScreen("characterRoomsScreen");
  const schedule = outerRunState.scheduledDialogues;
  document.getElementById("roomVisitProgress").textContent = `${schedule.index} / ${schedule.queue.length}`;
  document.getElementById("characterRoomGrid").innerHTML = OUTER_CONTENT.rooms.map(room => {
    const current = GameOuterProgressionSystem.currentScheduledDialogue(outerRunState);
    const active = current?.room === room.id;
    const stage = GameOuterProgressionSystem.roomStage(profileState, room.id);
    const view = NARRATIVE_KNOWLEDGE.roomPresentation(profileState, room, ROLE_NAME[room.id]);
    const stageName = view.identityKnown ? room.stages[stage - 1] : view.stageName;
    return `<button type="button" class="character-room room-stage-${stage} ${active ? "has-dialogue" : ""}" onclick="${active ? "openScheduledDialogue()" : `openHallRoom('${room.id}')`}"><img class="room-character-portrait" src="${room.asset}" alt=""><span><b>${view.name}</b><small>${view.organization} · ${active ? "有新的回塔对话" : stageName}</small></span></button>`;
  }).join("");
  const current = GameOuterProgressionSystem.currentScheduledDialogue(outerRunState);
  document.getElementById("returnDialoguePrompt").innerHTML = current ? `<b>${current.title}</b><span>${ROLE_NAME[current.speaker] || current.speaker}正在等待本次回塔记录。</span><button onclick="openScheduledDialogue()">继续对话</button>` : `<b>回塔调度完成</b><span>本次最多安排一段主线与一段角色内容，其余记录可以在大厅回看。</span>`;
  document.getElementById("returnHallButton").disabled = !GameOuterLoopSystem.canReturnToHall(outerRunState);
}

function openScheduledDialogue() {
  const dialogue = GameOuterProgressionSystem.currentScheduledDialogue(outerRunState);
  if (!dialogue) return;
  const room = OUTER_CONTENT.roomFor(dialogue.room);
  const asset = dialogue.asset || room?.asset;
  openNarrativePlayback({...dialogue,eyebrow:dialogue.eyebrow || `${ROLE_NAME[dialogue.speaker] || dialogue.speaker} · 回塔调度`},
    {asset,assetPosition:dialogue.assetPosition,finishLabel:"记录并继续",onFinish:completeScheduledDialogue});
}

function completeScheduledDialogue() {
  if (!GameOuterProgressionSystem.completeScheduledDialogue(profileState, outerRunState)) return;
  persistOuterLoop();
  closeModal();
  renderCharacterRooms();
}

function finishOuterCycle() {
  if (outerRunState && ["return", "rooms"].includes(outerRunState.phase) && !GameOuterLoopSystem.returnToHall(outerRunState)) return;
  safeStorageWrite(OUTER_RUN_KEY, null);
  outerRunState = null;
  run.cycleComplete = true;
  showScreen("hall");
  renderMageHall();
  updateMainMenuState();
}

function prepareNextOuterRun() {
  outerRunState = null;
  safeStorageWrite(OUTER_RUN_KEY, null);
  resetRuntimeRun();
  showScreen("roles");
}

function initOuterLoop() {
  applyPresentationSettings(profileState.presentationSettings,false);
  updateMainMenuState();
  if (outerRunState) restoreRuntimeFromOuterRun();
}

initOuterLoop();
