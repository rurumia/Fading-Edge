(function createNarrativePlaybackSystem(global) {
  "use strict";

  function linesFor(copy) {
    if (Array.isArray(copy)) return copy.map(String).map(line => line.trim()).filter(Boolean);
    return String(copy || "").split(/\n+|(?<=[。！？])\s*/u).map(line => line.trim()).filter(Boolean);
  }

  function create(entry, {read = false} = {}) {
    const lines = linesFor(entry?.copy);
    return {
      id: entry?.id || entry?.title || "narrative",
      title: entry?.title || "未命名记录",
      speaker: entry?.speaker || "法师塔记录",
      lines,
      cursor: read ? lines.length : Math.min(1, lines.length),
      read: Boolean(read)
    };
  }

  function advance(session) {
    if (!session || session.cursor >= session.lines.length) return false;
    session.cursor++;
    return true;
  }

  function skip(session) {
    if (!session) return false;
    session.cursor = session.lines.length;
    return true;
  }

  function visible(session) {
    return session ? session.lines.slice(0, session.cursor) : [];
  }

  function complete(session) {
    return Boolean(session && session.cursor >= session.lines.length);
  }

  function summary(entry, maxLength = 88) {
    const text = linesFor(entry?.copy).join("");
    if (text.length <= maxLength) return text;
    return `${text.slice(0, Math.max(1, maxLength - 1))}…`;
  }

  function appendHistory(history, entry) {
    const next = Array.isArray(history) ? [...history] : [];
    const record = {id: entry?.id || entry?.title, title: entry?.title || "未命名记录", speaker: entry?.speaker || "法师塔记录", summary: summary(entry)};
    const previous = next.findIndex(item => item.id === record.id);
    if (previous >= 0) next.splice(previous, 1);
    next.push(record);
    return next.slice(-80);
  }

  global.GameNarrativePlaybackSystem = Object.freeze({linesFor, create, advance, skip, visible, complete, summary, appendHistory});
})(typeof window === "undefined" ? globalThis : window);
