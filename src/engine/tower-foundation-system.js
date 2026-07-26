(function createTowerFoundationSystem(global) {
  "use strict";

  const STATE_VERSION = 1;
  const LEGACY_DIALOGUE_CHAPTERS = Object.freeze({
    "main-return-1":"main-return-1",
    "main-xilu-2":"foundation-risk-review",
    "main-elit-3":"foundation-roster",
    "main-engine-4":"foundation-dinner",
    "main-engine-6":"foundation-stable"
  });

  function content() {
    return global.GameTowerFoundationContent?.chapters || [];
  }

  function unique(values) {
    return [...new Set(Array.isArray(values) ? values : [])];
  }

  function createState() {
    return {version:STATE_VERSION,completedChapterIds:[]};
  }

  function normalizeState(raw, profile = null, legacy = null) {
    const completed = unique(raw?.completedChapterIds).filter(id => global.GameTowerFoundationContent?.byId(id));
    if (!raw && profile?.stats?.runs > 0) completed.push("foundation-invitation");
    for (const dialogueId of legacy?.readDialogues || []) {
      const chapterId = LEGACY_DIALOGUE_CHAPTERS[dialogueId];
      if (chapterId) completed.push(chapterId);
    }
    const highestOrder = Math.max(0,...completed.map(id => global.GameTowerFoundationContent.byId(id)?.order || 0));
    const ordered = content().filter(chapter => chapter.order <= highestOrder).map(chapter => chapter.id);
    return {version:STATE_VERSION,completedChapterIds:unique(ordered)};
  }

  function ensure(profile) {
    if (!profile) return createState();
    profile.foundation = normalizeState(profile.foundation, profile, profile);
    return profile.foundation;
  }

  function completed(profile, chapterId) {
    return ensure(profile).completedChapterIds.includes(chapterId);
  }

  function nonCentralFacilityCount(profile) {
    return ["battleSandbox","aetherRefinery","astralObservatory","boundaryDefense"]
      .filter(id => (Number(profile?.facilities?.[id]) || 0) > 0).length;
  }

  function allCoreFacilities(profile) {
    return ["centralHall","battleSandbox","aetherRefinery","astralObservatory","boundaryDefense"]
      .every(id => (Number(profile?.facilities?.[id]) || 0) > 0);
  }

  function requirementsMet(profile, chapter) {
    const condition = chapter?.condition || {};
    if ((Number(profile?.stats?.runs) || 0) < (condition.minRuns || 0)) return false;
    if (nonCentralFacilityCount(profile) < (condition.nonCentralFacilityCount || 0)) return false;
    if (condition.allCoreFacilities && !allCoreFacilities(profile)) return false;
    return true;
  }

  function previousCompleted(profile, chapter) {
    const previous = content().find(candidate => candidate.order === chapter.order - 1);
    return !previous || completed(profile, previous.id);
  }

  function next(profile, checkpoint) {
    ensure(profile);
    return content().find(chapter => chapter.checkpoint === checkpoint && !completed(profile, chapter.id) &&
      previousCompleted(profile, chapter) && requirementsMet(profile, chapter)) || null;
  }

  function complete(profile, chapterId) {
    const chapter = global.GameTowerFoundationContent?.byId(chapterId);
    if (!chapter || completed(profile, chapterId) || !previousCompleted(profile, chapter) || !requirementsMet(profile, chapter)) return false;
    profile.foundation.completedChapterIds.push(chapterId);
    if (global.GameNarrativeKnowledgeSystem) global.GameNarrativeKnowledgeSystem.recordDialogue(profile, chapterId);
    return chapter;
  }

  function objective(profile) {
    ensure(profile);
    const chapter = content().find(candidate => !completed(profile, candidate.id));
    if (!chapter) return {title:"建塔期完成",detail:"法师塔已达到最小稳定状态。",complete:true};
    if (chapter.id === "foundation-first-facility") return {title:"建立第一处专用设施",detail:`已建设 ${nonCentralFacilityCount(profile)} / 1`,complete:false};
    if (chapter.id === "foundation-stable") {
      const built = ["centralHall","battleSandbox","aetherRefinery","astralObservatory","boundaryDefense"]
        .filter(id => (Number(profile?.facilities?.[id]) || 0) > 0).length;
      return {title:"完成法师塔最小稳定",detail:`基础设施 ${built} / 5 · 观测 ${Math.min(5,Number(profile?.stats?.runs)||0)} / 5`,complete:false};
    }
    const required = chapter.condition?.minRuns || 0;
    return {title:chapter.title,detail:required ? `完成观测 ${Math.min(required,Number(profile?.stats?.runs)||0)} / ${required}` : "阅读当前建塔记录",complete:false};
  }

  function progress(profile) {
    const state = ensure(profile);
    return {completed:state.completedChapterIds.length,total:content().length,stable:completed(profile,"foundation-stable"),objective:objective(profile)};
  }

  global.GameTowerFoundationSystem = Object.freeze({
    STATE_VERSION, createState, normalizeState, ensure, completed, requirementsMet,
    next, complete, objective, progress, nonCentralFacilityCount, allCoreFacilities
  });
})(typeof window === "undefined" ? globalThis : window);
