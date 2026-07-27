# Fading Edge

中文名：《褪色边缘》
当前版本：v0.3.4

《Fading Edge》是一款以纸墨战场、书灵召唤、卡牌构筑和法师塔探索为核心的单机浏览器游戏。

## 开始游戏

```powershell
git clone https://github.com/rurumia/Fading-Edge.git
```

克隆完成后，进入 `Fading-Edge` 文件夹，双击 **`Fading Edge.html`** 即可开始游戏。

游戏无需安装、无需构建，也不需要启动本地服务器。推荐使用最新版 Chrome 或 Edge。请保留仓库原有目录结构，否则图片、动画和代码资源可能无法正常加载。

## 更新已有版本

如果已经通过 Git 下载过游戏，不需要删除旧文件或重新克隆仓库。进入原来的 `Fading-Edge` 文件夹后执行：

```powershell
git pull origin main
```

更新完成后，继续双击 **`Fading Edge.html`** 即可运行最新版。

如果曾修改过游戏文件并因此出现更新冲突，可以放弃这些本地代码修改，强制同步到仓库最新版：

```powershell
git fetch origin
git reset --hard origin/main
```

> **注意：** `git reset --hard` 会清除所有受 Git 管理文件中的本地修改，请先备份需要保留的代码或素材。上述 Git 更新命令只更新仓库文件，不会主动删除浏览器本地存储中的游戏进度和手动存档。

只有第一次下载游戏，或者原文件夹已经损坏、丢失时，才需要重新执行 `git clone`。

## 游戏内容

- 完整的法师大厅、角色选择、卡组预览与构筑流程
- 四名可交战角色和 68 张卡牌
- 事件、商店、锚印遗珍、地图临时物品与章节首领
- 观测评分结算、存在锚点、记忆回想、设施修复和角色房间剧情
- 可配置的书灵行动策略与模块化战斗系统
- 由设施逐级解锁、可在出发前切换的角色技能校准与专属技能珍遗

## 目录说明

- `Fading Edge.html`：可直接双击运行的游戏入口
- `src/`：应用、战斗规则、内容、AI 与界面模块
- `assets/`、`dist/`：Spine 动画及直接运行所需的打包资源
- `images/`：角色、卡面、场景与界面图片
- `vendor/`：本地浏览器运行库
- `docs/`：策划、规则与版本文档
- `tests/`、`tools/`：自动化测试和开发工具

## 开发验证

开发者可以安装 Node.js 18 或更高版本后运行：

```powershell
npm.cmd test
npm.cmd run smoke
```

自动化浏览器测试与正式入口相同，均通过 `file://` 直接加载 `Fading Edge.html`。
