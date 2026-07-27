(function createFormalArchiveSystem(global){
  "use strict";

  const ACHIEVEMENTS=Object.freeze([
    {id:"first-return",name:"第一次完整返回",description:"完成一次观测并回到法师塔。",test:profile=>(profile.stats?.runs||0)>=1},
    {id:"four-observers",name:"四种落笔",description:"分别使用四名角色完成至少一次观测。",test:profile=>new Set((profile.runArchive||[]).map(run=>run.role)).size>=4},
    {id:"four-opponents",name:"完整对照",description:"在正式观测中面对四名不同角色。",test:profile=>new Set((profile.battleArchive||[]).map(row=>row.opponentId)).size>=4},
    {id:"tower-third-level",name:"稳定塔层",description:"五项设施均达到至少 3 级。",test:profile=>["centralHall","battleSandbox","aetherRefinery","astralObservatory","boundaryDefense"].every(id=>(profile.facilities?.[id]||0)>=3)},
    {id:"memory-complete",name:"三十二段回想",description:"解锁四名角色的全部记忆回想。",test:profile=>(profile.unlockedMemories||[]).length>=32},
    {id:"proof-complete",name:"十二项证明",description:"取得四名角色的全部角色证明。",test:profile=>(profile.unlockedProofs||[]).length>=12},
    {id:"relic-scholar",name:"造物索引",description:"永久图鉴登记至少 24 件锚印遗珍。",test:profile=>(profile.ownedArtifacts||[]).length>=24},
    {id:"trace-complete",name:"过去有三份签名",description:"完成追溯期并复核全部关键结论。",test:profile=>Boolean(profile.trace?.completedChapterIds?.length>=7&&profile.trace?.confirmedConclusionIds?.length>=7)},
    {id:"tower-stable",name:"现在从这里开始",description:"通过终雨检验，使法师塔进入稳定状态。",test:profile=>Boolean(profile.selfProof?.towerStable)},
    {id:"three-endings",name:"三种仍可继续的答案",description:"完成封存、继承与共建三个结局。",test:profile=>new Set(profile.selfProof?.endingIds||[]).size>=3},
    {id:"depth-ten",name:"褪色边缘",description:"在观测深度 10 完成一次观测。",test:profile=>(profile.challengeRecords||[]).some(row=>row.depth===10&&row.won)},
    {id:"blank-blueprint",name:"空白蓝图",description:"确认创世引擎只完成立项，未来工程位仍保持空白。",test:profile=>profile.selfProof?.genesisProject?.status==="planned"}
  ].map(item=>Object.freeze(item)));

  function unique(values){return [...new Set(Array.isArray(values)?values:[])]}
  function clone(value){return value==null?null:JSON.parse(JSON.stringify(value))}

  function ensure(profile){
    if(!Array.isArray(profile.runArchive))profile.runArchive=[];
    if(!Array.isArray(profile.challengeRecords))profile.challengeRecords=[];
    if(!Array.isArray(profile.unlockedAchievements))profile.unlockedAchievements=[];
    return profile;
  }

  function recordRun(profile,run){
    ensure(profile);
    if(!run?.id)return null;
    const existing=profile.runArchive.find(row=>row.id===run.id);
    if(existing)return existing;
    const record={
      id:run.id,seed:Number(run.seed)>>>0,role:run.role,protocol:run.protocol,skillAugmentId:run.skillAugmentId||null,outcome:run.outcome||"defeat",
      endingId:run.endingId||null,observationMode:run.observationMode||"standard",observationDepth:run.observationDepth||"surface",
      challengeDepth:Math.max(0,Math.min(10,Number(run.challengeDepth)||0)),battleCount:run.battleHistory?.length||0,
      eventCount:run.eventsCompleted||0,currency:Math.max(0,Number(run.currency)||0),research:Math.max(0,Number(run.research)||0),
      fragments:Math.max(0,Number(run.fragments)||0),initialDeck:clone(run.initialDeckSnapshot)||[],finalDeck:clone(run.deck)||[],
      artifacts:clone(run.artifacts)||[],purchases:clone(run.purchases)||[],routeHistory:clone(run.route?.history)||[],
      battleHistory:clone(run.battleHistory)||[],completedAt:new Date().toISOString()
    };
    profile.runArchive.push(record);profile.runArchive=profile.runArchive.slice(-20);
    return record;
  }

  function recordChallenge(profile,run){
    ensure(profile);
    const depth=Math.max(0,Math.min(10,Number(run?.challengeDepth)||0));
    if(!run?.id||depth<=0)return null;
    const existing=profile.challengeRecords.find(row=>row.runId===run.id);
    if(existing)return existing;
    const record={runId:run.id,seed:Number(run.seed)>>>0,role:run.role,depth,won:run.outcome==="victory",endingId:run.endingId||null,
      actions:(run.battleHistory||[]).length,completedAt:new Date().toISOString()};
    profile.challengeRecords.push(record);profile.challengeRecords=profile.challengeRecords.slice(-60);
    return record;
  }

  function evaluateAchievements(profile){
    ensure(profile);
    const unlocked=ACHIEVEMENTS.filter(item=>item.test(profile)).map(item=>item.id);
    profile.unlockedAchievements=unique([...profile.unlockedAchievements,...unlocked]);
    return unlocked;
  }

  function achievementRows(profile){
    ensure(profile);evaluateAchievements(profile);
    return ACHIEVEMENTS.map(item=>({id:item.id,name:item.name,description:item.description,unlocked:profile.unlockedAchievements.includes(item.id)}));
  }

  function progress(profile){
    const rows=achievementRows(profile);
    return {unlocked:rows.filter(row=>row.unlocked).length,total:rows.length,rows};
  }

  function runFor(profile,id){return ensure(profile).runArchive.find(row=>row.id===id)||null}

  function restoreEventRecord(profile,eventIds){
    ensure(profile);
    const fragments=Math.max(0,Number(profile.resources?.fragments)||0);
    const missing=(Array.isArray(eventIds)?eventIds:[]).find(id=>!profile.discoveredEventIds?.includes(id));
    if(!missing||fragments<1)return null;
    profile.resources.fragments=fragments-1;
    profile.discoveredEventIds=unique([...(profile.discoveredEventIds||[]),missing]);
    return missing;
  }

  global.GameFormalArchiveSystem=Object.freeze({ACHIEVEMENTS,ensure,recordRun,recordChallenge,evaluateAchievements,achievementRows,progress,runFor,restoreEventRecord});
})(typeof window==="undefined"?globalThis:window);
