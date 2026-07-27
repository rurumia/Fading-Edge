(function createHoverCardView(global){
  "use strict";

  const controllers=new Set();

  function positionElement(element,{target,event,placement="pointer",defaultWidth=320,defaultHeight=360}={}){
    if(!element)return false;
    const margin=12,gap=14;
    const width=element.offsetWidth||defaultWidth,height=element.offsetHeight||defaultHeight;
    const rect=target?.getBoundingClientRect?.();
    const anchorX=event?.clientX??rect?.right??margin;
    const anchorY=event?.clientY??rect?.top??margin;
    let left=anchorX+gap,top=anchorY+gap;
    if(placement==="below"&&rect){left=rect.left;top=rect.bottom+8}
    else{
      const rightSpace=global.innerWidth-anchorX-gap,leftSpace=anchorX-gap;
      const bottomSpace=global.innerHeight-anchorY-gap,topSpace=anchorY-gap;
      left=rightSpace>=width||rightSpace>=leftSpace?anchorX+gap:anchorX-width-gap;
      top=bottomSpace>=height||bottomSpace>=topSpace?anchorY+gap:anchorY-height-gap;
    }
    element.style.left=`${Math.max(margin,Math.min(global.innerWidth-width-margin,left))}px`;
    element.style.top=`${Math.max(margin,Math.min(global.innerHeight-height-margin,top))}px`;
    return true;
  }

  function createController({id,className,role="tooltip",defaultWidth=320,defaultHeight=360}={}){
    let view=null;

    function ensure(){
      if(view)return view;
      view=global.document.createElement("aside");
      view.id=id;
      view.className=className;
      view.hidden=true;
      view.setAttribute("role",role);
      global.document.body.appendChild(view);
      return view;
    }

    function position({target,event,placement="pointer"}={}){
      return positionElement(ensure(),{target,event,placement,defaultWidth,defaultHeight});
    }

    function hide(){if(view)view.hidden=true;}

    function show(html,options={}){
      if(!html)return false;
      controllers.forEach(controller=>{if(controller!==api)controller.hide()});
      const element=ensure();
      element.innerHTML=html;
      element.hidden=false;
      position(options);
      return true;
    }

    function bind({targetFor,render,placement="pointer"}){
      const resolve=origin=>targetFor?.(origin)||null;
      global.document?.addEventListener("pointerover",event=>{
        const target=resolve(event.target);
        if(target)show(render(target,event),{target,event,placement});
      });
      global.document?.addEventListener("pointermove",event=>{
        const target=resolve(event.target);
        if(target&&view&&!view.hidden&&placement==="pointer")position({target,event,placement});
      });
      global.document?.addEventListener("pointerout",event=>{
        const target=resolve(event.target);
        if(target&&!target.contains(event.relatedTarget))hide();
      });
      global.document?.addEventListener("focusin",event=>{
        const target=resolve(event.target);
        if(target)show(render(target,event),{target,placement:"below"});
      });
      global.document?.addEventListener("focusout",event=>{if(resolve(event.target))hide();});
      return api;
    }

    const api=Object.freeze({ensure,show,hide,position,bind});
    controllers.add(api);
    return api;
  }

  global.GameHoverCardView=Object.freeze({createController,positionElement});
})(typeof window==="undefined"?globalThis:window);
