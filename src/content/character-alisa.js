(function registerAlisaContent(global) {
  "use strict";

  const role = {
    id: "alisa",
    name: "阿丽莎",
    fallback: "阿",
    images: {
      selection: "images/阿丽莎立绘.png",
      avatar: "images/阿丽莎立绘.png"
    },
    accent: "#83d889",
    opponents: ["sina", "fine", "20735"],
    summary: "人偶、陷阱、强制位移与持续折磨。",
    skill: {
      id: "stringPlay",
      name: "牵丝戏",
      cooldown: 1,
      target: "cell",
      description: "在己方控制区的空位放置提线假人；敌人进入其1格范围时受到1点伤害并被禁锢。",
      prompt: "在己方墨迹上的空白格放置提线假人。"
    },
    traits: [
      "陷阱对敌方隐藏，进入警戒范围后触发",
      "人偶和道具可作为拉拽、换位与伤害转移的支点",
      "禁锢、微缩、玩具和剧毒持续削弱敌方书灵"
    ]
  };

  const cards = [
    {
      id:"greedy-bank",name:"贪婪储蓄罐",cost:3,type:"资源书灵",target:"summon",
      text:"持续3回合。回合开始产出2墨水；本回合若有敌方书灵获得异常状态或被强制位移，回合结束额外产出2墨水。",
      stats:{attack:0,hp:2,move:0,paint:1,ai:"avoid"},duration:3,
      tags:["资源","道具"],effectId:"alisa.greedy-bank"
    },
    {
      id:"toxic-spindle",name:"纺毒灵枢",cost:4,type:"资源书灵",target:"summon",
      text:"持续4回合。回合结束产出2墨水，并随机将敌方控制区边缘的2个中立格染成己方墨迹。",
      stats:{attack:0,hp:3,move:0,paint:1,ai:"avoid"},duration:4,
      tags:["资源","道具"],effectId:"alisa.toxic-spindle"
    },
    {
      id:"molting-box",name:"蛇蜕魔盒",cost:2,type:"资源书灵",target:"summon",
      text:"持续2回合。登场弃1张其他手牌并获得2墨水；被摧毁或退场时获得2墨水并在原地留下提线假人。",
      stats:{attack:0,hp:1,move:0,paint:0,ai:"avoid"},duration:2,
      tags:["资源","道具"],effectId:"alisa.molting-box",
      discardRule:{count:1,reason:"蛇蜕魔盒"}
    },
    {
      id:"ticket-machine",name:"自动售票机",cost:4,type:"资源书灵",target:"summon",
      text:"持续4回合。回合开始产出2墨水；每当敌方触发你的陷阱或被强制移动，该敌人失去1耐久，你额外获得1墨水。",
      stats:{attack:0,hp:4,move:0,paint:0,ai:"avoid"},duration:4,
      tags:["资源","道具"],effectId:"alisa.ticket-machine"
    },
    {
      id:"marionette-dancer",name:"提线舞女",cost:3,type:"进攻书灵",target:"summon",
      text:"攻击0、耐久4、移动2、涂色2。不会主动攻击；相邻敌方书灵开始行动时移动力-2（最低为1）。",
      stats:{attack:0,hp:4,move:2,paint:2,ai:"avoid"},
      tags:["人偶"],effectId:"alisa.marionette-dancer"
    },
    {
      id:"iron-maiden",name:"毒牙铁处女",cost:4,type:"进攻书灵",target:"summon",
      text:"攻击2、耐久5、移动0、涂色0。隐匿陷阱；敌人进入自身或相邻格时耐久-1，对其造成2伤害并附加禁锢。",
      stats:{attack:2,hp:5,move:0,paint:0,ai:"avoid"},
      tags:["陷阱","道具"],effectId:"alisa.iron-maiden",hidden:true
    },
    {
      id:"dollhouse",name:"微缩娃娃屋",cost:4,type:"进攻书灵",target:"summon",
      text:"攻击0、耐久5、移动0、涂色0。隐匿陷阱；敌人经过或停在相邻格时耐久-1，与其交换位置，并使其微缩至下次行动结束。",
      stats:{attack:0,hp:5,move:0,paint:0,ai:"avoid"},
      tags:["陷阱","道具"],effectId:"alisa.dollhouse",hidden:true
    },
    {
      id:"marionette-twins",name:"提线双子",cost:5,type:"进攻书灵",target:"summon",
      text:"攻击1、耐久2、移动2、涂色1。登场在相邻空格召唤复制体；一方受伤时由存活的另一方承受。同行或同列且无遮挡时，每回合涂抹两者间连线。",
      stats:{attack:1,hp:2,move:2,paint:1,ai:"avoid"},
      tags:["人偶"],effectId:"alisa.marionette-twins"
    },
    {
      id:"jack-box",name:"惊吓小丑盒",cost:3,type:"进攻书灵",target:"summon",
      text:"攻击1、耐久1、移动1、涂色1。被摧毁时涂色周围3×3区域，并将其中所有书灵向外震退2格。",
      stats:{attack:1,hp:1,move:1,paint:1,ai:"aggressive"},
      tags:["道具"],effectId:"alisa.jack-box"
    },
    {
      id:"blind-snake-guard",name:"盲眼蛇卫",cost:5,type:"进攻书灵",target:"summon",
      text:"攻击2、耐久4、移动3、涂色2。涂过的格子附加剧毒；敌方书灵在剧毒格结束行动时受到1伤害。",
      stats:{attack:2,hp:4,move:3,paint:2,ai:"aggressive"},
      tags:["人偶"],effectId:"alisa.blind-snake-guard"
    },
    {
      id:"ouroboros",name:"禁忌拼图：缝合巨怪“衔尾”",cost:16,type:"ACE进攻书灵",target:"summon",
      text:"攻击3、耐久8、移动2、涂色3，占据1×5格。免疫强制位移和斩杀；移动时吞噬陷阱或道具，每个使耐久上限+2并恢复2耐久，同时将所有敌人拉近1格。",
      stats:{attack:3,hp:8,move:2,paint:3,ai:"aggressive"},
      tags:["ACE","人偶","巨物"],effectId:"alisa.ouroboros",wide:5
    },
    {
      id:"snake-kiss",name:"蛇吻",cost:3,type:"效果卡",target:"enemy",
      text:"选择敌方书灵，使其攻击自身攻击范围内最近的友军；没有合法友军时改为自残1点。",
      tags:["魅惑","强制"],effectId:"alisa.snake-kiss"
    },
    {
      id:"graft-swap",name:"移花接木",cost:2,type:"效果卡",target:"constructSwap",
      text:"将一个己方人偶或道具与一个敌方书灵交换位置；交换后该敌方本回合无法行动。",
      tags:["人偶","道具","强制"],effectId:"alisa.graft-swap"
    },
    {
      id:"curtain-guillotine",name:"谢幕断头台",cost:5,type:"效果卡",target:"enemy",
      text:"斩杀剩余耐久不高于2且不免疫斩杀的敌方书灵，并在其原格生成惊吓小丑盒。",
      tags:["斩杀"],effectId:"alisa.curtain-guillotine"
    },
    {
      id:"substitute-puppet",name:"替罪木偶戏",cost:2,type:"效果卡·响应",target:"reaction",
      text:"在手牌中自动响应：己方人偶受到致命伤害时支付费用，免疫伤害并将其反弹给来源或最近敌人，随后随机移动1格。",
      tags:["响应","人偶"],effectId:"alisa.substitute-puppet"
    },
    {
      id:"puppet-curse",name:"人偶诅咒",cost:4,type:"效果卡",target:"enemy",
      text:"使敌方书灵变为玩具3回合：耐久上限1、攻击0、无法涂色、技能失效；期间被摧毁不会触发离场效果。",
      tags:["玩具","诅咒"],effectId:"alisa.puppet-curse"
    },
    {
      id:"green-scale-maze",name:"绿鳞迷宫",cost:8,type:"效果卡",target:"cell",
      text:"指定半径3U区域，将其中中立区域染为己方墨迹，并在所有可用中立格放置提线假人。",
      tags:["区域","陷阱"],effectId:"alisa.green-scale-maze"
    }
  ];

  global.GameContentModules = global.GameContentModules || {characters: []};
  global.GameContentModules.characters.push({role, cards});
})(window);
