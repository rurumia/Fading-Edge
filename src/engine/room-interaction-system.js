(function createRoomInteractionSystem(global) {
  "use strict";

  function normalize(records) {
    const seen=new Set();
    return (Array.isArray(records)?records:[]).filter(item=>{
      if(!item||typeof item!=="object"||!item.key||seen.has(item.key))return false;
      seen.add(item.key);return true;
    }).slice(-300).map(item=>({...item,stage:Math.max(1,Math.min(4,Number(item.stage)||1))}));
  }

  function ensure(profile) {
    profile.roomInteractions=normalize(profile.roomInteractions);
    return profile.roomInteractions;
  }

  function keyFor(roomId,hotspotId,visitor,stage) {
    return `${roomId}:${hotspotId}:${visitor}:${stage}`;
  }

  function inspect(profile,{roomId,hotspotId,visitor,stage=1,runNumber=0}={}) {
    const room=global.GameRoomInteractionContent?.forRoom(roomId);
    const hotspot=global.GameRoomInteractionContent?.hotspotFor(roomId,hotspotId);
    if(!room||!hotspot)return null;
    const resolvedStage=Math.max(1,Math.min(4,Number(stage)||1));
    const resolvedVisitor=room.responses[visitor]?visitor:roomId;
    const records=ensure(profile);
    const key=keyFor(roomId,hotspotId,resolvedVisitor,resolvedStage);
    const firstTime=!records.some(item=>item.key===key);
    if(firstTime)records.push({key,roomId,hotspotId,visitor:resolvedVisitor,stage:resolvedStage,runNumber:Number(runNumber)||0});
    const responseSet=room.responses[resolvedVisitor]||room.responses[roomId];
    return Object.freeze({
      room,hotspot,visitor:resolvedVisitor,stage:resolvedStage,firstTime,
      description:hotspot.stages[resolvedStage-1],response:responseSet[resolvedStage>=3?1:0]
    });
  }

  function inspected(profile,roomId,hotspotId,visitor,stage) {
    return ensure(profile).some(item=>item.key===keyFor(roomId,hotspotId,visitor,stage));
  }

  global.GameRoomInteractionSystem=Object.freeze({normalize,ensure,keyFor,inspect,inspected});
})(typeof window === "undefined" ? globalThis : window);
