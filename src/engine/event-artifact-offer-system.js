(function createEventArtifactOfferSystem(global){
  "use strict";

  function keyFor(run,event,choiceIndex){return `${run.id}:event-offer:${run.route?.selectedNodeId||run.eventsCompleted}:${event.id}:${choiceIndex}`;}
  function priceFor(definition){
    const budget=Math.max(.5,Number(definition?.powerBudget)||.85);
    if(definition?.rarity==="罕见")return Math.max(76,Math.min(96,Math.round(68+budget*11)));
    if(definition?.rarity==="塔心")return 0;
    return Math.max(48,Math.min(68,Math.round(43+budget*13)));
  }
  function ensure(run,event,choiceIndex,choice){
    if(!run||!event||!choice)return null;
    run.eventArtifactOffers||={};
    const key=keyFor(run,event,choiceIndex);
    if(run.eventArtifactOffers[key])return run.eventArtifactOffers[key];
    const fixedDefinition=choice.effect?.artifactId?global.GameOuterLoopContent?.artifactFor(choice.effect.artifactId):null;
    const fixed=fixedDefinition&&global.GameOuterProgressionSystem?.canAddArtifact(run,fixedDefinition.id)?fixedDefinition:null;
    const generated=global.GameArtifactPoolSystem?.candidates(run,{
      source:"event",count:fixed?2:3,salt:key,excludeIds:fixed?[fixed.id]:[],guarantees:[global.GameArtifactPoolSystem.COMBAT_GUARANTEE]
    })||[];
    const definitions=[fixed,...generated].filter(Boolean).slice(0,3);
    const offer={key,eventId:event.id,choiceIndex,items:definitions.map(definition=>({artifactId:definition.id,price:priceFor(definition)})),claimed:false};
    run.eventArtifactOffers[key]=offer;
    return offer;
  }
  function canSelect(run,offer,artifactId){
    const item=offer?.items?.find(candidate=>candidate.artifactId===artifactId);
    return Boolean(item&&!offer.claimed&&run.currency>=item.price&&global.GameOuterProgressionSystem?.canAddArtifact(run,artifactId));
  }
  function markClaimed(offer,artifactId){if(!offer||offer.claimed)return false;offer.claimed=true;offer.artifactId=artifactId;return true;}

  global.GameEventArtifactOfferSystem=Object.freeze({keyFor,priceFor,ensure,canSelect,markClaimed});
})(typeof window==="undefined"?globalThis:window);
