(function createPresentationSettingsSystem(global) {
  "use strict";

  const SPEEDS = Object.freeze([0.5, 1, 2, 4]);
  const FRENZY_MODES = Object.freeze(["continuous", "step", "fast"]);
  const FONT_SCALES = Object.freeze([0.9, 1, 1.15, 1.3]);
  const DEFAULT_BINDINGS = Object.freeze({
    endTurn: "Enter",
    cancel: "Escape",
    centerField: "Space",
    frenzyStep: "KeyN",
    slower: "BracketLeft",
    faster: "BracketRight",
    targetUp: "ArrowUp",
    targetDown: "ArrowDown",
    targetLeft: "ArrowLeft",
    targetRight: "ArrowRight",
    confirmTarget: "KeyF",
    card1: "Digit1",
    card2: "Digit2",
    card3: "Digit3",
    card4: "Digit4",
    card5: "Digit5"
  });
  const DEFAULTS = Object.freeze({
    battleSpeed: 1,
    frenzyMode: "continuous",
    colorPattern: false,
    strongBoundaries: false,
    fontScale: 1,
    reducedFlashing: false,
    vibration: false,
    motionBlur: true,
    reducedMotion: false,
    narrativeAutoPlay: false,
    narrativeDelay: 2200,
    bindings: DEFAULT_BINDINGS
  });

  function closest(value, options, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return options.reduce((best, candidate) =>
      Math.abs(candidate - number) < Math.abs(best - number) ? candidate : best, fallback);
  }

  function normalize(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    const bindings = {...DEFAULT_BINDINGS};
    for (const action of Object.keys(bindings)) {
      const value = source.bindings?.[action];
      if (typeof value === "string" && value.length && value.length <= 32) bindings[action] = value;
    }
    return {
      battleSpeed: closest(source.battleSpeed, SPEEDS, DEFAULTS.battleSpeed),
      frenzyMode: FRENZY_MODES.includes(source.frenzyMode) ? source.frenzyMode : DEFAULTS.frenzyMode,
      colorPattern: Boolean(source.colorPattern),
      strongBoundaries: Boolean(source.strongBoundaries),
      fontScale: closest(source.fontScale, FONT_SCALES, DEFAULTS.fontScale),
      reducedFlashing: Boolean(source.reducedFlashing),
      vibration: Boolean(source.vibration),
      motionBlur: source.motionBlur !== false,
      reducedMotion: Boolean(source.reducedMotion),
      narrativeAutoPlay: Boolean(source.narrativeAutoPlay),
      narrativeDelay: Math.max(900, Math.min(6000, Number(source.narrativeDelay) || DEFAULTS.narrativeDelay)),
      bindings
    };
  }

  function battleSpeed(settings, {frenzy = false} = {}) {
    const normalized = normalize(settings);
    if (frenzy && normalized.frenzyMode === "fast") return 4;
    return normalized.battleSpeed;
  }

  function requiresFrenzyStep(settings, {frenzy = false, owner = 1} = {}) {
    return Boolean(frenzy && owner === 1 && normalize(settings).frenzyMode === "step");
  }

  function setSpeed(settings, value) {
    return {...normalize(settings), battleSpeed: closest(value, SPEEDS, DEFAULTS.battleSpeed)};
  }

  function shiftSpeed(settings, delta) {
    const normalized = normalize(settings);
    const index = SPEEDS.indexOf(normalized.battleSpeed);
    return setSpeed(normalized, SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, index + Math.sign(delta || 0)))]);
  }

  function actionForCode(settings, code) {
    const bindings = normalize(settings).bindings;
    return Object.keys(bindings).find(action => bindings[action] === code) || null;
  }

  function remap(settings, action, code) {
    const normalized = normalize(settings);
    if (!(action in DEFAULT_BINDINGS) || typeof code !== "string" || !code) return normalized;
    const bindings = {...normalized.bindings};
    for (const key of Object.keys(bindings)) if (key !== action && bindings[key] === code) bindings[key] = DEFAULT_BINDINGS[key];
    bindings[action] = code;
    return {...normalized, bindings};
  }

  function applyToDocument(settings, documentRef = global.document) {
    if (!documentRef?.documentElement) return normalize(settings);
    const normalized = normalize(settings);
    const root = documentRef.documentElement;
    root.dataset.colorPattern = String(normalized.colorPattern);
    root.dataset.strongBoundaries = String(normalized.strongBoundaries);
    root.dataset.reducedFlashing = String(normalized.reducedFlashing);
    root.dataset.reducedMotion = String(normalized.reducedMotion);
    root.dataset.motionBlur = String(normalized.motionBlur);
    root.style.setProperty("--ui-font-scale", String(normalized.fontScale));
    return normalized;
  }

  global.GamePresentationSettingsSystem = Object.freeze({
    SPEEDS, FRENZY_MODES, FONT_SCALES, DEFAULT_BINDINGS, DEFAULTS,
    normalize, battleSpeed, requiresFrenzyStep, setSpeed, shiftSpeed, actionForCode, remap, applyToDocument
  });
})(typeof window === "undefined" ? globalThis : window);
