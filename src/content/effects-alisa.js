(function registerAlisaEffects(global) {
  "use strict";

  const registry=global.GameEffectRegistry;
  const statuses=global.GameStatusSystem;
  if(!registry||!statuses)throw new Error("Alisa effects require the effect and status systems.");
  const register=(id,handler)=>registry.register(`alisa.${id}`,handler);

  if(!statuses.has("alisa.bound"))statuses.register("alisa.bound",{
    beforeAction({unit,movementBeforeStatus}){
      unit.effectMove-=movementBeforeStatus;
      unit.rooted=true;
    },
    afterAction(){return {remove:true}}
  });

  if(!statuses.has("alisa.miniature"))statuses.register("alisa.miniature",{
    beforeAction({unit,movementBeforeStatus,paintBeforeStatus}){
      unit.effectAttack-=unit.attack+unit.bonusAttack+unit.effectAttack;
      unit.effectMove-=Math.max(0,movementBeforeStatus-1);
      unit.effectPaint-=paintBeforeStatus;
    },
    afterAction(){return {remove:true}}
  });

  if(!statuses.has("alisa.toy"))statuses.register("alisa.toy",{
    apply({unit,entry}){
      entry.data.maxHp=unit.maxHp;
      entry.data.remaining=3;
      unit.maxHp=1;unit.hp=Math.min(unit.hp,1);
      unit.suppressEffects=true;unit.suppressDeathEffects=true;
    },
    beforeAction({unit,paintBeforeStatus}){
      unit.effectAttack-=unit.attack+unit.bonusAttack+unit.effectAttack;
      unit.effectPaint-=paintBeforeStatus;
    },
    afterAction({entry}){
      entry.data.remaining--;
      return entry.data.remaining<=0?{remove:true}:null;
    },
    remove({unit,entry}){
      unit.maxHp=Math.max(1,entry.data.maxHp);
      unit.hp=Math.min(unit.hp,unit.maxHp);
      unit.suppressEffects=false;unit.suppressDeathEffects=false;
    }
  });

  register("string-puppet",{
    enemyEntered({unit,enemy,event,api}){
      const behavior=unit.skillTrapBehavior||{damage:1,range:1.15,pulls:false};
      if(api.distance(unit,enemy)>behavior.range)return;
      unit.revealed=true;
      api.damage(enemy,behavior.damage,unit);
      if(behavior.pulls&&!enemy.dead)api.moveToward(enemy,unit,1,{forcedOwner:unit.owner});
      if(!enemy.dead)api.applyStatus(enemy,"alisa.bound",{negativeOwner:unit.owner});
      api.notifyControl(unit.owner,enemy,"trap",unit);
      event.stopMovement=true;
    }
  });

  register("greedy-bank",{
    turnStart({unit,api}){api.gainInk(unit.owner,2,unit.name)},
    turnEnd({unit,side,api}){
      if(side.alisaControlEvents>0)api.gainInk(unit.owner,2,"愉悦反馈");
    }
  });

  register("toxic-spindle",{
    turnEnd({unit,api}){
      api.gainInk(unit.owner,2,unit.name);
      api.assimilateNeutralEdges(unit.owner,2);
    }
  });

  register("molting-box",{
    summon({unit,api}){
      api.gainInk(unit.owner,2,unit.name);
    },
    leaving({unit,api}){
      api.gainInk(unit.owner,2,"蜕皮遗物");
      api.summonStringPuppet(unit.owner,unit.cell);
    }
  });

  register("ticket-machine",{
    turnStart({unit,api}){api.gainInk(unit.owner,2,unit.name)},
    enemyControlled({unit,enemy,event,api}){
      if(event.ticketClaims?.has(unit.id))return;
      event.ticketClaims??=new Set();event.ticketClaims.add(unit.id);
      if(!enemy.dead)api.damage(enemy,1,unit);
      api.gainInk(unit.owner,1,"强制消费");
    }
  });

  register("marionette-dancer",{
    enemyBeforeUnitAct({unit,enemy,api}){
      if(api.distance(unit,enemy)>1.5)return;
      const current=enemy.move+enemy.permanentMove+enemy.bonusMove+enemy.effectMove;
      enemy.effectMove-=Math.min(2,Math.max(0,current-1));
    },
    preventAttack(){return true}
  });

  register("iron-maiden",{
    enemyEntered({unit,enemy,event,api}){
      if(api.distance(unit,enemy)>1.15)return;
      unit.revealed=true;unit.hp--;
      api.damage(enemy,2,unit);
      if(!enemy.dead)api.applyStatus(enemy,"alisa.bound",{negativeOwner:unit.owner});
      api.notifyControl(unit.owner,enemy,"trap",unit);
      event.stopMovement=true;
      if(unit.hp<=0)api.destroy(unit);
    }
  });

  register("dollhouse",{
    enemyEntered({unit,enemy,event,api}){
      if(api.distance(unit,enemy)>1.15)return;
      unit.revealed=true;unit.hp--;
      const moved=api.swap(unit,enemy,{
        forcedOwner:unit.owner,
        triggerEntries:false,
        controlKind:"trap",
        controlSource:unit
      });
      if(moved&&!enemy.dead){
        api.applyStatus(enemy,"alisa.miniature",{negativeOwner:unit.owner});
        event.stopMovement=true;
      }
      if(unit.hp<=0)api.destroy(unit);
    }
  });

  register("marionette-twins",{
    summon({unit,api}){
      if(unit.twinId||unit.copyOf)return;
      const cell=api.neighbors(unit.cell).find(next=>api.canSummonToken(next));
      if(!cell)return;
      const twin=api.summonCopy(unit,cell);
      if(twin){unit.twinId=twin.id;twin.twinId=unit.id}
    },
    redirectDamage({unit,target,api}){
      return target.id===unit.twinId?unit:null;
    },
    planScore({unit,plan,api}){
      const twin=api.units(unit.owner).find(other=>other.id===unit.twinId);
      if(!twin)return [];
      const distance=api.distance(plan.cell,twin.cell);
      return [distance<=5?1:0,Math.min(distance,5)];
    },
    turnEnd({unit,api}){
      const twin=api.units(unit.owner).find(other=>other.id===unit.twinId);
      if(!twin||unit.id>twin.id)return;
      api.paintClearLine(unit,twin,unit.owner);
    }
  });

  register("jack-box",{
    leaving({unit,death,api}){
      if(!death)return;
      api.paintArea(unit,unit.owner,9,{radiusU:1.75,style:"burst",source:"death",seed:unit.id});
      api.units().filter(other=>other!==unit&&!other.dead&&api.distance(unit,other)<=1.75)
        .forEach(other=>api.pushAway(other,unit,2,{forcedOwner:unit.owner}));
    }
  });

  register("blind-snake-guard",{
    painted({unit,cell}){cell.poisonOwner=unit.owner}
  });

  register("ouroboros",{
    forcedMoveImmune(){return true},
    instantKillImmune(){return true},
    canEnterOccupied({blocker,api}){return api.hasTag(blocker,"陷阱")||api.hasTag(blocker,"道具")},
    enterOccupied({unit,blocker,api}){
      if(!blocker||blocker.dead)return false;
      api.remove(blocker,false,{suppressLeaving:true});
      unit.maxHp+=2;unit.hp=Math.min(unit.maxHp,unit.hp+2);
      api.units(api.enemyOwner(unit.owner)).forEach(enemy=>api.moveToward(enemy,unit,1,{forcedOwner:unit.owner}));
      return true;
    }
  });

  register("snake-kiss",{
    play({owner,target,api}){
      const enemy=api.asUnit(target);
      const allies=api.units(enemy.owner).filter(other=>
        other!==enemy&&!other.dead&&api.canForceCombat(enemy,other))
        .sort((a,b)=>api.distance(enemy,a)-api.distance(enemy,b)||a.birth-b.birth);
      if(!allies[0]||!api.forceCombat(enemy,allies[0]))api.damage(enemy,1,enemy);
      api.notifyControl(owner,enemy,"status",enemy);
    }
  });

  register("graft-swap",{
    play({owner,target,api}){
      if(api.swap(target.first,target.second,{forcedOwner:owner}))target.second.skipMoveOnce=true;
    }
  });

  register("curtain-guillotine",{
    play({owner,target,api}){
      const enemy=api.asUnit(target),cell=enemy.cell;
      if(enemy.hp>2||api.effect(enemy,"instantKillImmune"))return;
      api.destroy(enemy);
      api.summonCard(owner,"惊吓小丑盒",cell);
    }
  });

  register("substitute-puppet",{
    fatalDamage({target,amount,source,side,instance,api}){
      if(!api.hasTag(target,"人偶")||!instance||!api.consumeReaction(side,instance))return false;
      const enemies=api.units(api.enemyOwner(target.owner)).filter(unit=>!unit.dead);
      const victim=source&&!source.dead&&source.owner!==target.owner?source:
        enemies.sort((a,b)=>api.distance(target,a)-api.distance(target,b)||a.birth-b.birth)[0];
      if(victim)api.damage(victim,amount,target,{noResponse:true});
      api.randomMove(target);
      api.log(`「${target.name}」发动替罪木偶戏，免疫致命伤害。`,"b");
      return true;
    }
  });

  register("puppet-curse",{
    play({owner,target,api}){
      const enemy=api.asUnit(target);
      api.applyStatus(enemy,"alisa.toy",{negativeOwner:owner});
      api.notifyControl(owner,enemy,"status",enemy);
    }
  });

  register("green-scale-maze",{
    play({owner,target,api}){
      const neutralCells=api.cellsInRadius(target,3)
        .filter(cell=>cell.owner===0&&api.canSummonToken(cell));
      api.fillNeutralCircle(owner,target,3);
      const summoned=neutralCells.reduce((count,cell)=>
        count+Number(Boolean(api.summonStringPuppet(owner,cell,{reportSummon:false}))),0);
      if(summoned)api.log(`绿鳞迷宫布置了 ${summoned} 个「提线假人」。`,owner===1?"p":"e");
    }
  });
})(window);
