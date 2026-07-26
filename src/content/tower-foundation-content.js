(function registerTowerFoundationContent(global) {
  "use strict";

  const chapters = Object.freeze([
    {
      id:"foundation-invitation",order:1,checkpoint:"prologue",speaker:"琳",
      eyebrow:"建塔记录 01 · 邀请函",title:"没有旧址的大厅",
      copy:"邀请函只写了一个名字：琳。门后是一座尚未完成的大厅，墙面没有旧徽记，楼层也没有过去的编号。她把第一枚新制塔钉放在桌上，请你见证这座塔从今天开始留下记录。",
      asset:"images/琳立绘.png",assetPosition:"center 18%",condition:{}
    },
    {
      id:"main-return-1",order:2,checkpoint:"settlement",speaker:"琳",
      eyebrow:"建塔记录 02 · 第一次返回",title:"存在锚点",
      copy:"第一条观测路线成功闭合。带回来的不是旧塔残片，而是一枚能够证明“这次出发确实返回过”的存在锚点。琳把它钉进空白大厅：过去没有被修复，这座塔只是终于拥有了自己的第一段历史。",
      asset:"images/outer-loop/facility-central-hall.png",condition:{minRuns:1}
    },
    {
      id:"foundation-first-facility",order:3,checkpoint:"facility",speaker:"塔内建设记录",
      eyebrow:"建塔记录 03 · 首个设施",title:"循环开始重复",
      copy:"第一处专用设施接入中央大厅。观测、返回、记录和再次出发不再依赖某个人持续施法，而成为一套可以重复执行的塔内流程。空白墙面上第一次出现了明确的房间编号。",
      asset:"images/outer-loop/ink-workshop.png",condition:{minRuns:1,nonCentralFacilityCount:1}
    },
    {
      id:"foundation-risk-review",order:4,checkpoint:"return",speaker:"风险评估记录",
      eyebrow:"建塔记录 04 · 来访研究员",title:"边界测量",
      copy:"菲涅没有在成员名册上签字。她提交的是一份边界风险评估：样本被分为可公开、待复核与不可移动三类，所有访问权限都写明截止位置。附录反复追问虚无空间为何能在新塔附近形成稳定边界。",
      asset:"images/菲涅 晚霞.png",assetPosition:"center 24%",condition:{minRuns:2}
    },
    {
      id:"foundation-roster",order:5,checkpoint:"return",speaker:"塔内名册",
      eyebrow:"建塔记录 05 · 塔内分工",title:"五个固定席位",
      copy:"新名册第一次完整登记塔内职责：茜娜负责航路与返航坐标，20735负责归档与调度，阿丽莎负责人偶及行为模拟，艾丽特负责伞域与内部稳定检验，琳保留中央调度席。菲涅被列在成员栏之外，标注为有限权限的协作席。",
      asset:"images/outer-loop/character-corridor.png",condition:{minRuns:3}
    },
    {
      id:"foundation-dinner",order:6,checkpoint:"return",speaker:"晚宴席位记录",
      eyebrow:"建塔记录 06 · 琳的晚宴",title:"席位与边界",
      copy:"琳用第一场正式晚宴确认共同规则：塔内成员可以拒绝未经复核的命令；协作者只能读取协议范围内的资料；分歧必须留下可追溯记录。菲涅以汐露砥研究员身份签署驻塔研究条款，但最终决定仍归法师塔。",
      asset:"images/琳 晚宴.png",assetPosition:"center 20%",condition:{minRuns:4}
    },
    {
      id:"foundation-stable",order:7,checkpoint:"return",speaker:"塔心稳定记录",
      eyebrow:"建塔记录 07 · 最小稳定",title:"无人施法的十七分钟",
      copy:"五处基础设施第一次在无人持续施法的情况下共同运转了十七分钟。停机检查时，边界防御室记录到一段不属于当前塔内工艺的细密结构；它没有署名，也没有表现出敌意。琳要求保留原样，等待未来的证据解释它。",
      asset:"images/outer-loop/mage-hall.png",condition:{minRuns:5,allCoreFacilities:true}
    }
  ].map(Object.freeze));

  function byId(id) {
    return chapters.find(chapter => chapter.id === id) || null;
  }

  global.GameTowerFoundationContent = Object.freeze({chapters, byId});
})(typeof window === "undefined" ? globalThis : window);
