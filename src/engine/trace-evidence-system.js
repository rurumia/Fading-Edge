(function createTraceEvidenceSystem(global){
  "use strict";

  const STATE_VERSION=1;
  const MODES=Object.freeze([
    {id:"narrative",name:"叙事模式",description:"提高起始资源并延后战斗结算。"},
    {id:"standard",name:"标准模式",description:"使用标准战斗与资源规则。"}
  ]);
  const DEPTHS=Object.freeze([
    {id:"surface",name:"常规观测",description:"执行当前法师塔的标准观测路线。"},
    {id:"trace",name:"深层追溯",description:"最终战启用第二周目留下的自动预案。"}
  ]);

  const unique=values=>[...new Set(Array.isArray(values)?values:[])];
  function createState(){return {version:STATE_VERSION,completedChapterIds:[],evidenceIds:[],confirmedConclusionIds:[],traceBossVictories:0}}
  function normalizeState(raw){return {
    version:STATE_VERSION,
    completedChapterIds:unique(raw?.completedChapterIds).filter(id=>global.GameTraceContent?.chapterFor(id)),
    evidenceIds:unique(raw?.evidenceIds).filter(id=>global.GameTraceContent?.evidenceFor(id)),
    confirmedConclusionIds:unique(raw?.confirmedConclusionIds).filter(id=>global.GameTraceContent?.conclusionFor(id)),
    traceBossVictories:Math.max(0,Number(raw?.traceBossVictories)||0)
  }}
  function ensure(profile){if(!profile)return createState();profile.trace=normalizeState(profile.trace);return profile.trace}
  function hasChapter(profile,id){return ensure(profile).completedChapterIds.includes(id)}
  function hasConclusion(profile,id){return ensure(profile).confirmedConclusionIds.includes(id)}
  function conclusionReady(profile,conclusion){const state=ensure(profile);return conclusion.requires.every(id=>state.evidenceIds.includes(id))}
  function readyConclusions(profile){return global.GameTraceContent.conclusions.filter(item=>!hasConclusion(profile,item.id)&&conclusionReady(profile,item))}
  function confirmConclusion(profile,id){const item=global.GameTraceContent?.conclusionFor(id);if(!item||hasConclusion(profile,id)||!conclusionReady(profile,item))return false;profile.trace.confirmedConclusionIds.push(id);return item}
  function previousReady(profile,chapter){
    if(chapter.order===1)return global.GameTowerFoundationSystem?.completed(profile,"foundation-stable");
    const previous=global.GameTraceContent.chapters.find(item=>item.order===chapter.order-1);
    return previous&&hasChapter(profile,previous.id)&&hasConclusion(profile,previous.gateConclusion);
  }
  function requirementsMet(profile,chapter){
    if((Number(profile?.stats?.runs)||0)<(chapter.minRuns||0))return false;
    if(chapter.requiresTraceBoss&&ensure(profile).traceBossVictories<1)return false;
    return true;
  }
  function next(profile,checkpoint="return"){
    if(checkpoint!=="return")return null;
    return global.GameTraceContent.chapters.find(chapter=>!hasChapter(profile,chapter.id)&&previousReady(profile,chapter)&&requirementsMet(profile,chapter))||null;
  }
  function completeChapter(profile,id){
    const chapter=global.GameTraceContent?.chapterFor(id);
    if(!chapter||hasChapter(profile,id)||!previousReady(profile,chapter)||!requirementsMet(profile,chapter))return false;
    const state=ensure(profile);state.completedChapterIds.push(id);state.evidenceIds=unique([...state.evidenceIds,...chapter.evidenceIds]);
    return chapter;
  }
  function recordEvent(profile,eventId){const event=global.GameTraceContent?.eventFor(eventId);if(!event?.evidenceId)return false;const state=ensure(profile);state.evidenceIds=unique([...state.evidenceIds,event.evidenceId]);return event.evidenceId}
  function recordTraceBossVictory(profile){const state=ensure(profile);state.traceBossVictories+=1;return state.traceBossVictories}
  function traceDepthUnlocked(profile){return hasConclusion(profile,"second-cycle-destroyed")}
  function availableDepths(profile){
    const unlocked=traceDepthUnlocked(profile);
    return DEPTHS.map(item=>item.id==="trace"&&!unlocked
      ?{...item,name:"深层观测",description:"需要继续复核法师塔记录。",unlocked:false}
      :{...item,unlocked:true});
  }
  function normalizeSettings(raw,profile){
    const mode=MODES.some(item=>item.id===raw?.mode)?raw.mode:"standard";
    const depth=raw?.depth==="trace"&&traceDepthUnlocked(profile)?"trace":"surface";
    return {mode,depth};
  }
  function progress(profile){
    const state=ensure(profile),pending=readyConclusions(profile)[0];
    if(!global.GameTowerFoundationSystem?.completed(profile,"foundation-stable"))return {complete:false,completed:0,total:global.GameTraceContent.chapters.length,objective:{title:"追溯记录尚未开放",detail:"先完成法师塔的建塔期记录。"}};
    if(pending)return {complete:false,completed:state.completedChapterIds.length,total:global.GameTraceContent.chapters.length,objective:{title:`复核结论：${pending.title}`,detail:"前往“回想与证明”核对来源与冲突。"}};
    const chapter=next(profile);
    if(chapter)return {complete:false,completed:state.completedChapterIds.length,total:global.GameTraceContent.chapters.length,objective:{title:chapter.title,detail:`完成观测 ${Math.min(chapter.minRuns,Number(profile?.stats?.runs)||0)} / ${chapter.minRuns}`}};
    if(hasChapter(profile,"trace-destruction")&&state.traceBossVictories<1)return {complete:false,completed:state.completedChapterIds.length,total:global.GameTraceContent.chapters.length,objective:{title:"击破第二周目预案",detail:"选择深层追溯并完成最终战。"}};
    const final=global.GameTraceContent.conclusions.at(-1);
    if(hasChapter(profile,"trace-open-boundary")&&!hasConclusion(profile,final.id))return {complete:false,completed:state.completedChapterIds.length,total:global.GameTraceContent.chapters.length,objective:{title:`复核结论：${final.title}`,detail:"完成最后一次证据复核。"}};
    return {complete:hasConclusion(profile,final.id),completed:state.completedChapterIds.length,total:global.GameTraceContent.chapters.length,objective:{title:"追溯期完成",detail:"已确认行为、评价与仍然存在的动机缺口。"}};
  }

  global.GameTraceEvidenceSystem=Object.freeze({
    STATE_VERSION,MODES,DEPTHS,createState,normalizeState,ensure,hasChapter,hasConclusion,
    readyConclusions,confirmConclusion,next,completeChapter,recordEvent,recordTraceBossVictory,
    traceDepthUnlocked,availableDepths,normalizeSettings,progress
  });
})(typeof window==="undefined"?globalThis:window);
