(function createSelfProofSystem(global){
  "use strict";

  const STATE_VERSION=1;

  function unique(values){return [...new Set(Array.isArray(values)?values:[])]}
  function createState(){return {version:STATE_VERSION,completedChapterIds:[],confirmedConditionIds:[],endingIds:[],towerStable:false,freeExpedition:false,genesisProject:{status:"locked",startedAtRun:null}}}
  function normalizeState(raw){
    const content=global.GameSelfProofContent;
    const endings=unique(raw?.endingIds).filter(id=>content?.endingFor(id));
    const chapters=unique(raw?.completedChapterIds).filter(id=>content?.chapterFor(id));
    const conditions=unique(raw?.confirmedConditionIds).filter(id=>content?.conditionFor(id));
    const towerStable=Boolean(raw?.towerStable||endings.length);
    return {
      version:STATE_VERSION,completedChapterIds:chapters,confirmedConditionIds:conditions,endingIds:endings,
      towerStable,freeExpedition:Boolean(raw?.freeExpedition||towerStable),
      genesisProject:{status:towerStable?"planned":"locked",startedAtRun:towerStable?raw?.genesisProject?.startedAtRun||null:null}
    };
  }
  function ensure(profile){if(!profile)return createState();profile.selfProof=normalizeState(profile.selfProof);return profile.selfProof}
  function traceComplete(profile){return Boolean(global.GameTraceEvidenceSystem?.progress(profile).complete)}
  function hasChapter(profile,id){return ensure(profile).completedChapterIds.includes(id)}
  function next(profile,checkpoint="return"){
    if(!traceComplete(profile))return null;
    const runs=Math.max(0,Number(profile?.stats?.runs)||0);
    const chapters=global.GameSelfProofContent?.CHAPTERS||[];
    return chapters.find(chapter=>!hasChapter(profile,chapter.id)&&runs>=chapter.minRuns&&
      (chapter.order===1||hasChapter(profile,chapters[chapter.order-2]?.id)))||null;
  }
  function completeChapter(profile,id){
    const chapter=global.GameSelfProofContent?.chapterFor(id);
    if(!chapter||next(profile)?.id!==id)return false;
    const state=ensure(profile);
    state.completedChapterIds=unique([...state.completedChapterIds,id]);
    state.confirmedConditionIds=unique([...state.confirmedConditionIds,chapter.conditionId]);
    return chapter;
  }
  function trialUnlocked(profile){
    const state=ensure(profile);
    return traceComplete(profile)&&state.confirmedConditionIds.length===(global.GameSelfProofContent?.CONDITIONS.length||4);
  }
  function prepareRun(profile,run){
    if(!run)return false;
    const state=ensure(profile);
    const availableEndingIds=(global.GameSelfProofContent?.ENDINGS||[]).map(item=>item.id).filter(id=>!state.endingIds.includes(id));
    const finalTrial=trialUnlocked(profile)&&availableEndingIds.length>0;
    run.campaignStage=state.towerStable?"free-expedition":finalTrial?"self-proof":traceComplete(profile)?"self-proof-preparation":"trace";
    run.selfProof={active:finalTrial,finalTrial,endingId:null,availableEndingIds};
    return run.selfProof;
  }
  function isFinalTrial(run,boss){return Boolean(boss&&run?.selfProof?.finalTrial)}
  function availableEndings(run){
    const allowed=new Set(run?.selfProof?.availableEndingIds||[]);
    return run?.selfProof?.active?[...(global.GameSelfProofContent?.ENDINGS||[])].filter(item=>allowed.has(item.id)):[];
  }
  function chooseEnding(run,id){
    const ending=global.GameSelfProofContent?.endingFor(id);
    if(!ending||run?.phase!=="ending"||run.selfProof?.endingId||!availableEndings(run).some(item=>item.id===id))return false;
    run.selfProof.endingId=id;
    run.endingId=id;
    run.outcome="victory";
    run.phase="summary";
    return ending;
  }
  function applyRunResult(profile,run){
    const ending=global.GameSelfProofContent?.endingFor(run?.endingId);
    if(!ending)return false;
    const state=ensure(profile);
    state.endingIds=unique([...state.endingIds,ending.id]);
    state.towerStable=true;
    state.freeExpedition=true;
    state.genesisProject={status:"planned",startedAtRun:state.genesisProject.startedAtRun||run.id};
    return ending;
  }
  function progress(profile){
    const state=ensure(profile),total=global.GameSelfProofContent?.CHAPTERS.length||0;
    if(!traceComplete(profile))return {unlocked:false,complete:false,completed:0,total,objective:{title:"自证期尚未开放",detail:"先完成追溯期的证据复核。"}};
    const chapter=next(profile);
    if(chapter)return {unlocked:true,complete:false,completed:state.completedChapterIds.length,total,objective:{title:chapter.title,detail:`完成观测 ${Math.min(chapter.minRuns,Number(profile?.stats?.runs)||0)} / ${chapter.minRuns}`}};
    if(!trialUnlocked(profile))return {unlocked:true,complete:false,completed:state.completedChapterIds.length,total,objective:{title:"确认四项现实条件",detail:"完成变化、保存、执行与回应的塔内复核。"}};
    if(!state.towerStable)return {unlocked:true,complete:false,completed:total,total,objective:{title:"接受终雨检验",detail:"完成一次观测，在最终节点挑战艾丽特。"}};
    return {unlocked:true,complete:true,completed:total,total,objective:{title:"法师塔已稳定",detail:"自由远征已开放；创世引擎空白蓝图已立项。"}};
  }

  global.GameSelfProofSystem=Object.freeze({
    STATE_VERSION,createState,normalizeState,ensure,traceComplete,hasChapter,next,completeChapter,
    trialUnlocked,prepareRun,isFinalTrial,availableEndings,chooseEnding,applyRunResult,progress
  });
})(typeof window==="undefined"?globalThis:window);
