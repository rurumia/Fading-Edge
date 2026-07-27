(function registerOuterLoopContent(global) {
  "use strict";

  const facilities = Object.freeze([
    {
      id:"centralHall",name:"中央大厅",asset:"images/outer-loop/facility-central-hall.png",maxLevel:4,
      costs:[0,60,120,200,300],
      levels:["恢复出发与状态总览","开放人物调度台","开放项目与访客调度","完成塔内统一调度"]
    },
    {
      id:"battleSandbox",name:"战场沙盘",asset:"images/outer-loop/facility-battle-sandbox.png",maxLevel:4,
      costs:[0,70,130,210,320],
      levels:["保存最近战斗记录","开放失败分析","开放敌方图鉴","开放 seed 回看"]
    },
    {
      id:"aetherRefinery",name:"以太提炼室",asset:"images/outer-loop/facility-aether-refinery.png",maxLevel:4,
      costs:[0,60,140,220,340],
      levels:["开放第一项角色技能校准","开放第二项角色技能校准","开放第三项角色技能校准","开放 Boss 技能遗珍提取"]
    },
    {
      id:"astralObservatory",name:"星图观测台",asset:"images/outer-loop/facility-astral-observatory.png",maxLevel:4,
      costs:[0,80,150,240,360],
      levels:["显示下一列路线","显示完整幕路线","开放难度覆写","开放每周挑战"]
    },
    {
      id:"boundaryDefense",name:"边界防御室",asset:"images/outer-loop/facility-boundary-defense.png",maxLevel:4,
      costs:[0,90,160,260,380],
      levels:["启用基础安全协议","开放联合复核","开放冲突检查","完成塔界稳定验证"]
    }
  ]);

  const protocols = Object.freeze([
    {id:"observer",role:"common",name:"稳定观测",description:"使用标准战斗规则完成本次观测。",effect:{}},
    {id:"tailwind-chart",role:"sina",name:"顺风星图",description:"每场战斗开始时获得 3 墨水，并同步提高 3 墨水上限。",effect:{startInk:3}},
    {id:"cloud-anchor",role:"sina",name:"云端锚定",description:"初始墨水上限提高 2。",effect:{initialCap:2}},
    {id:"return-current",role:"sina",name:"归航气流",description:"跳过战斗奖励时额外获得 15 塔币。",effect:{skipRewardCurrency:15}},
    {id:"crystalline-margin",role:"fine",name:"结晶页边",description:"每场战斗开始时获得 1 层护盾储备。",effect:{openingShield:1}},
    {id:"measured-defense",role:"fine",name:"测定防线",description:"精英战额外奖励 20 塔币。",effect:{eliteCurrency:20}},
    {id:"xilu-interface",role:"fine",name:"边界记录",description:"事件获得的研究资料增加 1。",effect:{researchBonus:1}},
    {id:"scheduled-archive",role:"20735",name:"预定归档",description:"每场战斗开始时获得 2 墨水，并同步提高 2 墨水上限。",effect:{startInk:2}},
    {id:"recovery-loop",role:"20735",name:"回收循环",description:"商店卡牌价格降低 10%。",effect:{shopDiscount:.1}},
    {id:"cold-start",role:"20735",name:"冷启动",description:"初始墨水上限提高 3。",effect:{initialCap:3}},
    {id:"hidden-thread",role:"alisa",name:"隐线开场",description:"每场战斗开始时获得 3 墨水，并同步提高 3 墨水上限。",effect:{startInk:3}},
    {id:"venom-ledger",role:"alisa",name:"毒液账本",description:"事件塔币收益提高 20%。",effect:{eventCurrencyMultiplier:1.2}},
    {id:"encore-puppet",role:"alisa",name:"返场人偶",description:"战斗奖励跳过时获得一件锚印遗珍的升级机会。",effect:{skipArtifactUpgrade:1}}
  ]);

  const legacyArtifacts = [
    ["thread-compass","丝线罗盘","路线情报会显示下一列的具体节点。",55,{routeReveal:1}],
    ["sealed-ink-vial","封口墨瓶","每场战斗开始时获得 2 墨水，并同步提高 2 墨水上限。",60,{startInk:2}],
    ["brass-card-knife","黄铜裁页刀","商店「卡页整理」服务的塔币价格降低 15。",50,{serviceDiscount:15}],
    ["memory-lens","记忆透镜","观测结算时额外获得 1 记忆回想。",75,{memoryGain:1}],
    ["anchor-nail","锚定长钉","观测结算获得的存在锚点提高 15%。",80,{anchorMultiplier:1.15}],
    ["crystal-ruler","结晶标尺","精英战奖励额外增加 15 塔币。",65,{eliteCurrency:15}],
    ["folded-star-map","折叠星图","休整的路线校准额外获得 15 塔币。",55,{restCurrency:15}],
    ["puppet-ticket","无座戏票","普通战奖励额外增加 8 塔币。",45,{battleCurrency:8}],
    ["archive-key","归档铜钥","战斗奖励额外展示 1 张牌。",70,{rewardCardExtra:1}],
    ["aether-filter","以太滤片","事件塔币收益提高 10%。",60,{eventCurrencyMultiplier:1.1}],
    ["boundary-bell","边界警铃","每场战斗初始墨水上限提高 2。",60,{initialCap:2}],
    ["repair-spool","修补线轴","锚印遗珍升级费用降低 15 塔币。",50,{artifactUpgradeDiscount:15}],
    ["blank-invitation","空白请柬","角色内容出现时额外获得 1 研究资料。",65,{dialogueResearch:1}],
    ["ink-scale","墨水天平","跳过战斗奖励时多获得 10 塔币。",55,{skipRewardCurrency:10}],
    ["route-seal","路线封蜡","商店路线情报免费。",50,{freeRouteIntel:1}],
    ["small-defense-core","微型防御核","每场战斗的三名初始书灵各获得 1 层护盾。",90,{openingShield:1}]
  ].map((entry,index)=>Object.freeze({
    id:entry[0],name:entry[1],description:entry[2],price:entry[3],effect:Object.freeze(entry[4]),
    unique:true,maxLevel:3,rarity:"旧藏",art:{sheet:"images/outer-loop/artifacts-atlas.png",index,total:16}
  }));

  const v027Artifacts = [
    {
      id:"shed-cage-key",name:"褪笼铜钥",rarity:"罕见",price:82,
      description:"开场在敌方半场放出扰边墨兽；校准后获得护盾与清色回墨。",
      acquisition:["elite","event","boss"],hooks:{
        battleStart:{action:"spawnNeutralBeast",owner:"player",bossEnemyDistance:3,shieldByLevel:[0,1,1],clearThresholdByLevel:[12,18,12]},
        territoryPainted:{action:"beastClearInk",thresholdByLevel:[12,18,12],inkByLevel:[0,0,1],once:"battle"}
      }
    },
    {
      id:"torn-page-counter",name:"裂页计数器",rarity:"普通",price:58,
      description:"待触发临时物品上限 +1；玩家消耗物品后获得墨水。",
      acquisition:["start","shop","event","anchor"],hooks:{
        temporaryItemCap:{operation:"add",value:1},
        temporaryItemConsumed:{action:"gainInk",inkByLevel:[1,1,1],usesByLevel:[1,1,2],nextIntervalDeltaByLevel:[0,-1,-1],owner:1}
      }
    },
    {
      id:"sealed-blue-vial",name:"封口蓝瓶",rarity:"普通",price:62,
      description:"开场在玩家半场边缘生成专属墨瓶；校准后更快占领并额外回墨。",
      acquisition:["start","shop","event","anchor"],hooks:{
        temporaryItemOpeningSpawn:{typeId:"ink-bottle",count:1,half:"player",position:"edge",requiredByLevel:[3,2,2],mark:"sealed-blue-vial"},
        temporaryItemConsumed:{action:"gainInk",inkByLevel:[0,0,1],usesByLevel:[0,0,1],when:{owner:1,typeId:"ink-bottle",mark:"sealed-blue-vial"}}
      }
    },
    {
      id:"rewind-tower-clock",name:"倒拨塔钟",rarity:"罕见",price:88,
      description:"刷新间隔 -1、上限 +1；校准后提高首次刷新密度。",
      acquisition:["elite","event"],hooks:{
        temporaryItemSchedule:{operation:"add",value:-1},temporaryItemCap:{operation:"add",value:1},
        temporaryItemCount:{operation:"add",levelValues:[0,1,1],when:{firstRandomSpawn:true}},
        temporaryItemConsumed:{action:"setNextInterval",interval:1,usesByLevel:[0,0,1],minimumLevel:3,when:{owner:1}}
      }
    },
    {
      id:"blank-manifest",name:"空白货单",rarity:"罕见",price:86,
      description:"首次随机刷新固定包含复印机；校准后降低占领与首张复制卡费用。",
      acquisition:["shop","event","boss"],hooks:{
        temporaryItemPool:{fixedTypeId:"copier",fixedCount:1,once:"battle",mark:"blank-manifest"},
        temporaryItemClaim:{action:"reduceRequired",value:-1,min:2,minimumLevel:2,when:{phase:"begin",typeId:"copier",mark:"blank-manifest"}},
        cardCostResolved:{operation:"add",value:-1,minimumLevel:3,once:"battle",when:{temporaryCopy:true,copySource:"blank-manifest"}}
      }
    },
    {
      id:"boundary-ruler",name:"边界量尺",rarity:"罕见",price:84,
      description:"玩家书灵每场第一次开始占领临时物品时，所需回合减少 1，最低为 2。",
      acquisition:["elite","event","boss"],hooks:{temporaryItemClaim:{action:"reduceRequired",value:-1,minByLevel:[2,2,1],usesByLevel:[1,2,999],when:{phase:"begin",owner:1}}}
    },
    {
      id:"double-sided-rain-tag",name:"双面雨签",rarity:"普通",price:56,
      description:"奇数次刷新将首件物品放到劣势方边界；校准后提供追赶收益。",
      acquisition:["start","shop","event","anchor"],hooks:{
        temporaryItemPlacement:{half:"disadvantaged",position:"center",applyTo:"first",mark:"double-sided-rain-tag",when:{odd:true}},
        temporaryItemClaim:{action:"reduceRequired",value:-1,min:2,minimumLevel:2,when:{phase:"begin",owner:1,markedBy:"double-sided-rain-tag",playerDisadvantaged:true}},
        temporaryItemConsumed:{action:"gainInk",ink:1,usesByLevel:[0,0,1],minimumLevel:3,when:{owner:2,mark:"double-sided-rain-tag"}}
      }
    },
    {
      id:"black-iron-recycling-voucher",name:"黑铁回收券",rarity:"普通",price:54,
      description:"非 Boss 战第一次跳过卡牌奖励时，额外获得 12 塔币。",
      acquisition:["start","reward","shop","event"],hooks:{rewardClaimed:{operation:"add",levelValues:[12,16,20],when:{choice:"skip",boss:false}}}
    }
  ].map(definition=>Object.freeze({
    ...definition,unique:true,maxLevel:3,v027:true,effect:Object.freeze(definition.effect||{}),
    hooks:Object.freeze(definition.hooks),art:Object.freeze({asset:`images/relics/v027/${definition.id}.png`})
  }));

  const v028Artifacts = [
    {
      id:"misaligned-star-nail",name:"错位星钉",rarity:"罕见",price:80,
      description:"每完成 3 种不同类型的路线节点，额外揭示下一列的一个节点；每幕一次。",
      acquisition:["event","commission"],hooks:{routeNodeComplete:{action:"revealNextNode",differentTypes:3,revealColumnsByLevel:[1,2,2],canAddEdgeAtLevel:3,once:"floor"},routeGenerated:{action:"markHiddenEdge"}}
    },
    {
      id:"tea-warmth-aftertime",name:"茶温余刻",rarity:"普通",price:57,
      description:"每次观测第一次选择非整理卡页的休整时，获得 15 塔币；下一战开局墨水与上限同时提高。",
      acquisition:["start","shop","event","rest"],hooks:{restResolved:{operation:"add",levelValues:[15,20,20],action:"primeNextBattleInk",inkByLevel:[1,2,2],calibrationDiscountByLevel:[0,0,15],when:{removedCard:false,first:true},once:"observation"},battleStart:{action:"consumePrimedInk"}}
    },
    {
      id:"reverse-price-tag",name:"倒写价签",rarity:"罕见",price:84,
      description:"每个商店的第一件锚印遗珍便宜 20 塔币；购入后本店失效。",
      acquisition:["elite","event"],hooks:{shopGenerated:{action:"discountFirstArtifact",levelValues:[20,26,30]},shopPurchase:{action:"consumeShopDiscount",calibrationDiscountByLevel:[0,0,10],when:{itemType:"artifact"}}}
    },
    {
      id:"standingless-ticket-stub",name:"无座票根",rarity:"普通",price:55,
      description:"每层第一次放弃事件卡牌收益时获得塔币，本局第一次额外获得残页。",
      acquisition:["start","event"],hooks:{eventResolved:{action:"forfeitReward",currencyByLevel:[12,16,20],fragment:1,once:"floor",when:{forfeitCard:true}}}
    },
    {
      id:"cold-start-pick",name:"冷启动拨片",rarity:"罕见",price:78,
      description:"初始墨水上限 +2；开局获得 1 墨水并同步再提高 1 墨水上限；校准可延后或取消回收。",
      acquisition:["elite","shop","boss"],hooks:{battleSetup:{operation:"add",value:2},battleStart:{action:"gainInk",ink:1},turnStart:{action:"revokeTemporaryCap",turnByLevel:[4,5,0],value:-2,when:{owner:1}}}
    },
    {
      id:"frosted-prism",name:"雾面棱镜",rarity:"罕见",price:88,
      description:"观测胜利且完成至少 3 个事件时，额外获得 1 次记忆回想。",
      acquisition:["narrative","settlement"],hooks:{settlement:{operation:"add",levelValues:[1,2,3],once:"observation",when:{outcome:"victory",eventsAtLeast3:true}}}
    },
    {
      id:"unsigned-plinth",name:"未署名基座",rarity:"罕见",price:90,
      description:"记录出发时的卡组；卡组未增加时，开局墨水与上限同时提高；击败 Boss 额外获得存在锚点。",
      acquisition:["special"],hooks:{observationStart:{action:"snapshotDeck",once:"observation"},battleStart:{action:"gainInk",valueByLevel:[2,3,4],when:{deckUnchanged:true}},rewardClaimed:{operation:"add",levelValues:[8,12,16],when:{choice:"skip",boss:false,deckUnchanged:true}},battleEnd:{operation:"add",levelValues:[25,35,50],when:{boss:true,won:true,deckUnchanged:true}}}
    }
  ].map(definition=>Object.freeze({
    ...definition,unique:true,maxLevel:3,v028:true,effect:Object.freeze(definition.effect||{}),
    hooks:Object.freeze(definition.hooks),art:Object.freeze({asset:`images/relics/v028/${definition.id}.png`})
  }));

  const artifactDefinitions=[...legacyArtifacts,...v027Artifacts,...v028Artifacts];
  const artifacts = global.GameArtifactCatalogV031
    ? global.GameArtifactCatalogV031.build(artifactDefinitions)
    : Object.freeze(artifactDefinitions);

  const genericEventSeeds = [
    ["faded-margin","褪色页边","一段未被塔承认的批注仍在发亮。"],
    ["broken-index","断裂索引","错误索引把两段互不相干的记录缝在了一起。"],
    ["quiet-well","沉默墨井","井口没有倒影，只有尚未被使用的墨水气味。"],
    ["borrowed-script","借来的笔迹","陌生笔迹正试图模仿你的书写习惯。"],
    ["anchor-dust","锚点余尘","稳定现实后的余尘落在卷轴边缘。"],
    ["unwritten-door","未写之门","门后没有房间，只有一个可以被改写的选择。"],
    ["hollow-clock","空心塔钟","没有指针的塔钟仍按陌生节律敲响。"],
    ["drifting-shelf","漂移书架","一排书架沿着不存在的轨道缓慢迁移。"],
    ["ink-moth","食墨蛾群","蛾翼正在吞食一段过度浓重的旧记录。"],
    ["mirror-footnote","镜中脚注","镜面倒映出一条你尚未选择的脚注。"],
    ["cold-lantern","冷焰提灯","提灯的火焰只照亮被隐藏的路线接缝。"],
    ["sealed-window","封死的窗","窗外不是天空，而是另一张未展开的卷轴。"],
    ["lost-catalogue","失物目录","目录列出了尚未进入法师塔的物件。"],
    ["paper-rain","纸页雨","空白卡页像雨一样落进无底回廊。"],
    ["misplaced-shadow","错位影子","你的影子比你提前一步站在门边。"],
    ["silent-audience","沉默观众席","无人的座椅上留下刚被撕下的票根。"],
    ["cracked-measure","裂纹量尺","量尺上的每个刻度都指向不同边界。"],
    ["unclaimed-parcel","无人认领包裹","包裹来自塔尚未建立的楼层。"],
    ["black-tea-ring","黑茶渍","杯底的环形茶渍正在缓慢扩张成地图。"],
    ["folded-stair","折叠楼梯","楼梯被压成一页，可以带走，也可以展开。"],
    ["echoing-key","回声钥匙","钥匙每次落下都会开启另一扇门的回声。"],
    ["pale-thread","苍白丝线","一根不属于阿丽莎的丝线穿过走廊。"],
    ["defense-sample","防御样本","没有署名的封条包裹着一块虚无边界样本。"],
    ["foundation-draft","基座草稿","一座空白基座只有尺寸，没有结构和名称。"],
    ["upside-down-map","倒置星图","星图把已经走过的路线画在尚未抵达的一侧。"],
    ["dry-ink-river","干涸墨河","河床残留的墨痕仍在计算一条旧的流向。"],
    ["nameless-seal","无名印章","印章能够确认记录，却拒绝留下任何署名。"],
    ["glass-page","玻璃书页","透明书页叠在现实上，标出几处尚未发生的裂纹。"],
    ["delayed-bell","迟到钟声","钟声比敲击晚了整整一段路线才抵达这里。"],
    ["empty-annotation","空批注框","批注框已经划好边界，只等待有人决定什么不该写入。"],
    ["returning-envelope","退回信封","信封盖着法师塔自己的退件章，寄出日期却仍是空白。"],
    ["split-compass","分岔罗盘","两根指针分别指向最安全与最诚实的方向。"],
    ["quiet-stage-light","静默舞台灯","没有演员的舞台灯正精确追踪每一次路线选择。"],
    ["borrowed-boundary","借用边界","一段外部防线暂时接在塔墙上，权限标记清晰可见。"],
    ["erased-price-tag","擦除价签","价签上的数字被反复擦除，只剩交换发生过的压痕。"],
    ["stalled-elevator","停驻升降台","升降台停在两个尚未建成的楼层之间。"],
    ["double-bookmark","双重书签","同一页被两个来自不同时间的书签同时标记。"],
    ["warm-archive-box","温热档案盒","封存已久的档案盒仍像刚被某人放下一样温热。"],
    ["unfinished-circle","未闭合圆环","地上的墨环只缺最后一笔，但闭合后会改变出口。"],
    ["tower-heart-echo","塔心回声","基座方向传来稳定回声，却没有任何机器已经启动。"]
  ];

  function genericChoices(index) {
    const cost=10+(index%4)*5,reward=28+(index%5)*4;
    return [
      {label:"支付塔币稳定记录",detail:`消耗 ${cost} 塔币，取得一件锚印遗珍。`,cost:{currency:cost},effect:{artifact:true}},
      {label:"裁去一张卡页",detail:`精简一张牌并获得 ${reward} 塔币。`,cost:{removeCard:1},effect:{currency:reward,removeCard:true}}
    ];
  }

  const genericEvents = genericEventSeeds.map((seed,index)=>Object.freeze({
    id:seed[0],title:seed[1],copy:seed[2],scope:"generic",choices:Object.freeze(genericChoices(index))
  }));

  const roleEventSeeds = Object.freeze({
    sina:[
      ["sina-crosswind","横风门廊","茜娜发现一条只在逆风中存在的外部通道。"],
      ["sina-feather-route","失重羽路","羽毛在半空排列出一条危险捷径。"],
      ["sina-sky-window","天穹窗","封闭塔窗短暂接入了高空航路。"],
      ["sina-return-signal","归航信号","远方传来只有茜娜能辨认的风压信号。"]
    ],
    fine:[
      ["fine-xilu-sample","封存样本","菲涅要求先登记样本边界，再开始后续测量。"],
      ["fine-defense-review","防御复核","临时防线出现了一个可控但值得记录的漏洞。"],
      ["fine-third-brain","陌生格式","研究终端收到一份尚未识别来源的加密报告。"],
      ["fine-void-question","虚无问题","菲涅把好奇心写进了正式防御评估的附录。"]
    ],
    "20735":[
      ["20735-orphan-task","孤立任务","一条没有上级流程的任务仍在等待执行。"],
      ["20735-recovery-queue","恢复队列","20735 找到一批可以安全重放的失败操作。"],
      ["20735-scheduler-gap","调度空隙","自动流程中留下了恰好容纳一次人工判断的空档。"],
      ["20735-cold-log","冷日志","一段日志记录了塔从零开始前的绝对空白。"]
    ],
    alisa:[
      ["alisa-empty-stage","空舞台","阿丽莎坚持先确认观众是谁，再决定牵动哪根丝线。"],
      ["alisa-trap-rehearsal","陷阱彩排","一场不会伤人的彩排暴露了路线的薄弱处。"],
      ["alisa-puppet-witness","人偶证词","没有嘴的人偶保存着比语言更准确的动作。"],
      ["alisa-last-ticket","最后一张票","票面没有返场字样，只写着下一幕的座位。"]
    ]
  });

  const roleEvents = Object.freeze(Object.entries(roleEventSeeds).flatMap(([role,seeds])=>
    seeds.map((seed,index)=>Object.freeze({
      id:seed[0],title:seed[1],copy:seed[2],scope:"role",role,
      choices:Object.freeze([
        {label:"投入一次角色判断",detail:"获得 1 研究资料与一张本角色卡牌。",cost:{currency:10},effect:{research:1,card:true}},
        {label:"保留为个人证据",detail:"获得 1 残页，但放弃本次卡牌收益。",cost:{forfeitCard:1},effect:{fragment:1}}
      ])
    }))
  ));

  const storyEvents = Object.freeze([
    {
      id:"lin-first-route",title:"未命名的门廊",scope:"story",
      copy:"琳把第一条路线钉在尚未完工的墙上。她只确认了一件事：从这里出发的人，现在能够沿同一条路返回。",
      choices:[
        {label:"支付墨材固定路线",detail:"消耗 10 塔币，获得一件锚印遗珍。",cost:{currency:10},effect:{artifact:true}},
        {label:"裁下一页补写支路",detail:"精简一张牌并获得 35 塔币。",cost:{removeCard:1},effect:{removeCard:true,currency:35}}
      ]
    },
    {
      id:"fine-boundary-survey",title:"边界测量",scope:"story",
      copy:"菲涅校准结晶标尺，把样本区分成可公开、待复核和不可移动三类。报告封面仍被她压在标尺下面。",
      choices:[
        {label:"支付标定材料",detail:"消耗 15 塔币，获得 2 研究资料。",cost:{currency:15},effect:{research:2}},
        {label:"提交一页异常记录",detail:"精简一张牌并获得一件锚印遗珍。",cost:{removeCard:1},effect:{removeCard:true,artifact:true}}
      ]
    },
    {
      id:"mist-foundation",title:"雾中的空白基座",scope:"story",
      copy:"塔心下方留着一座没有铭文的基座。琳把未署名的草稿折回书匣：塔还没有站稳，现在只需要记住它仍是空白。",
      choices:[
        {label:"消耗补给加固法师塔",detail:"消耗 20 塔币，获得 1 残页与 1 研究资料。",cost:{currency:20},effect:{fragment:1,research:1}},
        {label:"封存一张卡页作为蓝图",detail:"精简一张牌，获得 45 塔币。",cost:{removeCard:1},effect:{removeCard:true,currency:45}}
      ]
    }
  ].map(event=>Object.freeze({...event,choices:Object.freeze(event.choices)})));

  const relicEvents = Object.freeze([
    {
      id:"relic-dangerous-specimen",title:"危险样本笼",scope:"relic",
      copy:"一只空笼仍在敌方墨迹上留下缓慢移动的擦痕。铜钥匙卡在锁孔里，笼内的东西已经不见了。",
      choices:[
        {label:"保留铜钥",detail:"消耗 18 塔币，获得锚印遗珍“褪笼铜钥”。",cost:{currency:18},effect:{artifactId:"shed-cage-key"}},
        {label:"封存擦痕",detail:"消耗 8 塔币，获得 2 研究资料。",cost:{currency:8},effect:{research:2}}
      ]
    },
    {
      id:"relic-quiet-well-ledger",title:"墨井边的蓝瓶",scope:"relic",
      copy:"封口蓝瓶被固定在墨井外沿，瓶中墨水没有蒸发，也没有留下灌装日期。",
      choices:[
        {label:"取走蓝瓶",detail:"消耗 16 塔币，获得锚印遗珍“封口蓝瓶”。",cost:{currency:16},effect:{artifactId:"sealed-blue-vial"}},
        {label:"拆下计数器",detail:"消耗 14 塔币，获得锚印遗珍“裂页计数器”。",cost:{currency:14},effect:{artifactId:"torn-page-counter"}}
      ]
    },
    {
      id:"relic-empty-catalogue",title:"未填货单",scope:"relic",
      copy:"货单上没有商品名称，只有一行重复出现的复写压力痕。复印机的编号恰好缺了一位。",
      choices:[
        {label:"接收空白货单",detail:"消耗 22 塔币，获得锚印遗珍“空白货单”。",cost:{currency:22},effect:{artifactId:"blank-manifest"}},
        {label:"测量复写痕",detail:"消耗 12 塔币，获得锚印遗珍“边界量尺”。",cost:{currency:12},effect:{artifactId:"boundary-ruler"}}
      ]
    },
    {
      id:"relic-rain-sign",title:"雨中的双面签",scope:"relic",
      copy:"同一枚雨签的两面分别指向优势区和劣势区。翻转它时，墨迹没有跟着改变。",
      choices:[
        {label:"保留雨签",detail:"消耗 15 塔币，获得锚印遗珍“双面雨签”。",cost:{currency:15},effect:{artifactId:"double-sided-rain-tag"}},
        {label:"换取回收券",detail:"消耗 10 塔币，获得锚印遗珍“黑铁回收券”。",cost:{currency:10},effect:{artifactId:"black-iron-recycling-voucher"}}
      ]
    }
  ].map(event=>Object.freeze({...event,choices:Object.freeze(event.choices)})));

  const roomDefs = Object.freeze([
    {id:"sina",characterName:"茜娜",name:"茜娜的航路室",organization:"法师塔",asset:"images/outer-loop/room-sina.png",function:"航路、飞行与外部通道",stages:["测风空室","航线钉板","外部通道台","常驻航路室"]},
    {id:"20735",characterName:"20735",name:"20735的调度室",organization:"法师塔",asset:"images/outer-loop/room-20735.png",function:"归档、调度与自动流程",stages:["冷启动终端","任务队列","失败重放库","统一调度室"]},
    {id:"alisa",characterName:"阿丽莎",name:"阿丽莎的人偶剧场",organization:"法师塔",asset:"images/outer-loop/room-alisa.png",function:"人偶、陷阱与行为模拟",stages:["空舞台","彩排工坊","行为模拟场","完整人偶剧场"]},
    {id:"elit",characterName:"艾丽特",name:"艾丽特的茶会室",organization:"法师塔",asset:"images/outer-loop/room-elit.png",function:"茶会、伞域与稳定性检验",stages:["临时茶席","温差记录室","伞域检验室","塔内常设茶会"]},
    {id:"fine",characterName:"菲涅",name:"菲涅的驻塔研究室",organization:"第三脑组织汐露砥",asset:"images/outer-loop/room-fine.png",function:"驻塔研究、防御评估与合作接口",stages:["临时测量点","驻塔实验台","联合评审室","稳定合作接口"]}
  ]);

  const memoryTitles = Object.freeze({
    sina:["第一阵风","没有天空的起飞","外部通道","羽翼留下的坐标","高空回声","返航线","风暴边缘","仍可抵达之处"],
    fine:["第一组刻度","报告封面","虚无样本","缺失的署名","共同边界","加密格式","授权页","合作条款"],
    "20735":["零号队列","没有前序的任务","归档习惯","调度误差","自动流程之外","失败重放","塔的冷启动","保留判断"],
    alisa:["空舞台","第一根丝线","陷阱不是答案","人偶的动作","观众席","未写的返场","最后一张票","下一幕"]
  });

  const memoryCopy = Object.freeze({
    sina:["茜娜把风向、出口和返航误差写成第一份可重复记录。","塔内席位表第一次把茜娜的名字与返航坐标并列。","一条外部通道被证明可以安全重复使用。","羽翼留下的坐标与塔内星图完成校准。","高空回声指出一处尚未探索的远端入口。","返航线在恶劣气流中仍保持闭合。","她选择保留一条危险但必要的观测路线。","所有记录共同确认：仍有地方能够抵达，也能够回来。"],
    "20735":["零号队列只记录任务发生的先后，不解释编号的来源。","塔内调度表确认20735负责归档与自动流程。","它为每次失败保留可回放的操作顺序。","一次调度误差暴露了自动判断的边界。","20735主动留下一个必须由人作出的决定。","失败重放不再被当作需要删除的噪声。","冷启动记录证明新塔的流程从零开始建立。","最终档案保留了不执行命令的权利。"],
    alisa:["阿丽莎先确认观众席，再牵动第一根丝线。","剧场名册确认阿丽莎在法师塔内拥有固定席位。","她用一次失败彩排证明陷阱不能代替判断。","人偶的动作保存了语言遗漏的部分。","观众席的位置决定了这场表演保护谁。","票面没有写返场，只留下尚未决定的下一幕。","最后一张票被保留为选择，而不是命令。","舞台准备完毕，但结局仍由登台者决定。"],
    fine:["第一组刻度只描述样本，不写测量者来自哪里。","报告封面的署名被遮住，只能确认菲涅遵循另一套记录标准。","附录显示她持续追踪虚无空间的稳定样本。","一页缺失的署名等待与正式档案互证。","双方开始讨论哪些边界可以共同测量。","加密格式证明这些记录来自塔外体系，但尚不能确认全貌。","授权页需要与本人记录分别核验。","最后一份条款将个人研究、组织职责和法师塔权限分开书写。"]
  });

  const memories = Object.freeze(Object.entries(memoryTitles).flatMap(([role,titles])=>titles.map((title,index)=>Object.freeze({
    id:`${role}-memory-${index+1}`,role,index:index+1,title,
    copy:memoryCopy[role][index]
  }))));

  const proofKinds=["机制证明","关系证明","选择证明"];
  const proofs = Object.freeze(Object.keys(memoryTitles).flatMap(role=>proofKinds.map((kind,index)=>Object.freeze({
    id:`${role}-proof-${index+1}`,role,kind,title:`${kind} · ${role}`,requires:index*3+2
  }))));

  const towerDialogues = Object.freeze([
    {id:"elit-tea-1",room:"elit",kind:"member",speaker:"艾丽特",title:"雨伞留在门边",copy:"艾丽特把伞收在门内，先测量雨水在大厅边界停留了多久。"},
    {id:"elit-tea-2",room:"elit",kind:"member",speaker:"艾丽特",title:"茶温与误差",copy:"她用茶温记录大厅边界的细微漂移，并拒绝把这种照料称为旁观。"},
    {id:"elit-tea-3",room:"elit",kind:"member",speaker:"艾丽特",title:"伞域测试",copy:"展开的伞域覆盖了最脆弱的塔墙，也把她自己留在风险之内。"},
    {id:"elit-tea-4",room:"elit",kind:"member",speaker:"塔内登记",title:"席位",copy:"茶会席位与房间登记使用同一编号。艾丽特的名字出现在塔内成员一栏，而非访客页。"},
    {id:"elit-rain-1",room:"elit",kind:"foreshadow",speaker:"艾丽特",title:"雨线阈值",copy:"她提到一场尚未发生的雨：当塔无法区分保护与囚禁时，伞会成为最后的检验。"},
    {id:"elit-rain-2",room:"elit",kind:"foreshadow",speaker:"艾丽特",title:"收伞之前",copy:"终战不是惩罚，而是确认法师塔是否允许成员在分歧之后仍然留下。"},
    {id:"fine-research-1",room:"fine",kind:"research",speaker:"菲涅",title:"刻度归零",copy:"先把刻度归零。上一次测量留下的误差，不该替这一次作决定。"},
    {id:"fine-research-2",room:"fine",kind:"research",speaker:"菲涅",title:"异常值",copy:"这个数值不危险，但它重复出现了三次。重复出现的异常比漂亮的平均值更值得保留。"},
    {id:"fine-research-3",room:"fine",kind:"research",speaker:"测量附录",title:"写在附录里的问题",copy:"附录里连续记录着同一个问题：虚无空间为什么会在法师塔附近形成可重复测量的稳定边界？",asset:"images/菲涅 晚霞.png",assetPosition:"center 24%"},
    {id:"fine-research-4",room:"fine",kind:"cooperation",speaker:"档案终端",title:"报告封面",copy:"修复后的封面显示完整署名：第三脑组织“汐露砥”研究员菲涅。塔内名册没有她的成员登记。"},
    {id:"fine-research-5",room:"fine",kind:"cooperation",speaker:"菲涅",title:"空白栏",copy:"没有证据的栏位就保持空白。我不会用一个方便的猜测替任何人补完过去。",asset:"images/菲涅 休闲.png",assetPosition:"center 20%"},
    {id:"fine-research-6",room:"fine",kind:"research",speaker:"菲涅",title:"防线不是墙",copy:"好的防御允许合作继续发生，而不是把所有变量隔绝在外。"},
    {id:"fine-research-7",room:"fine",kind:"cooperation",speaker:"授权档案",title:"防御评估授权页",copy:"授权页确认菲涅是汐露砥的防御法师与防御主管。权限只覆盖风险评估，不包含替法师塔作最终决定。"},
    {id:"fine-research-8",room:"fine",kind:"research",speaker:"合作条款",title:"两份签名",copy:"菲涅以驻塔合作接口签字；汐露砥与法师塔共享边界数据，但人员、方法、结论与最终权限各自保留。"}
  ].map((entry,index)=>Object.freeze({
    ...entry,
    condition:Object.freeze({minRuns:entry.room==="fine" ? Math.max(1,index-5) : Math.max(1,Math.ceil((index+1)/2))}),
    evidence:entry.room==="fine"?"边界测量与逐步修复的档案":"法师塔内部稳定性记录",
    knowledgeBoundary:entry.room==="fine"?"只展示当前档案能够独立确认的内容":"只展示艾丽特在塔内留下的可验证记录"
  })));

  const mainDialogues = Object.freeze([
    {id:"main-return-1",minRuns:1,title:"第一次完整返回",copy:"琳确认路线能够闭合。法师塔仍处于建塔期，过去没有被修复，只是终于有了现在。"},
    {id:"main-xilu-2",minRuns:2,title:"被遮住的报告封面",copy:"菲涅提交边界测量。封面署名暂时无法读取，琳只批准了有限的样本访问权限。"},
    {id:"main-elit-3",minRuns:3,title:"内部稳定检验",copy:"艾丽特把茶会与伞域纳入塔内流程。她会从内部检验这座塔，而非在塔外裁定它。"},
    {id:"main-engine-4",minRuns:4,title:"未署名的空白蓝图",copy:"塔心基座与一张未署名蓝图尺寸完全吻合。琳决定继续封存名称，直到资料能够互相验证。"},
    {id:"main-lin-third-5",minRuns:5,title:"三份签名",copy:"玩家把三份年代、材质与笔迹都不连续的记录并排放好。它们都署名“琳”，却不可能出自同一次生命。当前这份，是第三份。"},
    {id:"main-engine-6",minRuns:6,title:"蓝图定名",copy:"法师塔稳定后，琳第一次公开蓝图名称：创世引擎。它不是已经完成的答案，而是她选择在此后亲手开始的工程。"}
  ]);

  function byId(list,id){return list.find(item=>item.id===id)||null}
  function protocolFor(id){return byId(protocols,id)||protocols[0]}
  function artifactFor(id){return byId(artifacts,id)}
  function facilityFor(id){return byId(facilities,id)}
  function roomFor(id){return byId(roomDefs,id)}
  function eventFor(id){return byId([...storyEvents,...genericEvents,...roleEvents,...relicEvents],id)||global.GameTraceContent?.eventFor(id)||null}
  function availableProtocols(role,unlocked=[]){
    return protocols.filter(protocol=>protocol.role==="common"||protocol.role===role)
      .map(protocol=>({...protocol,unlocked:protocol.id==="observer"||unlocked.includes(protocol.id)}));
  }
  function eventsForRole(role,{trace=false}={}){return [...genericEvents,...roleEvents.filter(event=>event.role===role),...relicEvents,...(trace?global.GameTraceContent?.routeEvents||[]:[])]}

  global.GameOuterLoopContent=Object.freeze({
    facilities,protocols,artifacts,genericEvents,roleEvents,storyEvents,relicEvents,rooms:roomDefs,memories,proofs,
    towerDialogues,mainDialogues,protocolFor,artifactFor,facilityFor,roomFor,eventFor,availableProtocols,eventsForRole
  });
})(typeof window==="undefined"?globalThis:window);
