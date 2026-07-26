(function registerNarrativeKnowledgeContent(global) {
  "use strict";

  const facts = Object.freeze([
    {id:"tower-present",title:"眼前的法师塔",copy:"当前首要目标是让法师塔稳定运转；这里要建立的是现在，而不是复原一段未经确认的过去。",category:"main",sourceType:"dialogue",sourceId:"main-return-1",sourceLabel:"第一次完整返回"},
    {id:"sina-tower-member",title:"茜娜的席位",copy:"返航记录确认茜娜是法师塔成员，并负责塔外航路与返回坐标。",category:"character",roomId:"sina",sourceType:"memory",sourceId:"sina-memory-2",sourceLabel:"返航记录",sources:[{sourceType:"memory",sourceId:"sina-memory-2"},{sourceType:"chapter",sourceId:"foundation-roster"}]},
    {id:"20735-tower-member",title:"20735的席位",copy:"调度记录确认20735属于法师塔，并负责归档与自动流程。",category:"character",roomId:"20735",sourceType:"memory",sourceId:"20735-memory-2",sourceLabel:"调度记录",sources:[{sourceType:"memory",sourceId:"20735-memory-2"},{sourceType:"chapter",sourceId:"foundation-roster"}]},
    {id:"alisa-tower-member",title:"阿丽莎的席位",copy:"剧场记录确认阿丽莎是法师塔成员，并以人偶与陷阱进行行为模拟。",category:"character",roomId:"alisa",sourceType:"memory",sourceId:"alisa-memory-2",sourceLabel:"剧场记录",sources:[{sourceType:"memory",sourceId:"alisa-memory-2"},{sourceType:"chapter",sourceId:"foundation-roster"}]},
    {id:"elit-tower-member",title:"艾丽特的席位",copy:"茶会席位与塔内登记确认艾丽特是法师塔成员，不是临时到访的观察者。",category:"character",roomId:"elit",sourceType:"dialogue",sourceId:"elit-tea-4",sourceLabel:"塔内席位登记",sources:[{sourceType:"dialogue",sourceId:"elit-tea-4"},{sourceType:"chapter",sourceId:"foundation-roster"}]},
    {id:"fine-research-motive",title:"菲涅的研究动机",copy:"菲涅帮助琳，是因为她对虚无空间及稳定样本抱有明确的研究兴趣。",category:"character",roomId:"fine",sourceType:"dialogue",sourceId:"fine-research-3",sourceLabel:"边界测量附录",sources:[{sourceType:"dialogue",sourceId:"fine-research-3"},{sourceType:"chapter",sourceId:"foundation-risk-review"}]},
    {id:"fine-xiludi-researcher",title:"报告封面的署名",copy:"一份正式报告确认菲涅是第三脑组织“汐露砥”的研究员；她并不属于法师塔。",category:"character",roomId:"fine",sourceType:"dialogue",sourceId:"fine-research-4",sourceLabel:"正式研究报告",sources:[{sourceType:"dialogue",sourceId:"fine-research-4"},{sourceType:"chapter",sourceId:"foundation-dinner"}]},
    {id:"fine-defense-chief",title:"防御评估授权",copy:"汐露砥的授权页确认菲涅是防御法师，并担任该组织的防御主管。",category:"character",roomId:"fine",sourceType:"dialogue",sourceId:"fine-research-7",sourceLabel:"防御评估授权页"},
    {id:"fine-cooperation-interface",title:"有边界的合作",copy:"双方签署的条款确认菲涅是汐露砥与法师塔之间的驻塔合作接口，人员、方法和结论仍各自归属。",category:"relationship",roomId:"fine",sourceType:"dialogue",sourceId:"fine-research-8",sourceLabel:"驻塔合作条款",sources:[{sourceType:"dialogue",sourceId:"fine-research-8"},{sourceType:"chapter",sourceId:"foundation-dinner"}]},
    {id:"tower-minimum-stable",title:"最小稳定法师塔",copy:"五处基础设施已经在无人持续施法时共同运转。检查中出现了一段来源未知的细密结构，现有证据尚不能说明它的制作者与目的。",category:"main",sourceType:"chapter",sourceId:"foundation-stable",sourceLabel:"塔心稳定记录"},
    {id:"lin-third-cycle",title:"第三份琳的记录",copy:"三份互不连续的记录表明：玩家此刻见到的琳，是以这个名字存在的第三个周目。",category:"main",sourceType:"dialogue",sourceId:"main-lin-third-5",sourceLabel:"三份签名比对"},
    {id:"engine-blank-blueprint",title:"创世引擎计划",copy:"法师塔的最终目标之一是制造创世引擎。现阶段它只有空白蓝图，必须等塔稳定后才会正式启动。",category:"main",sourceType:"dialogue",sourceId:"main-engine-6",sourceLabel:"未署名蓝图定名"}
  ].map(Object.freeze));

  function byId(id) {
    return facts.find(fact => fact.id === id) || null;
  }

  global.GameNarrativeKnowledgeContent = Object.freeze({facts, byId});
})(typeof window === "undefined" ? globalThis : window);
