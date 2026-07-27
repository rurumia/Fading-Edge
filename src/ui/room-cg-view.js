(function createRoomCGView(global) {
  "use strict";

  function escape(value) {
    return String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
  }

  function detailMarkup(result,roleNames) {
    if(!result)return `<div class="room-cg-empty"><b>调查房间</b><p>选择画面中带编号的物件。</p></div>`;
    return `<div class="room-cg-detail"><p class="eyebrow">${result.firstTime?"新调查记录":"已调查"}</p><h2>${escape(result.hotspot.name)}</h2><p>${escape(result.description)}</p><blockquote><b>${escape(roleNames[result.room.id]||result.room.id)}</b><span>${escape(result.response)}</span></blockquote></div>`;
  }

  function markup({room,roomView,stage,visitor,visitorName,profile,scheduled=false,result=null,roleNames={}}) {
    const content=global.GameRoomInteractionContent.forRoom(room.id);
    const records=global.GameRoomInteractionSystem.ensure(profile);
    const hotspotButtons=content.hotspots.map((item,index)=>{
      const key=global.GameRoomInteractionSystem.keyFor(room.id,item.id,visitor,stage);
      const done=records.some(record=>record.key===key);
      return `<button type="button" class="room-hotspot ${done?"inspected":""}" style="left:${item.x}%;top:${item.y}%" title="调查：${escape(item.name)}" aria-label="调查${escape(item.name)}" onclick="inspectRoomObject('${room.id}','${item.id}',${scheduled})"><span>${String(index+1).padStart(2,"0")}</span></button>`;
    }).join("");
    return `<div class="room-cg-explorer room-stage-${stage}"><header><div><p class="eyebrow">${escape(visitorName)} · 房间调查</p><h1>${escape(roomView.name)}</h1></div><span>环境阶段 ${stage} / 4</span></header><div class="room-cg-layout"><div class="room-cg-scene"><img src="${escape(room.asset)}" alt="${escape(roomView.name)}">${hotspotButtons}</div><aside>${detailMarkup(result,roleNames)}<div class="room-cg-object-list">${content.hotspots.map((item,index)=>`<button onclick="inspectRoomObject('${room.id}','${item.id}',${scheduled})"><span>${String(index+1).padStart(2,"0")}</span>${escape(item.name)}</button>`).join("")}</div></aside></div><footer><button onclick="openRoomRecords('${room.id}',${scheduled})">查看房间档案</button><div>${scheduled?`<button class="primary-command" onclick="openScheduledDialogue()">进行回塔对话</button>`:""}<button onclick="closeModal()">离开房间</button></div></footer></div>`;
  }

  global.GameRoomCGView=Object.freeze({markup,detailMarkup});
})(window);
