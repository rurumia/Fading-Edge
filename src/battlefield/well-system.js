(function createContinuousWellSystem(global) {
  "use strict";

  const CAPTURE_RATIO = GameWellControlSystem.defaults.captureRatio;

  function create(options) {
    const field = options.paintField;
    const regions = options.regions || null;
    const entities = options.entities;
    const random = options.random || Math.random;
    const wells = [];

    function generate() {
      if (wells.length) return list();
      const ranges = [[5, 18], [22, 38], [42, 55]];
      ranges.forEach(([minX, maxX], index) => {
        let position = null;
        for (let attempt = 0; attempt < 100 && !position; attempt++) {
          const candidate = GameWorldSpace.point(minX + random() * (maxX - minX), 4 + random() * 22);
          if (wells.every(well => GameWorldSpace.distance(well.position, candidate) >= 4)) position = candidate;
        }
        position ||= GameWorldSpace.point((minX + maxX) / 2, 15);
        const entity = entities.spawn({
          kind: "well",
          name: "墨井",
          owner: 0,
          position,
          body: {kind: "circle", radius: 0.45},
          heightLayer: "ground",
          visualProfileId: "battlefield.ink-well"
        });
        wells.push({
          id: `well-${index + 1}`, entityId: entity.id, position, owner: 0, pendingOwner: 0,
          innerRadiusU: GameWellControlSystem.defaults.innerRadiusU,
          outerRadiusU: GameWellControlSystem.defaults.outerRadiusU
        });
      });
      return list();
    }

    function ringControl(well) {
      return GameWellControlSystem.ringControl(field, well.position, {...well,regions});
    }

    function update() {
      const events = [];
      for (const well of wells) {
        const control = ringControl(well);
        const surrounded = GameWellControlSystem.controllingOwner(control, CAPTURE_RATIO);
        if (!surrounded) {
          well.pendingOwner = 0;
          continue;
        }
        if (well.owner === 0) {
          if (well.pendingOwner === surrounded) {
            well.owner = surrounded;
            well.pendingOwner = 0;
            entities.update(well.entityId, entity => { entity.owner = surrounded; });
            events.push({type: "WellCaptured", wellId: well.id, owner: surrounded});
          } else well.pendingOwner = surrounded;
        } else if (well.owner !== surrounded) {
          well.owner = 0;
          well.pendingOwner = surrounded;
          entities.update(well.entityId, entity => { entity.owner = 0; });
          events.push({type: "WellNeutralized", wellId: well.id, owner: surrounded});
        }
      }
      return events;
    }

    function income(owner) {
      return wells.filter(well => well.owner === owner).length;
    }

    function list() {
      return wells.map(well => structuredClone(well));
    }

    return Object.freeze({generate, ringControl, update, income, list});
  }

  global.GameContinuousWells = Object.freeze({captureRatio: CAPTURE_RATIO, create});
})(window);
