(function createAreaPurgeTargeting(global) {
  "use strict";

  const BAND_WIDTH = 10;
  const DEFAULT_SAMPLE_STEP = 0.5;
  const MAX_FALLBACK_SAMPLES = 1200;
  const profileCache = new WeakMap();

  function targetCell(target) {
    return target?.cell || (target?.r !== undefined ? target : null);
  }

  function shapeFor(target) {
    return global.GameSpatialEffectProfiles?.geometry?.("区域净化协议", targetCell(target));
  }

  function worldPoint(cell) {
    return global.GameBattlefieldAdapter?.cellToWorld?.(cell) || {x:cell?.c || 0,y:cell?.r || 0};
  }

  function contains(shape, cell) {
    if (!shape || !cell) return false;
    if (global.GameContinuousGeometry?.containsPoint) {
      return global.GameContinuousGeometry.containsPoint(shape, worldPoint(cell));
    }
    return Math.abs(worldPoint(cell).x - shape.center.x) <= (shape.width || BAND_WIDTH) / 2;
  }

  function unitTouches(shape, unit) {
    if (!shape || !unit || unit.dead) return false;
    if (global.unitWorldCircle && global.GameContinuousGeometry?.intersectsCircle) {
      const body = global.unitWorldCircle(unit);
      return global.GameContinuousGeometry.intersectsCircle(shape, body.center, body.radius);
    }
    return contains(shape, unit.cell);
  }

  function clampIndex(value, maximum) {
    return Math.max(0, Math.min(maximum, value));
  }

  function integralValue(integral, columns, column, row) {
    return integral[row * (columns + 1) + column];
  }

  function rectSum(integral, columns, firstColumn, lastColumn, firstRow, lastRow) {
    if (lastColumn < firstColumn || lastRow < firstRow) return 0;
    const left = firstColumn;
    const right = lastColumn + 1;
    const top = firstRow;
    const bottom = lastRow + 1;
    return integralValue(integral, columns, right, bottom)
      - integralValue(integral, columns, left, bottom)
      - integralValue(integral, columns, right, top)
      + integralValue(integral, columns, left, top);
  }

  function buildInkProfile(owner, paintField, registry, sampleStepU) {
    const worldWidth = Number(global.GameWorldSpace?.width) || 60;
    const worldHeight = Number(global.GameWorldSpace?.height) || 30;
    const columns = Math.max(1, Math.ceil(worldWidth / sampleStepU));
    const rows = Math.max(1, Math.ceil(worldHeight / sampleStepU));
    const stepX = worldWidth / columns;
    const stepY = worldHeight / rows;
    const area = stepX * stepY;
    const size = (columns + 1) * (rows + 1);
    const enemy = new Float64Array(size);
    const friendly = new Float64Array(size);
    const neutral = new Float64Array(size);
    const affected = new Float64Array(size);
    const crystalEntries = (registry?.list?.("crystal") || []).map(region => ({
      region,
      bounds: global.GameContinuousGeometry.bounds(region.shape)
    }));
    const sign = owner === 2 ? -1 : 1;

    for (let row = 1; row <= rows; row++) {
      let rowEnemy = 0;
      let rowFriendly = 0;
      let rowNeutral = 0;
      let rowAffected = 0;
      const y = (row - 0.5) * stepY;
      for (let column = 1; column <= columns; column++) {
        const x = (column - 0.5) * stepX;
        const crystal = crystalEntries.some(entry => x >= entry.bounds.minX && x <= entry.bounds.maxX
          && y >= entry.bounds.minY && y <= entry.bounds.maxY
          && global.GameContinuousGeometry.containsPoint(entry.region.shape, {x, y}));
        if (!crystal) {
          const value = Math.max(-1, Math.min(1, Number(paintField.sample({x, y})) || 0)) * sign;
          rowFriendly += Math.max(0, value) * area;
          rowEnemy += Math.max(0, -value) * area;
          rowNeutral += Math.max(0, 1 - Math.abs(value)) * area;
          rowAffected += area;
        }
        const index = row * (columns + 1) + column;
        const above = index - columns - 1;
        enemy[index] = enemy[above] + rowEnemy;
        friendly[index] = friendly[above] + rowFriendly;
        neutral[index] = neutral[above] + rowNeutral;
        affected[index] = affected[above] + rowAffected;
      }
    }
    return {columns, rows, stepX, stepY, enemy, friendly, neutral, affected};
  }

  function inkProfile(owner, paintField, registry, options) {
    const sampleStepU = Math.max(0.5, Number(options.sampleStepU) || DEFAULT_SAMPLE_STEP);
    const paintVersion = typeof paintField.version === "function" ? paintField.version() : null;
    if (paintVersion == null) return buildInkProfile(owner, paintField, registry, sampleStepU);
    const regionVersion = registry?.version?.("crystal") || 0;
    const cacheKey = `${owner}:${paintVersion}:${regionVersion}:${sampleStepU}`;
    let cache = profileCache.get(paintField);
    if (!cache) {
      cache = new Map();
      profileCache.set(paintField, cache);
    }
    if (cache.has(cacheKey)) return cache.get(cacheKey);
    if (cache.size >= 8) cache.clear();
    const profile = buildInkProfile(owner, paintField, registry, sampleStepU);
    cache.set(cacheKey, profile);
    return profile;
  }

  function profileMetrics(profile, bounds) {
    const firstColumn = clampIndex(Math.ceil(bounds.minX / profile.stepX - 0.5), profile.columns - 1);
    const lastColumn = clampIndex(Math.floor(bounds.maxX / profile.stepX - 0.5 + 1e-9), profile.columns - 1);
    const firstRow = clampIndex(Math.ceil(bounds.minY / profile.stepY - 0.5), profile.rows - 1);
    const lastRow = clampIndex(Math.floor(bounds.maxY / profile.stepY - 0.5 + 1e-9), profile.rows - 1);
    return {
      affectedCells: rectSum(profile.affected, profile.columns, firstColumn, lastColumn, firstRow, lastRow),
      enemyInkRemoved: rectSum(profile.enemy, profile.columns, firstColumn, lastColumn, firstRow, lastRow),
      friendlyInkRemoved: rectSum(profile.friendly, profile.columns, firstColumn, lastColumn, firstRow, lastRow),
      neutralCells: rectSum(profile.neutral, profile.columns, firstColumn, lastColumn, firstRow, lastRow)
    };
  }

  function continuousInkMetrics(owner,shape,options={}){
    const explicitPaint=Object.prototype.hasOwnProperty.call(options,"paintField");
    const paintField=options.paintField||global.B?.spatial?.paint;
    if(!paintField?.sample||!shape||!global.GameContinuousGeometry?.bounds)return null;
    const bounds=global.GameContinuousGeometry.bounds(shape);
    const registry=options.regions||(!explicitPaint?global.B?.spatial?.regions:null);
    if(shape.kind==="rect")return profileMetrics(inkProfile(owner,paintField,registry,options),bounds);
    const boundsArea=Math.max(0,(bounds.maxX-bounds.minX)*(bounds.maxY-bounds.minY));
    const step=Math.max(DEFAULT_SAMPLE_STEP,Number(options.sampleStepU)||0,
      Math.sqrt(boundsArea/MAX_FALLBACK_SAMPLES));
    const crystalRegions=(registry?.candidates?.(bounds)||registry?.list?.("crystal")||[])
      .filter(region=>region.type==="crystal");
    const sign=owner===2?-1:1;
    let samples=0,enemyInkRemoved=0,friendlyInkRemoved=0,neutralCells=0;
    for(let y=bounds.minY+step/2;y<bounds.maxY;y+=step){
      for(let x=bounds.minX+step/2;x<bounds.maxX;x+=step){
        const point={x,y};
        if(!global.GameContinuousGeometry.containsPoint(shape,point)||crystalRegions.some(region=>
          global.GameContinuousGeometry.containsPoint(region.shape,point)))continue;
        const value=Math.max(-1,Math.min(1,Number(paintField.sample(point))||0))*sign;
        friendlyInkRemoved+=Math.max(0,value)*step*step;
        enemyInkRemoved+=Math.max(0,-value)*step*step;
        neutralCells+=Math.max(0,1-Math.abs(value))*step*step;
        samples++;
      }
    }
    return {affectedCells:samples*step*step,enemyInkRemoved,friendlyInkRemoved,neutralCells};
  }

  function evaluate(owner, target, options={}) {
    const shape = options.shape || shapeFor(target);
    const cells = options.cells || global.B?.cells || [];
    const units = options.units || global.B?.units || [];
    const enemy = owner === 1 ? 2 : 1;
    const affected = cells.filter(cell => contains(shape, cell) && !cell.crystal);
    const continuous=continuousInkMetrics(owner,shape,options);
    const enemyInkRemoved = continuous?.enemyInkRemoved??affected.filter(cell => cell.owner === enemy).length;
    const friendlyInkRemoved = continuous?.friendlyInkRemoved??affected.filter(cell => cell.owner === owner).length;
    const neutralCells = continuous?.neutralCells??affected.filter(cell => !cell.owner).length;
    const affectedCells=continuous?.affectedCells??affected.length;
    const touchedUnits = units.filter(unit => unitTouches(shape, unit));
    const enemyUnitsPushed = touchedUnits.filter(unit => unit.owner === enemy).length;
    const friendlyUnitsPushed = touchedUnits.filter(unit => unit.owner === owner).length;
    const projectedAreaDeltaGain = enemyInkRemoved - friendlyInkRemoved;
    const enemyDensity = affectedCells ? enemyInkRemoved / affectedCells : 0;

    // Area swing is primary. Density and pushed units separate similarly profitable bands.
    const score = projectedAreaDeltaGain * 4 + enemyInkRemoved * 1.5 + enemyDensity * 12 +
      enemyUnitsPushed * 3 - friendlyUnitsPushed * 4;
    return Object.freeze({
      shape,affectedCells,enemyInkRemoved,friendlyInkRemoved,neutralCells,
      enemyUnitsPushed,friendlyUnitsPushed,projectedAreaDeltaGain,enemyDensity,score,
      meaningful:enemyInkRemoved > 0 || enemyUnitsPushed > 0
    });
  }

  function scoreArray(metrics) {
    return [metrics.score,metrics.projectedAreaDeltaGain,metrics.enemyInkRemoved,
      metrics.enemyDensity,metrics.enemyUnitsPushed,-metrics.friendlyInkRemoved,
      -metrics.friendlyUnitsPushed];
  }

  function candidateCells(cells, owner) {
    const byColumn = new Map();
    (cells || []).forEach(cell => {
      if (cell.well || cell.spellBlocked) return;
      const x = worldPoint(cell).x;
      const columnKey = Number.isFinite(x) ? x.toFixed(3) : String(cell.c);
      const current = byColumn.get(columnKey);
      if (!current || Math.abs((cell.r || 0) - 15) < Math.abs((current.r || 0) - 15)) {
        byColumn.set(columnKey, cell);
      }
    });
    return [...byColumn.values()];
  }

  global.GameAreaPurgeTargeting = Object.freeze({
    BAND_WIDTH,evaluate,scoreArray,candidateCells,continuousInkMetrics
  });
})(window);
