import {spawn} from "node:child_process";
import {existsSync} from "node:fs";
import {mkdtemp, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";
import {pathToFileURL} from "node:url";

const browserPath = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
].find(existsSync);
if (!browserPath) throw new Error("Chrome or Edge is required for the browser smoke test.");

const debugPort = 9237;
const profileDir = await mkdtemp(join(tmpdir(), "inkbound-smoke-"));
const gameUrl = pathToFileURL(resolve("Fading Edge.html")).href;
const spinePreviewUrl = pathToFileURL(resolve("spine-preview.html")).href;
const browser = spawn(browserPath, [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  "--disable-dev-shm-usage",
  "--allow-file-access-from-files",
  "--hide-scrollbars",
  "--no-first-run",
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${profileDir}`,
  "--window-size=1440,1000",
  gameUrl
], {stdio: "ignore"});

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function browserTarget() {
  for (let attempt = 0; attempt < 150; attempt++) {
    try {
      const response = await fetch(`http://127.0.0.1:${debugPort}/json`);
      const targets = await response.json();
      const page = targets.find(target => target.type === "page");
      if (page) return page;
    } catch {}
    await delay(100);
  }
  throw new Error("Edge DevTools endpoint did not become ready.");
}

class CdpClient {
  constructor(url) {
    this.socket = new WebSocket(url);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
  }

  async open() {
    await new Promise((resolve, reject) => {
      this.socket.addEventListener("open", resolve, {once: true});
      this.socket.addEventListener("error", reject, {once: true});
    });
    this.socket.addEventListener("message", event => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        if (message.error) pending.reject(new Error(message.error.message));
        else pending.resolve(message.result);
      } else {
        this.events.push(message);
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    this.socket.send(JSON.stringify({id, method, params}));
    return new Promise((resolve, reject) => this.pending.set(id, {resolve, reject}));
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {expression, awaitPromise: true, returnByValue: true});
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }

  close() {
    this.socket.close();
  }
}

async function screenshot(client, file) {
  const result = await client.send("Page.captureScreenshot", {format: "png", captureBeyondViewport: false});
  await writeFile(file, Buffer.from(result.data, "base64"));
}

try {
  const target = await browserTarget();
  const client = new CdpClient(target.webSocketDebuggerUrl);
  await client.open();
  await client.send("Runtime.enable");
  await client.send("Page.enable");
  await delay(700);

  const registration = await client.evaluate(`({
    ready: document.readyState,
    roles: ROLE_IDS,
    cards20735: CARDS["20735"].length,
    totalCards:Object.values(CARDS).flat().length,
    spatialCards:GameSpatialEffectProfiles.cards().length,
    spatialSkills:GameSpatialEffectProfiles.skills().length,
    brushProfiles:GameBrushProfiles.all().length,
    relicMechanismHooks:GameRelicMechanismSystem.HOOKS.length,
    bossEnhancements:GameBossChallengeEnhancementSystem.ENHANCEMENTS.length,
    settlementCaps:{
      base:GameRunSettlementScoreSystem.score({challengeDepth:0,battleHistory:[]}).maxAnchors,
      deepest:GameRunSettlementScoreSystem.score({challengeDepth:10,battleHistory:[]}).maxAnchors
    },
    foundationChapters:GameTowerFoundationContent.chapters.length,
    motionTypes:GameBrushMotion.types,
    physicalSpineBundles:Object.keys(GameSpineAssets).length,
    missingSpatialCards:Object.values(CARDS).flat().filter(card=>!GameSpatialEffectProfiles.get(card.name)).map(card=>card.name),
    resourceSpiritStats:(()=>{
      const resources=Object.values(CARDS).flat().filter(card=>card.type==="资源书灵");
      const complete=resources.every(card=>["attack","hp","move","paint"].every(key=>Number.isFinite(resolvedCardStats(card)?.[key])));
      const rendered=Object.fromEntries(["sina","fine"].map(role=>{
        chooseRole(role);
        const cards=[...document.querySelectorAll("#deckList .deck-item")].filter(item=>item.querySelector(".card-meta span:first-child")?.textContent==="资源书灵");
        return [role,cards.length===4&&cards.every(item=>item.querySelectorAll(".card-footer .card-stat").length===4)];
      }));
      return {count:resources.length,complete,rendered};
    })()
  })`);

  await client.evaluate(`showScreen("roles")`);
  await delay(100);
  registration.roleCards = await client.evaluate(`document.querySelectorAll("#roleGrid .role-card").length`);
  registration.has20735 = await client.evaluate(`document.getElementById("roleGrid").textContent.includes("20735")`);
  registration.roleSelectionNamesOnly = await client.evaluate(`(()=>{
    const text=document.getElementById("roleGrid").textContent;
    return !/角色技能|冷却|汐露砥|第三脑|三周目|创世引擎/.test(text)&&
      [...document.querySelectorAll("#roleGrid .role-card")].every(card=>card.querySelector("h2")&&card.querySelector("button"));
  })()`);
  registration.artifactInspectorIcons = await client.evaluate(`(()=>{
    const target=document.createElement("button");
    target.dataset.artifactLevel="1";
    document.body.appendChild(target);
    const inspect=id=>{
      target.dataset.artifactId=id;
      GameArtifactInspectorView.show(target);
      const art=document.querySelector("#artifactInspector .artifact-inspector-art");
      return {id,background:getComputedStyle(art).backgroundImage,atlas:art.classList.contains("atlas")};
    };
    const result=[inspect("thread-compass"),inspect("echoing-pen-tongue")];
    GameArtifactInspectorView.hide();target.remove();return result;
  })()`);
  registration.delegatedArtifactHover = await client.evaluate(`(()=>{
    const target=document.createElement("button");
    target.dataset.artifactId="shed-cage-key";target.dataset.artifactLevel="1";
    target.setAttribute("aria-disabled","true");document.body.appendChild(target);
    target.dispatchEvent(new MouseEvent("pointerover",{clientX:20,clientY:20,bubbles:true}));
    const inspector=document.getElementById("artifactInspector");
    const result={visible:!inspector.hidden,title:inspector.querySelector("h2")?.textContent||"",levels:inspector.querySelectorAll(".artifact-inspector-levels section").length};
    target.dispatchEvent(new MouseEvent("pointerout",{bubbles:true}));target.remove();return result;
  })()`);
  const spineRuntime = await client.evaluate(`(async()=>{
    const canvas=document.createElement("canvas");
    const gl=canvas.getContext("webgl2")||canvas.getContext("webgl");
    if(!gl)throw new Error("Spine smoke test requires WebGL");
    const names=["spawn","idle","move","attack","hurt","death"];
    const profile={id:"smoke.spirit",textureFile:"texture.png",scale:1};
    const asset={
      skeleton:{
        skeleton:{hash:"smoke",spine:"4.2.43",x:0,y:0,width:1,height:1},
        bones:[{name:"root"}],
        animations:Object.fromEntries(names.map(name=>[name,{}]))
      },
      atlas:"texture.png\\nsize: 1,1\\nformat: RGBA8888\\nfilter: Nearest,Nearest\\nrepeat: none\\n",
      textureDataUrl:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
    };
    const entity=await GameSpineRuntimeAdapter.create({gl,profile,assets:{[profile.id]:asset}});
    entity.update(1/60);
    const result={
      adapterVersion:GameSpineRuntimeAdapter.version,
      animation:entity.state.getCurrent(0)?.animation?.name||null,
      skeletonVersion:entity.skeletonData.version||"4.2.43"
    };
    entity.dispose();
    return result;
  })()`);
  const spineAssetCoverage = await client.evaluate(`(async()=>{
    const canvas=document.createElement("canvas");
    const gl=canvas.getContext("webgl2")||canvas.getContext("webgl");
    if(!gl)throw new Error("Spine asset coverage requires WebGL");
    const rows=[];
    for(const profile of GameSpiritVisualProfiles.all()){
      const entity=await GameSpineRuntimeAdapter.create({gl,profile});
      for(const animation of profile.requiredAnimations){
        entity.setAnimation(animation,false);
        entity.update(1/60);
      }
      rows.push({
        id:profile.id,
        assetId:profile.assetId,
        animations:profile.requiredAnimations.length,
        bones:entity.skeletonData.bones.length,
        slots:entity.skeletonData.slots.length
      });
      entity.dispose();
    }
    return {count:rows.length,independent:rows.every(row=>row.id===row.assetId),rows};
  })()`);
  await screenshot(client, ".tmp-20735-roles.png");

  const alisaUi = await client.evaluate(`(()=>{
    chooseRole("alisa");
    profileState.facilities.aetherRefinery=3;
    profileState.facilities.inkWorkshop=3;
    renderDeck();
    selectRoleSkillAugment("alisa-barbed-thread");
    const configurableIndex=run.decks.alisa.findIndex(instance=>getDef(instance)?.target==="summon");
    const strategyCount=GameSpiritActionStrategies.options().length;
    setActionLogic(configurableIndex,"item");
    const serialized=serializeDeck("alisa");
    const restored=hydrateDeck("alisa",serialized);
    return {
      screen:document.querySelector(".screen.active").id,
      role:run.role,
      deckSize:run.decks.alisa.length,
      renderedCards:document.querySelectorAll("#deckList .deck-item").length,
      cardArt:[...document.querySelectorAll("#deckList .card-art")].every(element=>element.style.cssText.includes("alisa_card_art_set.png")),
      portraitLoaded:document.querySelector("#roles .role-card:last-child .role-portrait")?.classList.contains("loaded")||false,
      strategyCount,
      actionControls:document.querySelectorAll("#deckList .action-logic-control").length,
      descriptions:[...document.querySelectorAll("#deckList .action-logic-control small")].every(element=>element.textContent.trim().length>=10),
      skillOptions:document.querySelectorAll("#deckSkillAugmentOptions .skill-augment-option").length,
      selectedSkill:document.querySelector("#deckSkillAugmentOptions .skill-augment-option.selected b")?.textContent||"",
      configured:run.decks.alisa[configurableIndex].actionLogic==="item",
      restored:restored[configurableIndex].actionLogic==="item"
    };
  })()`);
  await screenshot(client, ".tmp-alisa-deck.png");
  alisaUi.hall=await client.evaluate(`enterMageHall();({
    screen:document.querySelector(".screen.active").id,
    role:document.getElementById("hallRoleName").textContent,
    protocol:document.getElementById("hallProtocol").textContent,
    facilities:document.querySelectorAll("#hallFacilityGrid .hall-facility").length,
    rooms:document.querySelectorAll("#hallRoomSummary button").length,
    resourceReadouts:["hallAnchors","hallMemory","hallResearch","hallFragments"].every(id=>document.getElementById(id)),
    manualSlots:(()=>{openSaveManager();const count=document.querySelectorAll(".save-slot").length;closeModal();return count})(),
    newGameButton:[...document.querySelectorAll("#menu button")].some(button=>button.textContent.includes("从头开始"))
    ,namesOnlyRooms:!/(汐露砥|第三脑|防御主管|三周目|创世引擎)/.test(document.getElementById("hallRoomSummary").textContent)
    ,observationStart:document.getElementById("hallStartButton").textContent.includes("开始本次观测")
    ,skillOptions:document.querySelectorAll("#hallSkillAugmentOptions .skill-augment-option").length
    ,selectedSkill:document.querySelector("#hallSkillAugmentOptions .skill-augment-option.selected b")?.textContent||""
    ,startButtonHeight:document.getElementById("hallStartButton").getBoundingClientRect().height
    ,developerPanel:(()=>{
      const button=document.getElementById("developerResourceButton");
      const snapshot=JSON.parse(JSON.stringify(profileState));
      const before={anchors:profileState.resources.anchors,memories:profileState.memories.fine,
        research:profileState.resources.research,fragments:profileState.resources.fragments};
      openDeveloperResourcePanel();
      const modal=document.getElementById("modal");
      const result={button:Boolean(button),inputs:modal.querySelectorAll('.developer-resource-grid input[type="number"]').length,
        roles:modal.querySelectorAll("#developerMemoryRole option").length,
        grant:[...modal.querySelectorAll("button")].some(item=>item.textContent.includes("发放资源"))};
      document.getElementById("developerAnchors").value=3;
      document.getElementById("developerMemories").value=2;
      document.getElementById("developerResearch").value=4;
      document.getElementById("developerFragments").value=5;
      document.getElementById("developerMemoryRole").value="fine";
      result.applied=grantDeveloperResources();
      result.delta=profileState.resources.anchors-before.anchors===3&&profileState.memories.fine-before.memories===2&&
        profileState.resources.research-before.research===4&&profileState.resources.fragments-before.fragments===5;
      result.persisted=JSON.parse(localStorage.getItem(OUTER_PROFILE_KEY)).resources.anchors===profileState.resources.anchors;
      result.feedback=modal.textContent.includes("已写入");
      profileState=GameOuterLoopSystem.normalizeProfile(snapshot,ROLE_IDS);persistOuterLoop();renderMageHall();
      closeModal();return result;
    })()
  })`);
  alisaUi.formalArchive=await client.evaluate(`(async()=>{
    openFormalArchive("codex");
    const artifactAssets=[...new Set(OUTER_CONTENT.artifacts.map(item=>item.art?.asset||item.art?.sheet).filter(Boolean))];
    const artworkLoaded=(await Promise.all(artifactAssets.map(src=>new Promise(resolve=>{
      const image=new Image();image.onload=()=>resolve(true);image.onerror=()=>resolve(false);image.src=src;
    })))).every(Boolean);
    const result={
      open:Boolean(document.querySelector(".formal-archive")),
      tabs:document.querySelectorAll(".formal-archive-tabs button").length,
      roles:document.querySelectorAll(".codex-role-grid section").length,
      cards:document.querySelectorAll(".codex-card-grid section").length,
      events:document.querySelectorAll(".codex-event-grid section").length,
      artifacts:document.querySelectorAll(".codex-artifact-grid section").length,
      artworkLoaded,
      expected:{roles:ROLE_IDS.length,cards:Object.values(CARDS).flat().length,events:OUTER_EVENTS.length,artifacts:OUTER_CONTENT.artifacts.length}
    };
    closeModal();return result;
  })()`);
  await screenshot(client, ".tmp-v022-hall.png");
  await client.evaluate(`openFoundationChapter(GameTowerFoundationSystem.next(profileState,"prologue"))`);
  await delay(160);
  alisaUi.foundationChapter=await client.evaluate(`(()=>{
    const chapter=document.querySelector(".foundation-chapter");
    const image=chapter?.querySelector("img");
    return {
      open:Boolean(chapter),
      title:chapter?.querySelector("h1")?.textContent||"",
      imageLoaded:Boolean(image?.complete&&image.naturalWidth),
      imageSource:image?.getAttribute("src")||"",
      progress:document.getElementById("foundationProgress")?.textContent||""
    };
  })()`);
  await screenshot(client, ".tmp-v026-foundation-prologue.png");
  await client.send("Emulation.setDeviceMetricsOverride", {width:390,height:844,deviceScaleFactor:1,mobile:true});
  await delay(120);
  alisaUi.foundationMobile=await client.evaluate(`(()=>{
    const chapter=document.querySelector(".foundation-chapter");
    const rect=chapter.getBoundingClientRect();
    return {inside:rect.left>=0&&rect.right<=innerWidth,overflow:chapter.scrollWidth>chapter.clientWidth+1};
  })()`);
  await client.evaluate(`closeModal();pendingFoundationChapterId=null;pendingFoundationContinuation=null`);
  await client.send("Emulation.setDeviceMetricsOverride", {width:390,height:844,deviceScaleFactor:1,mobile:true});
  await delay(120);
  alisaUi.hallMobile=await client.evaluate(`(()=>{
    const shell=document.querySelector("#hall .hall-shell");
    const rect=shell.getBoundingClientRect();
    const controls=[...shell.querySelectorAll("button")];
    return {
      shellInside:rect.left>=0&&rect.right<=innerWidth,
      facilities:document.querySelectorAll("#hallFacilityGrid .hall-facility").length,
      rooms:document.querySelectorAll("#hallRoomSummary button").length,
      controlsFit:controls.every(button=>button.scrollWidth<=button.clientWidth+1),
      startButtonHeight:document.getElementById("hallStartButton").getBoundingClientRect().height,
      pageOverflow:document.documentElement.scrollWidth>innerWidth
    };
  })()`);
  await screenshot(client, ".tmp-v025-hall-mobile.png");
  await client.send("Emulation.clearDeviceMetricsOverride");
  await delay(120);
  await client.evaluate(`startRogueRun()`);
  await delay(180);
  alisaUi.anchorReward=await client.evaluate(`({
    screen:document.querySelector(".screen.active").id,
    candidates:document.querySelectorAll("#anchorRewardChoices > [data-artifact-id]").length,
    canLeave:[...document.querySelectorAll("#anchorRewardChoices button")].some(button=>button.textContent.includes("离开")),
    lockedSkillAugment:outerRunState.skillAugmentId
  })`);
  await client.evaluate(`claimAnchorReward(outerRunState.anchorReward.candidates[0])`);
  await delay(120);
  alisaUi.route=await client.evaluate(`({
    screen:document.querySelector(".screen.active").id,
    schema:outerRunState.route.schemaVersion,
    floor:GameRunRouteSystem.currentFloor(outerRunState.route).id,
    columns:document.querySelectorAll("#routeMap .route-column").length,
    nodes:document.querySelectorAll("#routeMap .route-node").length,
    available:document.querySelectorAll("#routeMap .route-node.available").length,
    edges:document.querySelectorAll("#routeMap .route-edge").length,
    routeValid:GameRunRouteSystem.validate(outerRunState.route).valid,
    background:getComputedStyle(document.getElementById("routeScreen")).backgroundImage,
    horizontalRoute:document.getElementById("routeMap").scrollWidth>document.getElementById("routeMap").clientWidth,
    nodeTextFits:[...document.querySelectorAll("#routeMap .route-node")].every(node=>node.scrollHeight<=node.clientHeight+1&&node.scrollWidth<=node.clientWidth+1),
    resourceChips:document.querySelectorAll("#runLoadoutDock .run-resource-chip").length,
    resourceIcons:[...document.querySelectorAll("#runLoadoutDock .run-resource-icon")].every(icon=>icon.complete&&icon.naturalWidth===256),
    resourceHelp:(()=>{const chip=document.querySelector('[data-run-resource="anchors"]');GameRunResourceView.show(chip);const view=document.getElementById("runResourceInspector");const valid=!view.hidden&&view.textContent.includes("单局最多 400");GameRunResourceView.hide();return valid})(),
    abandonControl:(()=>{
      const button=[...document.querySelectorAll("#routeScreen button")].find(item=>item.textContent.includes("结束观测并回塔"));
      const phaseBefore=outerRunState.phase;
      const opened=openRunAbandonConfirmation("route");
      const modal=document.getElementById("modal");
      const result={
        button:Boolean(button),opened,
        confirmation:modal.textContent.includes("按当前记录结束本次观测")&&
          [...modal.querySelectorAll("button")].some(item=>item.textContent.includes("确认结束并结算")),
        phaseUnchanged:outerRunState.phase===phaseBefore
      };
      closeModal();return result;
    })()
  })`);
  await screenshot(client, ".tmp-v022-route.png");
  await client.send("Emulation.setDeviceMetricsOverride", {width: 390, height: 844, deviceScaleFactor: 1, mobile: true});
  await client.evaluate(`renderRouteMap()`);
  await delay(180);
  alisaUi.routeMobile=await client.evaluate(`(()=>{
    const shell=document.querySelector("#routeScreen .route-shell");
    const map=document.getElementById("routeMap");
    const nodes=[...map.querySelectorAll(".route-node")];
    const rect=shell.getBoundingClientRect();
    const screen=document.getElementById("routeScreen");
    const title=document.getElementById("routeActTitle").getBoundingClientRect();
    const dock=document.querySelector(".run-loadout-dock").getBoundingClientRect();
    return {
      viewport:[innerWidth,innerHeight],
      scroll:{window:scrollY,screen:screen.scrollTop,shell:shell.scrollTop,titleTop:title.top,dockBottom:dock.bottom},
      topVisible:title.top>=dock.bottom,
      shellInside:rect.left>=0&&rect.right<=innerWidth,
      horizontalRoute:map.scrollWidth>map.clientWidth,
      nodeTextFits:nodes.every(node=>node.scrollHeight<=node.clientHeight+1&&node.scrollWidth<=node.clientWidth+1),
      available:nodes.filter(node=>node.classList.contains("available")).length
    };
  })()`);
  await screenshot(client, ".tmp-v022-route-mobile.png");
  await client.send("Emulation.clearDeviceMetricsOverride");
  await delay(180);
  alisaUi.room=await client.evaluate(`selectOuterRouteNode(GameRunRouteSystem.availableNodes(outerRunState.route)[0].id);({
    screen:document.querySelector(".screen.active").id,
    opponents:document.querySelectorAll("#opponentGrid .opponent-option").length,
    includesAlisa:document.getElementById("opponentGrid").textContent.includes("阿丽莎")
  })`);
  await screenshot(client, ".tmp-v022-room.png");
  alisaUi.v025Surfaces=await client.evaluate(`(async()=>{
    outerRunState.phase="shop";outerRunState.currency=500;outerRunState.shopStock=null;renderOuterShop();
    const shop={screen:document.querySelector(".screen.active").id,cards:document.querySelectorAll("#shopCards .shop-card").length,artifacts:document.querySelectorAll("#shopArtifacts .artifact-offer").length};
    outerRunState.phase="rest";renderOuterRest();
    const rest={screen:document.querySelector(".screen.active").id,choices:document.querySelectorAll("#restChoices .choice-row").length};
    outerRunState.phase="event";renderOuterEvent();
    const event={screen:document.querySelector(".screen.active").id,
      canLeave:[...document.querySelectorAll("#eventChoices button")].some(button=>button.textContent.includes("离开"))};
    const artifactEvent=OUTER_CONTENT.genericEvents[0];
    openEventArtifactOffer(artifactEvent,0,artifactEvent.choices[0]);
    event.offerCanDecline=[...document.querySelectorAll("#modal button")].some(button=>button.textContent.includes("不要遗珍并离开"));
    closeModal();
    outerRunState.phase="reward";outerRunState.battleIndex=1;
    outerRunState.battleHistory=[{won:true,elite:true,index:0,opponentId:"fine"}];
    outerRunState.rewardCards=CARDS[run.role].slice(0,3).map(card=>card.name);
    const pendingElite=GameOuterProgressionSystem.prepareEliteArtifact(outerRunState);
    const beforeEliteCount=outerRunState.artifacts.length;
    showRewards();
    const eliteReward={
      pending:pendingElite.status==="pending",
      notAutoGranted:outerRunState.artifacts.length===beforeEliteCount,
      canTake:[...document.querySelectorAll(".elite-relic-actions button")].some(button=>button.textContent.includes("拿走")),
      canDecline:[...document.querySelectorAll(".elite-relic-actions button")].some(button=>button.textContent.includes("不要")),
      cardRewardLocked:document.querySelector(".reward-grid")?.classList.contains("reward-grid-locked")||false
    };
    declineEliteArtifactReward();
    eliteReward.declined=pendingElite.status==="declined"&&outerRunState.artifacts.length===beforeEliteCount;
    closeModal();
    outerRunState.phase="summary";outerRunState.outcome="victory";renderRunSummary();applyOuterSettlement();
    if(pendingFoundationChapterId)completeFoundationChapter();
    const facility={screen:document.querySelector(".screen.active").id,choices:document.querySelectorAll("#facilityChoices .facility-choice").length};
    skipOuterFacility();
    const returning={screen:document.querySelector(".screen.active").id,rooms:document.querySelectorAll("#characterRoomGrid .character-room").length,scheduled:outerRunState.scheduledDialogues.queue.length};
    openHallRoom("20735");
    const scene=document.querySelector(".room-cg-scene"),image=scene.querySelector("img");
    await image.decode().catch(()=>{});
    const renderedRatio=image.getBoundingClientRect().width/image.getBoundingClientRect().height;
    const imageLoaded=image.complete&&image.naturalWidth>0;
    const ratioStable=imageLoaded&&Math.abs(renderedRatio-image.naturalWidth/image.naturalHeight)<.02;
    inspectRoomObject("20735","maintenance-console");
    const roomCg={open:document.querySelector(".room-cg-explorer")!==null,
      hotspots:document.querySelectorAll(".room-hotspot").length,
      visitor:document.querySelector(".room-cg-explorer .eyebrow")?.textContent||"",
      detail:document.querySelector(".room-cg-detail h2")?.textContent||"",
      imageLoaded,ratioStable};
    closeModal();
    return {shop,rest,event,eliteReward,facility,returning,roomCg};
  })()`);
  await client.evaluate(`outerRunState=null;safeStorageWrite(OUTER_RUN_KEY,null);resetRuntimeRun()`);
  if(alisaUi.role!=="alisa"||alisaUi.deckSize!==17||alisaUi.renderedCards!==17||!alisaUi.cardArt||!alisaUi.portraitLoaded||
    alisaUi.strategyCount!==10||!alisaUi.actionControls||!alisaUi.descriptions||alisaUi.skillOptions!==4||
    !alisaUi.selectedSkill.includes("倒刺牵线")||!alisaUi.configured||!alisaUi.restored||
    alisaUi.hall.screen!=="hall"||alisaUi.hall.role!=="阿丽莎"||alisaUi.hall.facilities!==5||alisaUi.hall.rooms!==5||
    alisaUi.hall.skillOptions!==4||!alisaUi.hall.selectedSkill.includes("倒刺牵线")||
    !alisaUi.hall.resourceReadouts||alisaUi.hall.manualSlots!==3||!alisaUi.hall.newGameButton||
    !alisaUi.hall.developerPanel.button||alisaUi.hall.developerPanel.inputs!==4||alisaUi.hall.developerPanel.roles!==4||!alisaUi.hall.developerPanel.grant||
    !alisaUi.hall.developerPanel.applied||!alisaUi.hall.developerPanel.delta||!alisaUi.hall.developerPanel.persisted||!alisaUi.hall.developerPanel.feedback||
    !alisaUi.formalArchive.open||alisaUi.formalArchive.tabs!==5||!alisaUi.formalArchive.artworkLoaded||
    alisaUi.formalArchive.roles!==alisaUi.formalArchive.expected.roles||alisaUi.formalArchive.cards!==alisaUi.formalArchive.expected.cards||
    alisaUi.formalArchive.events!==alisaUi.formalArchive.expected.events||alisaUi.formalArchive.artifacts!==alisaUi.formalArchive.expected.artifacts||
    !alisaUi.foundationChapter.open||alisaUi.foundationChapter.title!=="没有旧址的大厅"||!alisaUi.foundationChapter.imageLoaded||!alisaUi.foundationChapter.imageSource.includes("琳立绘.png")||
    alisaUi.foundationChapter.progress!=="0 / 7"||!alisaUi.foundationMobile.inside||alisaUi.foundationMobile.overflow||
    alisaUi.anchorReward.screen!=="anchorScreen"||alisaUi.anchorReward.candidates!==3||!alisaUi.anchorReward.canLeave||
    alisaUi.anchorReward.lockedSkillAugment!=="alisa-barbed-thread"||alisaUi.route.screen!=="routeScreen"||
    !alisaUi.hallMobile.shellInside||alisaUi.hallMobile.facilities!==5||alisaUi.hallMobile.rooms!==5||!alisaUi.hallMobile.controlsFit||alisaUi.hallMobile.pageOverflow||
    alisaUi.route.schema!==2||alisaUi.route.floor!==1||alisaUi.route.columns!==4||alisaUi.route.nodes!==14||alisaUi.route.available!==3||alisaUi.route.edges<1||!alisaUi.route.routeValid||
    !alisaUi.route.nodeTextFits||alisaUi.route.resourceChips!==5||!alisaUi.route.resourceIcons||!alisaUi.route.resourceHelp||
    Object.values(alisaUi.route.abandonControl).some(value=>value!==true)||
    !alisaUi.route.background.includes("astral-route.png")||!alisaUi.routeMobile.shellInside||
    !alisaUi.routeMobile.topVisible||!alisaUi.routeMobile.horizontalRoute||!alisaUi.routeMobile.nodeTextFits||alisaUi.routeMobile.available!==3||
    alisaUi.room.screen!=="room"||alisaUi.room.opponents!==4||!alisaUi.room.includesAlisa||
    alisaUi.v025Surfaces.shop.screen!=="shopScreen"||alisaUi.v025Surfaces.shop.cards!==4||alisaUi.v025Surfaces.shop.artifacts!==2||
    alisaUi.v025Surfaces.rest.screen!=="restScreen"||alisaUi.v025Surfaces.rest.choices!==5||
    alisaUi.v025Surfaces.event.screen!=="eventScreen"||!alisaUi.v025Surfaces.event.canLeave||!alisaUi.v025Surfaces.event.offerCanDecline||
    !alisaUi.v025Surfaces.eliteReward.pending||!alisaUi.v025Surfaces.eliteReward.notAutoGranted||!alisaUi.v025Surfaces.eliteReward.canTake||
    !alisaUi.v025Surfaces.eliteReward.canDecline||!alisaUi.v025Surfaces.eliteReward.cardRewardLocked||!alisaUi.v025Surfaces.eliteReward.declined||
    alisaUi.v025Surfaces.facility.screen!=="facilityScreen"||alisaUi.v025Surfaces.facility.choices!==5||
    alisaUi.v025Surfaces.returning.screen!=="characterRoomsScreen"||alisaUi.v025Surfaces.returning.rooms!==5||alisaUi.v025Surfaces.returning.scheduled>2||
    !alisaUi.v025Surfaces.roomCg.open||alisaUi.v025Surfaces.roomCg.hotspots!==3||!alisaUi.v025Surfaces.roomCg.visitor.includes("阿丽莎")||
    alisaUi.v025Surfaces.roomCg.detail!=="维护终端"||!alisaUi.v025Surfaces.roomCg.imageLoaded||!alisaUi.v025Surfaces.roomCg.ratioStable){
    throw new Error(`Alisa UI failed: ${JSON.stringify(alisaUi)}`);
  }

  const deck = await client.evaluate(`chooseRole("20735"); ({
    screen: document.querySelector(".screen.active").id,
    role: run.role,
    deckSize: run.decks[run.role].length,
    renderedCards: document.querySelectorAll("#deckList .deck-item").length,
    archivePriorityHelpVisible: !document.getElementById("archivePriorityHelp").hidden,
    archivePriorityLabels: [...document.querySelectorAll(".priority-control span")]
      .filter(element=>element.textContent.includes("自动归档顺序")).length
  })`);
  await screenshot(client, ".tmp-20735-deck.png");

  const room = await client.evaluate(`enterRoom(); chooseOpponent("fine"); ({
    screen: document.querySelector(".screen.active").id,
    opponent: run.opponentRole,
    opponentOptions: document.querySelectorAll("#opponentGrid .opponent-option").length,
    selectedText: document.querySelector("#opponentGrid .selected").textContent.trim()
  })`);
  await delay(100);
  await screenshot(client, ".tmp-20735-room.png");

  await client.evaluate(`startBattle()`);
  for(let attempt=0;attempt<80;attempt++){
    if(await client.evaluate(`GameProductionBattlefield?.spineStage?.views?.size>=6`).catch(()=>false))break;
    await delay(100);
  }
  for(let attempt=0;attempt<30;attempt++){
    if(await client.evaluate(`GameProductionBattlefield?.terrainRenderer?.diagnostics?.().backgroundDraws>0`).catch(()=>false))break;
    await delay(100);
  }
  const battle = await client.evaluate(`(async()=>{
    const cardArt=getComputedStyle(document.querySelector("#hand .card-art")).backgroundImage;
    const cardArtUrl=cardArt.match(/url\\(["']?(.*?)["']?\\)/)?.[1]||"";
    return {
      screen:document.querySelector(".screen.active").id,
      playerRole:B.player.role,
      enemyRole:B.enemy.role,
      playerDeckTotal:B.player.draw.length+B.player.hand.length+B.player.discard.length,
      enemyDeckTotal:B.enemy.draw.length+B.enemy.hand.length+B.enemy.discard.length,
      handCards:document.querySelectorAll("#hand .hand-card").length,
      cardArt,
      cardArtLoaded:cardArtUrl?await new Promise(resolve=>{
        const image=new Image();image.onload=()=>resolve(true);image.onerror=()=>resolve(false);image.src=cardArtUrl;
      }):false,
      canvasPixels:document.getElementById("battleCanvas").width*document.getElementById("battleCanvas").height,
      layers:[...document.querySelectorAll("#fieldWrap [data-battlefield-layer]")].map(canvas=>({
        layer:canvas.dataset.battlefieldLayer,size:[canvas.width,canvas.height]
      })),
      controlField:[B.spatial.paint.width,B.spatial.paint.height],
      terrainResolution:Object.values(GameProductionBattlefield.terrainRenderer.resolution()),
      terrainDiagnostics:GameProductionBattlefield.terrainRenderer.diagnostics(),
      territory:B.spatial.paint.measure(),
      territoryProgress:(()=>{
        const root=document.getElementById("territoryProgress");
        const field=document.getElementById("fieldWrap");
        const rootRect=root.getBoundingClientRect(),fieldRect=field.getBoundingClientRect();
        const widths=[...root.querySelectorAll(".territory-progress-segment")].map(item=>parseFloat(item.style.width));
        return {
          segments:widths.length,widthSum:widths.reduce((sum,value)=>sum+value,0),
          labels:[...root.querySelectorAll(".territory-progress-label")].map(item=>item.textContent),
          inside:rootRect.left>=fieldRect.left-.5&&rootRect.top>=fieldRect.top-.5&&
            rootRect.right<=fieldRect.right+.5&&rootRect.bottom<=fieldRect.bottom+.5,
          trackWidth:root.querySelector(".territory-progress-track")?.getBoundingClientRect().width||0
        };
      })(),
      perspective:(()=>{
        const camera=GameProductionBattlefield.camera;
        const source={x:18.25,y:9.75};
        const restored=camera.screenToWorld(camera.worldToScreen(source));
        const aspectAt=y=>{
          const points=GameContinuousOverlayRenderer.projectedCirclePoints({x:30,y},.5,camera,128);
          const xs=points.map(point=>point.x),ys=points.map(point=>point.y);
          return (Math.max(...xs)-Math.min(...xs))/(Math.max(...ys)-Math.min(...ys));
        };
        return {
          farRatio:camera.scaleAt({x:30,y:0})/camera.scaleAt({x:30,y:30}),
          roundTrip:GameWorldSpace.distance(source,restored),
          farGroundCircleAspect:aspectAt(1),
          nearGroundCircleAspect:aspectAt(29)
        };
      })(),
      wellIncomeDisplay:formatInk(INK_WELL_INCOME),
      initialBattleScale:GameSpiritVisualProfiles.all().filter(profile=>profile.id.startsWith("initial.")).map(profile=>profile.battleScale),
      otherBattleScale:GameSpiritVisualProfiles.all().filter(profile=>!profile.id.startsWith("initial.")).map(profile=>profile.battleScale),
      spineVisualOffsetYU:GameContinuousSpineStage.visualOffsetYU,
      initialJudgmentRadii:B.units.filter(unit=>["Spreader","Resource","Fighter"].includes(unit.name)).map(unit=>unit.body?.radius??.35),
      overlayRules:(()=>{
        const unit=B.units.find(candidate=>!candidate.dead);
        const center=GameBattlefieldAdapter.unitPosition(unit);
        const preview={kind:"circle",center,radiusU:1.5};
        return {
          wellFrames:[
            GameContinuousOverlayRenderer.wellStateFrame({owner:0,pending:0}),
            GameContinuousOverlayRenderer.wellStateFrame({owner:1,pending:0}),
            GameContinuousOverlayRenderer.wellStateFrame({owner:2,pending:0}),
            GameContinuousOverlayRenderer.wellStateFrame({owner:0,pending:1})
          ],
          wellSprite:GameContinuousOverlayRenderer.wellSpriteUrl,
          wellVisualSizeU:GameContinuousOverlayRenderer.wellVisualSizeU,
          wellBillboard:GameContinuousOverlayRenderer.wellBillboard,
          wellStateTransition:GameContinuousOverlayRenderer.wellStateTransition,
          spineBillboards:[...GameProductionBattlefield.spineStage.views.values()].every(view=>
            Math.abs(Math.abs(view.entity.skeleton.scaleX)-view.entity.skeleton.scaleY)<1e-9),
          previewTouches:GameContinuousOverlayRenderer.previewTouchesUnit(preview,unit),
          circleScaleRatio:GameProductionBattlefield.camera.scaleAt({x:30,y:0})/
            GameProductionBattlefield.camera.scaleAt({x:30,y:30}),
          circleProjectionMatches:(()=>{
            const camera=GameProductionBattlefield.camera;
            const points=GameContinuousOverlayRenderer.projectedCirclePoints(center,1,camera,4);
            const world=[{x:center.x+1,y:center.y},{x:center.x,y:center.y+1},{x:center.x-1,y:center.y},{x:center.x,y:center.y-1}]
              .map(camera.worldToScreen);
            return points.every((point,index)=>Math.hypot(point.x-world[index].x,point.y-world[index].y)<1e-9);
          })(),
          summonPreview:(()=>{
            const target=B.cells.find(cell=>!cell.well&&cell.c>=30);
            const preview=GameContinuousOverlayRenderer.summonIntentPreview({
              intents:[{cardTarget:"summon",target,name:"禁咒守卫",meaningful:true}]
            });
            return preview?.name==="禁咒守卫"&&preview.radiusU===.82&&
              GameWorldSpace.distance(preview.center,GameBattlefieldAdapter.cellToWorld(target))<1/256;
          })()
        };
      })(),
      spineViews:GameProductionBattlefield.spineStage.views.size,
      spineOpaquePixels:(()=>{
        const canvas=document.getElementById("spineCanvas");
        const gl=GameProductionBattlefield.stage.getLayer("spine").context;
        const pixels=new Uint8Array(canvas.width*canvas.height*4);
        gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        let count=0;for(let index=3;index<pixels.length;index+=4)if(pixels[index])count++;
        return count;
      })()
    };
  })()`);
  if(registration.totalCards!==68||registration.spatialCards!==68||registration.spatialSkills!==4||
    registration.brushProfiles!==45||registration.motionTypes.join(",")!=="arc,sweep,flow"||
    registration.physicalSpineBundles!==45||registration.missingSpatialCards.length||registration.bossEnhancements!==6||
    registration.settlementCaps.base!==200||registration.settlementCaps.deepest!==400||registration.resourceSpiritStats.count!==16||
    !registration.resourceSpiritStats.complete||!registration.resourceSpiritStats.rendered.sina||!registration.resourceSpiritStats.rendered.fine||
    registration.artifactInspectorIcons.some(item=>!item.background||item.background==="none")||
    !registration.delegatedArtifactHover.visible||registration.delegatedArtifactHover.title!=="褪笼铜钥"||
    registration.delegatedArtifactHover.levels!==3){
    throw new Error(`Content coverage failed: ${JSON.stringify(registration)}`);
  }
  if(spineAssetCoverage.count!==45||!spineAssetCoverage.independent||
    spineAssetCoverage.rows.some(row=>row.animations<6||row.bones<1||row.slots<5)){
    throw new Error(`Spine asset coverage failed: ${JSON.stringify(spineAssetCoverage)}`);
  }
  if(battle.layers.length!==3||new Set(battle.layers.map(layer=>layer.size.join("x"))).size!==1||
    battle.controlField.join("x")!=="1920x960"||battle.terrainResolution[0]<960||battle.terrainResolution[1]<480||
    !battle.terrainDiagnostics.backgroundReady||battle.terrainDiagnostics.backgroundUrl!=="images/battle_scroll_field.webp"||
    battle.terrainDiagnostics.backgroundWidthScale!==1.36||
    battle.terrainDiagnostics.backgroundHeightScale!==1.16||
    battle.terrainDiagnostics.backgroundVisualScale!==1.15||
    battle.terrainDiagnostics.backgroundOffsetYU!==-.5||
    battle.terrainDiagnostics.inkEdgeMode!=="brush-soft"||
    battle.terrainDiagnostics.inkEdgeFeatherU!==1.25||battle.terrainDiagnostics.battlefieldOutline!==false||
    Math.abs(battle.perspective.farRatio-.7)>1e-12||battle.perspective.roundTrip>1/256||
    battle.perspective.farGroundCircleAspect<1.3||
    Math.abs(battle.perspective.nearGroundCircleAspect-1)>.05||battle.wellIncomeDisplay!=="1"||
    battle.initialBattleScale.some(scale=>scale!==1)||battle.otherBattleScale.some(scale=>scale!==2.5)||
    battle.spineVisualOffsetYU!==1||
    battle.initialJudgmentRadii.some(radius=>radius!==.35)||
    battle.overlayRules.wellFrames.join(",")!=="0,1,2,3"||
    !battle.overlayRules.wellSprite.includes("ink_well_states_transparent.webp")||
    battle.overlayRules.wellVisualSizeU!==2.2||
    !battle.overlayRules.wellBillboard||battle.overlayRules.wellStateTransition!==false||!battle.overlayRules.spineBillboards||
    !battle.overlayRules.previewTouches||!battle.overlayRules.summonPreview||Math.abs(battle.overlayRules.circleScaleRatio-.7)>1e-12||
    !battle.overlayRules.circleProjectionMatches||battle.terrainDiagnostics.backgroundDraws<1||
    battle.spineViews<6||battle.spineOpaquePixels<100||battle.territoryProgress.segments!==3||
    Math.abs(battle.territoryProgress.widthSum-100)>.01||battle.territoryProgress.labels.length!==3||
    battle.territoryProgress.labels.some(label=>!/^[0-9]+\.[0-9]%$/.test(label))||
    !battle.territoryProgress.inside||battle.territoryProgress.trackWidth<=0){
    throw new Error(`Production battlefield failed: ${JSON.stringify(battle)}`);
  }
  await screenshot(client, ".tmp-20735-battle.png");

  const abandonPauseUi=await client.evaluate(`(()=>{
    const outerRunBefore=outerRunState;
    outerRunState={phase:"battle"};
    const busyBefore=B.busy;
    pauseMenu();
    const modal=document.getElementById("modal");
    const pauseAction=[...modal.querySelectorAll("button")].some(item=>item.textContent.includes("结束观测并结算回塔"));
    const paused=B.busy===true;
    openRunAbandonConfirmation("battle");
    const confirmation=modal.textContent.includes("按当前记录结束本次观测")&&
      [...modal.querySelectorAll("button")].some(item=>item.textContent.includes("确认结束并结算"));
    pauseMenu(true);
    const returnedToPause=modal.textContent.includes("游戏暂停")&&B.busy===true;
    resumeBattleFromPause();
    outerRunState=outerRunBefore;
    return {pauseAction,paused,confirmation,returnedToPause,busyRestored:B.busy===busyBefore,modalClosed:!modal.classList.contains("open")};
  })()`);
  if(Object.values(abandonPauseUi).some(value=>value!==true)){
    throw new Error(`Battle abandon pause flow failed: ${JSON.stringify(abandonPauseUi)}`);
  }

  const unitHover = await client.evaluate(`(()=>{
    const unit=B.units.find(candidate=>!candidate.dead&&candidate.owner===1&&candidate.name==="Spreader");
    unit.effectAttack+=1;unit.effectMove-=1;unit.shield=2;
    const canvas=document.getElementById("overlayCanvas");
    const canvasRect=canvas.getBoundingClientRect();
    const screen=GameProductionBattlefield.camera.worldToScreen(GameBattlefieldAdapter.unitPosition(unit));
    const pointer={x:canvasRect.left+screen.x,y:canvasRect.top+screen.y};
    canvas.dispatchEvent(new MouseEvent("mousemove",{clientX:pointer.x,clientY:pointer.y,bubbles:true}));
    const popover=document.getElementById("unitHoverCard");
    const cardRect=popover.getBoundingClientRect();
    const positive=popover.querySelector(".unit-stat-delta.positive");
    const negative=popover.querySelector(".unit-stat-delta.negative");
    window.__hoverSmoke={unit,attack:unit.effectAttack,move:unit.effectMove,pointer};
    return {
      visible:!popover.hidden,
      unitId:Number(popover.dataset.unitId),
      expectedUnitId:unit.id,
      title:popover.querySelector(".card-title")?.textContent||"",
      positive:positive?.textContent||"",
      negative:negative?.textContent||"",
      stats:[...popover.querySelectorAll(".card-stat")].map(stat=>stat.textContent.trim()),
      shield:unit.shield,
      positiveColor:positive?getComputedStyle(positive).color:"",
      negativeColor:negative?getComputedStyle(negative).color:"",
      diagonal:(cardRect.right<=pointer.x||cardRect.left>=pointer.x)&&
        (cardRect.bottom<=pointer.y||cardRect.top>=pointer.y),
      inViewport:cardRect.left>=0&&cardRect.top>=0&&cardRect.right<=innerWidth&&cardRect.bottom<=innerHeight
    };
  })()`);
  if(!unitHover.visible||unitHover.unitId!==unitHover.expectedUnitId||unitHover.title!=="Spreader"||
    unitHover.positive!=="(+1)"||unitHover.negative!=="(-1)"||
    unitHover.stats.length!==5||unitHover.stats[4]!==`盾 ${unitHover.shield}`||
    unitHover.positiveColor===unitHover.negativeColor||!unitHover.diagonal||!unitHover.inViewport){
    throw new Error(`Unit hover card failed: ${JSON.stringify(unitHover)}`);
  }
  await screenshot(client, ".tmp-unit-hover-card.png");
  const spineHover = await client.evaluate(`(()=>{
    const canvas=document.getElementById("overlayCanvas"),rect=canvas.getBoundingClientRect();
    const visual=unitVisualHoverPoint(window.__hoverSmoke.unit);
    const screen=GameProductionBattlefield.camera.worldToScreen(visual);
    canvas.dispatchEvent(new MouseEvent("mousemove",{
      clientX:rect.left+screen.x,clientY:rect.top+screen.y,bubbles:true
    }));
    const popover=document.getElementById("unitHoverCard");
    return {visible:!popover.hidden,unitId:Number(popover.dataset.unitId),expectedUnitId:window.__hoverSmoke.unit.id};
  })()`);
  if(!spineHover.visible||spineHover.unitId!==spineHover.expectedUnitId){
    throw new Error(`Spine hover card failed: ${JSON.stringify(spineHover)}`);
  }
  const coordinateHover = await client.evaluate(`(()=>{
    const canvas=document.getElementById("overlayCanvas");
    const rect=canvas.getBoundingClientRect();
    const world={x:12.34,y:5.4};
    const screen=GameProductionBattlefield.camera.worldToScreen(world);
    const resolved=GameProductionBattlefield.camera.screenToWorld(screen);
    const expected="坐标 "+(Math.round(resolved.x*10)/10).toFixed(1)+"U, "+
      (Math.round(resolved.y*10)/10).toFixed(1)+"U";
    canvas.dispatchEvent(new MouseEvent("mousemove",{
      clientX:rect.left+screen.x,clientY:rect.top+screen.y,bubbles:true
    }));
    const display=document.getElementById("fieldCoordinates");
    const text=display.textContent;
    const visibleBeforeHide=!display.hidden;
    canvas.dispatchEvent(new MouseEvent("mouseleave",{bubbles:true}));
    return {text,expected,visibleBeforeHide,hiddenAfterLeave:display.hidden};
  })()`);
  if(!/^坐标 \d+\.\dU, \d+\.\dU$/.test(coordinateHover.text)||!coordinateHover.visibleBeforeHide||
    !coordinateHover.hiddenAfterLeave){
    throw new Error(`Field coordinate display failed: ${JSON.stringify(coordinateHover)}`);
  }
  unitHover.hidesForSelection = await client.evaluate(`(()=>{
    B.selected={kind:"card",def:B.player.hand.length?getDef(B.player.hand[0]):CARD_MAP.get("系统维护")};
    const canvas=document.getElementById("overlayCanvas"),point=window.__hoverSmoke.pointer;
    canvas.dispatchEvent(new MouseEvent("mousemove",{clientX:point.x,clientY:point.y,bubbles:true}));
    const hidden=document.getElementById("unitHoverCard").hidden;
    const {unit,attack,move}=window.__hoverSmoke;
    unit.effectAttack=attack-1;unit.effectMove=move+1;unit.shield=0;
    B.selected=null;delete window.__hoverSmoke;
    return hidden;
  })()`);
  if(!unitHover.hidesForSelection)throw new Error(`Unit hover card stayed visible during card selection: ${JSON.stringify(unitHover)}`);

  const wellHover = await client.evaluate(`(()=>{
    const livingUnits=B.units.filter(unit=>!unit.dead);
    const well=[...B.wells].sort((left,right)=>{
      const distance=current=>Math.min(...livingUnits.map(unit=>GameWorldSpace.distance(
        GameBattlefieldAdapter.cellToWorld(current.cell),GameBattlefieldAdapter.unitPosition(unit)
      )));
      return distance(right)-distance(left);
    })[0],canvas=document.getElementById("overlayCanvas");
    const canvasRect=canvas.getBoundingClientRect();
    const screen=GameProductionBattlefield.camera.worldToScreen(GameBattlefieldAdapter.cellToWorld(well.cell));
    const pointer={x:canvasRect.left+screen.x,y:canvasRect.top+screen.y};
    canvas.dispatchEvent(new MouseEvent("mousemove",{clientX:pointer.x,clientY:pointer.y,bubbles:true}));
    const popover=document.getElementById("unitHoverCard");
    const art=popover.querySelector(".card-art");
    window.__wellHoverSmoke={well,pointer};
    return {
      visible:!popover.hidden,
      wellId:Number(popover.dataset.wellId),
      expectedWellId:well.id,
      title:popover.querySelector(".card-title")?.textContent||"",
      rules:popover.querySelector(".card-rules")?.textContent||"",
      income:formatInk(INK_WELL_INCOME),
      role:popover.querySelector(".card-role")?.textContent||"",
      art:getComputedStyle(art).backgroundImage
    };
  })()`);
  if(!wellHover.visible||wellHover.wellId!==wellHover.expectedWellId||wellHover.title!=="墨井"||
    !wellHover.rules.includes("66%")||!wellHover.rules.includes("1 墨水")||wellHover.income!=="1"||
    !wellHover.art.includes("ink_well_card_art.webp")){
    throw new Error(`Ink well hover card failed: ${JSON.stringify(wellHover)}`);
  }
  await screenshot(client, ".tmp-ink-well-hover-card.png");
  wellHover.unitTakesPriority = await client.evaluate(`(()=>{
    const {well,pointer}=window.__wellHoverSmoke;
    const unit=B.units.find(candidate=>!candidate.dead);
    const originalPosition=unit._displayPosition;
    unit._displayPosition=GameBattlefieldAdapter.cellToWorld(well.cell);
    const canvas=document.getElementById("overlayCanvas");
    canvas.dispatchEvent(new MouseEvent("mousemove",{clientX:pointer.x,clientY:pointer.y,bubbles:true}));
    const popover=document.getElementById("unitHoverCard");
    const prioritized=Number(popover.dataset.unitId)===unit.id&&popover.querySelector(".card-title")?.textContent===unit.name;
    if(originalPosition)unit._displayPosition=originalPosition;else delete unit._displayPosition;
    canvas.dispatchEvent(new MouseEvent("mouseleave",{bubbles:true}));
    delete window.__wellHoverSmoke;
    return prioritized;
  })()`);
  if(!wellHover.unitTakesPriority)throw new Error(`Spirit did not take hover priority over ink well: ${JSON.stringify(wellHover)}`);

  const intentHover = await client.evaluate(`(()=>{
    const savedIntents=B.intents;
    const summonDef=CARD_MAP.get("修复无人机·Ω型");
    const target=B.cells.find(cell=>cell.c>=30&&!cell.ground&&!cell.well&&
      !continuousRegionAt("crystal",cell)&&!continuousRegionAt("spellBlock",cell));
    B.intents=[
      {instanceId:91001,name:summonDef.name,cardTarget:"summon",target,targetHint:describeIntentTarget(summonDef,target),meaningful:true},
      {instanceId:91002,name:"系统维护",cardTarget:"none",target:null,targetHint:"无目标",meaningful:true},
      {instanceId:91003,name:"备用能源调配",cardTarget:"own",target:B.units.find(unit=>unit.owner===2),targetHint:"己方书灵",meaningful:true}
    ];
    updateUI();
    const canvas=document.getElementById("overlayCanvas"),canvasRect=canvas.getBoundingClientRect();
    const screen=GameProductionBattlefield.camera.worldToScreen(GameBattlefieldAdapter.cellToWorld(target));
    canvas.dispatchEvent(new MouseEvent("mousemove",{
      clientX:canvasRect.left+screen.x,clientY:canvasRect.top+screen.y,bubbles:true
    }));
    const popover=document.getElementById("unitHoverCard");
    const battlefield={visible:!popover.hidden,title:popover.querySelector(".card-title")?.textContent,
      source:popover.dataset.intentSource};
    const hud=[];
    const hudBounds=document.getElementById("battleHud").getBoundingClientRect();
    document.querySelectorAll("#intentRow .intent").forEach((element,index)=>{
      const rect=element.getBoundingClientRect();
      element.dispatchEvent(new MouseEvent("mousemove",{
        clientX:(rect.left+rect.right)/2,clientY:(rect.top+rect.bottom)/2,bubbles:true
      }));
      hud.push({
        title:popover.querySelector(".card-title")?.textContent,source:popover.dataset.intentSource,index,
        inside:rect.bottom<=hudBounds.bottom+0.5,complete:element.scrollHeight<=element.clientHeight+1
      });
    });
    B.intents=savedIntents;updateUI();hideUnitHoverCard();
    return {battlefield,hud};
  })()`);
  if(!intentHover.battlefield.visible||intentHover.battlefield.title!=="修复无人机·Ω型"||
    intentHover.battlefield.source!=="battlefield"||
    intentHover.hud.map(item=>item.title).join(",")!=="修复无人机·Ω型,系统维护,备用能源调配"||
    intentHover.hud.some(item=>item.source!=="hud"||!item.inside||!item.complete)){
    throw new Error(`Enemy intent hover cards failed: ${JSON.stringify(intentHover)}`);
  }

  const summonRetarget = await client.evaluate(`(()=>{
    const savedIntents=B.intents;
    const existingRepair=B.enemy.hand.find(instance=>instance.name==="修复无人机·Ω型");
    const repair=existingRepair||{...makeInstance(CARD_MAP.get("修复无人机·Ω型"),0),name:"修复无人机·Ω型"};
    if(!existingRepair)B.enemy.hand.push(repair);
    const blocked=B.cells.find(cell=>cell.c>=30&&!cell.ground&&!cell.well);
    const shape=GameContinuousGeometry.circle(GameBattlefieldAdapter.cellToWorld(blocked),1.5);
    const crystal=B.spatial.regions.add({id:"smoke-intent-crystal",type:"crystal",shape,owner:1,permanent:false});
    B.intents=[{instanceId:repair.id,name:repair.name,cardTarget:"summon",target:blocked,
      targetHint:describeIntentTarget(CARD_MAP.get(repair.name),blocked),meaningful:true}];
    const crystalAllowed=legalSummonCell(2,blocked);
    refreshSummonIntents();
    const crystalTargetKept=B.intents[0].target===blocked;
    B.spatial.regions.remove(crystal.id);
    const spellBlock=B.spatial.regions.add({id:"smoke-intent-spell-block",type:"spellBlock",shape,owner:1,permanent:false});
    const blockedRejected=!legalSummonCell(2,blocked);
    refreshSummonIntents();
    const retargeted=B.intents[0].target;
    const retargetedCenter=retargeted&&GameBattlefieldAdapter.cellToWorld(retargeted);
    const legal=retargeted&&retargeted!==blocked&&legalSummonCell(2,retargeted)&&retargetedCenter.x>=30;
    const playerHalf=B.cells.find(cell=>GameBattlefieldAdapter.cellToWorld(cell).x<30&&!cell.ground&&!cell.well);
    const playerHalfRejected=!legalSummonCell(2,playerHalf)&&
      summonUnit(2,"修复无人机·Ω型",playerHalf,CARD_MAP.get("修复无人机·Ω型").stats)===null;
    B.spatial.regions.remove(spellBlock.id);
    if(!existingRepair)B.enemy.hand.splice(B.enemy.hand.indexOf(repair),1);
    B.intents=savedIntents;
    return {crystalAllowed,crystalTargetKept,blockedRejected,legal,playerHalfRejected,
      archiveCadence:[1,3,5,7].map(GameOpponentIntentRules.shouldEnemyArchive)};
  })()`);
  if(!summonRetarget.crystalAllowed||!summonRetarget.crystalTargetKept||
    !summonRetarget.blockedRejected||!summonRetarget.legal||!summonRetarget.playerHalfRejected||
    summonRetarget.archiveCadence.join(",")!=="true,false,true,false"){
    throw new Error(`Enemy summon intent retarget failed: ${JSON.stringify(summonRetarget)}`);
  }

  const brushPreview = await client.evaluate(`(()=>{
    const ids=[
      "initial.spreader","initial.resource","initial.fighter",
      "sina.charging-sparrow","fine.ink-solidifier","20735.patrol-a","20735.cycle-pump"
    ];
    const field=GamePaintField.create();
    const rows=ids.map((id,index)=>{
      const y=3+index*4;
      const type=GameBrushMotion.types[index%GameBrushMotion.types.length];
      const motion=GameBrushMotion.create([
        {x:4,y},{x:21,y:y+(index%2?.7:-.7)},{x:39,y:y+(index%2?-.7:.7)},{x:56,y}
      ],{type,seed:id});
      const path=motion.points;
      const profile=GameBrushProfiles.atRate(id,2);
      const result=GameContinuousBrushes.apply(field,profile,path,index%2?1:-1);
      const gaps=path.filter(point=>field.sample(point)==0).length;
      let maxAngleStep=0;
      for(let stamp=1;stamp<result.operations.length;stamp++){
        const delta=result.operations[stamp].shape.angle-result.operations[stamp-1].shape.angle;
        maxAngleStep=Math.max(maxAngleStep,Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta))));
      }
      const peak=result.operations.reduce((best,operation)=>operation.pressure>best.pressure?operation:best);
      return {
        id,shape:profile.shape,type,stamps:result.operations.length,gaps,maxAngleStep,
        pressure:{start:result.operations[0].pressure,peak:peak.pressure,peakAt:peak.progress,end:result.operations.at(-1).pressure}
      };
    });
    const rateShapes=[1,2,3].map(rate=>GameContinuousBrushes.operations(
      GameBrushProfiles.atRate("sina.guardian-swan",rate),[{x:4,y:15},{x:8,y:15}],1
    ).reduce((best,operation)=>operation.pressure>best.pressure?operation:best).shape);
    const footprintCells=paintFootprint(B.cells[0],B.cells[1],3).length;
    window.__brushSmokePaint=B.spatial.paint;
    B.spatial.paint=field;
    B.dirty=true;
    drawBattle();
    window.__brushSmokeArchiveHidden=document.getElementById("archiveDock").hidden;
    document.getElementById("archiveDock").hidden=true;
    for(const layer of ["spine","overlay"]){
      GameProductionBattlefield.stage.getLayer(layer).canvas.style.visibility="hidden";
    }
    return {
      rows,
      rates:rateShapes.map(shape=>({length:shape.length,width:shape.width})),
      footprintCells,
      singleTrail:footprintCells===1&&new Set(rateShapes.map((shape,index)=>
        GameContinuousBrushes.operations(
          GameBrushProfiles.atRate("sina.guardian-swan",index+1),[{x:4,y:15},{x:8,y:15}],1
        ).length
      )).size===1
    };
  })()`);
  if(brushPreview.rows.some(row=>row.gaps>0||row.maxAngleStep>.35||row.pressure.start!==.22||
    row.pressure.peak!==1||row.pressure.end!==.22)||
    JSON.stringify(brushPreview.rates)!==JSON.stringify([
      {length:1.3984375,width:.71875},
      {length:2.80078125,width:1.44140625},
      {length:4.19921875,width:2.16015625}
    ])||!brushPreview.singleTrail){
    throw new Error(`Brush continuity failed: ${JSON.stringify(brushPreview)}`);
  }
  await screenshot(client, ".tmp-brush-styles.png");
  await client.evaluate(`(()=>{
    B.spatial.paint=window.__brushSmokePaint;
    delete window.__brushSmokePaint;
    document.getElementById("archiveDock").hidden=window.__brushSmokeArchiveHidden;
    delete window.__brushSmokeArchiveHidden;
    for(const layer of ["spine","overlay"]){
      GameProductionBattlefield.stage.getLayer(layer).canvas.style.visibility="";
    }
    B.dirty=true;drawBattle();
  })()`);

  const motionPlayback = await client.evaluate(`(async()=>{
    const unit=B.units.find(candidate=>!candidate.dead&&candidate.owner===1&&movementFor(candidate)>0);
    const originalAnimate=animateUnitCurveSegment;
    const originalPlay=playUnitAnimation;
    const calls=[];
    const animations=[];
    animateUnitCurveSegment=async(current,path,duration,onProgress)=>{
      const startDistance=GameWorldSpace.distance(current._displayPosition,path[0]);
      const result=await originalAnimate(current,path,duration,progress=>{
        onProgress?.(progress);
        if(progress===0||progress===1)calls.push({progress,position:{...current._displayPosition}});
      });
      return {result,startDistance,endDistance:GameWorldSpace.distance(current._displayPosition,path.at(-1))};
    };
    playUnitAnimation=(current,animation,duration)=>{
      if(current===unit)animations.push(animation);
      return originalPlay(current,animation,duration);
    };
    const previousSpeed=B.speed;
    B.speed=10;
    try{await unitAct(unit)}finally{
      B.speed=previousSpeed;
      animateUnitCurveSegment=originalAnimate;
      playUnitAnimation=originalPlay;
    }
    return {
      samples:calls.length,
      movementStarts:animations.filter(animation=>animation==="move"||animation==="fly").length,
      movementStops:animations.filter(animation=>animation==="idle").length,
      displayPositionCleared:!("_displayPosition" in unit)
    };
  })()`);
  if(!motionPlayback.samples||motionPlayback.movementStarts!==1||motionPlayback.movementStops!==1||
    !motionPlayback.displayPositionCleared){
    throw new Error(`Smooth movement playback failed: ${JSON.stringify(motionPlayback)}`);
  }

  const effects = await client.evaluate(`(async()=>{
    const results=[];
    B.speed=100;
    let summonColumn=6;
    for(const def of CARDS["20735"]){
      try{
        const source=makeInstance(def,99);
        let target=null;
        if(def.target==="summon"){
          target=B.cells.find(cell=>cell.c===summonColumn&&!cell.ground&&!cell.well);
          summonColumn++;
        }else if(def.target==="own"){
          target=B.units.find(unit=>!unit.dead&&unit.owner===1&&
            (def.name!=="系统维护"||unit.resource))||B.units.find(unit=>!unit.dead&&unit.owner===1);
        }else if(def.target==="cell"){
          target=B.cells.find(cell=>cell.c===18&&!cell.ground&&!cell.well);
          if(def.name==="防御矩阵"){
            const matrixCenter=GameBattlefieldAdapter.cellToWorld(target);
            B.spatial.paint.apply({shape:GameContinuousGeometry.circle(matrixCenter,1.8),owner:1,kind:"paint",strength:1});
            target=B.cells.find(cell=>canPlaceFortification(1,cell))||target;
          }
        }else if(def.target==="overloadChoice"){
          target={payOverload:false};
        }else if(def.target==="discardArchive"){
          const choices=CARDS["20735"].slice(0,3).map((card,index)=>makeInstance(card,70+index));
          B.player.discard.push(...choices);target={instances:choices};
        }
        executeCard(def,1,target,{sourceInstance:source});
        results.push({name:def.name,ok:true});
      }catch(error){results.push({name:def.name,ok:false,error:error.message})}
    }
    try{processTurnStartResources(1);processEndResources(1)}catch(error){results.push({name:"资源钩子",ok:false,error:error.message})}
    const drones=B.units.filter(unit=>!unit.dead&&unit.owner===1&&hasTag(unit,"无人机"));
    for(const drone of drones){try{await unitAct(drone)}catch(error){results.push({name:drone.name+"行动",ok:false,error:error.message})}}
    return {passed:results.filter(item=>item.ok).length,failed:results.filter(item=>!item.ok),units:B.units.filter(unit=>!unit.dead&&unit.owner===1).length,archiveZone:B.player.archiveZone.length};
  })()`);

  const droneUi = await client.evaluate(`(()=>{
    const firstCell=B.cells.find(cell=>cell.c===20&&!cell.ground&&!cell.well);
    const secondCell=cellsRadius(firstCell,3).find(cell=>hexDistance(firstCell,cell)===3&&!cell.ground&&!cell.well);
    const mass=summonUnit(1,"量产无人机",firstCell,CARD_MAP.get("量产无人机").stats);
    const painting=summonUnit(1,"涂装无人机·Δ型",secondCell,CARD_MAP.get("涂装无人机·Δ型").stats);
    GameEffectRegistry.invoke(mass.effectId,"beforeUnitAct",{unit:mass,api:GAME_API});
    const stats=currentUnitStats(mass),base=unitBaseStats(mass);
    document.getElementById("selectionInfo").innerHTML=unitDetailHtml(mass);
    drawBattle();
    return {
      distance:hexDistance(mass.cell,painting.cell),
      linked:GameDroneLinkSystem.active(B).length>0,
      attackBoosted:stats.attack>base.attack,
      paintBoosted:stats.paint>base.paint,
      enhancedDetail:document.querySelectorAll("#selectionInfo .enhanced-stat").length>=2
    };
  })()`);
  await screenshot(client, ".tmp-20735-drone-link.png");

  const archive = await client.evaluate(`(async()=>{
    const target=B.player.hand.find(instance=>{
      const def=getDef(instance);
      if(def.target!=="summon")return false;
      const choice=archiveAutoTarget(def,1);
      return validateTarget(def,1,choice);
    });
    const def=getDef(target);
    const lockedTarget=archiveAutoTarget(def,1);
    const unitsBefore=B.units.filter(unit=>!unit.dead).length;
    const inkBefore=B.player.ink;
    const originalSubmit=submitAction;
    submitAction=async()=>{};
    useSkill();
    selectSkillHandCard(target.id);
    const enteredTargetMode=B.selected?.kind==="archiveTarget";
    commitArchiveSelection(lockedTarget);
    submitAction=originalSubmit;
    const entry=GameArchiveSystem.entries(B.player).find(candidate=>candidate.instance===target);
    previewArchiveTarget(entry.order,true);
    const hoverPreview=!!B.archivePreview?.cell&&B.archivePreview.valid;
    previewArchiveTarget(entry.order,false);
    return {
      name:target.name,
      enteredTargetMode,
      removedFromHand:!B.player.hand.includes(target),
      entries:GameArchiveSystem.entries(B.player).length,
      activeHand:GameHandSystem.activeCount(B.player),
      totalHand:B.player.hand.length,
      inkUnchanged:B.player.ink===inkBefore,
      noImmediateEffect:B.units.filter(unit=>!unit.dead).length===unitsBefore,
      targetKind:entry.targetSnapshot.kind,
      dockVisible:!document.getElementById("archiveDock").hidden,
      targetLabel:document.querySelector('[data-archive-order="'+entry.order+'"] .archive-dock-target')?.textContent||"",
      hoverPreview
    };
  })()`);

  await client.send("Emulation.setDeviceMetricsOverride", {width: 390, height: 844, deviceScaleFactor: 1, mobile: true});
  await delay(150);
  const narrow = await client.evaluate(`({
    viewport:[innerWidth,innerHeight],
    bodyOverflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    handWidth:document.getElementById("hand").getBoundingClientRect().width,
    canvasWidth:document.getElementById("battleCanvas").getBoundingClientRect().width,
    handBottom:document.getElementById("hand").getBoundingClientRect().bottom,
    cardBottom:document.querySelector("#hand .hand-card").getBoundingClientRect().bottom,
    viewportBottom:innerHeight,
    skillScrollable:document.getElementById("skillPanel").scrollHeight>=document.getElementById("skillPanel").clientHeight,
    archiveWithinField:(()=>{
      const dock=document.getElementById("archiveDock").getBoundingClientRect();
      const field=document.getElementById("fieldWrap").getBoundingClientRect();
      return dock.left>=field.left&&dock.right<=field.right&&dock.bottom<=field.bottom;
    })(),
    territoryProgress:(()=>{
      const progress=document.getElementById("territoryProgress").getBoundingClientRect();
      const field=document.getElementById("fieldWrap").getBoundingClientRect();
      const hint=document.getElementById("fieldHint").getBoundingClientRect();
      const coordinates=document.getElementById("fieldCoordinates");
      const coordinateRect=coordinates.getBoundingClientRect();
      return {
        inside:progress.left>=field.left-.5&&progress.top>=field.top-.5&&
          progress.right<=field.right+.5&&progress.bottom<=field.bottom+.5,
        belowHint:progress.top>=hint.bottom-1,
        coordinatesClear:coordinates.hidden||coordinateRect.top>=progress.bottom,
        labels:document.querySelectorAll("#territoryProgress .territory-progress-label").length
      };
    })()
  })`);
  if(!narrow.territoryProgress.inside||!narrow.territoryProgress.belowHint||!narrow.territoryProgress.coordinatesClear||
    narrow.territoryProgress.labels!==3){
    throw new Error(`Narrow territory progress failed: ${JSON.stringify(narrow.territoryProgress)}`);
  }
  await screenshot(client, ".tmp-20735-narrow.png");

  const archiveResolution = await client.evaluate(`(()=>{
    const entry=GameArchiveSystem.entries(B.player).find(candidate=>candidate.source==="skill");
    const instance=entry.instance,def=getDef(instance);
    const lockedCell=cellAt(entry.targetSnapshot.r,entry.targetSnapshot.c);
    const matchingUnitsBefore=B.units.filter(unit=>!unit.dead&&unit.name===def.name).length;
    if(!lockedCell.ground)summonUnit(1,"归档阻挡物",lockedCell,{attack:0,hp:1,move:0,paint:0,ai:"avoid"});
    entry.remaining=1;
    const storedEntry=B.player.archiveZone.find(candidate=>candidate.instance===instance);
    storedEntry.remaining=1;
    B.player.archiveZone=[storedEntry];
    processArchiveEnd(1);
    return {
      released:!GameArchiveSystem.entries(B.player).some(candidate=>candidate.instance===instance),
      discarded:B.player.discard.includes(instance),
      invalidTargetFizzled:B.units.filter(unit=>!unit.dead&&unit.name===def.name).length===matchingUnitsBefore
    };
  })()`);

  const archiveRules = await client.evaluate(`(()=>{
    const def=CARD_MAP.get("效率优化指令");
    const snapshot={kind:"choice",payload:{payOverload:true}};
    const side={};
    const inkBefore=B.player.ink;
    GameEffectRegistry.invoke(def.effectId,"play",{
      owner:1,target:{payOverload:true},side,archived:true,archiveSource:"skill",api:GAME_API
    });
    return {
      wait:GameArchiveCastSystem.waitTurns(def,snapshot),
      inkUnchanged:B.player.ink===inkBefore,
      skipped:(side.skipTurns||0)===0
    };
  })()`);

  const matrixRules = await client.evaluate(`(()=>{
    const interior=B.cells.find(cell=>cell.c===12&&cell.r===15&&!cell.ground&&!cell.well);
    const matrixCenter=GameBattlefieldAdapter.cellToWorld(interior);
    B.spatial.paint.apply({shape:GameContinuousGeometry.circle(matrixCenter,2),owner:1,kind:"paint",strength:1});
    const edge=B.cells.find(cell=>GameWorldSpace.distance(matrixCenter,GameBattlefieldAdapter.cellToWorld(cell))>1&&
      canPlaceFortification(1,cell));
    return {interiorRejected:!canPlaceFortification(1,interior),edgeAvailable:!!edge};
  })()`);

  const crystalImmunity = await client.evaluate(`(()=>{
    const cell=B.cells.find(current=>current.c===46&&!current.ground&&!current.well&&!current.crystal);
    cell.owner=2;
    cell.studied=false;
    cell.spellBlocked=false;
    crystallize(cell,{source:"test"});
    const ownerBefore=cell.owner;
    const neutralized=GAME_API.neutralize(cell,{source:"card"});
    const studied=markStudied(cell,{source:"skill"});
    const spellBlocked=MapRules.tryCellEffect(cell,"spell-block",current=>{
      current.spellBlocked=true;
    },{source:"card"});
    GameEffectRegistry.invoke("20735.area-purge","play",{
      owner:1,target:cell,side:B.player,api:GAME_API
    });
    return {
      neutralizeBlocked:neutralized===false,
      studyBlocked:studied===false,
      spellBlockBlocked:spellBlocked===false,
      ownerUnchanged:cell.owner===ownerBefore,
      crystalPreserved:cell.crystal===true,
      stateUnchanged:cell.studied===false&&cell.spellBlocked===false
    };
  })()`);

  const areaPurgePerformance = await client.evaluate(`(()=>{
    const previousSpatial=B.spatial;
    const regions=GameContinuousRegions.create();
    const paint=GamePaintField.create({regions});
    B.spatial={regions,paint};
    paint.apply({
      shape:GameContinuousGeometry.rect({x:30,y:15},10,30),owner:-1,kind:"paint",strength:1,skipRegionChecks:true
    });
    for(let index=0;index<80;index++){
      const x=25.5+(index%8)*1.25;
      const y=.75+Math.floor(index/8)*3.1;
      regions.add({
        id:"purge-stress-"+index,type:index%2?"spellBlock":"crystal",owner:index%3-1,
        shape:GameContinuousGeometry.circle({x,y},.48),permanent:true
      });
    }
    const started=performance.now();
    let outcome;
    try{
      const result=GAME_API.applySpatialEffect("区域净化协议",{x:30,y:15},{
        owner:1,mode:"neutralize",kind:"effect",source:"card"
      });
      const durationMs=performance.now()-started;
      outcome={
        durationMs,changedSamples:result.changedSamples,
        crystalPreserved:paint.sample({x:25.5,y:.75})<-.9,
        spellBlockPreserved:paint.sample({x:26.75,y:.75})<-.9,
        openBandNeutralized:Math.abs(paint.sample({x:30,y:2.2}))<.01
      };
    }catch(error){
      outcome={durationMs:performance.now()-started,error:String(error?.stack||error)};
    }
    B.spatial=previousSpatial;
    return outcome;
  })()`);
  if(areaPurgePerformance.durationMs>300||!areaPurgePerformance.changedSamples||
    !areaPurgePerformance.crystalPreserved||!areaPurgePerformance.spellBlockPreserved||
    !areaPurgePerformance.openBandNeutralized){
    throw new Error(`Area purge performance failed: ${JSON.stringify(areaPurgePerformance)}`);
  }

  const frontierSeeking = await client.evaluate(`(()=>{
    GameModifierSystem.startTurn(B.player);
    B.cells.forEach(cell=>{cell.owner=1});
    const origin=B.cells.find(cell=>{
      if(cell.ground||cell.well||cell.crystal)return false;
      let current=cell;
      for(let step=0;step<8;step++){
        current=neighborInDirection(current,0);
        if(!current||current.ground||current.well||current.crystal)return false;
      }
      return true;
    });
    let target=origin;
    for(let step=0;step<8;step++)target=neighborInDirection(target,0);
    target.owner=0;
    const seeker=summonUnit(1,"前线寻路测试",origin,{attack:0,hp:2,move:3,paint:1,ai:"expand"},{initial:true});
    const before=hexDistance(seeker.cell,target);
    const plan=planSpiritAction(seeker);
    return {
      detectionRadius:paintDetectionRadius(seeker),
      targetDistance:before,
      movedCloser:hexDistance(plan.cell,target)<before,
      pathLength:plan.path.length,
      usedFrontierMode:plan.reason.startsWith("前线寻路")
    };
  })()`);

  await client.send("Emulation.setDeviceMetricsOverride", {width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false});
  const materialEffects = await client.evaluate(`(()=>{
    const captureWell=B.wells[0];
    const capturePosition=GameBattlefieldAdapter.cellToWorld(captureWell.cell);
    captureWell.owner=0;captureWell.pending=0;
    B.spatial.paint.apply({
      shape:GameContinuousGeometry.circle(capturePosition,GameWellControlSystem.defaults.outerRadiusU),
      owner:1,kind:"paint",strength:1,skipRegionChecks:true
    });
    B.spatial.paint.apply({
      shape:GameContinuousGeometry.circle(capturePosition,GameWellControlSystem.defaults.innerRadiusU),
      owner:1,kind:"effect",mode:"neutralize",skipRegionChecks:true
    });
    const captureCrystal=B.spatial.paint.captureMask(
      GameContinuousGeometry.circle(capturePosition,GameWellControlSystem.defaults.outerRadiusU),{owner:1}
    );
    B.spatial.regions.add({id:"smoke-crystal-well-ring",type:"crystal",owner:1,shape:captureCrystal,permanent:true});
    updateWells();
    const pendingAtFourOfSix=captureWell.pending===1&&captureWell.owner===0;
    updateWells();
    const capturedAtFourOfSix=captureWell.owner===1;
    const crystalWellControl=captureWell.ringControl?.playerRatio||0;
    B.spatial.paint.apply({
      shape:GameContinuousGeometry.pathStroke([{x:5,y:6},{x:18,y:7.5},{x:28,y:5.5}],1.25),
      owner:1,kind:"paint",strength:1
    });
    B.spatial.paint.apply({
      shape:GameContinuousGeometry.pathStroke([{x:55,y:22},{x:43,y:20},{x:32,y:23}],1.4),
      owner:-1,kind:"paint",strength:1
    });
    B.spatial.paint.apply({
      shape:GameContinuousGeometry.rect({x:.75,y:15},1.5,20),
      owner:1,kind:"paint",strength:1
    });
    B.spatial.regions.add({
      id:"smoke-study",type:"study",owner:1,
      shape:GameContinuousGeometry.circle({x:20,y:18},3),permanent:true
    });
    B.spatial.regions.add({
      id:"smoke-crystal",type:"crystal",owner:-1,
      shape:GameContinuousGeometry.rect({x:40,y:10},7,5),permanent:true
    });
    [
      {id:"smoke-neutral-a",center:{x:13.5,y:23}},
      {id:"smoke-neutral-b",center:{x:14.5,y:23}},
      {id:"smoke-neutral-c",center:{x:14,y:24}}
    ].forEach(item=>B.spatial.regions.add({
      id:item.id,type:"crystal",owner:0,
      shape:GameContinuousGeometry.circle(item.center,.52),permanent:true
    }));
    B.dirty=true;
    drawBattle();
    const fullTerrain=GameProductionBattlefield.terrainRenderer.diagnostics();
    const patchPoint={x:10,y:15};
    const patchOwner=B.spatial.paint.sample(patchPoint)>=0?-1:1;
    B.spatial.paint.apply({
      shape:GameContinuousGeometry.circle(patchPoint,.35),owner:patchOwner,kind:"paint",strength:1
    });
    B.dirty=true;
    drawBattle();
    const partialTerrain=GameProductionBattlefield.terrainRenderer.diagnostics();
    const crystalGroups=GameContinuousTerrainRenderer.crystalGroups(B);
    const neutralCrystal=crystalGroups.find(group=>group.owner===0);
    const previewUnit=B.units.find(unit=>!unit.dead);
    B._targetPreview={kind:"circle",center:GameBattlefieldAdapter.unitPosition(previewUnit),radiusU:2.5,valid:true};
    drawBattle();
    return {
      inkMaterial:GameContinuousTerrainRenderer.materialVersion,
      inkMode:GameContinuousTerrainRenderer.inkMode,
      inkEdgeMode:GameContinuousTerrainRenderer.inkEdgeMode,
      inkEdgeFeatherU:GameContinuousTerrainRenderer.inkEdgeFeatherU,
      battlefieldOutline:GameContinuousTerrainRenderer.battlefieldOutline,
      edgeCapturePreserved:B.spatial.paint.sample({x:.1,y:15})>.9,
      edgeVisualAlpha:GameContinuousTerrainRenderer.inkEdgeAlpha(.1,15),
      innerVisualAlpha:GameContinuousTerrainRenderer.inkEdgeAlpha(2,15),
      crystalOverflowU:GameContinuousTerrainRenderer.crystalOverflowU,
      crystalOverlayAnimated:GameContinuousOverlayRenderer.crystalOverlayAnimated,
      fullTerrain,
      partialTerrain,
      pendingAtFourOfSix,
      capturedAtFourOfSix,
      crystalWellControl,
      studyRegions:B.spatial.regions.list("study").length,
      crystalRegions:B.spatial.regions.list("crystal").length,
      crystalGroups:crystalGroups.length,
      neutralCrystalShapes:neutralCrystal?.shapes.length||0
    };
  })()`);
  await delay(180);
  const materialFrameA = await client.evaluate(`(()=>{
    const stats=id=>{
      const canvas=document.querySelector('[data-battlefield-layer="'+id+'"]');
      let data;
      try{data=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data}
      catch(error){return {opaque:-1,hash:0,tainted:error.name==="SecurityError"}}
      let opaque=0,hash=2166136261;
      for(let index=0;index<data.length;index+=4){
        if(data[index+3])opaque++;
        hash^=data[index];hash=Math.imul(hash,16777619);
        hash^=data[index+1];hash=Math.imul(hash,16777619);
        hash^=data[index+2];hash=Math.imul(hash,16777619);
        hash^=data[index+3];hash=Math.imul(hash,16777619);
      }
      return {opaque,hash:hash>>>0};
    };
    return {terrain:stats("terrain"),overlay:stats("overlay")};
  })()`);
  await delay(180);
  const materialFrameB = await client.evaluate(`(()=>{
    const canvas=document.querySelector('[data-battlefield-layer="overlay"]');
    let data;
    try{data=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data}
    catch(error){return {opaque:-1,hash:0,tainted:error.name==="SecurityError"}}
    let opaque=0,hash=2166136261;
    for(let index=0;index<data.length;index+=4){
      if(data[index+3])opaque++;
      hash^=data[index];hash=Math.imul(hash,16777619);
      hash^=data[index+1];hash=Math.imul(hash,16777619);
      hash^=data[index+2];hash=Math.imul(hash,16777619);
      hash^=data[index+3];hash=Math.imul(hash,16777619);
    }
    return {opaque,hash:hash>>>0};
  })()`);
  Object.assign(materialEffects,{frameA:materialFrameA,frameB:materialFrameB});
  if(materialEffects.inkMaterial!==5||materialEffects.inkMode!=="fibered-wash"||
    materialEffects.inkEdgeMode!=="brush-soft"||materialEffects.inkEdgeFeatherU!==1.25||
    materialEffects.battlefieldOutline!==false||!materialEffects.edgeCapturePreserved||
    materialEffects.edgeVisualAlpha>=materialEffects.innerVisualAlpha||materialEffects.crystalOverflowU!==.12||
    materialEffects.crystalOverlayAnimated!==false||materialEffects.fullTerrain.lastMode!=="full"||
    materialEffects.partialTerrain.lastMode!=="partial"||
    !materialEffects.fullTerrain.inkTextureLookup||
    materialEffects.partialTerrain.crystalRebuilds!==materialEffects.fullTerrain.crystalRebuilds||
    materialEffects.partialTerrain.lastRasterPixels>=materialEffects.fullTerrain.lastRasterPixels/10||
    materialEffects.crystalGroups>=materialEffects.crystalRegions||materialEffects.neutralCrystalShapes<4||
    !materialEffects.pendingAtFourOfSix||!materialEffects.capturedAtFourOfSix||materialEffects.crystalWellControl<.66||
    materialEffects.studyRegions<1||materialEffects.crystalRegions<1||
    (!materialFrameA.terrain.tainted&&materialFrameA.terrain.opaque<1000)||
    (!materialFrameA.overlay.tainted&&materialFrameA.overlay.opaque<100)||
    (!materialFrameA.overlay.tainted&&!materialFrameB.tainted&&materialFrameA.overlay.hash===materialFrameB.hash)){
    throw new Error(`Ink, crystal, or study material failed: ${JSON.stringify(materialEffects)}`);
  }
  await screenshot(client, ".tmp-ink-crystal-study.png");
  const fineContinuousEffects = await client.evaluate(`(()=>{
    showScreen("roles");
    chooseRole("fine");
    enterRoom();
    chooseOpponent("sina");
    startBattle();
    B.busy=false;B.current=1;B.player.skillCd=0;B.player.sacrifices=0;
    const unit=B.units.find(candidate=>candidate.owner===1&&!candidate.dead);
    const studyCenter=GameBattlefieldAdapter.unitPosition(unit);
    B.spatial.paint.apply({
      shape:GameContinuousGeometry.circle(studyCenter,.45),owner:1,kind:"paint",strength:1
    });
    const canStudy=canUseCloseReadingAt(studyCenter,B.player);
    const originalSubmit=submitAction;
    submitAction=()=>{};
    useSkill();
    const selectedStudy=B.selected?.kind==="skill";
    const usedStudy=executeSkill(studyCenter);
    submitAction=originalSubmit;
    const study=B.spatial.regions.list("study").at(-1);

    const silenceCell=B.cells.find(cell=>cell.c===15&&cell.r===15);
    executeCard(CARD_MAP.get("噤声"),1,silenceCell);
    const silence=B.spatial.regions.list("spellBlock").at(-1);
    const silenceRegionCount=B.spatial.regions.list("spellBlock").length;

    const freshRegions=GameContinuousRegions.create();
    B.spatial={regions:freshRegions,paint:GamePaintField.create({regions:freshRegions})};
    for(let index=0;index<88;index++){
      freshRegions.add({
        id:"late-crystal-"+index,type:"crystal",owner:1,
        shape:GameContinuousGeometry.circle({x:.65+(index%22)*1.08,y:.65+Math.floor(index/22)*7.1},.12)
      });
    }
    B.spatial.paint.apply({
      shape:GameContinuousGeometry.rect({x:12.5,y:15},25,30),owner:1,kind:"paint",strength:1,skipRegionChecks:true
    });
    for(let index=0;index<24;index++){
      const start=.7+index,end=24.3-index;
      const middle=Math.max(.5,Math.min(24.5,(start+end)/2+(index%3-1)*3));
      B.spatial.paint.apply({
        shape:GameContinuousGeometry.pathStroke([{x:start,y:.2},{x:middle,y:15},{x:end,y:29.8}],.055),
        owner:1,kind:"effect",mode:"neutralize",skipRegionChecks:true
      });
    }
    const stressArea=B.spatial.paint.measure().player;
    const arcaneStarted=performance.now();
    executeCard(CARD_MAP.get("奥术结晶界"),1,null);
    const durationMs=performance.now()-arcaneStarted;
    const arcane=B.spatial.regions.list("crystal").at(-1);
    const crystalCountAfterFirst=B.spatial.regions.list("crystal").length;
    const repeatStarted=performance.now();
    executeCard(CARD_MAP.get("奥术结晶界"),1,null);
    const repeatDurationMs=performance.now()-repeatStarted;
    const repeatedWithoutOverlap=B.spatial.regions.list("crystal").length===crystalCountAfterFirst;
    const areaStarted=performance.now();
    const mergedCrystalArea=continuousRegionArea("crystal",1);
    const areaDurationMs=performance.now()-areaStarted;
    const arcaneDrawStarted=performance.now();
    drawBattle();
    const drawDurationMs=performance.now()-arcaneDrawStarted;
    const postArcaneResonanceStarted=performance.now();
    executeCard(CARD_MAP.get("结晶共鸣"),1,null);
    const resonanceDurationMs=performance.now()-postArcaneResonanceStarted;
    const resonanceDrawStarted=performance.now();
    drawBattle();
    const resonanceDrawDurationMs=performance.now()-resonanceDrawStarted;
    return {
      closeReading:{canStudy,selectedStudy,usedStudy,kind:study?.shape.kind,radius:study?.shape.radius},
      silence:{kind:silence?.shape.kind,radius:silence?.shape.radius,regions:silenceRegionCount},
      arcaneBoundary:{kind:arcane?.shape.kind,large:!!arcane&&GameContinuousGeometry.containsPoint(arcane.shape,{x:10,y:10}),small:!!arcane&&GameContinuousGeometry.containsPoint(arcane.shape,{x:22,y:20}),stressArea,skipNext:B.player.skipNext,durationMs,repeatDurationMs,repeatedWithoutOverlap,mergedCrystalArea,areaDurationMs,drawDurationMs,resonanceDurationMs,resonanceDrawDurationMs}
    };
  })()`);
  if(!fineContinuousEffects.closeReading.canStudy||!fineContinuousEffects.closeReading.selectedStudy||
    !fineContinuousEffects.closeReading.usedStudy||fineContinuousEffects.closeReading.kind!=="circle"||
    fineContinuousEffects.closeReading.radius!==1.5||fineContinuousEffects.silence.kind!=="circle"||
    fineContinuousEffects.silence.radius!==2.5||fineContinuousEffects.arcaneBoundary.kind!=="rasterMask"||
    !fineContinuousEffects.arcaneBoundary.large||!fineContinuousEffects.arcaneBoundary.small||fineContinuousEffects.arcaneBoundary.stressArea<600||
    !fineContinuousEffects.arcaneBoundary.skipNext||fineContinuousEffects.arcaneBoundary.durationMs>1000||
    fineContinuousEffects.arcaneBoundary.repeatDurationMs>500||!fineContinuousEffects.arcaneBoundary.repeatedWithoutOverlap||
    fineContinuousEffects.arcaneBoundary.mergedCrystalArea<600||fineContinuousEffects.arcaneBoundary.areaDurationMs>500||
    fineContinuousEffects.arcaneBoundary.drawDurationMs>1000||
    fineContinuousEffects.arcaneBoundary.resonanceDurationMs>1000||
    fineContinuousEffects.arcaneBoundary.resonanceDrawDurationMs>1000){
    throw new Error(`Fine continuous effects failed: ${JSON.stringify(fineContinuousEffects)}`);
  }
  const fineCardAudit = await client.evaluate(`(async()=>{
    const checks={};
    const reset=()=>{
      B.cells.forEach(cell=>{
        cell.owner=0;cell.crystal=false;cell.studied=false;cell.permanentCrystal=false;
        cell.permanentStudied=false;cell.spellBlocked=false;cell.ground=null;cell.air=null;cell.well=null;
      });
      B.wells=[];B.units=[];B.birth=0;B.global=0;B.current=1;B.busy=false;
      B.player.ink=0;B.player.cap=100;B.player.spellRefunds=0;B.player.skipNext=false;
      const regions=GameContinuousRegions.create();
      B.spatial={regions,paint:GamePaintField.create({regions})};
    };
    const cell=(x,y)=>GameBattlefieldAdapter.worldToCell({x,y},B.cells);
    const center=unit=>GameBattlefieldAdapter.unitPosition(unit);
    const paint=(point,radius,owner=1)=>B.spatial.paint.apply({
      shape:GameContinuousGeometry.circle(point,radius),owner,kind:"paint",strength:1
    });
    const summon=(name,x,y,owner=1)=>{
      const def=CARD_MAP.get(name);
      executeCard(def,owner,cell(x,y));
      return B.units.at(-1);
    };

    reset();
    paint({x:8.5,y:8.5},.8,1);
    const shelf=summon("流动书架",8.5,8.5);
    processTurnStartResources(1);
    checks.movingBookshelf=shelf.deployedFriendly===true&&B.player.ink===6;

    reset();
    const candle=summon("沉思蜡烛",9.5,9.5);
    paint(center(candle),.7,1);
    crystallizeInkInCircle(candle,1,{owner:1,source:"audit"});
    processTurnStartResources(1);
    checks.meditationCandle=B.player.ink===8;

    reset();
    summon("真理循环装置",9.5,9.5);
    const effect=CARD_MAP.get("结晶共鸣");
    refundSpellSystems(1,effect);refundSpellSystems(1,effect);refundSpellSystems(1,effect);
    checks.truthLoop=B.player.ink===4&&B.player.spellRefunds===2;

    reset();
    summon("真理馆长",9.5,9.5);
    const curatorCrystal=GameContinuousGeometry.rect({x:12,y:12},10,1);
    addContinuousShapeRegion("crystal",curatorCrystal,{owner:1});
    addContinuousShapeRegion("crystal",GameContinuousGeometry.rect({x:42,y:15},20,10),{owner:2});
    processEndResources(1);
    checks.truthCurator=B.player.ink===4;

    reset();
    const guard=summon("禁咒守卫",9.5,9.5);
    const guardHp=guard.maxHp;
    triggerStudy(guard,guard.cell,false);
    checks.spellGuard=guard.shield===1&&guard.maxHp===guardHp+2&&guard.hp===guard.maxHp;

    reset();
    const solidifier=summon("墨水凝固者",10.5,10.5);
    paint(center(solidifier),1.6,1);
    await unitAct(solidifier);
    checks.inkSolidifier=B.spatial.regions.list("crystal").some(region=>
      region.owner===1&&GameContinuousGeometry.containsPoint(region.shape,center(solidifier))
    );

    reset();
    const statue=summon("图书馆活化石像",10.5,10.5);
    const resource=summon("流动书架",12.5,10.5);
    statue.hp-=2;
    markStudyCircle(center(statue),1.5,{owner:1});
    processTurnStartResources(1);
    checks.livingStatue=statue.hp===statue.maxHp-1&&redirectedCombatVictim(resource)===statue;

    reset();
    const bottle=summon("禁锢墨水瓶",10.5,10.5);
    paint({x:10.25,y:10.5},.22,1);paint({x:10.75,y:10.5},.22,-1);
    triggerStudy(bottle,bottle.cell,false);
    const bottleOwners=new Set(B.spatial.regions.list("crystal").map(region=>region.owner));
    checks.bindingBottle=bottleOwners.has(1)&&bottleOwners.has(-1);

    reset();
    const recorder=summon("奥术记录仪",10.5,10.5);
    paint(center(recorder),.8,1);
    removeUnit(recorder,true);
    checks.arcaneRecorder=B.spatial.regions.list("crystal").some(region=>
      GameContinuousGeometry.containsPoint(region.shape,center(recorder))
    );

    reset();
    paint({x:10.2,y:10.5},.35,1);paint({x:10.9,y:10.5},.3,-1);
    const wallDef=CARD_MAP.get("真理之墙");
    const wallCard=makeInstance(wallDef,200);
    B.player.hand=[wallCard];B.player.ink=100;
    B.selected={kind:"card",inst:wallCard,def:wallDef};
    let wallSubmitCalls=0;
    const wallSubmit=submitAction;
    submitAction=()=>{wallSubmitCalls++};
    const wallPlayed=playSelectedCard(cell(10.5,10.5));
    submitAction=wallSubmit;
    const wall=B.units.find(unit=>unit.name==="真理之墙");
    const wallStudy=B.spatial.regions.list("study").at(-1);
    const wallCrystal=B.spatial.regions.list("crystal").at(-1);
    const wallCenter=center(wall);
    const wallStudyActive=continuousRegionTouchesUnit("study",wall,1);
    const wallSummonCell=B.cells.find(current=>!current.ground&&!current.well&&
      GameContinuousGeometry.containsPoint(wallCrystal.shape,GameBattlefieldAdapter.cellToWorld(current)));
    const wallSummonAllowed=!!wallSummonCell&&legalSummonCell(1,wallSummonCell);
    removeUnit(wall,true);
    const wallAuraCleared=!B.spatial.regions.has("study",wallCenter)&&!B.spatial.regions.has("crystal",wallCenter);
    checks.wallOfTruth=wallPlayed&&wallSubmitCalls===1&&B.selected===null&&
      !B.player.hand.includes(wallCard)&&B.player.discard.includes(wallCard)&&!!wall&&
      wallStudy?.shape.kind==="circle"&&wallStudy.shape.radius===3&&
      wallCrystal?.shape.kind==="circle"&&wallCrystal.shape.radius===3&&wallStudyActive&&
      wallSummonAllowed&&wallAuraCleared;

    reset();
    const indexed=summon("禁咒守卫",42.5,12.5,2);
    markStudyCircle(center(indexed),1.5,{owner:1});
    executeCard(CARD_MAP.get("索引重排"),1,indexed);
    checks.indexReorder=indexed.skipMoveOnce===true&&indexed.cell.c>=30;

    reset();
    paint({x:10,y:10},.5,1);
    crystallizeInkInCircle({x:10,y:10},1,{owner:1,source:"audit"});
    const resonanceCrystalCount=B.spatial.regions.list("crystal").length;
    const resonanceStarted=performance.now();
    executeCard(CARD_MAP.get("结晶共鸣"),1,null);
    const resonanceDurationMs=performance.now()-resonanceStarted;
    checks.crystalResonance=B.spatial.regions.list("crystal").length===resonanceCrystalCount&&
      B.spatial.paint.sample({x:11.35,y:10})>0&&resonanceDurationMs<1000;

    reset();
    const first=summon("禁咒守卫",9.5,9.5);
    const second=summon("墨水凝固者",13.5,9.5);
    paint(center(first),.5,1);paint(center(second),.5,1);
    markStudyCircle(center(second),1.5,{owner:1});
    first.hp-=2;
    const firstCell=first.cell,secondCell=second.cell;
    executeCard(CARD_MAP.get("逻辑重构"),1,{first,second});
    checks.logicRebuild=first.cell===secondCell&&second.cell===firstCell&&first.hp===first.maxHp;

    reset();
    const quietTarget={x:15,y:15};
    const quietEnemy=summon("禁咒守卫",42.5,15,2);
    quietEnemy._displayPosition={x:17.3,y:15};
    executeCard(CARD_MAP.get("“保持安静”"),1,quietTarget);
    delete quietEnemy._displayPosition;
    checks.keepQuiet=quietEnemy.skipMoveOnce===true&&quietEnemy.silencedOnce===true;

    reset();
    executeCard(CARD_MAP.get("噤声"),1,{x:15,y:15});
    const silence=B.spatial.regions.list("spellBlock").at(-1);
    checks.silence=silence?.shape.kind==="circle"&&silence.shape.radius===2.5;

    reset();
    paint({x:10,y:10},2,1);paint({x:22,y:20},.7,1);
    executeCard(CARD_MAP.get("奥术结晶界"),1,null);
    const boundary=B.spatial.regions.list("crystal").at(-1);
    checks.arcaneBoundary=boundary?.shape.kind==="rasterMask"&&
      GameContinuousGeometry.containsPoint(boundary.shape,{x:10,y:10})&&
      GameContinuousGeometry.containsPoint(boundary.shape,{x:22,y:20})&&B.player.skipNext;

    reset();
    const eternal=summon("墨水凝固者",10.5,10.5);
    paint(center(eternal),.45,1);
    executeCard(CARD_MAP.get("最终论文：永恒结晶"),1,eternal);
    checks.eternalCrystal=eternal.eternal&&eternal.move===0&&eternal.attack===0&&eternal.shield===1&&
      B.spatial.regions.list("crystal").some(region=>
        region.shape.kind==="circle"&&region.shape.radius===2.5&&
        GameContinuousGeometry.containsPoint(region.shape,{x:center(eternal).x+2.4,y:center(eternal).y})
      );

    return {checks,passed:Object.values(checks).filter(Boolean).length,total:CARDS.fine.length,
      timings:{resonanceDurationMs}};
  })()`);
  if(fineCardAudit.total!==17||fineCardAudit.passed!==17){
    throw new Error(`Fine card audit failed: ${JSON.stringify(fineCardAudit)}`);
  }
  const sinaCardAudit = await client.evaluate(`(()=>{
    const checks={};
    const reset=()=>{
      B.cells.forEach(cell=>{
        cell.owner=0;cell.crystal=false;cell.studied=false;cell.permanentCrystal=false;
        cell.permanentStudied=false;cell.spellBlocked=false;cell.ground=null;cell.air=null;cell.well=null;
      });
      B.wells=[];B.units=[];B.birth=0;B.global=0;B.current=1;B.busy=false;
      B.player.role="sina";B.player.ink=0;B.player.cap=100;B.player.skillCd=0;
      B.player.sacrifices=0;B.player.landedThisTurn=false;B.player.hand=[];B.player.deck=[];B.player.discard=[];
      B.enemy.ink=0;B.enemy.cap=100;B.enemy.landedThisTurn=false;
      const regions=GameContinuousRegions.create();
      B.spatial={regions,paint:GamePaintField.create({regions})};
    };
    const cell=(x,y)=>GameBattlefieldAdapter.worldToCell({x,y},B.cells);
    const point=unit=>GameBattlefieldAdapter.unitPosition(unit);
    const paint=(center,radius,owner=1)=>B.spatial.paint.apply({
      shape:GameContinuousGeometry.circle(center,radius),owner,kind:"paint",strength:1
    });
    const playSummon=(name,x,y)=>{
      executeCard(CARD_MAP.get(name),1,cell(x,y));
      return B.units.at(-1);
    };
    const fixture=(name,targetCell,owner=1,stats={attack:0,hp:4,move:2,paint:1,ai:"avoid"})=>
      summonUnit(owner,name,targetCell,stats,{initial:true,resource:false});

    reset();
    const messenger=playSummon("小天鹅信使",8.5,8.5);
    makeFlying(messenger,2);processTurnStartResources(1);
    checks.swanMessenger=messenger.duration===3&&messenger.height===2&&B.player.ink===6;

    reset();
    const rally=playSummon("湖光集结",8.5,8.5);
    const rallyBird=fixture("测试飞鸟",cell(11.5,8.5));makeFlying(rallyBird,2);processEndResources(1);
    checks.lakeRally=rally.duration===3&&B.player.ink===6;

    reset();
    const pump=playSummon("羽翼泵动站",8.5,8.5);
    const pumpBird=fixture("测试飞鸟",cell(11.5,8.5));makeFlying(pumpBird,2);
    const takeoffInk=B.player.ink;processTurnStartResources(1);
    checks.wingPump=pump.duration===4&&takeoffInk===2&&B.player.ink===6;

    reset();
    const rest=playSummon("天鹅湖休息区",8.5,8.5);
    B.player.landedThisTurn=true;processEndResources(1);
    const armed=rest.restBonus===true&&B.player.ink===6;
    B.player.landedThisTurn=false;processEndResources(1);
    checks.restArea=armed&&rest.duration===3&&rest.restBonus===false&&B.player.ink===16;

    reset();
    const chargeOrigin=cell(8.5,10.5);
    const sparrow=playSummon("冲锋白雀",8.5,10.5);
    checks.chargingSparrow=hexDistance(chargeOrigin,sparrow.cell)>=3;

    reset();
    const swan=playSummon("护卫大天鹅",8.5,12.5);makeFlying(swan,2);
    const swanDestination=cell(14.5,12.5);
    const pushed=fixture("推动目标",neighborInDirection(swanDestination,0),2,{attack:0,hp:5,move:1,paint:0,ai:"avoid"});
    const pushedStart=point(pushed),swanCenter=GameBattlefieldAdapter.cellToWorld(swanDestination);
    paint(swanCenter,3.2,1);landUnit(swan,swanDestination);
    checks.guardianSwan=swan.height===1&&GameWorldSpace.distance(pushedStart,point(pushed))>1&&
      Math.abs(B.spatial.paint.sample(swanCenter))<.1;

    reset();
    const scoutCenter=GameBattlefieldAdapter.cellToWorld(cell(9.5,9.5));paint(scoutCenter,.8,1);
    const scout=playSummon("侦查隼·B型",9.5,9.5);
    checks.scoutFalcon=scout.height===2&&movementFor(scout)===7;

    reset();
    const goose=playSummon("重力白鹅",8.5,9.5);makeFlying(goose,2);
    const crushCell=cell(13.5,9.5);
    const crushTarget=fixture("脆弱目标",crushCell,2,{attack:0,hp:2,move:1,paint:0,ai:"avoid"});
    landUnit(goose,crushCell);
    checks.gravityGoose=crushTarget.dead===true&&goose.height===1&&goose.cell===crushCell;

    reset();
    const peacock=playSummon("幻影孔雀",8.5,11.5);makeFlying(peacock,2);
    const beforePeacock=B.spatial.paint.measure().player;landUnit(peacock,cell(13.5,11.5));
    checks.phantomPeacock=B.spatial.paint.measure().player>beforePeacock&&B.spatial.paint.sample(point(peacock))>0;

    reset();
    const woodpecker=playSummon("铁喙啄木鸟",9.5,13.5);
    const woodTarget=fixture("禁行目标",neighborInDirection(woodpecker.cell,0),2,{attack:0,hp:5,move:0,paint:0,ai:"avoid"});
    woodTarget.rooted=true;combat(woodpecker,woodTarget);
    checks.ironWoodpecker=woodTarget.dead===true&&woodpecker.height===2;

    reset();
    const emergencySwan=playSummon("护卫大天鹅",10.5,14.5);makeFlying(emergencySwan,2);
    const emergencyCenter=point(emergencySwan),expandedPoint={x:emergencyCenter.x+2.7,y:emergencyCenter.y};
    paint(emergencyCenter,3.2,1);
    const paintedBefore=B.spatial.paint.sample(expandedPoint)>0;
    executeCard(CARD_MAP.get("紧急着陆指令"),1,null);
    checks.emergencyLanding=paintedBefore&&emergencySwan.height===1&&Math.abs(B.spatial.paint.sample(expandedPoint))<.1;

    reset();
    const dancer=playSummon("重力白鹅",9.5,9.5);
    executeCard(CARD_MAP.get("轻盈之舞"),1,dancer);
    const dancedIntoAir=dancer.height===2;
    executeCard(CARD_MAP.get("轻盈之舞"),1,dancer);
    checks.lightDance=dancedIntoAir&&dancer.extraActions===1;

    reset();
    const charger=fixture("突击测试",cell(8.5,15.5),1,{attack:1,hp:4,move:3,paint:1,ai:"aggressive"});
    charger.lastMoveDirection=0;
    const chargeStep=neighborInDirection(charger.cell,0);
    const collisionCell=neighborInDirection(chargeStep,0);
    const collisionTarget=fixture("碰撞目标",collisionCell,2,{attack:0,hp:3,move:1,paint:0,ai:"avoid"});
    executeCard(CARD_MAP.get("莽撞突击"),1,null);
    checks.recklessCharge=charger.cell===chargeStep&&collisionTarget.hp===2;

    reset();
    const ascentA=fixture("升空甲",cell(8.5,8.5));
    const ascentB=fixture("升空乙",cell(11.5,11.5));
    executeCard(CARD_MAP.get("全体升空！"),1,null);
    checks.massTakeoff=[ascentA,ascentB].every(unit=>unit.height===2&&unit.flying===2&&unit.bonusMove===2);

    reset();
    const diver=playSummon("重力白鹅",8.5,10.5);makeFlying(diver,2);
    const diveCell=cell(14.5,10.5);
    executeCard(CARD_MAP.get("精准俯冲"),1,{unit:diver,cell:diveCell});
    checks.precisionDive=diver.height===1&&diver.cell===diveCell&&diver.bonusAttack===1;

    reset();
    const protectedUnit=playSummon("护卫大天鹅",9.5,9.5);
    protectedUnit.hp=4;protectedUnit.lastLanded=true;
    executeCard(CARD_MAP.get("白羽防护罩"),1,protectedUnit);
    const protectedHp=protectedUnit.hp;damage(protectedUnit,3);
    checks.featherShield=protectedUnit.halfDamage===true&&protectedHp===6&&protectedUnit.hp===4;

    reset();
    const stormPlayer=fixture("风暴甲",cell(9.5,8.5),1);makeFlying(stormPlayer,2);
    const stormEnemy=fixture("风暴乙",cell(42.5,20.5),2);makeFlying(stormEnemy,2);
    executeCard(CARD_MAP.get("乱序风暴"),1,null);
    const stormTerritory=B.spatial.paint.measure();
    const stormPositions={player:point(stormPlayer),enemy:point(stormEnemy)};
    checks.disorderStorm=stormPlayer.height===1&&stormEnemy.height===1&&
      stormTerritory.player>=18&&stormTerritory.player<=30&&stormTerritory.enemy>=18&&stormTerritory.enemy<=30&&
      GameWorldSpace.distance(stormPositions.player,stormPositions.enemy)>=6;

    reset();
    const skillTarget=playSummon("重力白鹅",9.5,9.5);
    let submitCalls=0;const originalSubmit=submitAction;submitAction=()=>{submitCalls++};
    const skillUsed=executeSkill(skillTarget);submitAction=originalSubmit;
    const skill={used:skillUsed,height:skillTarget.height,cooldown:B.player.skillCd,submitCalls};

    return {checks,passed:Object.values(checks).filter(Boolean).length,total:CARDS.sina.length,skill,
      disorderStormTerritory:stormTerritory,stormPositions};
  })()`);
  if(sinaCardAudit.total!==17||sinaCardAudit.passed!==17||!sinaCardAudit.skill.used||
    sinaCardAudit.skill.height!==2||sinaCardAudit.skill.cooldown!==1||sinaCardAudit.skill.submitCalls!==1){
    throw new Error(`Sina card audit failed: ${JSON.stringify(sinaCardAudit)}`);
  }
  await client.evaluate(`B.ended=false;B.spatial.paint.apply({shape:GameContinuousGeometry.circle({x:12,y:12},2),owner:1,kind:"paint",strength:1});drawBattle();endBattle(1,"自动化结算")`);
  await delay(350);
  const settlementUi=await client.evaluate(`(()=>{
    const modal=document.getElementById("modal"),dock=document.getElementById("battleResultDock");
    const full=modal.classList.contains("open")&&modal.classList.contains("battle-result-open")&&
      document.getElementById("modalBox").textContent.includes("战斗胜利");
    handleModalBackdropClick({target:modal});
    const minimized=!modal.classList.contains("open")&&!dock.hidden&&dock.textContent.includes("点击展开结算");
    document.getElementById("overlayCanvas").dispatchEvent(new MouseEvent("click",{bubbles:true}));
    const mapClickKeepsDock=!dock.hidden&&!modal.classList.contains("open");
    dock.click();
    const restored=modal.classList.contains("open")&&modal.classList.contains("battle-result-open")&&dock.hidden;
    const previousResets=GameProductionBattlefield.terrainRenderer.diagnostics().paintFieldResets;
    const paintedBeforeRestart=B.spatial.paint.measure().player;
    startBattle();
    const freshTerritory=B.spatial.paint.measure();
    const resetDiagnostics=GameProductionBattlefield.terrainRenderer.diagnostics();
    const newBattleNeutral=paintedBeforeRestart>0&&freshTerritory.player===0&&freshTerritory.enemy===0&&
      freshTerritory.neutral===1800&&resetDiagnostics.paintFieldResets>previousResets&&dock.hidden&&
      !modal.classList.contains("open");
    return {full,minimized,mapClickKeepsDock,restored,newBattleNeutral};
  })()`);
  if(!settlementUi.full||!settlementUi.minimized||!settlementUi.mapClickKeepsDock||!settlementUi.restored||
    !settlementUi.newBattleNeutral){
    throw new Error(`Settlement UI failed: ${JSON.stringify(settlementUi)}`);
  }
  const alisaBattle=await client.evaluate(`(()=>{
    chooseRole("alisa");
    const configuredIndex=run.decks.alisa.findIndex(instance=>getDef(instance)?.stats?.move>0);
    setActionLogic(configuredIndex,"well");
    const configuredCard=run.decks.alisa[configuredIndex];
    enterRoom();chooseOpponent("20735");startBattle();
    const battleInstance=[...B.player.hand,...B.player.draw,...B.player.discard]
      .find(instance=>instance.name===configuredCard.name&&instance.order===configuredCard.order);
    const summonDefinition=getDef(battleInstance);
    const summonCell=B.cells.find(cell=>legalSummonCell(1,cell,summonDefinition.name));
    const configuredUnit=summonUnit(1,summonDefinition.name,summonCell,summonDefinition.stats,{sourceInstance:battleInstance});
    return {
      screen:document.querySelector(".screen.active").id,
      playerRole:B.player.role,enemyRole:B.enemy.role,
      playerDeckTotal:B.player.draw.length+B.player.hand.length+B.player.discard.length,
      skill:roleDef("alisa").skill.id,
      configuredActionLogic:configuredUnit?.actionLogic,
      registeredEffects:CARDS.alisa.filter(card=>GameEffectRegistry.has(card.effectId)).length
    };
  })()`);
  await delay(150);
  await screenshot(client,".tmp-alisa-battle.png");
  if(alisaBattle.screen!=="battle"||alisaBattle.playerRole!=="alisa"||alisaBattle.enemyRole!=="20735"||
    alisaBattle.configuredActionLogic!=="well"||
    alisaBattle.playerDeckTotal!==17||alisaBattle.skill!=="stringPlay"||alisaBattle.registeredEffects!==17){
    throw new Error(`Alisa battle failed: ${JSON.stringify(alisaBattle)}`);
  }
  const mapItemAudit=await client.evaluate(`(async()=>{
    chooseRole("alisa");chooseOpponent("20735");startBattle();
    const atlasImage=await new Promise(resolve=>{
      const image=new Image();image.onload=()=>resolve(image);
      image.onerror=()=>resolve(null);image.src=GameMapItemSystem.atlasUrl;
    });
    const asset=atlasImage?{loaded:true,width:atlasImage.naturalWidth,height:atlasImage.naturalHeight}:{loaded:false,width:0,height:0};
    const atlasSafe=(()=>{
      if(!atlasImage||asset.width%GameMapItemSystem.atlasColumns||asset.height%GameMapItemSystem.atlasRows)return false;
      const canvas=document.createElement("canvas");canvas.width=asset.width;canvas.height=asset.height;
      const context=canvas.getContext("2d",{willReadFrequently:true});context.drawImage(atlasImage,0,0);
      const pixels=context.getImageData(0,0,asset.width,asset.height).data;
      const cellWidth=asset.width/GameMapItemSystem.atlasColumns,cellHeight=asset.height/GameMapItemSystem.atlasRows;
      return [...GameMapItemSystem.definitions(),{frame:GameMapItemSystem.beastFrame}].every(({frame})=>{
        const startX=(frame%GameMapItemSystem.atlasColumns)*cellWidth,startY=Math.floor(frame/GameMapItemSystem.atlasColumns)*cellHeight;
        let visible=0,touchesEdge=false;
        for(let y=0;y<cellHeight;y+=2)for(let x=0;x<cellWidth;x+=2){
          const alpha=pixels[((startY+y)*asset.width+startX+x)*4+3];
          if(alpha<=3)continue;
          visible++;
          if(x<8||y<8||x>=cellWidth-8||y>=cellHeight-8)touchesEdge=true;
        }
        return visible>100&&!touchesEdge;
      });
    })();
    B.outerEffects.relicHooks=GameRelicMechanismSystem.compile([{id:"smoke-beast-key",hooks:{
      battleStart:{action:"spawnNeutralBeast",owner:"player"}
    }}]);
    GameMapItemRuntime.initialize(B);
    const openingBeast=B.units.find(candidate=>candidate.neutralBeast&&candidate.owner===1);
    B.outerEffects.relicHooks={};
    B.round=B.mapItemState.nextSpawnRound;
    GameMapItemRuntime.endRound();
    const spawned=B.temporaryItems.map(item=>({typeId:item.typeId,cell:[item.cell.r,item.cell.c]}));
    const spawnedItems=[...B.temporaryItems];
    const hoverHost=document.createElement("div");document.body.appendChild(hoverHost);
    const firstItem=spawnedItems[0],firstDefinition=GameMapItemSystem.get(firstItem.typeId);
    hoverHost.innerHTML=GameMapItemView.itemHoverCard(firstDefinition,firstItem);
    const itemHover={card:!!hoverHost.querySelector(".game-card"),title:hoverHost.querySelector(".card-title")?.textContent||"",art:getComputedStyle(hoverHost.querySelector(".card-art")).backgroundImage};
    hoverHost.innerHTML=GameMapItemView.beastHoverCard(openingBeast,currentUnitStats(openingBeast));
    const beastHover={card:!!hoverHost.querySelector(".game-card"),title:hoverHost.querySelector(".card-title")?.textContent||"",stats:hoverHost.querySelectorAll(".card-stat").length,art:getComputedStyle(hoverHost.querySelector(".card-art")).backgroundImage};
    hoverHost.remove();
    const actionUnits=B.units.filter(candidate=>candidate.owner===1&&!candidate.dead&&candidate.move>0).slice(0,3);
    actionUnits.forEach((candidate,index)=>candidate.actionLogic=index===0?"item":"expand");
    const actionTarget=B.cells.filter(cell=>!cell.ground&&!cell.well&&!cell.mapItem&&!cell.crystal)
      .map(cell=>({cell,distance:hexDistance(actionUnits[0].cell,cell)}))
      .filter(entry=>entry.distance>=2&&entry.distance<=4)
      .sort((left,right)=>left.distance-right.distance||left.cell.r-right.cell.r||left.cell.c-right.cell.c)[0]?.cell;
    const actionItem={id:"smoke-action-item",typeId:"weapon-module",cell:actionTarget,claimantUnitId:null,claimOwner:0,progress:0,required:3};
    actionTarget.mapItem=actionItem;B.temporaryItems=[actionItem];
    const actionPlans=actionUnits.map(candidate=>planSpiritAction(candidate));
    const itemSeekers=actionPlans.filter(plan=>plan.reason.startsWith("临时物品任务")).length;
    actionTarget.mapItem=null;B.temporaryItems=spawnedItems;
    const unit=B.units.find(candidate=>candidate.owner===1&&!candidate.dead);
    B.player.ink=0;
    const before={ink:B.player.ink,attack:unit.attack,maxHp:unit.maxHp,shield:unit.shield,
      crystal:(B.spatial.regions.list("crystal")||[]).length,units:B.units.length};
    const activate=typeId=>GameMapItemRuntime.activate({typeId,cell:unit.cell},unit);
    activate("ink-bottle");activate("recycler");activate("weapon-module");activate("shelter-umbrella");
    activate("warp-beacon");activate("copier");
    paintContinuousArea(unit.cell,1,8,{radiusU:2,source:"map-item-audit"});
    activate("fine-circle");
    const paintBefore=B.spatial.paint.measure().player;
    activate("ink-bomb");
    const paintAfter=B.spatial.paint.measure().player;
    activate("release-beast");
    B.busy=true;
    const openedWarp=GameMapItemRuntime.prepareTurn(1,{automated:false})&&B.selected?.kind==="mapItemWarp";
    const warpCell=B.cells.find(cell=>GameMapItemRuntime.legalWarpCell(unit,cell)&&cell!==unit.cell);
    const warped=finishMapItemWarp(warpCell);
    const openedCopy=B.selected?.kind==="mapItemCopy"&&modalAction?.kind==="mapItemCopy";
    const copied=confirmMapItemCopy(CARDS.alisa[0].name);
    const temporary=B.player.draw.at(-1)?.temporary===true;
    drawBattle();
    const beast=B.units.find(candidate=>candidate.neutralBeast);
    return {
      definitions:GameMapItemSystem.definitions().length,nextSpawnRound:B.mapItemState.nextSpawnRound,
      activeCap:B.mapItemState.activeCap,withinCap:B.temporaryItems.length<=B.mapItemState.activeCap,itemSeekers,
      asset,atlasSafe,itemHover,beastHover,openingBeast:openingBeast&&{owner:openingBeast.owner,column:openingBeast.cell.c},spawned,before,
      ink:B.player.ink,attack:unit.attack,maxHp:unit.maxHp,shield:unit.shield,
      recycler:B.player.freeSacrifices,crystal:(B.spatial.regions.list("crystal")||[]).length,
      paintBefore,paintAfter,choices:B.player.mapItemChoices.length,
      openedWarp,warped,openedCopy,copied,temporary,busy:B.busy,
      beast:beast&&{hp:beast.hp,attack:beast.attack,move:beast.move,paint:beast.paint,frame:beast.mapSpriteFrame}
    };
  })()`);
  await delay(150);
  await screenshot(client,".tmp-map-items.png");
  if(mapItemAudit.definitions!==9||mapItemAudit.activeCap!==3||!mapItemAudit.withinCap||!mapItemAudit.asset.loaded||mapItemAudit.asset.width<1000||!mapItemAudit.atlasSafe||
    !mapItemAudit.itemHover.card||!mapItemAudit.itemHover.title||mapItemAudit.itemHover.art==="none"||
    !mapItemAudit.beastHover.card||mapItemAudit.beastHover.title!=="游荡墨兽"||mapItemAudit.beastHover.stats!==5||mapItemAudit.beastHover.art==="none"||
    mapItemAudit.openingBeast?.owner!==1||mapItemAudit.openingBeast?.column<30||!mapItemAudit.spawned.length||mapItemAudit.itemSeekers!==1||mapItemAudit.ink<=mapItemAudit.before.ink||
    mapItemAudit.attack!==mapItemAudit.before.attack+2||mapItemAudit.maxHp!==mapItemAudit.before.maxHp+3||
    mapItemAudit.shield!==mapItemAudit.before.shield+3||mapItemAudit.recycler!==2||
    mapItemAudit.crystal<=mapItemAudit.before.crystal||mapItemAudit.paintAfter<=mapItemAudit.paintBefore||
    !mapItemAudit.openedWarp||!mapItemAudit.warped||!mapItemAudit.openedCopy||!mapItemAudit.copied||
    !mapItemAudit.temporary||mapItemAudit.choices!==0||mapItemAudit.busy||
    mapItemAudit.beast?.hp!==15||mapItemAudit.beast?.move!==2||mapItemAudit.beast?.paint!==1||
    mapItemAudit.beast?.frame!==9){
    throw new Error(`Map item audit failed: ${JSON.stringify(mapItemAudit)}`);
  }
  const enemySkillAudit=await client.evaluate(`(()=>["sina","fine","alisa"].map(enemyRole=>{
    chooseRole("20735");chooseOpponent(enemyRole);startBattle();B.global=1;
    try{
      return {enemyRole,used:tryEnemySkill(),error:null};
    }catch(error){
      return {enemyRole,used:false,error:String(error?.stack||error)};
    }
  }))()`);
  if(enemySkillAudit.some(result=>result.error)){
    throw new Error(`Enemy skill audit failed: ${JSON.stringify(enemySkillAudit)}`);
  }
  const aiStrategyAudit=await client.evaluate(`(()=>{
    const roles=GameAIStrategyRegistry.ids().sort();
    const intents=roles.map(enemyRole=>{
      chooseRole(enemyRole==="20735"?"alisa":"20735");
      chooseOpponent(enemyRole);startBattle();
      try{
        refreshSummonIntents();
        return {
          enemyRole,count:B.intents.length,
          complete:B.intents.every(intent=>Number.isInteger(intent.instanceId)&&
            typeof intent.name==="string"&&typeof intent.targetHint==="string"),
          error:null
        };
      }catch(error){
        return {enemyRole,count:B.intents.length,complete:false,error:String(error?.stack||error)};
      }
    });
    const first={id:1,priority:0,order:2};
    const second={id:2,priority:1,order:0};
    const third={id:3,priority:1,order:1};
    const frenzy=GameFrenzyPlanner.choosePlay([third,second,first],instance=>
      instance===first?null:{instanceId:instance.id});
    return {roles,intents,frenzy};
  })()`);
  if(aiStrategyAudit.roles.join(",")!=="20735,alisa,fine,sina"||
    aiStrategyAudit.intents.some(result=>result.error||result.count!==3||!result.complete)||
    aiStrategyAudit.frenzy?.instanceId!==2){
    throw new Error(`AI strategy audit failed: ${JSON.stringify(aiStrategyAudit)}`);
  }
  const discardCancelAudit=await client.evaluate(`(()=>{
    chooseRole("alisa");chooseOpponent("20735");startBattle();B.player.ink=100;
    const def=CARDS.alisa.find(card=>card.name==="蛇蜕魔盒");
    let inst=[...B.player.hand,...B.player.draw].find(card=>getDef(card)===def);
    if(!B.player.hand.includes(inst)){
      const displaced=B.player.hand.pop();B.player.draw.push(displaced);
      B.player.draw.splice(B.player.draw.indexOf(inst),1);B.player.hand.push(inst);
    }
    const target=B.cells.find(cell=>validateTarget(def,1,cell));
    const before={ink:B.player.ink,hand:B.player.hand.map(card=>card.id),global:B.global};
    selectCard(inst.id);const played=playSelectedCard(target);
    const opened=modalAction?.kind==="cardDiscard";
    const choices=modalAction?.choices.length||0;
    const cancelled=cancelCardDiscardPick();
    return {
      played,opened,choices,cancelled,
      modalOpen:document.getElementById("modal").classList.contains("open"),
      selected:B.selected,ink:B.player.ink,hand:B.player.hand.map(card=>card.id),global:B.global,before
    };
  })()`);
  if(!discardCancelAudit.played||!discardCancelAudit.opened||discardCancelAudit.choices!==4||
    !discardCancelAudit.cancelled||discardCancelAudit.modalOpen||discardCancelAudit.selected!==null||
    discardCancelAudit.ink!==discardCancelAudit.before.ink||
    discardCancelAudit.global!==discardCancelAudit.before.global||
    JSON.stringify(discardCancelAudit.hand)!==JSON.stringify(discardCancelAudit.before.hand)){
    throw new Error(`Card discard cancellation failed: ${JSON.stringify(discardCancelAudit)}`);
  }
  const alisaSummonNames=await client.evaluate(`CARDS.alisa.filter(card=>card.target==="summon").map(card=>card.name)`);
  const summonTurnRuns=[];
  for(const summonName of alisaSummonNames){
    const injectRenderFailure=summonTurnRuns.length===0;
    const started=await client.evaluate(`(()=>{
      chooseRole("alisa");chooseOpponent("20735");startBattle();
      B.player.ink=100;
      const def=CARDS.alisa.find(card=>card.name===${JSON.stringify(summonName)});
      let inst=[...B.player.hand,...B.player.draw].find(card=>getDef(card)===def);
      if(!B.player.hand.includes(inst)){
        const displaced=B.player.hand.pop();B.player.draw.push(displaced);
        B.player.draw.splice(B.player.draw.indexOf(inst),1);B.player.hand.push(inst);
      }
      const target=B.cells.find(cell=>validateTarget(def,1,cell));
      selectCard(inst.id);
      const originalUpdateUI=updateUI;
      let renderFailureInjected=false;
      if(${injectRenderFailure})updateUI=()=>{
        renderFailureInjected=true;
        throw new Error("injected post-summon render failure");
      };
      const played=playSelectedCard(target);
      let discardPrompt=null;
      if(modalAction?.kind==="cardDiscard"){
        discardPrompt={choices:modalAction.choices.length,confirmed:false};
        const choice=modalAction.choices[0];
        toggleCardDiscardPick(choice.id,true);
        discardPrompt.confirmed=confirmCardDiscardPick();
      }
      updateUI=originalUpdateUI;
      return {played,renderFailureInjected,discardPrompt,name:def.name,target:[target.r,target.c],global:B.global,current:B.current,busy:B.busy};
    })()`);
    let flow=null;
    for(let attempt=0;attempt<200;attempt++){
      await delay(100);
      flow=await client.evaluate(`({
        global:B.global,current:B.current,busy:B.busy,ended:B.ended,
        units:B.units.filter(unit=>!unit.dead).length,
        phase:document.getElementById("phaseText").textContent,
        technicalErrorLog:document.getElementById("log").textContent.includes("出现异常"),
        endTurnDisabled:document.querySelector("#turnPanel button")?.disabled??null
      })`);
      if(flow.ended||(flow.global>=2&&flow.current===1&&!flow.busy))break;
    }
    summonTurnRuns.push({started,flow});
    if(!started.played||!flow||flow.ended||flow.global<2||flow.current!==1||flow.busy||
      flow.technicalErrorLog||flow.endTurnDisabled){
      const turnErrors=client.events.filter(event=>event.method==="Runtime.exceptionThrown")
        .map(event=>event.params.exceptionDetails.text);
      throw new Error(`Single battle summon turn failed: ${JSON.stringify({started,flow,turnErrors})}`);
    }
  }
  if(!summonTurnRuns[0]?.started.renderFailureInjected){
    throw new Error("Post-summon render failure recovery was not exercised.");
  }
  const moltingDiscard=summonTurnRuns.find(run=>run.started.name==="蛇蜕魔盒")?.started.discardPrompt;
  if(moltingDiscard?.choices!==4||!moltingDiscard.confirmed){
    throw new Error(`Molting box discard prompt failed: ${JSON.stringify(moltingDiscard)}`);
  }
  const outerBattleStarted=await client.evaluate(`(()=>{
    outerRunState=null;safeStorageWrite(OUTER_RUN_KEY,null);resetRuntimeRun();
    chooseRole("alisa");enterMageHall();startRogueRun();
    claimAnchorReward(outerRunState.anchorReward.candidates[0]);
    const combatNode=GameRunRouteSystem.availableNodes(outerRunState.route).find(node=>["battle","emergency","elite","boss"].includes(node.type));
    selectOuterRouteNode(combatNode.id);
    const opponent=outerAvailableOpponents()[0];
    chooseOpponent(opponent);startBattle();
    B.settlementLimit=2;B.player.ink=100;
    B.spatial.paint.apply({
      shape:GameContinuousGeometry.rect({x:30,y:15},60,30),owner:1,kind:"effect",strength:1
    });
    const def=CARDS.alisa.find(card=>card.name==="贪婪储蓄罐");
    let inst=[...B.player.hand,...B.player.draw].find(card=>getDef(card)===def);
    const currentZone=B.player.hand.includes(inst)?B.player.hand:B.player.draw;
    currentZone.splice(currentZone.indexOf(inst),1);B.player.hand.push(inst);
    const target=B.cells.find(cell=>validateTarget(def,1,cell));
    selectCard(inst.id);const played=playSelectedCard(target);
    return {played,opponent,phase:outerRunState.phase,battleIndex:outerRunState.battleIndex};
  })()`);
  let outerBattleEnded=null;
  for(let attempt=0;attempt<200;attempt++){
    await delay(100);
    outerBattleEnded=await client.evaluate(`({
      ended:B.ended,global:B.global,busy:B.busy,winner:battleResultState?.winner||null,
      resultOpen:document.getElementById("modal").classList.contains("battle-result-open")
    })`);
    if(outerBattleEnded.ended&&outerBattleEnded.resultOpen)break;
  }
  const outerBattleReward=await client.evaluate(`(()=>{
    const resolved=resolveOuterBattleResult(battleResultState?.winner);
    return {
      resolved,phase:outerRunState?.phase,battleIndex:outerRunState?.battleIndex,
      battles:outerRunState?.battleHistory.length,encountered:outerRunState?.encounteredOpponentIds.length,
      rewardOpen:document.getElementById("modal").classList.contains("open")
    };
  })()`);
  if(!outerBattleStarted.played||outerBattleStarted.phase!=="battle"||!outerBattleEnded?.ended||
    outerBattleEnded.winner!==1||!outerBattleEnded.resultOpen||!outerBattleReward.resolved||
    outerBattleReward.phase!=="reward"||outerBattleReward.battleIndex!==1||
    outerBattleReward.battles!==1||outerBattleReward.encountered!==1||!outerBattleReward.rewardOpen){
    throw new Error(`Outer-loop single battle flow failed: ${JSON.stringify({outerBattleStarted,outerBattleEnded,outerBattleReward})}`);
  }
  await client.send("Page.navigate", {url: spinePreviewUrl});
  let previewReady = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    await delay(100);
    previewReady = await client.evaluate(`document.body?.dataset?.previewReady || false`).catch(() => false);
    if (previewReady === "true" || previewReady === "error") break;
  }
  if (previewReady !== "true") {
    const message = await client.evaluate(`document.getElementById("previewStatus")?.textContent || "preview did not initialize"`).catch(() => "preview did not initialize");
    throw new Error(`Spine preview failed: ${message}`);
  }
  await delay(500);
  const previewIdle = await client.evaluate(`GameSpinePreview.snapshot()`);
  if(previewIdle.length!==15||previewIdle.filter(item=>item.id.startsWith("alisa.")).length!==12){
    throw new Error(`Alisa Spine preview coverage failed: ${JSON.stringify(previewIdle.map(item=>item.id))}`);
  }
  await screenshot(client, ".tmp-spine-preview-idle.png");
  await client.evaluate(`GameSpinePreview.setAnimation("move")`);
  await delay(350);
  const previewMove = await client.evaluate(`GameSpinePreview.snapshot()`);
  await screenshot(client, ".tmp-spine-preview-move.png");
  await client.evaluate(`GameSpinePreview.setAnimation("attack")`);
  await delay(220);
  const previewAttack = await client.evaluate(`GameSpinePreview.snapshot()`);
  await screenshot(client, ".tmp-spine-preview.png");
  if ([...previewIdle, ...previewMove, ...previewAttack].some(item => item.opaquePixels < 1000)) {
    throw new Error(`Spine preview rendered a blank or nearly blank canvas: ${JSON.stringify({previewIdle, previewMove, previewAttack})}`);
  }
  const spinePreview = {ready: previewReady, idle: previewIdle, move: previewMove, attack: previewAttack};

  const runtimeErrors = client.events.filter(event => event.method === "Runtime.exceptionThrown")
    .map(event => event.params.exceptionDetails.text);
  console.log(JSON.stringify({registration, alisaUi, spineRuntime, spineAssetCoverage, deck, room, battle, abandonPauseUi, unitHover, spineHover, coordinateHover, wellHover, brushPreview, motionPlayback, effects, droneUi, archive, narrow, archiveResolution, archiveRules, matrixRules, crystalImmunity, areaPurgePerformance, frontierSeeking, materialEffects, fineContinuousEffects, fineCardAudit, sinaCardAudit, settlementUi, alisaBattle, mapItemAudit, enemySkillAudit, aiStrategyAudit, discardCancelAudit, summonTurnRuns, outerBattleStarted, outerBattleEnded, outerBattleReward, spinePreview,runtimeErrors}, null, 2));
  client.close();
} finally {
  browser.kill();
  await delay(300);
  await rm(profileDir, {recursive: true, force: true}).catch(() => {});
}
