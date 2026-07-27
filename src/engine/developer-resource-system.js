(function createDeveloperResourceSystem(global){
  "use strict";

  const MAX_GRANT=999999;
  const RESOURCE_KEYS=Object.freeze(["anchors","memories","research","fragments"]);

  function amount(value){
    const number=Number(value);
    if(!Number.isFinite(number)||number<=0)return 0;
    return Math.min(MAX_GRANT,Math.floor(number));
  }

  function normalize(request={}){
    return Object.freeze(Object.fromEntries(RESOURCE_KEYS.map(key=>[key,amount(request[key])])));
  }

  function grant(profile,request={}){
    if(!profile||typeof profile!=="object")return null;
    const grants=normalize(request);
    const role=String(request.role||"");
    if(grants.memories>0&&(!profile.memories||!Object.hasOwn(profile.memories,role)))return null;
    const total=RESOURCE_KEYS.reduce((sum,key)=>sum+grants[key],0);
    if(total<=0)return Object.freeze({applied:false,total:0,role,grants});

    profile.resources||={anchors:0,research:0,fragments:0};
    for(const key of ["anchors","research","fragments"]){
      profile.resources[key]=Math.max(0,Number(profile.resources[key])||0)+grants[key];
    }
    if(grants.memories>0)profile.memories[role]=Math.max(0,Number(profile.memories[role])||0)+grants.memories;
    profile.anchors=profile.resources.anchors;
    return Object.freeze({applied:true,total,role,grants});
  }

  global.GameDeveloperResourceSystem=Object.freeze({MAX_GRANT,RESOURCE_KEYS,amount,normalize,grant});
})(typeof window==="undefined"?globalThis:window);
