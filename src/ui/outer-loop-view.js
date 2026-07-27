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

function renderSkillAugmentSelection(rootId){
  const root=document.getElementById(rootId);
  if(!root||!run.role)return;
  const selected=GameRoleSkillAugmentationSystem.selected(profileState,run.role);
  const level=GameRoleSkillAugmentationSystem.facilityLevel(profileState);
  root.innerHTML=GameRoleSkillAugmentationSystem.options(profileState,run.role).map(option=>{
    const unlocked=option.id===null||option.unlocked;
    const active=(option.id||null)===(selected||null);
    return `<button type="button" class="skill-augment-option ${active?"selected":""}" ${unlocked?`onclick="selectRoleSkillAugment('${option.id||"standard"}')"`:"disabled"} aria-pressed="${active}"><b>${option.name}${unlocked?"":` · 提炼室 ${option.unlockLevel} 级解锁`}</b><span>${option.description}</span></button>`;
  }).join("")+`<p class="skill-augment-facility-note">以太提炼室 ${level}/4 · I–III级依次开放校准，IV级开放 Boss 技能遗珍。</p>`;
}

function selectRoleSkillAugment(id){
  if(outerRunState&&outerRunState.phase!=="hall")return false;
  const normalized=id==="standard"?null:id;
  if(!GameRoleSkillAugmentationSystem.select(profileState,run.role,normalized))return false;
  persistOuterLoop();
  renderSkillAugmentSelection("deckSkillAugmentOptions");
  renderSkillAugmentSelection("hallSkillAugmentOptions");
  return true;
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
  renderSkillAugmentSelection("hallSkillAugmentOptions");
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

function openDeveloperResourcePanel(message=""){
  const selectedRole=run.role&&ROLE_IDS.includes(run.role)?run.role:ROLE_IDS[0];
  const options=ROLE_IDS.map(role=>`<option value="${role}" ${role===selectedRole?"selected":""}>${ROLE_NAME[role]}</option>`).join("");
  openModal(`<div class="developer-resource-panel"><p class="eyebrow">开发者工具</p><h1>写入塔内资源</h1><p>数值会直接加入当前存档。存在锚点、研究资料与残页属于法师塔；记忆回想写入下方指定角色。</p>${message?`<p class="developer-resource-result">${message}</p>`:""}<div class="developer-resource-grid">
    <label><span>存在锚点</span><input id="developerAnchors" type="number" min="0" max="${GameDeveloperResourceSystem.MAX_GRANT}" step="1" value="0" inputmode="numeric"></label>
    <label><span>记忆回想</span><input id="developerMemories" type="number" min="0" max="${GameDeveloperResourceSystem.MAX_GRANT}" step="1" value="0" inputmode="numeric"></label>
    <label><span>研究资料</span><input id="developerResearch" type="number" min="0" max="${GameDeveloperResourceSystem.MAX_GRANT}" step="1" value="0" inputmode="numeric"></label>
    <label><span>残页</span><input id="developerFragments" type="number" min="0" max="${GameDeveloperResourceSystem.MAX_GRANT}" step="1" value="0" inputmode="numeric"></label>
    <label class="developer-memory-role"><span>回想归属角色</span><select id="developerMemoryRole">${options}</select></label>
  </div><div class="modal-actions"><button onclick="closeModal()">完成</button><button class="primary-command" onclick="grantDeveloperResources()">发放资源</button></div></div>`);
}

function grantDeveloperResources(){
  const value=id=>document.getElementById(id)?.value||0;
  const result=GameDeveloperResourceSystem.grant(profileState,{
    role:value("developerMemoryRole"),anchors:value("developerAnchors"),memories:value("developerMemories"),
    research:value("developerResearch"),fragments:value("developerFragments")
  });
  if(!result)return false;
  if(!result.applied){
    openDeveloperResourcePanel("未填写可发放的正整数。");
    return false;
  }
  if(result.grants.memories>0)GameOuterProgressionSystem.unlockProfileContent(profileState,result.role);
  GameNarrativeKnowledgeSystem.evaluate(profileState);
  persistOuterLoop();
  renderMageHall();
  const entries=[
    ["存在锚点",result.grants.anchors],["记忆回想",result.grants.memories],
    ["研究资料",result.grants.research],["残页",result.grants.fragments]
  ].filter(([,amount])=>amount>0).map(([label,amount])=>`${label} +${amount}`);
  openDeveloperResourcePanel(`已写入：${entries.join(" · ")}`);
  return true;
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
  body=`<div class="codex-summary"><span>角色 ${seenRoles.size} / ${ROLE_IDS.length}</span><span>卡牌 ${cards.filter(item=>item.seen).length} / ${cards.length}</span><span>遗珍 ${profileState.ownedArtifacts.length} / ${OUTER_CONTENT.artifacts.length}</span><span>事件 ${knownEventCount} / ${OUTER_EVENTS.length}</span></div><div class="codex-restoration"><span>残页可用于恢复一项尚未发现的事件记录。当前残页：${profileState.resources.fragments}</span><button ${profileState.resources.fragments<1||knownEventCount>=OUTER_EVENTS.length?"disabled":""} onclick="restoreFormalEventRecord()">消耗 1 残页复原</button></div><h2>角色与检验</h2><div class="codex-grid codex-role-grid">${ROLE_IDS.map(role=>`<section class="${seenRoles.has(role)?"seen":"locked"}"><b>${seenRoles.has(role)?ROLE_NAME[role]:"未登记角色"}</b><span>${seenRoles.has(role)?`${CARDS[role].length} 张卡牌 · 角色检验「${GameChapterBossSystem.forRole(role)?.name}」`:"在正式观测中相遇后登记"}</span></section>`).join("")}</div><h2>卡牌记录</h2><div class="codex-grid codex-card-grid">${cards.map(({role,card,seen})=>`<section class="${seen?"seen":"locked"}"><b>${seen?card.name:"未登记卡牌"}</b><span>${seen?`${ROLE_NAME[role]} · ${card.cost/2} 墨水 · ${card.type}<br>${card.text}`:"与对应角色交战后登记"}</span></section>`).join("")}</div><h2>锚印遗珍</h2><div class="codex-grid codex-artifact-grid">${OUTER_CONTENT.artifacts.map(item=>{const seen=profileState.ownedArtifacts.includes(item.id);return `<section class="${seen?"seen":"locked"}" ${seen?`data-artifact-id="${item.id}" data-artifact-level="1" tabindex="0"`:""}><b>${seen?item.name:"未登记遗珍"}</b><span>${seen?`${item.rarity||"记录"} · ${item.description}`:"通过事件、精英或商店取得后登记"}</span></section>`}).join("")}</div><h2>事件记录</h2><div class="codex-grid codex-event-grid">${OUTER_EVENTS.map(item=>{const seen=discoveredEvents.has(item.id);return `<section class="${seen?"seen":"locked"}"><b>${seen?item.title:"未复原事件"}</b><span>${seen?item.copy:"完成该事件，或消耗残页复原记录"}</span></section>`}).join("")}</div>`;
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
  const artifacts=(item.artifacts||[]).map(owned=>{
    const definition=OUTER_CONTENT.artifactFor(owned.id);
    if(!definition)return "";
    const level=Math.max(1,Number(owned.level)||1);
    return `<article class="archived-artifact" data-artifact-id="${definition.id}" data-artifact-level="${level}" tabindex="0">${artifactIconMarkup(definition,"",level)}<span><b>${definition.name}</b><small>${"I".repeat(level)} · ${definition.rarity}</small></span></article>`;
  }).join("");
  openModal(`<div class="archived-run-detail"><p class="eyebrow">观测复盘 · seed ${item.seed}</p><h1>${ROLE_NAME[item.role]} · ${item.outcome==="victory"?"观测完成":"观测中断"}</h1><div class="summary-grid"><div><span>战斗</span><b>${item.battleCount}</b></div><div><span>事件</span><b>${item.eventCount}</b></div><div><span>最终卡组</span><b>${item.finalDeck.length}</b></div><div><span>遗珍</span><b>${item.artifacts.length}</b></div></div>${artifacts?`<h2>遗珍构筑</h2><div class="archived-artifact-list">${artifacts}</div>`:""}<h2>路线复盘</h2><div class="summary-route">${item.routeHistory.map(row=>`<span class="route-result ${row.won===false?"lost":"won"}">${GameRunRouteSystem.TYPE_META[row.type]?.label||row.type}</span>`).join("")||"无路线记录"}</div><p>${losses?`失败分析：记录在第 ${item.battleHistory.findIndex(row=>!row.won)+1} 场战斗中断；可检查当时构筑、遗珍与公开敌方规则。`:"本次路线没有失败战斗。"}</p><div class="modal-actions"><button onclick="openFormalArchive('runs')">返回</button><button class="primary-command" onclick="replayArchivedSeed('${item.id}')">以此 seed 开始观测</button></div></div>`);
}

function replayArchivedSeed(runId){
  const record=GameFormalArchiveSystem.runFor(profileState,runId);if(!record||!ROLE_IDS.includes(record.role))return false;
  resetRuntimeRun();run.role=record.role;run.protocol=record.protocol;run.decks[record.role]=hydrateDeck(record.role,record.initialDeck);
  outerRunState=GameOuterLoopSystem.createRun({role:record.role,protocol:record.protocol,deck:serializeDeck(record.role),seed:record.seed,mode:"route",observationMode:record.observationMode,observationDepth:record.observationDepth,challengeDepth:record.challengeDepth,skillAugmentId:record.skillAugmentId});
  GameSelfProofSystem.prepareRun(profileState,outerRunState);
  outerRunState.facilityLevels=Object.fromEntries(GameOuterLoopSystem.FACILITY_IDS.map(id=>[id,profileState.facilities[id]||0]));
  closeModal();persistOuterLoop();renderRouteMap();return true;
}

function roomVisitor(roomId) {
  return ROLE_IDS.includes(run.role) ? run.role : roomId;
}

function renderRoomCG(roomId, scheduled = false, result = null) {
  const room = OUTER_CONTENT.roomFor(roomId);
  if (!room) return;
  const stage = GameOuterProgressionSystem.roomStage(profileState, roomId);
  const view = NARRATIVE_KNOWLEDGE.roomPresentation(profileState, room, ROLE_NAME[room.id]);
  const visitor=roomVisitor(roomId);
  openModal(GameRoomCGView.markup({room,roomView:view,stage,visitor,
    visitorName:ROLE_NAME[visitor]||visitor,profile:profileState,scheduled,result,roleNames:ROLE_NAME}));
}

function openHallRoom(roomId, scheduled = false) {
  renderRoomCG(roomId, scheduled);
}

function inspectRoomObject(roomId, hotspotId, scheduled = false) {
  const stage=GameOuterProgressionSystem.roomStage(profileState,roomId);
  const visitor=roomVisitor(roomId);
  const result=GameRoomInteractionSystem.inspect(profileState,{roomId,hotspotId,visitor,stage,
    runNumber:profileState.stats.runs});
  if(!result)return false;
  persistOuterLoop();
  renderRoomCG(roomId,scheduled,result);
  return true;
}

function openRoomRecords(roomId, scheduled = false) {
  const room = OUTER_CONTENT.roomFor(roomId);
  if (!room) return;
  const stage = GameOuterProgressionSystem.roomStage(profileState, roomId);
  const view = NARRATIVE_KNOWLEDGE.roomPresentation(profileState, room, ROLE_NAME[room.id]);
  const memoryEntries = OUTER_CONTENT.memories.filter(item => item.role === roomId && profileState.unlockedMemories.includes(item.id));
  const dialogues = OUTER_CONTENT.towerDialogues.filter(item => item.room === roomId && profileState.readDialogues.includes(item.id));
  const available = OUTER_CONTENT.towerDialogues.filter(item => item.room === roomId && !profileState.readDialogues.includes(item.id) && (item.condition?.minRuns || 0) <= profileState.stats.runs);
  openModal(`<div class="room-archive room-stage-${stage}"><img src="${room.asset}" alt="${view.name}"><div><p class="organization-tag">${view.organization}</p><p class="eyebrow">${view.identityKnown ? `环境阶段 ${stage} / 4 · ${room.stages[stage - 1]}` : view.stageName}</p><h1>${view.name}</h1><p>${view.function}</p><div class="archive-tabs">${available.length ? `<h2>可阅读记录</h2>${available.map(item => `<button onclick="readOptionalDialogue('${item.id}','${roomId}')">${item.title}</button>`).join("")}` : ""}<h2>记忆回想</h2>${memoryEntries.length ? memoryEntries.map(item => `<button onclick="openArchiveEntry('${item.id}')">${item.index}. ${item.title}</button>`).join("") : "<p class=\"small\">完成更多观测后解锁。</p>"}<h2>已读对话</h2>${dialogues.length ? dialogues.map(item => `<button onclick="openArchiveEntry('${item.id}')">${item.title}</button>`).join("") : "<p class=\"small\">暂无可回看的房间对话。</p>"}</div><div class="modal-actions"><button onclick="openHallRoom('${roomId}',${scheduled})">返回房间</button>${scheduled?`<button class="primary-command" onclick="openScheduledDialogue()">进行回塔对话</button>`:""}</div></div></div>`);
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
    challengeDepth:profileState.observationSettings.challengeDepth,
    skillAugmentId:GameRoleSkillAugmentationSystem.selected(profileState,run.role)
  });
  GameSelfProofSystem.prepareRun(profileState,outerRunState);
  outerRunState.facilityLevels = Object.fromEntries(GameOuterLoopSystem.FACILITY_IDS.map(id => [id, profileState.facilities[id] || 0]));
  run.rewards = 0;
  run.battles = 0;
  persistOuterLoop();
  continueOuterJourney();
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
    case "anchor": renderAnchorReward(); break;
    case "opponent":
    case "battle": enterOuterEncounter(); break;
    case "reward": enterOuterEncounter(); showRewards(); break;
    case "event": renderOuterEvent(); break;
    case "shop": renderOuterShop(); break;
    case "rest": renderOuterRest(); break;
    case "cache": renderOuterCache(); break;
    case "commission": renderOuterCommission(); break;
    case "ending": renderSelfProofEndingChoice(); break;
    case "summary": renderRunSummary(); break;
    case "facility": enterFacilityFlow(); break;
    case "return":
    case "rooms": enterReturnFlow(); break;
    default: finishOuterCycle();
  }
}

const ROUTE_NODE_MARKS = Object.freeze({battle: "战", emergency:"急", elite: "精", event: "事", shop: "商", rest: "整", cache:"藏", commission:"托", boss: "首"});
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
  const act = column?.floor || column?.act || 3;
  const actInfo = GameRunRouteSystem.currentFloor(route) || route.acts.find(item => item.id === act) || route.acts.at(-1);
  const story = ROUTE_ACT_STORIES[act] || ROUTE_ACT_STORIES[3];
  const floorStep = GameRunRouteSystem.isV2(route) ? `${column.floorColumnIndex + 1} / ${actInfo.columnCount}` : `${route.currentColumnIndex + 1} / ${route.columns.length}`;
  document.getElementById("routeActLabel").textContent = `${actInfo.title} · 路径 ${floorStep}`;
  document.getElementById("routeActTitle").textContent = "选择下一处观测节点";
  document.getElementById("routeCurrency").textContent = outerRunState.currency;
  document.getElementById("routeProgressText").textContent = `已完成 ${route.completedNodeIds.length} 个节点 · ${outerRunState.battleHistory.length} 场战斗`;
  document.getElementById("routeStoryBanner").innerHTML = `<b>${story.title}</b><span>${story.copy}</span>`;
  const activeCommissions=(route.commissions||[]).filter(item=>item.status==="active");
  if(activeCommissions.length)document.getElementById("routeStoryBanner").innerHTML+=activeCommissions.map(item=>`<span class="route-commission-status"><b>委托：${item.title}</b> · ${item.description}${item.remainingNodes!=null?` · 剩余 ${Math.max(0,item.remainingNodes)} 节点`:""}</span>`).join("");
  document.getElementById("routeActProgress").innerHTML = route.acts.map(item => {
    const status = item.id < act ? "completed" : item.id === act ? "current" : "";
    return `<div class="route-act-step ${status}"><b>${item.title}</b><span>${item.summary}</span></div>`;
  }).join("");
  const revealDistance=Math.max(profileState.facilities.astralObservatory||0,
    GameOuterProgressionSystem.combinedEffects(outerRunState).routeReveal||0,
    GameRelicV033Runtime.routeReveal(outerRunState));
  const floorIntel=(outerRunState.routeIntelFloors||[]).includes(Number(act));
  GameRouteMapView.render(document.getElementById("routeMap"),route,{
    marks:ROUTE_NODE_MARKS,revealDistance,fullIntel:floorIntel,
    enhancementFor:node=>{
      const previewRun={...outerRunState,route:{...outerRunState.route,selectedNodeId:node.id}};
      if(node.type==="boss")return GameBossChallengeEnhancementSystem.context(previewRun,true,node);
      return ["elite","emergency"].includes(node.type)?GameEnemyEnhancementSystem.context(previewRun,node.type==="elite",node.type==="emergency"):null;
    }
  });
  requestAnimationFrame(() => {
    const map=document.getElementById("routeMap");
    GameRouteMapView.resetVerticalViewport(map);
    GameRouteMapView.centerCurrentColumn(map,route.currentColumnIndex);
  });
}

function openRunAbandonConfirmation(source="route"){
  if(!outerRunState||!["route","battle"].includes(source))return false;
  const inBattle=source==="battle";
  if(outerRunState.phase!==(inBattle?"battle":"route"))return false;
  openModal(`<div class="run-abandon-confirm"><p class="eyebrow">提前收束观测</p><h1>按当前记录结束本次观测？</h1><p>已完成的节点、卡组、锚印遗珍、塔币与占领记录都会进入本局结算。未完成的路线不提供完成奖励，结算后将按正常流程返回法师塔。</p><div class="modal-actions"><button onclick="${inBattle?"pauseMenu(true)":"closeModal()"}">继续${inBattle?"战斗":"观测"}</button><button class="danger-command" onclick="confirmAbandonCurrentObservation('${source}')">确认结束并结算</button></div></div>`);
  return true;
}

function confirmAbandonCurrentObservation(source="route"){
  if(!outerRunState)return false;
  const territory=source==="battle"&&typeof counts==="function"?counts():{};
  outerRunState.deck=serializeDeck();
  const abandoned=GameOuterLoopSystem.abandonRun(outerRunState,{
    playerArea:territory.p,enemyArea:territory.e,neutralArea:territory.n,actions:source==="battle"?B?.global:0
  });
  if(!abandoned)return false;
  if(source==="battle"&&B){B.ended=true;B.busy=true;clearBattleResult();}
  run.rewards=outerRunState.battleHistory.filter(item=>item.won).length;
  run.battles=outerRunState.battleHistory.length;
  persistOuterLoop();closeModal();renderRunSummary();
  return true;
}

function selectOuterRouteNode(nodeId) {
  if(outerRunState?.pendingRelicCalibration){openRelicCalibration();return;}
  if (!outerRunState || !GameOuterLoopSystem.selectRouteNode(outerRunState, nodeId)) return;
  persistOuterLoop();
  switch (outerRunState.phase) {
    case "opponent": enterOuterEncounter(); break;
    case "event": renderOuterEvent(); break;
    case "shop": renderOuterShop(); break;
    case "rest": renderOuterRest(); break;
    case "cache": renderOuterCache(); break;
    case "commission": renderOuterCommission(); break;
  }
}

function openRelicCalibration(){
  const offer=outerRunState?.pendingRelicCalibration;if(!offer)return false;
  const labels={ink:["墨槽预热","下一战开局墨水与上限各+1"],attack:["星位校准","下一战初始书灵攻击力+0.1"],discount:["裁页预演","下一战第一张牌费用-0.5墨水"]};
  const count=offer.level>=3?2:1;
  openModal(`<div class="relic-calibration"><p class="eyebrow">三联星盘 · 第 ${offer.floor} 层校准</p><h1>选择 ${count} 项下一战校准</h1><p>可以暂时取消；进入战斗节点前必须锁定。</p><div class="relic-calibration-options">${offer.options.map(id=>`<label><input type="checkbox" value="${id}" onchange="limitRelicCalibration(this,${count})"><span><b>${labels[id][0]}</b><small>${labels[id][1]}</small></span></label>`).join("")}</div><div class="modal-actions"><button onclick="closeModal()">稍后决定</button><button class="primary-command" onclick="confirmRelicCalibration(${count})">锁定校准</button></div></div>`);return true;
}

function limitRelicCalibration(input,count){
  const checked=[...document.querySelectorAll('.relic-calibration-options input:checked')];
  if(checked.length>count)input.checked=false;
}

function confirmRelicCalibration(count){
  const choices=[...document.querySelectorAll('.relic-calibration-options input:checked')].map(input=>input.value);
  if(choices.length!==count||!GameRelicV033Runtime.chooseCalibration(outerRunState,choices))return false;
  persistOuterLoop();closeModal();renderRouteMap();return true;
}

function renderAnchorReward(){
  const reward=outerRunState?.anchorReward;
  if(!outerRunState||outerRunState.phase!=="anchor"||!reward)return;
  showScreen("anchorScreen");
  const labels={start:"观测起始锚定",floor:"层间锚室",midBoss:"定界锚室"};
  document.getElementById("anchorRewardLabel").textContent=labels[reward.kind]||"层间锚室";
  document.getElementById("anchorRewardTitle").textContent=reward.kind==="start"?"选择本次观测的第一件遗珍":"选择一件遗珍固定进当前构筑";
  document.getElementById("anchorRewardPreview").textContent=reward.enemyScalePreview;
  document.getElementById("anchorCurrency").textContent=outerRunState.currency;
  document.getElementById("anchorRewardChoices").innerHTML=reward.candidates.map(id=>{
    const def=OUTER_CONTENT.artifactFor(id);
    return `<button class="artifact-offer anchor-artifact-offer" data-artifact-id="${id}" data-artifact-level="${artifactRewardResultLevel(def)}" onclick="claimAnchorReward('${id}')">${artifactIconMarkup(def,"",artifactRewardResultLevel(def))}<span><b>${def.name}</b><small>${def.rarity} · ${artifactRewardLevelLabel(def)} · ${def.description}</small></span></button>`;
  }).join("")+`<button class="artifact-offer anchor-decline-offer" onclick="declineAnchorReward()"><span><b>离开</b><small>不固定遗珍，继续本次观测</small></span></button>`;
}

function claimAnchorReward(artifactId){
  if(!GameInterfloorRewardSystem.claim(outerRunState,artifactId))return false;
  persistOuterLoop();renderRouteMap();return true;
}

function declineAnchorReward(){
  if(!GameInterfloorRewardSystem.decline(outerRunState))return false;
  persistOuterLoop();renderRouteMap();return true;
}

function artifactRewardResultLevel(definition){
  const owned=outerRunState?.artifacts?.find(item=>item.id===definition?.id);
  return Math.min(definition?.maxLevel||1,(Number(owned?.level)||0)+1);
}

function artifactRewardLevelLabel(definition){
  const owned=outerRunState?.artifacts?.find(item=>item.id===definition?.id);
  if(!owned)return "获得 I 级";
  const roman=level=>["I","II","III"][Math.max(1,Math.min(3,level))-1];
  return `重复获得 · ${roman(owned.level)} → ${roman(artifactRewardResultLevel(definition))}`;
}

function renderOuterCache(){
  if(!outerRunState||outerRunState.phase!=="cache")return;
  const node=GameOuterLoopSystem.currentRouteNode(outerRunState);
  showScreen("cacheScreen");
  document.getElementById("cacheTitle").textContent=node?.title||"未登记锚藏";
  document.getElementById("cacheCurrency").textContent=outerRunState.currency;
  document.getElementById("cacheChoices").innerHTML=GameRunNodeSystem.cacheChoices(outerRunState,node).map(choice=>`<button class="choice-row" onclick="resolveOuterCache('${choice.id}')"><b>${choice.title}</b><span>${choice.description}</span></button>`).join("");
}

function resolveOuterCache(choiceId){
  if(!GameOuterLoopSystem.completeCache(outerRunState,choiceId))return false;
  persistOuterLoop();
  outerRunState.phase==="anchor"?renderAnchorReward():renderRouteMap();
  return true;
}

function renderOuterCommission(){
  if(!outerRunState||outerRunState.phase!=="commission")return;
  const node=GameOuterLoopSystem.currentRouteNode(outerRunState),definition=GameRunNodeSystem.commissionFor(outerRunState,node);
  showScreen("commissionScreen");
  document.getElementById("commissionTitle").textContent=definition?.title||node?.title||"边界委托台";
  document.getElementById("commissionCopy").textContent=definition?.description||"记录将在后续节点自动核对。";
  document.getElementById("commissionCurrency").textContent=outerRunState.currency;
  document.getElementById("commissionReward").textContent=definition?.reward?.currency?`完成奖励：${definition.reward.currency} 塔币`:"完成奖励：免费校准一件可升级遗珍";
}

function acceptOuterCommission(){
  if(!GameOuterLoopSystem.completeCommission(outerRunState))return false;
  persistOuterLoop();renderRouteMap();return true;
}

function enterOuterEncounter() {
  enterRoom();
  const node = document.querySelector("#room .room-node");
  const boss = outerRunState && GameOuterLoopSystem.isBossBattle(outerRunState);
  const midBoss = outerRunState && GameOuterLoopSystem.isMidBossBattle(outerRunState);
  const finalBoss = outerRunState && GameOuterLoopSystem.isFinalBossBattle(outerRunState);
  const elite = outerRunState && GameOuterLoopSystem.isEliteBattle(outerRunState);
  const emergency=outerRunState&&GameOuterLoopSystem.isEmergencyBattle(outerRunState);
  const enhancement=GameEnemyEnhancementSystem.context(outerRunState,elite,emergency);
  const routeNode = GameOuterLoopSystem.currentRouteNode(outerRunState);
  const elitBoss=GameElitBossSystem.context(outerRunState,finalBoss);
  const traceBoss = elitBoss?null:GameTraceBossSystem.context(outerRunState, finalBoss);
  const chapterBoss=GameChapterBossSystem.context(outerRunState,finalBoss);
  const bossEnhancement=GameBossChallengeEnhancementSystem.context(outerRunState,boss,routeNode);
  if (node) {
    node.classList.toggle("trace-boss-node", Boolean(traceBoss||elitBoss));
    node.innerHTML = elitBoss
      ? `<img src="${elitBoss.asset}" alt=""><span><b>${elitBoss.name}</b><small>自证期最终战 · 内部稳定性检验${bossEnhancement?`<br>专属强化：${bossEnhancement.name} · ${bossEnhancement.effectText}`:""}</small></span>`
      : traceBoss
      ? `<img src="${traceBoss.asset}" alt=""><span><b>${traceBoss.name}</b><small>深层追溯最终战 · 自动预案${bossEnhancement?`<br>专属强化：${bossEnhancement.name} · ${bossEnhancement.effectText}`:""}</small></span>`
      : chapterBoss
      ? `<b>${chapterBoss.title}</b><span>角色章节 Boss<small>${chapterBoss.name} · ${chapterBoss.effectText}${bossEnhancement?`<br>专属强化：${bossEnhancement.name} · ${bossEnhancement.effectText}`:""}</small></span>`
      : `<b>${routeNode?.title || (boss ? "塔心终局" : `卷轴战场 ${outerRunState.battleIndex + 1}`)}</b><span>${midBoss ? `第二层 Boss · 第3级战斗强度${bossEnhancement?`<small>专属强化：${bossEnhancement.name} · ${bossEnhancement.effectText}</small>`:""}` : boss ? `最终 Boss · 第4级战斗强度${bossEnhancement?`<small>专属强化：${bossEnhancement.name} · ${bossEnhancement.effectText}</small>`:""}` : elite ? `精英战斗 · ${enhancement.name}<small>${enhancement.effectText}</small>` : emergency?`紧急检验 · ${enhancement.name}<small>${enhancement.description}</small>`:"普通战斗"}</span>`;
  }
  const heading = document.querySelector("#room > h1");
  if (heading) heading.textContent = elitBoss?"自证期 · 终雨检验":traceBoss ? "深层追溯 · 第二周目预案" : `本次观测 · ${midBoss ? "中层检验" : boss ? "最终战" : elite ? "精英检验" : emergency?"紧急检验":`第 ${outerRunState.battleIndex + 1} 场战斗`}`;
  const start = document.getElementById("roomBattleButton");
  if (start) start.textContent = outerRunState.phase === "battle" ? "重新进入当前战斗" : boss ? "确认并挑战 Boss" : "确认对手并进入战斗";
}

function outerAvailableOpponents() {
  if (!outerRunState) return GameOpponentSelection.available(ROLE_IDS, CARDS);
  return GameOuterLoopSystem.availableOpponents(outerRunState, ROLE_IDS);
}

function currentEnemyEnhancementSummary(){
  if(!outerRunState)return "";
  const enhancement=GameEnemyEnhancementSystem.context(outerRunState,GameOuterLoopSystem.isEliteBattle(outerRunState),GameOuterLoopSystem.isEmergencyBattle(outerRunState));
  const bossEnhancement=GameBossChallengeEnhancementSystem.context(outerRunState,GameOuterLoopSystem.isBossBattle(outerRunState));
  return [enhancement&&`强化协议：${enhancement.name}（${enhancement.effectText}）`,bossEnhancement&&`Boss 专属强化：${bossEnhancement.name}（${bossEnhancement.effectText}）`].filter(Boolean).map(text=>`　${text}`).join("");
}

function prepareOuterBattle(opponentId) {
  if (!outerRunState) return null;
  if (!GameOuterLoopSystem.lockOpponent(outerRunState, opponentId, ROLE_IDS)) return false;
  run.opponentRole = outerRunState.currentOpponentId;
  persistOuterLoop();
  const boss = GameOuterLoopSystem.isBossBattle(outerRunState);
  const finalBoss=GameOuterLoopSystem.isFinalBossBattle(outerRunState);
  const elitBoss=GameElitBossSystem.context(outerRunState,finalBoss);
  const chapterBoss=GameChapterBossSystem.context(outerRunState,finalBoss);
  const emergency=GameOuterLoopSystem.isEmergencyBattle(outerRunState);
  const routeNode=GameOuterLoopSystem.currentRouteNode(outerRunState);
  const combatTier=finalBoss?4:GameOuterLoopSystem.isMidBossBattle(outerRunState)?3:routeNode?.floor||1;
  const enemyEnhancement=GameEnemyEnhancementSystem.context(outerRunState,GameOuterLoopSystem.isEliteBattle(outerRunState),emergency);
  const bossEnhancement=GameBossChallengeEnhancementSystem.context(outerRunState,boss,routeNode);
  const outerEffects=GameRelicV033Runtime.prepareBattle(outerRunState,GameRelicV032Runtime.prepareBattle(
    outerRunState,GameOuterProgressionSystem.combinedEffects(outerRunState)
  ));
  persistOuterLoop();
  return {
    seed: GameOuterLoopSystem.battleSeed(outerRunState),
    boss,
    elite: GameOuterLoopSystem.isEliteBattle(outerRunState),
    emergency,
    combatTier,
    protocol: outerRunState.protocol,
    skillAugmentId:outerRunState.skillAugmentId,
    skillArtifact:GameRoleSkillAugmentationSystem.artifactState(outerRunState),
    outerEffects,
    challengeDepth:outerRunState.challengeDepth,
    enemyEnhancement,
    bossEnhancement,
    chapterBoss,
    traceBoss:elitBoss?null:GameTraceBossSystem.context(outerRunState,finalBoss),
    elitBoss
  };
}

function currentOuterBattleContext() {
  if (!outerRunState || outerRunState.phase !== "battle") return null;
  const boss = GameOuterLoopSystem.isBossBattle(outerRunState);
  const finalBoss=GameOuterLoopSystem.isFinalBossBattle(outerRunState);
  const elitBoss=GameElitBossSystem.context(outerRunState,finalBoss);
  const chapterBoss=GameChapterBossSystem.context(outerRunState,finalBoss);
  const emergency=GameOuterLoopSystem.isEmergencyBattle(outerRunState);
  const routeNode=GameOuterLoopSystem.currentRouteNode(outerRunState);
  const combatTier=finalBoss?4:GameOuterLoopSystem.isMidBossBattle(outerRunState)?3:routeNode?.floor||1;
  const enemyEnhancement=GameEnemyEnhancementSystem.context(outerRunState,GameOuterLoopSystem.isEliteBattle(outerRunState),emergency);
  const bossEnhancement=GameBossChallengeEnhancementSystem.context(outerRunState,boss,routeNode);
  return {
    seed: GameOuterLoopSystem.battleSeed(outerRunState),
    boss,
    elite: GameOuterLoopSystem.isEliteBattle(outerRunState),
    emergency,
    combatTier,
    protocol: outerRunState.protocol,
    skillAugmentId:outerRunState.skillAugmentId,
    skillArtifact:GameRoleSkillAugmentationSystem.artifactState(outerRunState),
    outerEffects: GameRelicV033Runtime.prepareBattle(outerRunState,GameOuterProgressionSystem.combinedEffects(outerRunState)),
    challengeDepth:outerRunState.challengeDepth,
    enemyEnhancement,
    bossEnhancement,
    chapterBoss,
    traceBoss:elitBoss?null:GameTraceBossSystem.context(outerRunState,finalBoss),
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
  const territory=typeof counts==="function"?counts():{};
  if (!GameOuterLoopSystem.completeBattle(outerRunState, won,{
    playerArea:territory.p,enemyArea:territory.e,neutralArea:territory.n,actions:B?.global
  })) return false;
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

function artifactIconMarkup(definition,extraClass="",levelOverride=null){
  if(!definition)return "";
  const level=Math.max(1,Number(levelOverride??outerRunState?.artifacts?.find(item=>item.id===definition.id)?.level)||1);
  const inspect=`data-artifact-id="${definition.id}" data-artifact-level="${level}" tabindex="0"`;
  if(!definition.art)return `<div class="artifact-icon ${extraClass}" ${inspect} aria-hidden="true"></div>`;
  if(definition.art?.asset)return `<div class="artifact-icon ${extraClass}" ${inspect} style="background-image:url('${definition.art.asset}');background-size:cover;background-position:center"></div>`;
  return `<div class="artifact-icon ${extraClass}" ${inspect} style="--artifact-x:${definition.art.index%4};--artifact-y:${Math.floor(definition.art.index/4)}"></div>`;
}

function outerEliteArtifactRewardDefinition(){
  if(!outerRunState||outerRunState.phase!=="reward")return null;
  const reward=GameOuterProgressionSystem.eliteArtifactReward(outerRunState);
  const battle=outerRunState.battleHistory.at(-1);
  if(!battle?.elite||!reward||reward.status!=="pending"||reward.key!==`${outerRunState.id}:elite:${battle.index}`)return null;
  return {reward,definition:reward.artifactId?OUTER_CONTENT.artifactFor(reward.artifactId):null};
}

function claimEliteArtifactReward(){
  if(!GameOuterProgressionSystem.claimEliteArtifact(outerRunState))return false;
  persistOuterLoop();showRewards();return true;
}

function declineEliteArtifactReward(){
  if(!GameOuterProgressionSystem.declineEliteArtifact(outerRunState))return false;
  persistOuterLoop();showRewards();return true;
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
  else if(outerRunState.phase==="anchor")renderAnchorReward();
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
  document.getElementById("eventChoices").innerHTML = event.choices.map((choice, index) => {
    const artifactOffer=eventArtifactPurchaseChoice(choice)?GameEventArtifactOfferSystem.ensure(outerRunState,event,index,choice):null;
    const canApply=artifactOffer?artifactOffer.items.some(item=>GameEventArtifactOfferSystem.canSelect(outerRunState,artifactOffer,item.artifactId)):
      GameOuterProgressionSystem.canApplyEventChoice(outerRunState,event,choice,run.decks[run.role].length);
    const fixedArtifact=choice.effect?.artifactId?OUTER_CONTENT.artifactFor(choice.effect.artifactId):null;
    const inspect=fixedArtifact?`data-artifact-id="${fixedArtifact.id}" data-artifact-level="1" tabindex="0"`:"";
    return `
    <button type="button" class="choice-row ${canApply?"":"unavailable"}" ${inspect} aria-disabled="${!canApply}" onclick="${canApply?`resolveOuterEvent(${index})`:"return false"}">
      <b>${choice.label}</b><span>${choice.detail}</span>
    </button>`}).join("")+`<button type="button" class="choice-row event-leave-choice" onclick="leaveOuterEvent()"><b>离开</b><span>不支付代价，也不取得任何收益</span></button>`;
  document.getElementById("eventCurrency").textContent = outerRunState.currency;
  persistOuterLoop();
}

function eventArtifactPurchaseChoice(choice){
  return Boolean((choice?.cost?.currency||0)>0&&(choice?.effect?.artifact||choice?.effect?.artifactId));
}

function openEventArtifactOffer(event,choiceIndex,choice){
  const offer=GameEventArtifactOfferSystem.ensure(outerRunState,event,choiceIndex,choice);
  if(!offer?.items?.length)return false;
  openModal(`<div class="event-artifact-offer"><p class="eyebrow">事件遗珍候选 · 价格按强度结算</p><h1>选择一件锚印遗珍</h1><div class="artifact-shop-grid">${offer.items.map(item=>{
    const definition=OUTER_CONTENT.artifactFor(item.artifactId),affordable=GameEventArtifactOfferSystem.canSelect(outerRunState,offer,item.artifactId);
    return `<button class="artifact-offer anchor-artifact-offer ${affordable?"":"unavailable"}" data-artifact-id="${definition.id}" data-artifact-level="${artifactRewardResultLevel(definition)}" aria-disabled="${!affordable}" onclick="resolveOuterEvent(${choiceIndex},null,'${definition.id}')">${artifactIconMarkup(definition,"",artifactRewardResultLevel(definition))}<span><b>${definition.name}</b><small>${definition.rarity} · ${artifactRewardLevelLabel(definition)} · 强度 ${definition.powerBudget.toFixed(2)} · ${item.price} 塔币</small></span></button>`;
  }).join("")}</div><div class="modal-actions"><button onclick="closeModal()">返回事件</button><button onclick="leaveOuterEvent()">不要遗珍并离开</button></div></div>`);
  return true;
}

function leaveOuterEvent(){
  if(!outerRunState||outerRunState.phase!=="event")return false;
  const event=currentEvent();
  if(!GameOuterLoopSystem.completeEvent(outerRunState,{eventId:event?.id||null,choice:"离开",declined:true}))return false;
  closeModal();
  persistOuterLoop();
  if(outerRunState.phase==="route")renderRouteMap();
  else if(outerRunState.phase==="shop")renderOuterShop();
  else enterOuterEncounter();
  return true;
}

function resolveOuterEvent(choiceIndex, removeIndex = null, artifactId = null) {
  if (!outerRunState || outerRunState.phase !== "event") return;
  const event = currentEvent();
  const choice = event.choices[choiceIndex];
  if (!choice) return;
  const artifactOffer=eventArtifactPurchaseChoice(choice)?GameEventArtifactOfferSystem.ensure(outerRunState,event,choiceIndex,choice):null;
  if(artifactOffer&&!artifactId)return openEventArtifactOffer(event,choiceIndex,choice);
  const artifactItem=artifactId&&artifactOffer?.items.find(item=>item.artifactId===artifactId);
  if(artifactOffer&&!GameEventArtifactOfferSystem.canSelect(outerRunState,artifactOffer,artifactId))return false;
  if (choice.cost?.removeCard && removeIndex == null) {
    openOuterDeckSelection("事件代价 · 选择要精简的卡牌", index => resolveOuterEvent(choiceIndex, index));
    return;
  }
  const applied = GameOuterProgressionSystem.applyEventChoice(outerRunState, event, choice, {
    deckLength: () => run.decks[run.role].length,
    removeCard: () => removeOuterDeckCard(removeIndex),
    addCard: () => addDeterministicOuterCard(choiceIndex),
    artifactId:artifactId||null,
    currencyCost:artifactItem?.price
  });
  if (!applied) return;
  if(artifactOffer)GameEventArtifactOfferSystem.markClaimed(artifactOffer,artifactId);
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
    const resultLevel=artifactRewardResultLevel(def);
    return `<article class="artifact-offer ${item.sold ? "sold" : ""}" data-artifact-id="${def.id}" data-artifact-level="${resultLevel}" tabindex="0">${artifactIconMarkup(def,"",resultLevel)}<div><b>${def.name}</b><p>${def.description}</p><span>${def.rarity}锚印遗珍 · ${artifactRewardLevelLabel(def)}</span></div><button ${item.sold || outerRunState.currency < item.cost ? "disabled" : ""} onclick="buyOuterShopArtifact(${index})">${item.sold ? "已售出" : `${item.cost} 塔币`}</button></article>`;
  }).join("");
  const service = document.getElementById("shopServiceButton");
  const shopId=GameShopInventorySystem.keyFor(outerRunState);
  const serviceUsed=GameShopInventorySystem.serviceUsed(outerRunState,shopId);
  const serviceCost = Math.max(10, GameShopInventorySystem.serviceCost(outerRunState) - (GameOuterProgressionSystem.combinedEffects(outerRunState).serviceDiscount || 0));
  service.disabled = serviceUsed || outerRunState.currency < serviceCost || run.decks[run.role].length <= 1;
  service.textContent = serviceUsed ? "卡页整理 · 已使用" : `卡页整理 · ${serviceCost} 塔币`;
  const intel = document.getElementById("shopIntelButton");
  const intelCost = GameOuterProgressionSystem.combinedEffects(outerRunState).freeRouteIntel ? 0 : 20;
  const currentFloorId=GameRunRouteSystem.currentFloor(outerRunState.route)?.id||1;
  const hasFloorIntel=(outerRunState.routeIntelFloors||[]).includes(currentFloorId);
  intel.disabled = hasFloorIntel || outerRunState.currency < intelCost;
  intel.textContent = hasFloorIntel ? "本层路线情报 · 已取得" : `本层路线情报 · ${intelCost || "免费"}`;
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
  if(GameRunRouteSystem.isV2(outerRunState.route))GameRunRouteSystem.revealHiddenEdges(outerRunState.route,{floor:GameRunRouteSystem.currentFloor(outerRunState.route)?.id,count:1});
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
  openModal(`<div class="release-readiness"><p class="eyebrow">v0.3.1 正式平衡记录</p><h1>本地平衡门禁</h1><p>只统计本机完成的公开战斗结果，不记录手牌、未来随机或剧情选择。</p><div class="release-gate-grid">${gate("普通战时长",report.gates.duration,`${report.averageMinutes.toFixed(1)} 分钟`,`8-12 分钟`)}${gate("90 行动占比",report.gates.settlement,`${(report.settlementRate*100).toFixed(1)}%`,`低于 15%`)}${gate("四角色胜率差",report.gates.roleSpread,`${(report.roleWinSpread*100).toFixed(1)}%`,`不高于 12%`)}${gate("商店有效购买",report.gates.shop,`${report.averageShopPurchases.toFixed(2)} 次`,`平均 1-2 次`)}</div><h2>角色样本</h2><div class="release-role-rows">${roleRows||"尚无普通战样本。"}</div><p class="small">临时物品主导性和永久成长核心决策仍需结合本机记录复核。</p><button onclick="closeModal()">关闭</button></div>`);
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
  if (choice === "upgrade") return openOuterArtifactSelection("休整 · 选择要校准的锚印遗珍", artifactId => finishOuterRest(choice, {artifactId}));
  finishOuterRest(choice);
}

function openOuterArtifactSelection(title,onSelect){
  const entries=(outerRunState?.artifacts||[]).map(owned=>({owned,definition:OUTER_CONTENT.artifactFor(owned.id)}))
    .filter(entry=>entry.definition&&entry.owned.level<(entry.definition.maxLevel||1));
  if(!entries.length)return false;
  openModal(`<div class="outer-artifact-selection"><h1>${title}</h1><div class="outer-artifact-choice-list">${entries.map(entry=>`<button data-artifact-id="${entry.definition.id}" data-artifact-level="${entry.owned.level}" onclick="outerArtifactSelectionCallback('${entry.definition.id}')">${artifactIconMarkup(entry.definition)}<span><b>${entry.definition.name} · ${"I".repeat(entry.owned.level)}</b><small>校准后：${"I".repeat(entry.owned.level+1)}</small></span></button>`).join("")}</div><button onclick="closeModal()">取消</button></div>`);
  window.outerArtifactSelectionCallback=onSelect;
  return true;
}

function finishOuterRest(choice, handlers = {}) {
  if (!GameOuterProgressionSystem.resolveRest(outerRunState, choice, handlers)) return;
  if(choice==="scout"&&GameRunRouteSystem.isV2(outerRunState.route))GameRunRouteSystem.revealHiddenEdges(outerRunState.route,{floor:GameRunRouteSystem.currentFloor(outerRunState.route)?.id,count:1});
  if (!GameOuterLoopSystem.completeRest(outerRunState, {choice})) return;
  persistOuterLoop();
  closeModal();
  renderRouteMap();
}

function renderRunSummary() {
  if (!outerRunState || outerRunState.phase !== "summary") return;
  showScreen("summaryScreen");
  const won = outerRunState.outcome === "victory";
  const abandoned=outerRunState.outcome==="abandoned";
  document.getElementById("summaryOutcome").textContent = won ? "本次观测完成" : abandoned?"本次观测已提前收束":"观测中断";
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
    }).concat(outerRunState.outcome === "defeat" ? [`<span class="route-result lost">${GameOuterLoopSystem.currentRouteNode(outerRunState)?.title || "战斗"} · 中断</span>`] : abandoned?[`<span class="route-result lost">主动结束观测 · 当前记录已保留</span>`]:[]).join("")
    : outerRunState.battleHistory.map(item =>
      `<span class="route-result ${item.won ? "won" : "lost"}">${ROLE_NAME[item.opponentId]}${item.boss ? " · Boss" : ""}</span>`).join("");
  const minimum=(profileState.facilities?.aetherRefinery||0)<1?GameOuterLoopSystem.WORKSHOP_COST:0;
  const score=GameRunSettlementScoreSystem.score(outerRunState,{
    effects:GameOuterProgressionSystem.combinedEffects(outerRunState),minimumAnchors:minimum
  });
  const summaryArtifacts=(outerRunState.artifacts||[]).map(owned=>{
    const definition=OUTER_CONTENT.artifactFor(owned.id),level=Math.max(1,Number(owned.level)||1);
    return definition?`<span class="summary-artifact" data-artifact-id="${definition.id}" data-artifact-level="${level}" tabindex="0">${artifactIconMarkup(definition,"",level)}<b>${definition.name}</b></span>`:"";
  }).join("");
  document.getElementById("summaryScore").innerHTML=`<header><div><span>基础观测评分</span><b>${score.rawScore} / ${score.baseMaxAnchors}</b></div><div><span>观测深度倍率</span><b>×${score.difficultyMultiplier.toFixed(1)}</b><small>本局上限 ${score.maxAnchors}</small></div><div>${GameRunResourceView.icon("anchors")}<span>预计存在锚点</span><b>${score.anchorGain}</b></div><div>${GameRunResourceView.icon("memories")}<span>预计记忆回想</span><b>${score.memoryGain}</b></div></header><div class="summary-score-grid">${score.components.map(item=>`<div><span>${item.label}</span><b>${item.value} / ${item.cap}</b></div>`).join("")}</div><p>${GameRunResourceView.icon("currency")} 剩余塔币 ${score.metrics.currency} · 累计占领 ${score.metrics.playerArea.toFixed(1)} U² · 遗珍 ${score.metrics.artifacts} 件${score.minimumApplied?" · 已应用首次建塔 60 锚点保底":""}</p>${summaryArtifacts?`<div class="summary-artifact-list">${summaryArtifacts}</div>`:""}`;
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
  document.getElementById("facilityReward").innerHTML = `${GameRunResourceView.icon("anchors")} 本局获得 ${outerRunState.settlement.anchorGain} 存在锚点 · ${GameRunResourceView.icon("memories")} ${outerRunState.settlement.memoryGain} 记忆回想 · ${GameRunResourceView.icon("research")} ${outerRunState.settlement.researchGain} 研究 · ${GameRunResourceView.icon("fragments")} ${outerRunState.settlement.fragmentGain} 残页`;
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
    return `<button type="button" class="character-room room-stage-${stage} ${active ? "has-dialogue" : ""}" onclick="openHallRoom('${room.id}',${active})"><img class="room-character-portrait" src="${room.asset}" alt=""><span><b>${view.name}</b><small>${view.organization} · ${active ? "有新的回塔对话" : stageName}</small></span></button>`;
  }).join("");
  const current = GameOuterProgressionSystem.currentScheduledDialogue(outerRunState);
  document.getElementById("returnDialoguePrompt").innerHTML = current ? `<b>${current.title}</b><span>${ROLE_NAME[current.speaker] || current.speaker}正在等待本次回塔记录。</span><button onclick="openScheduledRoom()">进入房间</button>` : `<b>回塔调度完成</b><span>本次最多安排一段主线与一段角色内容，其余记录可以在大厅回看。</span>`;
  document.getElementById("returnHallButton").disabled = !GameOuterLoopSystem.canReturnToHall(outerRunState);
}

function openScheduledRoom() {
  const dialogue=GameOuterProgressionSystem.currentScheduledDialogue(outerRunState);
  if(dialogue?.room)openHallRoom(dialogue.room,true);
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
