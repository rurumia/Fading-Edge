(function registerArtifactCatalogV031(global){
  "use strict";

  const metadata=Object.freeze({
    "thread-compass":{rarity:"罕见",tags:["route","information"],activeTags:["route"],primaryMechanic:"route-visibility",acquisition:["shop","event"]},
    "sealed-ink-vial":{rarity:"普通",tags:["combat","ink","summon","attack"],activeTags:["combat","ink"],primaryMechanic:"opening-ink",acquisition:["start","shop","event","anchor"]},
    "brass-card-knife":{rarity:"普通",tags:["build","economy","small-deck"],activeTags:["build","economy"],primaryMechanic:"deck-removal",acquisition:["start","shop","event"]},
    "memory-lens":{rarity:"罕见",tags:["settlement","narrative"],activeTags:["settlement","narrative"],primaryMechanic:"memory-settlement",acquisition:["narrative","settlement"],poolGroup:"remembrance"},
    "anchor-nail":{rarity:"罕见",tags:["combat","movement","attack","stationary"],activeTags:["settlement"],primaryMechanic:"anchor-settlement",acquisition:["narrative","settlement"],poolGroup:"remembrance"},
    "crystal-ruler":{rarity:"普通",tags:["combat","crystal","area","attack","well"],activeTags:["economy","elite"],primaryMechanic:"elite-economy",acquisition:["start","shop","event","anchor"]},
    "folded-star-map":{rarity:"普通",tags:["route","rest","information"],activeTags:["route","economy"],primaryMechanic:"rest-route",acquisition:["start","shop","event","anchor"]},
    "puppet-ticket":{rarity:"罕见",tags:["combat","summon","copy","attack"],activeTags:["economy","combat-reward"],primaryMechanic:"battle-economy",acquisition:["shop","event","elite"]},
    "archive-key":{rarity:"罕见",tags:["build","archive","reward"],activeTags:["build","reward"],primaryMechanic:"reward-choice",acquisition:["shop","elite","boss"]},
    "aether-filter":{rarity:"普通",tags:["build","discard","summon","attack"],activeTags:["economy","event"],primaryMechanic:"event-economy",acquisition:["start","shop","event","anchor"]},
    "boundary-bell":{rarity:"罕见",tags:["combat","movement","defense","attack"],activeTags:["combat","ink"],primaryMechanic:"opening-cap",acquisition:["shop","elite","boss"]},
    "repair-spool":{rarity:"普通",tags:["build","relic","damage","attack"],activeTags:["build","economy"],primaryMechanic:"relic-upgrade",acquisition:["start","shop","event","anchor"]},
    "blank-invitation":{rarity:"罕见",tags:["build","opponent-card","narrative"],activeTags:["settlement","narrative"],primaryMechanic:"dialogue-research",acquisition:["narrative"],poolGroup:"remembrance"},
    "ink-scale":{rarity:"罕见",tags:["combat","ink","tempo","attack"],activeTags:["economy","build"],primaryMechanic:"skip-economy",acquisition:["shop","elite","boss"]},
    "route-seal":{rarity:"普通",tags:["route","shop","information"],activeTags:["route","economy"],primaryMechanic:"route-service",acquisition:["start","shop","event","anchor"]},
    "small-defense-core":{rarity:"罕见",tags:["combat","summon","shield","attack"],activeTags:["combat","shield"],primaryMechanic:"opening-shield",acquisition:["shop","elite","boss"]},
    "shed-cage-key":{tags:["combat","map-item","summon","beast","paint"],activeTags:["combat","map-item","summon"],primaryMechanic:"opening-beast"},
    "torn-page-counter":{tags:["map-item","temporary-item","ink"],activeTags:["map-item","temporary-item"],primaryMechanic:"temporary-cap"},
    "sealed-blue-vial":{tags:["combat","map-item","temporary-item","ink"],activeTags:["combat","map-item","temporary-item"],primaryMechanic:"opening-item"},
    "rewind-tower-clock":{tags:["map-item","temporary-item","tempo"],activeTags:["map-item","temporary-item"],primaryMechanic:"temporary-density"},
    "blank-manifest":{tags:["build","map-item","temporary-item","copy"],activeTags:["build","map-item","temporary-item"],primaryMechanic:"fixed-copier"},
    "boundary-ruler":{tags:["combat","map-item","temporary-item","movement"],activeTags:["combat","map-item","temporary-item"],primaryMechanic:"claim-speed"},
    "double-sided-rain-tag":{tags:["map-item","temporary-item","comeback"],activeTags:["map-item","temporary-item"],primaryMechanic:"comeback-placement"},
    "black-iron-recycling-voucher":{tags:["economy","build","skip"],activeTags:["economy","build"],primaryMechanic:"skip-economy"},
    "misaligned-star-nail":{tags:["route","information","edge"],activeTags:["route"],primaryMechanic:"route-edge"},
    "tea-warmth-aftertime":{tags:["economy","rest","combat","ink"],activeTags:["economy","rest"],primaryMechanic:"rest-economy"},
    "reverse-price-tag":{tags:["economy","shop","relic"],activeTags:["economy","shop"],primaryMechanic:"shop-relic-discount"},
    "standingless-ticket-stub":{tags:["economy","event","route","settlement"],activeTags:["settlement","event"],primaryMechanic:"event-forfeit",poolGroup:"remembrance"},
    "cold-start-pick":{tags:["combat","ink","tempo"],activeTags:["combat","ink"],primaryMechanic:"temporary-cap"},
    "frosted-prism":{tags:["settlement","narrative"],activeTags:["settlement","narrative"],primaryMechanic:"memory-settlement",poolGroup:"remembrance"},
    "unsigned-plinth":{rarity:"塔心",tags:["combat","build","small-deck","skip","settlement"],activeTags:["settlement","small-deck"],primaryMechanic:"unchanged-deck",poolGroup:"remembrance"}
  });

  const newArtifacts=Object.freeze([
    {id:"echoing-pen-tongue",name:"残响笔舌",rarity:"普通",price:62,tags:["build","card-sequence","attack"],primaryMechanic:"card-sequence",description:"同回合使用三种不同标签的卡牌后强化己方书灵。"},
    {id:"countercurrent-ink-pump",name:"逆流墨泵",rarity:"罕见",price:86,tags:["combat","well","ink","attack"],primaryMechanic:"well-control",description:"首次占领不同墨井时获得墨水并强化附近书灵。"},
    {id:"glass-binding-needle",name:"玻璃装订针",rarity:"罕见",price:84,tags:["build","sacrifice","summon","attack","shield"],primaryMechanic:"sacrifice-summon",description:"主动牺牲书灵后强化下一次召唤。"},
    {id:"blank-page-incubator",name:"空页孵化匣",rarity:"罕见",price:88,tags:["combat","summon","swarm","attack"],primaryMechanic:"summon-variety",description:"召唤不同书灵后孵化一只扩张型空页幼体。"},
    {id:"silent-calibration-ring",name:"静默校准环",rarity:"罕见",price:82,tags:["combat","frenzy","card-cost","summon","attack"],primaryMechanic:"frenzy-tempo",description:"狂热期间降低严格优先级出牌的费用并强化召唤。"},
    {id:"triune-astrolabe",name:"三联星盘",rarity:"罕见",price:85,tags:["route","build","choice","combat"],primaryMechanic:"route-calibration",description:"完成三种节点后为下一场战斗选择一项校准。"},
    {id:"rain-eroded-dial",name:"雨蚀刻度盘",rarity:"普通",price:64,tags:["combat","area","paint","attack","crystal"],primaryMechanic:"large-area",description:"大面积区域效果会短暂强化区域内的己方书灵。"},
    {id:"broken-string-baton",name:"断弦指挥棒",rarity:"罕见",price:87,tags:["combat","policy","summon","attack"],primaryMechanic:"policy-variety",description:"场上采用不同书灵行动逻辑时获得编队强化。"},
    {id:"final-page-embers",name:"终页余烬",rarity:"塔心",price:0,tags:["combat","sacrifice","summon","scaling","attack"],primaryMechanic:"death-scaling",description:"初始书灵减攻，离场书灵化作余烬强化之后的召唤。"}
  ].map(definition=>Object.freeze({
    ...definition,activeTags:[],unique:true,maxLevel:1,plannedMaxLevel:definition.rarity==="塔心"?1:3,
    acquisition:[],enabled:false,artifactRulesVersion:2,powerBudget:definition.rarity==="塔心"?3.2:definition.rarity==="罕见"?1.7:.85,
    effect:Object.freeze({}),hooks:Object.freeze({}),
    art:Object.freeze({asset:`images/relics/v031/${definition.id}.png`}),release:"v0.3.3"
  })));

  const skillArtifacts=Object.freeze([
    {
      id:"stormglass-feather-vial",name:"风刻储羽瓶",skillRole:"sina",rarity:"罕见",price:92,
      description:"把「起风」留下的飞行轨迹收进瓶中，并在回航时释放。",
      levelDescriptions:[
        "由「起风」升空的书灵获得1层护盾。",
        "保留I级效果；由「起风」升空的书灵降落时额外铺出4U²己方墨迹。",
        "降落铺墨提高到6U²；每场第一次使用「起风」时，目标再获得1层护盾。"
      ]
    },
    {
      id:"annotated-crystal-lens",name:"批注晶镜",skillRole:"fine",rarity:"罕见",price:94,
      description:"把精读批注投射到原有页边之外，并加厚区域内的防护。",
      levelDescriptions:[
        "「精读」半径额外增加0.25U。",
        "半径增量提高到0.4U；「精读」为接触区域的己方书灵额外提供1层护盾。",
        "半径增量提高到0.5U；每场第一次使用「精读」后，技能冷却立即减少1回合。"
      ]
    },
    {
      id:"parallel-archive-core",name:"并行归档核",skillRole:"20735",rarity:"罕见",price:96,
      description:"为归档技能增加独立校验栈，并为超频旁路接入更快的冷却回路。",
      levelDescriptions:[
        "由角色技能归档的卡牌初始等待减少1回合，最低为1；选择「超频旁路」时，「超频归档」冷却减少1回合。",
        "保留I级效果；技能归档牌成功发动时获得1墨水。",
        "保留II级效果；每场第一次普通归档完成后不结束行动。"
      ]
    },
    {
      id:"marionette-encore-bell",name:"返场牵线铃",skillRole:"alisa",rarity:"罕见",price:93,
      description:"铃声让牵丝戏的假人获得更长的警戒线与一次返场机会。",
      levelDescriptions:[
        "由「牵丝戏」放置的提线假人获得1层护盾。",
        "保留I级效果；这些假人的触发距离增加0.35U。",
        "保留II级效果；每场第一次使用「牵丝戏」时，在相邻合法位置额外放置1个提线假人。"
      ]
    }
  ].map(definition=>Object.freeze({
    ...definition,roleTags:Object.freeze([definition.skillRole]),tags:Object.freeze(["combat","skill",definition.skillRole]),
    activeTags:Object.freeze(["combat","skill"]),primaryMechanic:`role-skill-${definition.skillRole}`,
    acquisition:Object.freeze(["boss"]),requiredFacility:Object.freeze({id:"aetherRefinery",level:4}),
    unique:true,maxLevel:3,enabled:true,artifactRulesVersion:4,powerBudget:1.75,
    effect:Object.freeze({}),hooks:Object.freeze({}),release:"v0.3.4",
    art:Object.freeze({asset:`images/relics/v034/${definition.id}.png`}),
    levelDescriptions:Object.freeze(definition.levelDescriptions)
  })));

  const levelDescriptionsV032=Object.freeze({
    "shed-cage-key":Object.freeze(["敌方半场生成 1 只扰边墨兽，清除 12U 敌方墨迹前不争抢物品。","墨兽获得 1 层护盾，争抢阈值提高到 18U。","墨兽首次清除 12U 敌方墨迹时获得 1 墨水。"]),
    "torn-page-counter":Object.freeze(["待触发临时物品上限 +1；首次消耗物品获得 1 墨水。","首次消耗后，下一件物品刷新等待额外缩短 1 回合。","每场前两次消耗物品都获得 1 墨水。"]),
    "sealed-blue-vial":Object.freeze(["开局在玩家半场边缘生成需占领 3 回合的墨瓶。","专属墨瓶的占领需求降为 2 回合。","消耗专属墨瓶时额外获得 1 墨水。"]),
    "rewind-tower-clock":Object.freeze(["临时物品刷新间隔 -1 回合，上限 +1。","每场第一次随机刷新数量 +1，仍受上限限制。","首次消耗物品后，下一次刷新等待固定为 1 回合。"]),
    "blank-manifest":Object.freeze(["每场第一次随机刷新固定包含复印机。","固定复印机的占领需求 -1，最低 2 回合。","其生成的第一张临时复制卡首次使用费用 -1 墨水。"]),
    "boundary-ruler":Object.freeze(["玩家书灵首次开始占领物品时需求 -1，最低 2。","每场前两次开始占领都享受该效果。","玩家所有物品占领需求 -1，最低 1。"]),
    "double-sided-rain-tag":Object.freeze(["奇数次刷新时，第一件物品靠近当前劣势方边界。","玩家为劣势方时，该物品占领需求 -1，最低 2。","敌方首次消耗被标记物品时，玩家获得 1 墨水。"]),
    "black-iron-recycling-voucher":Object.freeze(["非 Boss 战跳过卡牌奖励额外获得 12 塔币。","额外获得 16 塔币。","额外获得 20 塔币。"]),
    "misaligned-star-nail":Object.freeze(["每层完成 3 种节点后揭示 1 条隐藏边及终点类型。","同时完整揭示当前分支之后两列的类型与连线。","每层一次，可连接下一列相邻轨道的合法节点。"]),
    "tea-warmth-aftertime":Object.freeze(["首次选择非整理休整时获得 15 塔币，下一战开局墨水与上限各 +1。","改为 20 塔币，下一战开局墨水与上限各 +2。","该次休整的遗珍校准费用再降低 15 塔币。"]),
    "reverse-price-tag":Object.freeze(["每个商店第一件遗珍价格 -20 塔币。","折扣提高到 26 塔币。","折扣提高到 30；购入后下一次遗珍校准再减 10 塔币。"]),
    "standingless-ticket-stub":Object.freeze(["每层首次放弃事件卡牌获得 12 塔币；本局首次另得 1 残页。","塔币提高到 16，并揭示下一未解析事件类型。","塔币提高到 20；无未来事件时改为揭示隐藏边。"]),
    "cold-start-pick":Object.freeze(["初始墨水上限 +2；开局墨水与上限各 +1；第 4 个玩家回合撤销前 2 点临时上限。","改为第 5 个玩家回合撤销。","2 点临时上限不再撤销，开局墨水与上限仍各 +1。"]),
    "frosted-prism":Object.freeze(["胜利且本次完成至少 3 个不同事件时，额外获得 1 次记忆回想。","额外记忆回想提高到 2 次。","额外记忆回想提高到 3 次。"]),
    "unsigned-plinth":Object.freeze(["不向永久卡组加入新牌时：战斗开局墨水与上限各 +2、跳过普通奖励 +8 塔币；以此条件击败最终 Boss 额外获得 25 存在锚点。","开局墨水与上限提高到各 +3、跳过奖励提高到 +12、最终结算提高到 +35。","开局墨水与上限提高到各 +4、跳过奖励提高到 +16、最终结算提高到 +50。"])
  });

  const levelDescriptionsV033=Object.freeze({
    "thread-compass":["显示之后两列的节点类型和实际连线；每层首次三路岔口额外揭示1条隐藏边。","可见范围提高到三列，并显示高危战斗的强化协议轮廓。","可预览可见节点的基础奖励，确认前不锁定路线。"],
    "sealed-ink-vial":["每场开局墨水与上限各+2。","每场开局墨水与上限各+3。","开局墨水与上限各+3；首次卡牌召唤的非复制书灵攻击力+0.1。"],
    "brass-card-knife":["商店「卡页整理」服务的塔币价格降低15；通过休整移除卡牌后，下一战首个己方书灵攻击力+0.2。","商店「卡页整理」服务的塔币价格降低20；磨锋作用于下一战前两个己方书灵。","商店「卡页整理」服务的塔币价格降低20；磨锋作用于三名初始书灵和首次卡牌召唤的书灵。"],
    "memory-lens":["完成3种事件后，胜利结算额外获得1次记忆回想。","完成3种事件后，胜利结算额外获得1次记忆回想。","完成3种事件后，胜利结算额外获得1次记忆回想。"],
    "anchor-nail":["连续1个己方回合未移动获得1层锚定：攻击力+0.1，最多3层。","锚定上限提高到5层。","每层攻击力+0.2，最多3层；首次满层获得1层护盾。"],
    "crystal-ruler":["己方结晶上的己方书灵攻击力+0.2。","结晶区域攻击加成提高到+0.3。","加成提高到+0.4；首次以结晶包围占领墨井时获得1墨水。"],
    "folded-star-map":["休整选择路线测绘时获得15塔币并揭示1条隐藏边。","塔币提高到20；下一战初始书灵攻击力+0.1。","下一战初始攻击加成提高到+0.2，并显示下一战类型。"],
    "puppet-ticket":["首个复制体或临时书灵获得1层护盾和+0.3攻击力。","作用于前两个符合条件的书灵。","作用于前三个，攻击加成提高到+0.4。"],
    "archive-key":["战斗卡牌候选+1；归档3张后，下个召唤书灵攻击力+0.2。","阈值降为2，攻击加成提高到+0.3。","保留II级效果；每层首次候选可免费重掷。"],
    "aether-filter":["每回合首次主动弃牌后，本回合下个召唤书灵攻击力+0.2。","强化可保留到本轮结束。","加成提高到+0.4，每回合前两次主动弃牌均可生成。"],
    "boundary-bell":["敌方首次主动越过中线时，最近两个己方书灵攻击力+0.3一轮。","受影响书灵各获得1层护盾。","改为每轮最多触发一次。"],
    "repair-spool":["遗珍校准-15塔币；首个受伤后存活书灵攻击力+0.1。","前两个不同书灵可以触发。","所有不同书灵可触发一次，攻击加成提高到+0.2。"],
    "blank-invitation":["首张跨角色卡费用-0.5；其召唤书灵攻击力+0.3。","前两张享受减费，攻击加成提高到+0.4。","每回合首张跨角色卡减费，每场最多3次。"],
    "ink-scale":["回合结束墨水为0时，己方书灵攻击力+0.1一轮。","墨水为0或上限一半均触发，加成+0.2。","加成+0.3；下回合首张牌费用-0.5。"],
    "route-seal":["每个商店首次路线情报免费。","领取情报时额外揭示1条隐藏边。","每层首次领取后，下一战开局墨水与上限各+1。"],
    "small-defense-core":["三名初始书灵各获得1层护盾。","首次卡牌召唤获得1层护盾和+0.1攻击力。","前两次卡牌召唤获得1层护盾和+0.2攻击力。"],
    "echoing-pen-tongue":["同回合打出3种不同标签后，攻击最低的两个书灵+0.1攻击力一轮。","强化改为所有己方书灵。","攻击加成提高到+0.2。"],
    "countercurrent-ink-pump":["首次占领墨井获得1墨水，最近两个书灵攻击力+0.2。","每个不同墨井均可触发，最多2次。","最多3次，单次攻击加成提高到+0.3。"],
    "glass-binding-needle":["主动牺牲书灵后，下个召唤获得1层护盾和+0.3攻击力。","强化可存2层并保留到本轮结束。","每回合前两次牺牲均生成强化，攻击加成+0.4。"],
    "blank-page-incubator":["召唤3种不同非复制书灵后生成攻击0.4、耐久1的空页幼体。","幼体攻击0.6、耐久2。","阈值降为2；幼体攻击0.8、耐久2并获得1层护盾。"],
    "silent-calibration-ring":["狂热每回合第一张合法牌费用-0.5；首次召唤攻击力+0.2。","费用优惠作用于前两张牌。","第一张费用-1、第二张-0.5；首次召唤攻击力+0.3。"],
    "triune-astrolabe":["每层完成3种节点后，为下一战选择开局墨水与上限、初始攻击或首牌减费。","校准持续两战，第二战数值减半。","每层可选择两项不同校准，均作用于下一战。"],
    "rain-eroded-dial":["单次己方区域效果达到80U时，区域内书灵攻击力+0.2一轮。","阈值降为60U，攻击加成提高到+0.3。","保留II级效果；每场首次触发额外给予1层护盾。"],
    "broken-string-baton":["场上存在3种行动逻辑时，所有己方书灵攻击力+0.1。","2种逻辑时+0.1，4种时+0.2。","唯一使用某逻辑的书灵+0.3，其余+0.1。"],
    "final-page-embers":["初始书灵攻击力-0.2；己方书灵被击败或牺牲产生余烬，后续召唤每枚+0.2攻击力，最多+1.0。"]
  });

  const rulesV033=Object.freeze({
    "thread-compass":{hooks:{routeGenerated:{action:"revealColumns",columnsByLevel:[2,3,3]},routeNodeEnter:{action:"revealFork",once:"floor"}}},
    "sealed-ink-vial":{hooks:{battleStart:{action:"gainInk",inkByLevel:[2,3,3]},unitSummoned:{action:"firstCardSummonAttack",attackByLevel:[0,0,.1]}}},
    "brass-card-knife":{effectsByLevel:{serviceDiscount:[15,20,20]},hooks:{restResolved:{action:"primeSharpen",when:{removedCard:true}},unitSummoned:{action:"consumeSharpen",countByLevel:[1,2,4],attack:.2}}},
    "memory-lens":{maxLevel:1,hooks:{settlement:{operation:"add",value:1,when:{outcome:"victory",eventsAtLeast3:true}}}},
    "anchor-nail":{hooks:{turnStart:{action:"stationaryAnchor"},unitMoved:{action:"clearAnchor"},unitStatsResolved:{action:"anchorAttack"}}},
    "crystal-ruler":{hooks:{unitStatsResolved:{action:"crystalAttack",attackByLevel:[.2,.3,.4]},wellControlChanged:{action:"crystalWellInk",minimumLevel:3,once:"battle"}}},
    "folded-star-map":{hooks:{restResolved:{action:"routeSurvey",currencyByLevel:[15,20,20],attackByLevel:[0,.1,.2],when:{choice:"scout"}}}},
    "puppet-ticket":{hooks:{unitSummoned:{action:"temporarySummonBuff",usesByLevel:[1,2,3],attackByLevel:[.3,.3,.4],shield:1}}},
    "archive-key":{effectsByLevel:{rewardCardExtra:[1,1,1]},hooks:{cardArchived:{action:"archiveKey",thresholdByLevel:[3,2,2],attackByLevel:[.2,.3,.3]},unitSummoned:{action:"consumeArchiveKey"}}},
    "aether-filter":{hooks:{cardDiscarded:{action:"discardCharge",usesByLevel:[1,1,2]},unitSummoned:{action:"consumeDiscardCharge",attackByLevel:[.2,.2,.4]},turnEnd:{action:"expireDiscardCharge"}}},
    "boundary-bell":{hooks:{unitMoved:{action:"boundaryAlarm",shieldByLevel:[0,1,1],onceByLevel:["battle","battle","round"]},unitStatsResolved:{action:"boundaryAttack"}}},
    "repair-spool":{effectsByLevel:{artifactUpgradeDiscount:[15,15,15]},hooks:{unitDamaged:{action:"survivalAttack",usesByLevel:[1,2,99],attackByLevel:[.1,.1,.2]}}},
    "blank-invitation":{hooks:{cardCostResolved:{action:"offRoleDiscount",discount:.5,usesByLevel:[1,2,3]},unitSummoned:{action:"offRoleSummon",attackByLevel:[.3,.4,.4]}}},
    "ink-scale":{hooks:{turnEnd:{action:"inkBalance",attackByLevel:[.1,.2,.3]},cardCostResolved:{action:"balanceDiscount",minimumLevel:3,discount:.5}}},
    "route-seal":{hooks:{shopGenerated:{action:"freeRouteIntel"},routeGenerated:{action:"extraIntelEdge",minimumLevel:2},battleStart:{action:"consumeWaxInk",minimumLevel:3}}},
    "small-defense-core":{hooks:{battleStart:{action:"initialShield",shield:1},unitSummoned:{action:"cardSummonDefense",usesByLevel:[0,1,2],attackByLevel:[0,.1,.2],shield:1}}},
    "echoing-pen-tongue":{hooks:{cardPlayed:{action:"tagSequence",attackByLevel:[.1,.1,.2],allAtLevel:2},turnEnd:{action:"expireTagSequence"}}},
    "countercurrent-ink-pump":{hooks:{wellControlChanged:{action:"wellPump",usesByLevel:[1,2,3],attackByLevel:[.2,.2,.3]}}},
    "glass-binding-needle":{hooks:{unitRemoved:{action:"sacrificeNeedle",attackByLevel:[.3,.3,.4],capacityByLevel:[1,2,2]},unitSummoned:{action:"consumeNeedle"},turnEnd:{action:"expireNeedle",minimumLevel:1}}},
    "blank-page-incubator":{hooks:{unitSummoned:{action:"incubate",thresholdByLevel:[3,3,2]}}},
    "silent-calibration-ring":{hooks:{cardCostResolved:{action:"frenzyDiscount"},cardPlayed:{action:"countFrenzyPlay"},unitSummoned:{action:"frenzySummon",attackByLevel:[.2,.2,.3]}}},
    "triune-astrolabe":{hooks:{routeNodeComplete:{action:"offerCalibration",differentTypes:3},battleStart:{action:"applyCalibration"}}},
    "rain-eroded-dial":{hooks:{continuousAreaResolved:{action:"areaAttack",thresholdByLevel:[80,60,60],attackByLevel:[.2,.3,.3],shieldAtLevel:3}}},
    "broken-string-baton":{hooks:{unitStatsResolved:{action:"policyFormation"}}},
    "final-page-embers":{maxLevel:1,hooks:{battleStart:{action:"initialEmberPenalty"},unitRemoved:{action:"gainEmber"},unitSummoned:{action:"emberSummon"}}}
  });

  function decorate(definition){
    const meta=metadata[definition.id]||{};
    const rule=rulesV033[definition.id]||{};
    const rarity=meta.rarity||definition.rarity||"普通";
    const activeTags=Object.freeze([...(meta.activeTags||meta.tags||definition.activeTags||definition.tags||[])]);
    const tags=Object.freeze([...(meta.tags||definition.tags||activeTags)]);
    const acquisition=Object.freeze([...(meta.acquisition||definition.acquisition||
      (rarity==="普通"?["start","shop","event","anchor"]:rarity==="罕见"?["shop","event","elite","boss"]:["special"]))]);
    const poolGroup=meta.poolGroup||"standard";
    return Object.freeze({
      ...definition,...meta,...rule,rarity,tags,activeTags,acquisition,enabled:meta.enabled!==false,
      maxLevel:rule.maxLevel||3,
      levelDescriptions:Object.freeze(levelDescriptionsV033[definition.id]||levelDescriptionsV032[definition.id]||definition.levelDescriptions||[]),
      effectsByLevel:rule.effectsByLevel||definition.effectsByLevel||null,effect:Object.freeze(rule.effect||{}),
      hooks:Object.freeze(rule.hooks||definition.hooks||{}),plannedMaxLevel:rule.maxLevel||3,artifactRulesVersion:3,
      powerBudget:meta.powerBudget||(rarity==="塔心"?3:rarity==="罕见"?1.65:.85),
      sourceRecord:meta.sourceRecord||(definition.rarity==="旧藏"?"旧藏":null),
      poolGroup,classification:poolGroup==="remembrance"?"追忆":poolGroup==="flaw"?"瑕疵":rarity,
      combatEligible:activeTags.some(tag=>["combat","build","map-item"].includes(tag))
    });
  }

  function build(existing){return Object.freeze([...existing,...newArtifacts,...skillArtifacts].map(decorate));}

  global.GameArtifactCatalogV031=Object.freeze({metadata,newArtifacts,skillArtifacts,levelDescriptionsV032,levelDescriptionsV033,rulesV033,decorate,build});
})(typeof window==="undefined"?globalThis:window);
