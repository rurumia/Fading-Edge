(function createOverlayRenderer(global) {
  "use strict";

  const WELL_VISUAL_SIZE_U = 2.2;

  function projectedCirclePoints(center, radius, camera, segments = 48) {
    return Array.from({length:segments}, (_, index) => {
      const angle = index / segments * Math.PI * 2;
      return camera.worldToScreen({
        x:center.x + Math.cos(angle) * radius,
        y:center.y + Math.sin(angle) * radius
      });
    });
  }

  function appendProjectedCircle(context, center, radius, camera, segments = 48) {
    for (let index = 0; index < segments; index++) {
      const angle = index / segments * Math.PI * 2;
      const point = camera.worldToScreen({
        x:center.x + Math.cos(angle) * radius,
        y:center.y + Math.sin(angle) * radius
      });
      if (!index) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    }
    context.closePath();
  }

  function appendShape(context, shape, camera) {
    if (shape.kind === "circle") {
      appendProjectedCircle(context, shape.center, shape.radius, camera);
      return;
    }
    if (shape.kind === "rect") {
      const points = [
        {x: shape.center.x - shape.width / 2, y: shape.center.y - shape.height / 2},
        {x: shape.center.x + shape.width / 2, y: shape.center.y - shape.height / 2},
        {x: shape.center.x + shape.width / 2, y: shape.center.y + shape.height / 2},
        {x: shape.center.x - shape.width / 2, y: shape.center.y + shape.height / 2}
      ].map(camera.worldToScreen);
      context.moveTo(points[0].x, points[0].y);
      for (const point of points.slice(1)) context.lineTo(point.x, point.y);
      context.closePath();
      return;
    }
    if (shape.kind === "brushStamp") {
      const cosine = Math.cos(shape.angle), sine = Math.sin(shape.angle);
      const points = Array.from({length:48}, (_, index) => {
        const angle = index / 48 * Math.PI * 2;
        const localX = Math.cos(angle) * shape.length / 2;
        const localY = Math.sin(angle) * shape.width / 2;
        return camera.worldToScreen({
          x:shape.center.x + localX * cosine - localY * sine,
          y:shape.center.y + localX * sine + localY * cosine
        });
      });
      context.moveTo(points[0].x, points[0].y);
      for (const point of points.slice(1)) context.lineTo(point.x, point.y);
      context.closePath();
      return;
    }
    if (shape.kind === "brushStroke") {
      const points = shape.outline.map(camera.worldToScreen);
      context.moveTo(points[0].x, points[0].y);
      for (const point of points.slice(1)) context.lineTo(point.x, point.y);
      context.closePath();
      return;
    }
    if (shape.kind === "pathStroke") {
      for (const point of shape.points) appendProjectedCircle(context, point, shape.radius, camera, 32);
      for (let index = 1; index < shape.points.length; index++) {
        const from = shape.points[index - 1], to = shape.points[index];
        const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
        const normal = {x:-(to.y - from.y) / length * shape.radius,y:(to.x - from.x) / length * shape.radius};
        const strip = [
          {x:from.x+normal.x,y:from.y+normal.y},{x:to.x+normal.x,y:to.y+normal.y},
          {x:to.x-normal.x,y:to.y-normal.y},{x:from.x-normal.x,y:from.y-normal.y}
        ].map(camera.worldToScreen);
        context.moveTo(strip[0].x, strip[0].y);
        for (const point of strip.slice(1)) context.lineTo(point.x, point.y);
        context.closePath();
      }
      return;
    }
    if (shape.kind === "rasterMask") {
      let traced = 0;
      for (let rowIndex = 0; rowIndex < shape.rows.length && traced < 4096; rowIndex++) {
        const spans = shape.rows[rowIndex];
        for (let index = 0; index < spans.length && traced < 4096; index += 2, traced++) {
          const left = spans[index] / shape.width * global.GameWorldSpace.width;
          const right = (spans[index + 1] + 1) / shape.width * global.GameWorldSpace.width;
          const top = (shape.minRow + rowIndex) / shape.height * global.GameWorldSpace.height;
          const bottom = (shape.minRow + rowIndex + 1) / shape.height * global.GameWorldSpace.height;
          const points = [{x:left,y:top},{x:right,y:top},{x:right,y:bottom},{x:left,y:bottom}].map(camera.worldToScreen);
          context.moveTo(points[0].x, points[0].y);
          for (const point of points.slice(1)) context.lineTo(point.x, point.y);
          context.closePath();
        }
      }
      if (traced >= 4096) {
        const bounds = global.GameContinuousGeometry.bounds(shape);
        const left = bounds.minX, right = bounds.maxX, top = bounds.minY, bottom = bounds.maxY;
        const points = [{x:left,y:top},{x:right,y:top},{x:right,y:bottom},{x:left,y:bottom}].map(camera.worldToScreen);
        context.moveTo(points[0].x, points[0].y);
        for (const point of points.slice(1)) context.lineTo(point.x, point.y);
        context.closePath();
      }
    }
  }

  function traceShape(context, shape, camera) {
    context.beginPath();
    appendShape(context, shape, camera);
  }

  function traceShapes(context, shapes, camera) {
    context.beginPath();
    for (const shape of shapes) appendShape(context, shape, camera);
  }

  function screenBounds(world, camera) {
    const points = [
      {x:world.minX,y:world.minY},{x:world.maxX,y:world.minY},
      {x:world.maxX,y:world.maxY},{x:world.minX,y:world.maxY}
    ].map(camera.worldToScreen);
    const xs = points.map(point => point.x);
    const ys = points.map(point => point.y);
    return {
      left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys),
      centerX: (Math.min(...xs) + Math.max(...xs)) / 2,
      centerY: (Math.min(...ys) + Math.max(...ys)) / 2
    };
  }

  function shapeBounds(shape, camera) {
    return screenBounds(global.GameContinuousGeometry.bounds(shape), camera);
  }

  function regionCenter(shape) {
    if (shape.center) return shape.center;
    if (shape.points?.length) return shape.points[Math.floor(shape.points.length / 2)];
    const bounds = global.GameContinuousGeometry.bounds(shape);
    return {x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2};
  }

  function wellStateFrame(well) {
    if ((well.pending ?? well.pendingOwner ?? 0) !== 0) return 3;
    if (well.owner === 1) return 1;
    if (well.owner === 2 || well.owner === -1) return 2;
    return 0;
  }

  function previewTouchesUnit(preview, unit) {
    if (preview?.kind !== "circle" || unit?.dead) return false;
    const bodyRadius = unit.body?.radius ?? .35;
    return global.GameWorldSpace.distance(global.GameBattlefieldAdapter.unitPosition(unit), preview.center)
      <= preview.radiusU + bodyRadius;
  }

  function summonIntentPreview(battle) {
    const intent = battle?.intents?.[0];
    if (intent?.cardTarget !== "summon" || !intent.target) return null;
    const center = global.GameBattlefieldAdapter.cellToWorld(intent.target);
    if (!center || center.x < global.GameWorldSpace.width / 2) return null;
    return Object.freeze({
      center,
      radiusU: .82,
      name: intent.name || "?",
      meaningful: intent.meaningful !== false
    });
  }

  function summonIntentAtPoint(battle, worldPoint) {
    const preview = summonIntentPreview(battle);
    if (!preview || !worldPoint) return null;
    return global.GameWorldSpace.distance(preview.center, worldPoint) <= preview.radiusU
      ? battle.intents[0]
      : null;
  }

  function create(options) {
    const context = options.context;
    const camera = options.camera;
    const effectCache = new Map();
    const wellSprite = global.Image ? new global.Image() : null;
    if (wellSprite) wellSprite.src = "images/ink_well_states_transparent.webp";
    const mapItemSprite = global.Image ? new global.Image() : null;
    if (mapItemSprite) mapItemSprite.src = global.GameMapItemSystem?.atlasUrl||"images/battle_map_items_atlas.png";

    function circle(point, radius, fill, stroke = "#fff") {
      const screen = camera.worldToScreen(point);
      context.beginPath(); context.arc(screen.x, screen.y, radius, 0, Math.PI * 2);
      context.fillStyle = fill; context.fill();
      context.strokeStyle = stroke; context.lineWidth = 1.5; context.stroke();
      return screen;
    }

    function drawWellFrame(frame, screen, size, alpha) {
      if (!wellSprite?.complete || !wellSprite.naturalWidth || alpha <= 0) return false;
      const frameWidth = wellSprite.naturalWidth / 4;
      context.save();
      context.globalAlpha = alpha;
      context.imageSmoothingEnabled = false;
      context.drawImage(wellSprite, frame * frameWidth, 0, frameWidth, wellSprite.naturalHeight,
        screen.x - size / 2, screen.y - size / 2, size, size);
      context.restore();
      return true;
    }

    function drawWell(well, position, scale) {
      const screen = camera.worldToScreen(position);
      const frame = wellStateFrame(well);
      const size = scale * WELL_VISUAL_SIZE_U;
      const rendered = drawWellFrame(frame, screen, size, 1);
      if (!rendered) circle(position, scale * .45,
        well.owner === 1 ? "#58a9ef" : well.owner === 2 ? "#d65b83" : "#d1ae4e");
      return screen;
    }

    function drawMapItemFrame(frame,position,scale,sizeU=2.35){
      if(!mapItemSprite?.complete||!mapItemSprite.naturalWidth)return false;
      const columns=global.GameMapItemSystem.atlasColumns,rows=global.GameMapItemSystem.atlasRows;
      const frameWidth=mapItemSprite.naturalWidth/columns,frameHeight=mapItemSprite.naturalHeight/rows;
      const column=frame%columns,row=Math.floor(frame/columns),screen=camera.worldToScreen(position);
      const size=scale*sizeU;
      context.save();context.imageSmoothingEnabled=true;
      context.drawImage(mapItemSprite,column*frameWidth,row*frameHeight,frameWidth,frameHeight,
        screen.x-size/2,screen.y-size*.58,size,size);
      context.restore();
      return true;
    }

    function drawTemporaryItems(battle,now){
      for(const item of battle.temporaryItems||[]){
        const definition=global.GameMapItemSystem.get(item.typeId);
        if(!definition)continue;
        const position=global.GameBattlefieldAdapter.cellToWorld(item.cell),screen=camera.worldToScreen(position);
        const scale=camera.scaleAt(position),radius=scale*.78;
        drawMapItemFrame(definition.frame,position,scale);
        context.save();
        context.strokeStyle=item.claimOwner===1?"rgba(105,197,255,.96)":
          item.claimOwner===2?"rgba(255,114,151,.96)":"rgba(244,211,126,.7)";
        context.lineWidth=Math.max(1.4,scale*.09);
        context.beginPath();context.arc(screen.x,screen.y,radius,0,Math.PI*2);context.stroke();
        if(item.progress>0){
          context.lineWidth=Math.max(2.2,scale*.15);
          context.lineCap="round";
          context.beginPath();context.arc(screen.x,screen.y,radius,-Math.PI/2,
            -Math.PI/2+Math.PI*2*item.progress/item.required);context.stroke();
        }
        context.globalAlpha=.75+.15*Math.sin(now*.003+item.spawnRound);
        context.fillStyle="#f7e6b4";context.font=`bold ${Math.max(8,scale*.34)}px sans-serif`;
        context.textAlign="center";context.textBaseline="middle";
        context.fillText(`${item.progress}/${item.required}`,screen.x,screen.y+radius+Math.max(7,scale*.28));
        context.restore();
      }
    }

    function previewUnitIds(battle, units) {
      const preview = battle._targetPreview;
      if (preview?.kind !== "circle") return new Set();
      return new Set(units.filter(unit => previewTouchesUnit(preview, unit)).map(unit => unit.id));
    }

    function effectRegions(battle, type, cellFlag) {
      const regionSystem = battle.spatial?.regions;
      if (regionSystem?.list) {
        const version = `${regionSystem.version?.(type) ?? "legacy"}:${type === "study" ? regionSystem.version?.("crystal") ?? "legacy" : 0}`;
        const cached = effectCache.get(type);
        if (cached?.system === regionSystem && cached.version === version) return cached.regions;
        const regions = regionSystem.list(type)
          .map(region => ({shape: region.shape, owner: region.owner ?? 0, id: region.id}));
        effectCache.set(type, {system: regionSystem, version, regions});
        return regions;
      }
      const regions = [];
      for (const cell of battle.cells || []) {
        if (!cell[cellFlag]) continue;
        const center = global.GameBattlefieldAdapter.cellToWorld(cell);
        if (regions.some(region => global.GameContinuousGeometry.containsPoint(region.shape, center))) continue;
        regions.push({
          shape: global.GameContinuousGeometry.circle(center, 0.52),
          owner: cell.owner === 2 ? -1 : cell.owner,
          id: `${type}-${cell.r}-${cell.c}`
        });
      }
      return regions;
    }

    function strokeRegion(shape, color, width, blur = 0) {
      context.save();
      traceShape(context, shape, camera);
      context.strokeStyle = color;
      context.lineWidth = width;
      context.shadowColor = color;
      context.shadowBlur = blur;
      context.stroke();
      context.restore();
    }

    function drawSpellBlockRegions(battle) {
      for (const region of effectRegions(battle, "spellBlock", "spellBlocked")) {
        const scale = camera.scaleAt(regionCenter(region.shape));
        const bounds = shapeBounds(region.shape, camera);
        context.save();
        traceShape(context, region.shape, camera);
        const veil = context.createRadialGradient(
          bounds.centerX, bounds.centerY, 0,
          bounds.centerX, bounds.centerY, Math.max(1, Math.max(bounds.right-bounds.left,bounds.bottom-bounds.top)/2)
        );
        veil.addColorStop(0, "rgba(16,18,28,.34)");
        veil.addColorStop(.72, "rgba(31,24,43,.42)");
        veil.addColorStop(1, "rgba(8,9,16,.56)");
        context.fillStyle = veil;
        context.fill();
        context.setLineDash([Math.max(4,scale*.22),Math.max(3,scale*.14)]);
        context.strokeStyle = "rgba(210,188,230,.78)";
        context.lineWidth = Math.max(1.2,scale*.065);
        context.stroke();
        context.restore();
      }
    }

    function drawStudyRegions(battle, now) {
      for (const region of effectRegions(battle, "study", "studied")) {
        const scale = camera.scaleAt(regionCenter(region.shape));
        const bounds = shapeBounds(region.shape, camera);
        const width = Math.max(1, bounds.right - bounds.left);
        const height = Math.max(1, bounds.bottom - bounds.top);
        const spacing = Math.max(7, scale * 0.34);
        const flow = now * 0.018 % spacing;
        context.save();
        traceShape(context, region.shape, camera);
        context.clip();
        const glow = context.createRadialGradient(
          bounds.centerX, bounds.centerY, 0,
          bounds.centerX, bounds.centerY, Math.max(width, height) * 0.7
        );
        glow.addColorStop(0, "rgba(232,205,111,.28)");
        glow.addColorStop(0.52, "rgba(44,155,142,.2)");
        glow.addColorStop(1, "rgba(12,69,73,.14)");
        context.fillStyle = glow;
        context.fillRect(bounds.left, bounds.top, width, height);

        context.strokeStyle = "rgba(244,220,134,.3)";
        context.lineWidth = Math.max(0.7, scale * 0.035);
        for (let offset = -height; offset < width + height; offset += spacing) {
          context.beginPath();
          context.moveTo(bounds.left + offset + flow, bounds.bottom);
          context.lineTo(bounds.left + offset + height + flow, bounds.top);
          context.stroke();
        }

        context.fillStyle = "rgba(114,232,210,.46)";
        const dotStep = spacing * 1.65;
        for (let y = bounds.top + dotStep / 2; y < bounds.bottom; y += dotStep) {
          for (let x = bounds.left + dotStep / 2 + flow; x < bounds.right; x += dotStep) {
            const radius = Math.max(1, scale * 0.045);
            context.save();
            context.translate(x, y);
            context.rotate(Math.PI / 4 + now * 0.00012);
            context.fillRect(-radius, -radius, radius * 2, radius * 2);
            context.restore();
          }
        }

        context.strokeStyle = "rgba(255,232,157,.42)";
        context.lineWidth = Math.max(0.8, scale * 0.04);
        const pulse = 0.68 + Math.sin(now * 0.0018) * 0.08;
        for (const ratio of [0.28, 0.5, pulse]) {
          context.beginPath();
          context.arc(bounds.centerX, bounds.centerY, Math.min(width, height) * ratio, now * 0.00025, now * 0.00025 + Math.PI * 1.55);
          context.stroke();
        }
        context.restore();
        strokeRegion(region.shape, "rgba(34,127,126,.84)", Math.max(2.4, scale * 0.13), Math.max(4, scale * 0.25));
        strokeRegion(region.shape, "rgba(247,218,125,.92)", Math.max(1, scale * 0.055));
      }
    }

    function drawElitBossOverlay(battle,now){
      const state=battle.elitBoss;
      if(!battle.isElitBoss||!state)return;
      context.save();
      for(const zone of state.forecast||[]){
        const scale=camera.scaleAt(zone.center);
        traceShape(context,global.GameContinuousGeometry.circle(zone.center,zone.radius),camera);
        context.fillStyle=zone.fatal?"rgba(34,88,158,.2)":"rgba(65,151,220,.14)";
        context.fill();
        context.setLineDash([Math.max(4,scale*.2),Math.max(3,scale*.14)]);
        context.lineDashOffset=-now/70;
        context.strokeStyle=zone.fatal?"rgba(119,205,255,.98)":"rgba(112,190,238,.82)";
        context.lineWidth=Math.max(1.4,scale*.07);
        context.stroke();
      }
      context.setLineDash([]);
      const umbrella=state.umbrella;
      if(umbrella?.active){
        const center=umbrella.path[umbrella.index];
        const next=umbrella.path[(umbrella.index+1)%umbrella.path.length];
        const from=camera.worldToScreen(center),to=camera.worldToScreen(next),scale=camera.scaleAt(center);
        context.beginPath();context.moveTo(from.x,from.y);context.lineTo(to.x,to.y);
        context.setLineDash([Math.max(5,scale*.22),Math.max(4,scale*.18)]);
        context.strokeStyle="rgba(229,216,173,.75)";context.lineWidth=Math.max(1.4,scale*.06);context.stroke();
        context.setLineDash([]);
        traceShape(context,global.GameContinuousGeometry.circle(center,umbrella.radius),camera);
        context.fillStyle="rgba(222,205,167,.09)";context.fill();context.strokeStyle="rgba(241,225,184,.9)";context.lineWidth=Math.max(2,scale*.09);context.stroke();
      }
      for(const anchor of state.anchors){
        const screen=camera.worldToScreen(anchor.point),scale=camera.scaleAt(anchor.point);
        traceShape(context,global.GameContinuousGeometry.circle(anchor.point,anchor.stable?4.4:3.8),camera);
        context.fillStyle=anchor.stable?"rgba(66,159,209,.2)":"rgba(54,99,150,.1)";context.fill();
        context.strokeStyle=anchor.stable?"rgba(128,224,255,.98)":"rgba(104,155,207,.8)";
        context.lineWidth=Math.max(1.5,scale*(anchor.stable?.1:.06));context.stroke();
        context.fillStyle=anchor.stable?"#d2f5ff":"#9dc8e6";context.font=`bold ${Math.max(9,scale*.38)}px sans-serif`;
        context.textAlign="center";context.textBaseline="middle";context.fillText(anchor.stable?"◆":`${anchor.progress}/2`,screen.x,screen.y);
      }
      const hud=camera.worldToScreen({x:30,y:2.2});
      context.setLineDash([]);context.textAlign="center";context.textBaseline="top";
      context.font="bold 13px sans-serif";context.fillStyle="rgba(236,247,255,.96)";
      context.fillText(`终雨 ${state.phase}/3 · ${state.phaseName}${state.phase===3?` · 维持 ${state.maintenanceRounds}/3`:""}`,hud.x,hud.y);
      context.restore();
    }

    function drawIntentDanger(battle,now){
      const intent=battle?.intents?.[0];
      if(!intent?.dangerShapes?.length)return;
      context.save();
      for(const danger of intent.dangerShapes){
        const raw=danger.center;
        const center=raw?.x!==undefined?raw:global.GameBattlefieldAdapter.cellToWorld(raw);
        if(!center)continue;
        const scale=camera.scaleAt(center);
        context.setLineDash([Math.max(4,scale*.2),Math.max(3,scale*.15)]);
        context.lineDashOffset=-now/60;
        if(danger.kind==="vertical"){
          const half=(danger.widthU||10)/2;
          const left=camera.worldToScreen({x:center.x-half,y:0});
          const right=camera.worldToScreen({x:center.x+half,y:global.GameWorldSpace.height});
          context.beginPath();context.rect(left.x,left.y,right.x-left.x,right.y-left.y);
        }else{
          context.beginPath();appendProjectedCircle(context,center,danger.radiusU||.72,camera,56);
        }
        context.fillStyle="rgba(210,79,99,.13)";context.fill();
        context.strokeStyle="rgba(247,154,164,.9)";context.lineWidth=Math.max(1.3,scale*.06);context.stroke();
      }
      context.restore();
    }

    function drawKeyboardTarget(battle){
      const center=battle?.keyboardTarget;if(!center)return;
      const screen=camera.worldToScreen(center),scale=camera.scaleAt(center),radius=Math.max(8,scale*.52);
      context.save();context.strokeStyle="rgba(255,232,151,.98)";context.lineWidth=Math.max(2,scale*.08);
      context.beginPath();context.arc(screen.x,screen.y,radius,0,Math.PI*2);context.stroke();
      context.beginPath();context.moveTo(screen.x-radius-5,screen.y);context.lineTo(screen.x+radius+5,screen.y);
      context.moveTo(screen.x,screen.y-radius-5);context.lineTo(screen.x,screen.y+radius+5);context.stroke();context.restore();
    }

    function draw(battle, size, now = 0) {
      context.clearRect(0, 0, size.width, size.height);
      drawSpellBlockRegions(battle);
      drawStudyRegions(battle, now);
      drawElitBossOverlay(battle,now);
      drawIntentDanger(battle,now);
      drawKeyboardTarget(battle);
      const units = battle.units.filter(unit => !unit.dead&&!(unit.hidden&&unit.owner===2&&!unit.revealed));
      const highlightedUnits = previewUnitIds(battle, units);

      const summonPreview = summonIntentPreview(battle);
      if (summonPreview) {
        const screen = camera.worldToScreen(summonPreview.center);
        const scale = camera.scaleAt(summonPreview.center);
        const color = summonPreview.meaningful ? "rgba(223,226,233,.9)" : "rgba(239,126,139,.88)";
        context.save();
        context.setLineDash([Math.max(4, scale * .24), Math.max(3, scale * .18)]);
        context.lineDashOffset = -now / 55;
        context.beginPath();
        appendProjectedCircle(context, summonPreview.center, summonPreview.radiusU, camera, 56);
        context.fillStyle = summonPreview.meaningful ? "rgba(78,82,92,.46)" : "rgba(112,45,57,.4)";
        context.fill();
        context.strokeStyle = color;
        context.lineWidth = Math.max(1.5, scale * .075);
        context.stroke();
        context.setLineDash([]);
        context.font = `bold ${Math.max(9, scale * .4)}px sans-serif`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.lineWidth = Math.max(2, scale * .09);
        context.strokeStyle = "rgba(20,22,28,.85)";
        context.strokeText(summonPreview.name[0], screen.x, screen.y);
        context.fillStyle = color;
        context.fillText(summonPreview.name[0], screen.x, screen.y);
        context.restore();
      }

      if (battle._targetPreview?.kind === "circle") {
        const preview = battle._targetPreview;
        const scale = camera.scaleAt(preview.center);
        context.save();
        context.setLineDash([Math.max(5, scale * 0.3), Math.max(4, scale * 0.22)]);
        context.lineDashOffset = -now / 45;
        context.strokeStyle = preview.valid ? "rgba(94,224,183,.96)" : "rgba(239,91,104,.96)";
        context.fillStyle = preview.valid ? "rgba(94,224,183,.08)" : "rgba(239,91,104,.07)";
        context.lineWidth = Math.max(1.5, scale * 0.07);
        context.beginPath();
        appendProjectedCircle(context, preview.center, preview.radiusU, camera, 64);
        context.fill();
        context.stroke();
        context.restore();
      }

      drawTemporaryItems(battle,now);

      for (const well of battle.wells) {
        const position = global.GameBattlefieldAdapter.cellToWorld(well.cell);
        const scale = camera.scaleAt(position);
        drawWell(well, position, scale);
      }

      const links = global.GameDroneLinkSystem?.active?.(battle) || [];
      for (const link of links) {
        const fromPosition = global.GameBattlefieldAdapter.unitPosition(link.from);
        const toPosition = global.GameBattlefieldAdapter.unitPosition(link.to);
        const from = camera.worldToScreen(fromPosition);
        const to = camera.worldToScreen(toPosition);
        const lineScale = (camera.scaleAt(fromPosition) + camera.scaleAt(toPosition)) / 2;
        context.save(); context.setLineDash([7, 5]); context.lineDashOffset = -now / 35 % 12;
        context.strokeStyle = "#5aef9b"; context.lineWidth = Math.max(1, lineScale * .07); context.beginPath();
        context.moveTo(from.x, from.y); context.lineTo(to.x, to.y); context.stroke(); context.restore();
      }

      for (const unit of units) {
        const position = global.GameBattlefieldAdapter.unitPosition(unit);
        const screen = camera.worldToScreen(position);
        const scale = camera.scaleAt(position);
        const radius = scale * (unit.body?.radius ?? .62);
        const highlighted = highlightedUnits.has(unit.id);
        if(unit.mapSpriteFrame!==undefined)drawMapItemFrame(unit.mapSpriteFrame,position,scale,3.1);
        context.save();
        if (highlighted) {
          context.fillStyle = "rgba(255,231,112,.28)";
          context.strokeStyle = "rgba(255,246,184,.98)";
          context.lineWidth = Math.max(1.5, scale * .1);
          context.shadowColor = "rgba(255,220,84,.95)";
          context.shadowBlur = scale * .55;
          context.beginPath(); appendProjectedCircle(context, position, (unit.body?.radius ?? .62) + .28, camera);
          context.fill(); context.stroke();
        }
        context.shadowBlur = 0;
        context.strokeStyle = highlighted ? "#fff1a8" : unit.neutralBeast ? "#d9c68f" :
          unit.owner === 1 ? "#8fd2ff" : "#ff9cb4";
        context.lineWidth = Math.max(.8, scale * .065);
        context.beginPath(); appendProjectedCircle(context, position, unit.body?.radius ?? .62, camera); context.stroke();
        if (unit.shield > 0) {
          context.strokeStyle = "#65e2ff";
          context.beginPath(); appendProjectedCircle(context, position, (unit.body?.radius ?? .62) + .18, camera); context.stroke();
        }
        context.restore();
        context.fillStyle = "#f04f5d"; context.font = `bold ${Math.max(8, scale * 0.36)}px sans-serif`;
        context.textAlign = "center"; context.fillText(`${global.attackFor?.(unit) ?? unit.attack}/${unit.hp}`, screen.x, screen.y + radius + 10);
      }
    }

    return Object.freeze({draw});
  }

  global.GameContinuousOverlayRenderer = Object.freeze({
    traceShape, traceShapes, projectedCirclePoints, wellStateFrame, previewTouchesUnit,
    summonIntentPreview, summonIntentAtPoint,
      wellSpriteUrl:"images/ink_well_states_transparent.webp",
    wellVisualSizeU:WELL_VISUAL_SIZE_U,
    mapItemSpriteUrl:"images/battle_map_items_atlas.png",
    wellBillboard:true,
    wellStateTransition:false,
    crystalOverlayAnimated: false, create
  });
})(window);
