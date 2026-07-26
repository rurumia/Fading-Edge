(function registerSelfProofContent(global){
  "use strict";

  const CONDITIONS=Object.freeze([
    {id:"change",name:"变化",title:"允许偏离预案",copy:"塔内成员可以改变方法，也可以撤回尚未完成的决定。"},
    {id:"preserve",name:"保存",title:"保存来源与分歧",copy:"档案保留行动、评价与缺口，不把方便的解释写成事实。"},
    {id:"execute",name:"执行",title:"让规则能够执行",copy:"公开的承诺必须有负责人、边界与可复核的结果。"},
    {id:"respond",name:"回应",title:"为意外留下回应",copy:"规则不能覆盖一切；计划外结果出现时，成员仍有行动与质疑的空间。"}
  ]);

  const CHAPTERS=Object.freeze([
    {id:"proof-negotiation",order:1,minRuns:12,conditionId:"preserve",title:"两份边界",eyebrow:"自证记录 01 · 长期合作",speaker:"联合谈判记录",copy:"法师塔与汐露砥分别保留人员、方法与结论权限。菲涅签下长期合作接口，但不替法师塔作最终决定。",asset:"images/艾丽特 茶会.png"},
    {id:"proof-change",order:2,minRuns:13,conditionId:"change",title:"可撤回的规则",eyebrow:"自证记录 02 · 变化",speaker:"塔内公开协议",copy:"琳删除了第二周目预案中不可撤回的分支。规则仍能保护成员，却不能把过去的恐惧永久写成命令。",asset:"images/琳 晚宴.png"},
    {id:"proof-execution",order:3,minRuns:14,conditionId:"execute",title:"谁来执行",eyebrow:"自证记录 03 · 执行",speaker:"职责复核页",copy:"每项稳定协议写明执行者、停止条件和复核者。自动流程不再以无人负责为代价。",asset:"images/20735 课桌.png"},
    {id:"proof-response",order:4,minRuns:15,conditionId:"respond",title:"计划外落区",eyebrow:"自证记录 04 · 回应",speaker:"艾丽特",copy:"终雨会落在计划之外。最后的检验不是证明塔永不出错，而是确认成员能够在错误发生后继续回应。",asset:"images/self-proof/elit-final-rain.png"}
  ]);

  const ENDINGS=Object.freeze([
    {id:"seal",name:"封存",title:"把预案留在过去",summary:"封存第二周目最终预案，只保留来源、风险与复核记录。",copy:"琳没有删除过去，也没有让过去继续替现在下命令。预案被封存在可阅读、不可自动执行的档案层。",asset:"images/self-proof/ending-seal.png"},
    {id:"inherit",name:"继承",title:"拆解后继续使用",summary:"拆解预案，把可撤回的保护规则纳入当前法师塔。",copy:"法师塔继承了方法，却拒绝继承不可质疑的目的。每一条保留规则都获得新的负责人和停止条件。",asset:"images/self-proof/ending-inherit.png"},
    {id:"co-build",name:"共建",title:"公开空白位置",summary:"公开预案、分歧和未知项，由塔内成员与合作方共同维护。",copy:"没有人得到替所有人完成答案的权限。公开的空白成为共同工作的起点，而不是等待填满的缺陷。",asset:"images/self-proof/ending-co-build.png"}
  ]);

  const BLUEPRINT=Object.freeze({
    id:"genesis-blank-blueprint",name:"创世引擎 · 空白蓝图",status:"已立项",asset:"images/self-proof/genesis-blank-blueprint.png",
    confirmed:Object.freeze(["项目由稳定后的法师塔发起","所有核心模块必须可停止、可复核","合作方保留独立结论与退出边界"]),
    unknown:Object.freeze(["核心能力定义","能量与材料来源","虚无空间接口","启动条件与最终用途"]),
    futureSlots:Object.freeze(["存在结构","记忆接口","边界防御","回应协议"])
  });

  function byId(list,id){return list.find(item=>item.id===id)||null}

  global.GameSelfProofContent=Object.freeze({
    CONDITIONS,CHAPTERS,ENDINGS,BLUEPRINT,
    conditionFor:id=>byId(CONDITIONS,id),chapterFor:id=>byId(CHAPTERS,id),endingFor:id=>byId(ENDINGS,id)
  });
})(typeof window==="undefined"?globalThis:window);
