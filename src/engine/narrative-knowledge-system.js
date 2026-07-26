(function createNarrativeKnowledgeSystem(global) {
  "use strict";

  function definitions() {
    return global.GameNarrativeKnowledgeContent?.facts || [];
  }

  function unique(values) {
    return [...new Set(Array.isArray(values) ? values : [])];
  }

  function sourceCompleted(profile, fact) {
    if (Array.isArray(fact.sources)) return fact.sources.some(source => sourceCompleted(profile, source));
    if (fact.sourceType === "dialogue") return profile.readDialogues?.includes(fact.sourceId);
    if (fact.sourceType === "event") return profile.discoveredEventIds?.includes(fact.sourceId);
    if (fact.sourceType === "memory") return profile.unlockedMemories?.includes(fact.sourceId);
    if (fact.sourceType === "chapter") return profile.foundation?.completedChapterIds?.includes(fact.sourceId);
    return false;
  }

  function evaluate(profile) {
    if (!profile) return [];
    const current = unique(profile.unlockedKnowledge);
    const unlocked = definitions().filter(fact => sourceCompleted(profile, fact)).map(fact => fact.id);
    profile.unlockedKnowledge = unique([...current, ...unlocked]);
    return profile.unlockedKnowledge;
  }

  function recordDialogue(profile, dialogueId) {
    if (!profile || !dialogueId) return false;
    const before = new Set(profile.unlockedKnowledge || []);
    profile.readDialogues = unique([...(profile.readDialogues || []), dialogueId]);
    evaluate(profile);
    return profile.unlockedKnowledge.filter(id => !before.has(id));
  }

  function recordEvent(profile, eventId) {
    if (!profile || !eventId) return false;
    const before = new Set(profile.unlockedKnowledge || []);
    profile.discoveredEventIds = unique([...(profile.discoveredEventIds || []), eventId]);
    evaluate(profile);
    return profile.unlockedKnowledge.filter(id => !before.has(id));
  }

  function isKnown(profile, knowledgeId) {
    return Boolean(profile?.unlockedKnowledge?.includes(knowledgeId));
  }

  function visibleKnowledge(profile) {
    evaluate(profile);
    return definitions().filter(fact => isKnown(profile, fact.id));
  }

  function roomPresentation(profile, room, fallbackName) {
    const characterName = fallbackName || room?.characterName || room?.name || "未知";
    if (!room) return null;
    const base = {
      name: characterName,
      organization:"身份资料未解锁",
      function:"更多信息将在游玩中确认。",
      stageName:"房间资料未解锁",
      identityKnown:false
    };
    const identityId = room.id === "fine" ? "fine-research-motive" : `${room.id}-tower-member`;
    if (!isKnown(profile, identityId)) return base;
    if (room.id !== "fine") return {...base, name:room.name, organization:room.organization, function:room.function, stageName:null, identityKnown:true};
    const organizationKnown = isKnown(profile, "fine-xiludi-researcher");
    const defenseKnown = isKnown(profile, "fine-defense-chief");
    const cooperationKnown = isKnown(profile, "fine-cooperation-interface");
    return {
      ...base,
      name:"菲涅的驻塔研究室",
      organization:organizationKnown ? room.organization : "组织资料未解锁",
      function:cooperationKnown ? room.function : defenseKnown ? "驻塔研究与防御评估" : "虚无空间与边界测量",
      stageName:null,
      identityKnown:true
    };
  }

  global.GameNarrativeKnowledgeSystem = Object.freeze({
    evaluate, recordDialogue, recordEvent, isKnown, visibleKnowledge, roomPresentation
  });
})(typeof window === "undefined" ? globalThis : window);
