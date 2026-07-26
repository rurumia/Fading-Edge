(function createWellControlSystem(global) {
  "use strict";

  const DEFAULTS = Object.freeze({
    captureRatio: 0.66,
    innerRadiusU: 0.6,
    outerRadiusU: 1.6,
    radialSamples: 4,
    angularSamples: 72
  });

  function ringControl(paintField, position, options = {}) {
    if (!paintField?.sample || !position) {
      return Object.freeze({playerRatio: 0, enemyRatio: 0, neutralRatio: 1, samples: 0});
    }
    const innerRadiusU = Math.max(0, Number(options.innerRadiusU ?? DEFAULTS.innerRadiusU));
    const outerRadiusU = Math.max(innerRadiusU, Number(options.outerRadiusU ?? DEFAULTS.outerRadiusU));
    const radialSamples = Math.max(1, Math.round(Number(options.radialSamples) || DEFAULTS.radialSamples));
    const angularSamples = Math.max(6, Math.round(Number(options.angularSamples) || DEFAULTS.angularSamples));
    let player = 0;
    let enemy = 0;
    let samples = 0;
    for (let radial = 0; radial < radialSamples; radial++) {
      const radius = innerRadiusU + (outerRadiusU - innerRadiusU) * (radial + 0.5) / radialSamples;
      for (let index = 0; index < angularSamples; index++) {
        const angle = index * Math.PI * 2 / angularSamples;
        const value = Math.max(-1, Math.min(1, Number(paintField.sample({
          x: position.x + Math.cos(angle) * radius,
          y: position.y + Math.sin(angle) * radius
        })) || 0));
        player += Math.max(0, value);
        enemy += Math.max(0, -value);
        samples++;
      }
    }
    const playerRatio = samples ? player / samples : 0;
    const enemyRatio = samples ? enemy / samples : 0;
    return Object.freeze({
      playerRatio,
      enemyRatio,
      neutralRatio: Math.max(0, 1 - playerRatio - enemyRatio),
      samples
    });
  }

  function controllingOwner(control, threshold = DEFAULTS.captureRatio) {
    const ratio = Math.max(0, Math.min(1, Number(threshold) || DEFAULTS.captureRatio));
    if ((control?.playerRatio || 0) + 1e-9 >= ratio) return 1;
    if ((control?.enemyRatio || 0) + 1e-9 >= ratio) return 2;
    return 0;
  }

  global.GameWellControlSystem = Object.freeze({defaults: DEFAULTS, ringControl, controllingOwner});
})(typeof window === "undefined" ? globalThis : window);
