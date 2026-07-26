(function registerTraceContent(global){
  "use strict";

  const SOURCE_LABELS=Object.freeze({
    suity:"苏伊蒂记录",cycleTwo:"第二周目自述",thirdParty:"第三方观测",currentHypothesis:"当前推测"
  });
  const STATUS_LABELS=Object.freeze({confirmed:"已互证",contested:"存在冲突",partial:"局部可信",hypothesis:"尚待验证"});

  const evidence=Object.freeze([
    {id:"trace-signatures",title:"三份不连续签名",sourceKind:"thirdParty",status:"confirmed",copy:"三份署名“琳”的记录在材料、年代和身体参数上彼此不连续。",conflicts:["trace-memory-loss"]},
    {id:"trace-memory-loss",title:"失忆解释",sourceKind:"currentHypothesis",status:"hypothesis",copy:"最初假设差异来自一次生命中的失忆；身体参数与存在锚点并不支持它。",conflicts:["trace-signatures"]},
    {id:"first-invitation",title:"第一周目邀请残片",sourceKind:"suity",status:"partial",copy:"残片确认一名妖精向第一周目琳发出离开原处的邀请，但没有写明最终目的。",conflicts:[]},
    {id:"first-disappearance",title:"带离后的空档",sourceKind:"thirdParty",status:"confirmed",copy:"第三方观测记录确认琳接受邀请后离开，此后原身体记录中断。",conflicts:[]},
    {id:"fairy-reconstruction",title:"精密重塑痕迹",sourceKind:"thirdParty",status:"confirmed",copy:"第二组身体参数包含非自然生长的妖精工艺，结构由外部力量从零重塑。",conflicts:["cycle-two-continuation"]},
    {id:"cycle-two-continuation",title:"连续生命假设",sourceKind:"currentHypothesis",status:"contested",copy:"第二周目可能只是第一身体的延续；独立存在锚点与结构层不支持这一解释。",conflicts:["fairy-reconstruction"]},
    {id:"suity-task-list",title:"苏伊蒂任务清单",sourceKind:"suity",status:"partial",copy:"清单确认第二周目琳完成过数项任务；任务目的与完整背景被删去。",conflicts:["cycle-two-deviation"]},
    {id:"cycle-two-deviation",title:"保留分支",sourceKind:"cycleTwo",status:"partial",copy:"第二周目自述承认她有意保留未获批准的行动分支，理由是拒绝让单一命令决定全部未来。",conflicts:["suity-task-list"]},
    {id:"suity-risk-rating",title:"高智力与不可控评级",sourceKind:"suity",status:"contested",copy:"控制报告以“高智力、阴谋倾向、不可控”描述第二周目；它能证明评估存在，不能单独证明道德结论。",conflicts:["cycle-two-autonomy"]},
    {id:"cycle-two-autonomy",title:"自主选择声明",sourceKind:"cycleTwo",status:"contested",copy:"第二周目将同一组偏差称为保存自主选择。记录没有否认她造成的风险。",conflicts:["suity-risk-rating"]},
    {id:"destruction-record",title:"存在锚点终止",sourceKind:"thirdParty",status:"confirmed",copy:"第二周目的存在锚点在任务结束后被主动终止，记录足以确认她被摧毁。",conflicts:[]},
    {id:"destruction-motive-gap",title:"动机缺口",sourceKind:"currentHypothesis",status:"hypothesis",copy:"现有证据无法确认摧毁是防止灾难、消除异议，还是其他尚未发现的目的。",conflicts:[]},
    {id:"fine-isolation-plan",title:"菲涅的隔离方案",sourceKind:"thirdParty",status:"partial",copy:"菲涅提出可撤销、分级开放的隔离方案，拒绝用永久销毁替代风险管理。",conflicts:["lin-open-records"]},
    {id:"lin-open-records",title:"琳的信息开放要求",sourceKind:"currentHypothesis",status:"contested",copy:"当前琳要求开放足够证据供成员质疑她，同时拒绝交出全部私人记录。",conflicts:["fine-isolation-plan"]},
    {id:"proof-sina-leave",title:"茜娜：离开仍需返航线",sourceKind:"thirdParty",status:"confirmed",copy:"证明自由离开与保留返回条件可以同时成立。",conflicts:[]},
    {id:"proof-20735-command",title:"20735：命令必须可拒绝",sourceKind:"thirdParty",status:"confirmed",copy:"证明自动流程必须保留不执行命令的判断入口。",conflicts:[]},
    {id:"proof-alisa-control",title:"阿丽莎：控制不是答案",sourceKind:"thirdParty",status:"confirmed",copy:"证明约束行为与替他人决定结局不是同一件事。",conflicts:[]},
    {id:"proof-fine-record",title:"菲涅：隔离必须可复核",sourceKind:"thirdParty",status:"confirmed",copy:"证明防御方案必须留下权限边界、复核者和撤销条件。",conflicts:[]}
  ].map(Object.freeze));

  const conclusions=Object.freeze([
    {id:"current-lin-third",title:"当前琳是第三周目",requires:["trace-signatures","trace-memory-loss"],copy:"三组记录不是一次生命中的失忆差异，而是三个彼此不连续的存在。"},
    {id:"first-cycle-taken",title:"第一周目被苏伊蒂带离",requires:["first-invitation","first-disappearance"],copy:"已确认带离行为；邀请的最终目的仍未确认。"},
    {id:"second-cycle-fairy-creation",title:"第二周目是妖精造物",requires:["fairy-reconstruction","cycle-two-continuation"],copy:"重塑建立了新的身体与存在锚点，不能简化为第一身体的修复。"},
    {id:"second-cycle-had-agency",title:"第二周目拥有自主选择",requires:["suity-task-list","cycle-two-deviation"],copy:"她确实执行任务，也确实主动偏离部分命令；两项事实同时成立。"},
    {id:"uncontrollable-is-evaluation",title:"“不可控”是立场化评价",requires:["suity-risk-rating","cycle-two-autonomy"],copy:"评价反映真实风险与控制冲突，但不能直接等同于邪恶或错误。"},
    {id:"second-cycle-destroyed",title:"第二周目被主动摧毁",requires:["destruction-record","destruction-motive-gap"],copy:"摧毁行为已确认，完整动机仍是必须保留的证据缺口。"},
    {id:"cooperation-needs-boundaries",title:"开放与隔离必须互相约束",requires:["fine-isolation-plan","lin-open-records","proof-sina-leave","proof-20735-command","proof-alisa-control","proof-fine-record"],copy:"法师塔选择可复核、可拒绝、可撤销的共同规则，而非无条件开放或永久封闭。"}
  ].map(item=>Object.freeze({...item,requires:Object.freeze(item.requires)})));

  const chapters=Object.freeze([
    {id:"trace-three-records",order:1,minRuns:6,title:"三个不连续的琳",eyebrow:"追溯记录 01 · 签名复核",speaker:"档案复核台",copy:"三份“琳”的记录被并排固定。相同名字之下，材料、身体参数与存在锚点都没有连续过渡。失忆可以解释记忆，却无法解释三个互不相接的存在起点。",asset:"images/trace/lin-cycle-one.png",evidenceIds:["trace-signatures","trace-memory-loss"],gateConclusion:"current-lin-third"},
    {id:"trace-first-invitation",order:2,minRuns:7,title:"邀请与空档",eyebrow:"追溯记录 02 · 第一周目",speaker:"外部观察记录",copy:"邀请残片与失踪记录完成互证：第一周目琳接受了苏伊蒂的邀请并被带离。记录只确认谁做了什么，没有足够内容解释妖精为何选择她。",asset:"images/trace/fairy-craft-trace.png",evidenceIds:["first-invitation","first-disappearance"],gateConclusion:"first-cycle-taken"},
    {id:"trace-reconstruction",order:3,minRuns:8,title:"重塑并非修复",eyebrow:"追溯记录 03 · 第二身体",speaker:"身体结构报告",copy:"新的身体没有旧组织连续生长的痕迹。妖精工艺以精密结构重新建立感知、记忆接口和行动能力；从这里开始的第二周目，是一个能够作出选择的新存在。",asset:"images/trace/lin-cycle-two.png",evidenceIds:["fairy-reconstruction","cycle-two-continuation"],gateConclusion:"second-cycle-fairy-creation"},
    {id:"trace-task-fragments",order:4,minRuns:9,title:"完成任务与保留分支",eyebrow:"追溯记录 04 · 任务残片",speaker:"双来源对照",copy:"苏伊蒂的清单确认任务被完成；第二周目的自述则保留了数条未获批准的行动分支。服从与偏离不是互相取消的答案，它们共同构成她的任务履历。",asset:"images/trace/second-cycle-protocol.png",evidenceIds:["suity-task-list","cycle-two-deviation"],gateConclusion:"second-cycle-had-agency"},
    {id:"trace-risk-labels",order:5,minRuns:10,title:"谁定义不可控",eyebrow:"追溯记录 05 · 评价冲突",speaker:"冲突证据页",copy:"控制报告写下“高智力、阴谋倾向、不可控”；第二周目把同一行为称为保留自主选择。她造成的风险没有被删除，但评价者希望控制什么，也必须进入判断。",asset:"images/trace/lin-cycle-two.png",evidenceIds:["suity-risk-rating","cycle-two-autonomy"],gateConclusion:"uncontrollable-is-evaluation"},
    {id:"trace-destruction",order:6,minRuns:11,title:"终止记录",eyebrow:"追溯记录 06 · 摧毁确认",speaker:"存在锚点记录",copy:"第二周目的存在锚点在任务结束后被主动终止。执行者与结果可以确认，完整动机却被系统性删去。把缺口留为空白，比用方便的善恶解释填满它更接近事实。",asset:"images/trace/fairy-craft-trace.png",evidenceIds:["destruction-record","destruction-motive-gap"],gateConclusion:"second-cycle-destroyed"},
    {id:"trace-open-boundary",order:7,minRuns:11,requiresTraceBoss:true,title:"开放边界",eyebrow:"追溯记录 07 · 当前选择",speaker:"联合复核记录",copy:"第二周目预案被击破后，菲涅的隔离方案与琳的信息开放要求被放在同一张桌上。四名观测者分别留下关于离开、命令、控制和记录的证明；规则不替任何人决定未来，只保证决定可以被质疑。",asset:"images/trace/second-cycle-protocol.png",evidenceIds:["fine-isolation-plan","lin-open-records","proof-sina-leave","proof-20735-command","proof-alisa-control","proof-fine-record"],gateConclusion:"cooperation-needs-boundaries"}
  ].map(item=>Object.freeze({...item,evidenceIds:Object.freeze(item.evidenceIds)})));

  const routeEvents=Object.freeze([
    {id:"trace-task-shard",title:"任务残片",scope:"trace",copy:"一段第二周目任务被拆成执行结果与偏差备注，两部分使用不同权限封存。",evidenceId:"suity-task-list",choices:[{label:"读取执行结果",detail:"消耗 12 塔币，获得 2 研究资料。",cost:{currency:12},effect:{research:2}},{label:"保留偏差备注",detail:"放弃卡牌收益，获得 1 残页。",cost:{forfeitCard:1},effect:{fragment:1}}]},
    {id:"trace-fairy-seam",title:"妖精结构接缝",scope:"trace",copy:"接缝精确得不像生长，也不像普通修复；它只证明制造方法，不说明制造者的最终目的。",evidenceId:"fairy-reconstruction",choices:[{label:"记录结构",detail:"消耗 10 塔币，获得 2 研究资料。",cost:{currency:10},effect:{research:2}},{label:"维持原状",detail:"获得 28 塔币，不移动样本。",cost:{forfeitCard:1},effect:{currency:28}}]},
    {id:"trace-deviation-log",title:"未批准分支",scope:"trace",copy:"任务执行日志保留了一条没有获批的安全分支。它降低了控制确定性，也避免了一次不可逆结果。",evidenceId:"cycle-two-deviation",choices:[{label:"保留完整日志",detail:"消耗 15 塔币，获得 1 研究与 1 残页。",cost:{currency:15},effect:{research:1,fragment:1}},{label:"只留结果",detail:"获得一张本角色卡牌。",cost:{forfeitCard:1},effect:{card:true}}]},
    {id:"trace-isolation-draft",title:"可撤销隔离草案",scope:"trace",copy:"菲涅把隔离期限、复核者和撤销条件写在同一页，没有把销毁列为默认结论。",evidenceId:"fine-isolation-plan",choices:[{label:"支付复核成本",detail:"消耗 18 塔币，获得 2 研究资料。",cost:{currency:18},effect:{research:2}},{label:"带回草案",detail:"精简一张牌，获得 1 残页。",cost:{removeCard:1},effect:{removeCard:true,fragment:1}}]}
  ].map(event=>Object.freeze({...event,choices:Object.freeze(event.choices)})));

  const byId=(list,id)=>list.find(item=>item.id===id)||null;
  global.GameTraceContent=Object.freeze({
    SOURCE_LABELS,STATUS_LABELS,evidence,conclusions,chapters,routeEvents,
    evidenceFor:id=>byId(evidence,id),conclusionFor:id=>byId(conclusions,id),chapterFor:id=>byId(chapters,id),eventFor:id=>byId(routeEvents,id)
  });
})(typeof window==="undefined"?globalThis:window);
