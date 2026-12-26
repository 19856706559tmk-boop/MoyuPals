# 摸鱼搭子 · MoyuPals

Windows 上的一队像素宠物。小紫猫、白龙和螃蟹跟着 Antigravity、Codex、ChatGPT 和 Claude 的输入框走。开多个客户端时，三只一起串门，各自响应所对应客户端的工作状态。

![三只同时工作、结伴转场、叠罗汉及空闲动作演示](docs/tour.gif)

上图用模拟工作信号演示动画。实际动作取决于客户端可提供的状态。

## 开始使用

需要 Windows 10 或 11 x64、PowerShell 7 和 Node.js 22.12 或更新版本。OpenAI 和 Claude 版还需要 Python 3.11 至 3.13 x64 和 pip。桌面浮窗用 Windows 自带的 .NET Framework 编译器构建。此版本在 Node.js 26、Python 3.13 上验证。

把源码放在长期使用的可写目录，用 PowerShell 7 进入项目根目录。首次安装会准备桌面组件，可以复用已校验的本地 Electron 缓存。选装 OpenAI 或 Claude 时还会下载英译中模型和 Python 依赖。

```powershell
# 安装全部客户端
.\Install.ps1

# 或者按客户端安装
.\Install.ps1 -Client Antigravity
.\Install.ps1 -Client OpenAI
.\Install.ps1 -Client Claude
```

`OpenAI` 包括 ChatGPT 与 Codex。仅构建和检查依赖时运行 `.\Install.ps1 -PrepareOnly`。已有 Argos 英译中 1.9 安装包时，可加 `-TranslationPackage .\translate-en_zh-1_9.argosmodel`。安装器会核对 SHA-256。

## 整队串门

每次启动，紫猫、白龙和螃蟹一起登场。整台电脑的当前登录用户只运行一个宠物浮窗。三只会在可用的输入框之间轮流移动，通常每处停留 18 到 34 秒，正在叠罗汉、演出、拖动或操作菜单时会等一等。

- 右键宠物，选「一起串门」可以指定目的地。有两个或更多可用目的地时才显示这个菜单。在伙伴设置里取消勾选「自动串门」可留在当前客户端。
- 切换到其他应用后，三只保持置顶并继续活动。摆件默认隐藏，手动开启后只在停留的客户端处于前台时显示。透明区域允许点穿。
- 最小化的窗口不参与串门。如果所有窗口都最小化，已登场的队伍会待在屏幕工作区下沿。关闭所有已登记客户端后，浮窗退出，轻量启动程序等待下次打开。

## 角色与客户端

- **Antigravity** 在会话输入框下方显示上下文百分比，悬停查看 token 数量。已有 AGY-Context 的上下文读数时自动让位，原读数消失后自动接管。右键宠物打开伙伴设置。安装后若宠物没出现，完全退出后用原来的桌面或开始菜单快捷方式重开。自定义启动入口需加 `--remote-debugging-port=0`。
- **Codex 和 ChatGPT** 右键选择「摸鱼搭子 · 用量与翻译」进入面板。两种模式共用一只白龙。两个模式分别有独立窗口且能识别时，两处都可串门。
- **Claude** 免费账号可以在面板的「Claude 方案」中手动选择「免费账号」。即使没有 Claude Code 用量回报，桌面伙伴也可以运行。找不到输入框时，宠物靠近 Claude 窗口底边。该客户端仅做了离线逻辑测试。

## 工作动作

| 角色 | 响应的客户端 | 信号来源 |
| --- | --- | --- |
| 紫猫 | Antigravity | 本机插件提供的会话活动、运行中提示或等待确认提示 |
| 白龙 | Codex 与 ChatGPT | 输入区的停止按钮，Codex 另参考最近的本机工具事件 |
| 螃蟹 | Claude | 桌面输入区的停止按钮，接入 Claude Code 后可接收工具类别 |

工作与停留地点分开判断。多端同时忙时，相关角色同时工作，其他角色可以自己玩。按收到的信号切换敲终端、读文件、搜索、列计划、举问号牌等动作。只有忙碌信号时显示「工作中」。看不到任务状态时无法可靠判定忙闲，窗口最小化、换会话或客户端升级都可能影响检测。动画不代表任务进度或成功与否。

## 一起玩

三位空闲时会随机叠成三层，最上面的搭子先跳下来，中间的随后落地。有新工作时会提前散开。也可以右键 →「伙伴互动」→「三宠叠罗汉」点播。把「跳跃与三宠叠罗汉」权重调到 0 可以关闭随机堆叠。「动作」里还可以点播杂耍抛球和墨镜太空步。

右键宠物或摆件，在「摆件」中选择沙漏、仙人掌、小台灯、自动或隐藏。摆件隐藏后，从任意宠物的右键菜单恢复。用「本次登场」临时调整角色，如只留一只或让七只全部登场。用「编辑默认布局」保存站位或堆叠。

右键 → 伙伴互动 → 三宠小剧场，可以点播以下六套互动。三只搭子空闲且在地面上时也会自动演出。要关闭自动表演，可在「自定义设置」里将小剧场权重调到 0。

| 剧目 | 互动 |
| --- | --- |
| 彩球接力 | 两次短传，最后一只把彩球长传回起点 |
| 纸飞机传信 | 写信、放飞纸飞机、收信并回赠爱心 |
| 泡泡大作战 | 中间的搭子吹泡泡，左右轮流拍破 |
| 小鱼快递 | 螃蟹把鱼抛给白龙，白龙转交紫猫 |
| 迷你乐队 | 轮流主唱、挥荧光棒，最后一起谢幕 |
| 烟花庆功会 | 三只搭子轮流放烟花，最后一起欢呼 |

![彩球接力、纸飞机传信、泡泡大作战、小鱼快递、迷你乐队和烟花庆功会](docs/trio.gif)

「伙伴互动」还支持接力招手、一起喝咖啡和全队庆祝。节能模式默认开启，移动动画最高约 30 帧，关闭后最高约 60 帧。表情和像素姿态保持独立节拍。

## 读数与翻译

| 客户端 | 额度与上下文 | 本机英译中 |
| --- | --- | --- |
| Antigravity | 会话输入框下方只显示当前上下文占用，缺失时显示「暂无」 | — |
| Codex | 读取本地最近的用量事件。上下文为最近一次请求的总 token 数除以该请求的窗口大小，可能来自另一个会话 | 先选择可见英文摘要，在面板里读取选区或粘贴，点击「翻译」 |
| ChatGPT | 普通聊天模式缺少可用数据时显示「暂无」 | 同上 |
| Claude | 读取 Claude Code 插件实际回报的数值。免费模式仅显示可用的 5 小时额度，周额度显示「暂无」 | 同上 |

重置时间已过的旧额度会失效，等客户端返回新读数后更新。工作结束联动依赖客户端的状态变化，切换会话、断流或取消任务也可能触发动作。翻译基于本机 OPUS-MT 模型，专业术语、混合中英文和长句可能译得不准。只处理界面已展示或手动提供的文字。模型按需加载，空闲 90 秒后释放。

## 本机集成

- Antigravity 通过用户目录 `.gemini/config/plugins/moyupals` 下的 Sidecar 加载，在本机临时调试端口连接客户端。安装器为识别到的 Antigravity 快捷方式补充启动参数，把恢复记录放在 `antigravity/data`。模型和会话接口随客户端版本可能变化。
- OpenAI 和 Claude 使用 Windows UI Automation 定位输入框，透明浮窗跟随客户端。所有客户端共用当前用户的登录启动项 `MoyuPals`。升级时只合并指向本项目的旧启动项。偏好保存在项目 `.local` 下的用户子目录，首次启动时迁移原有偏好。
- Codex 从本机 sessions 目录最近 4 个日志末尾各读取最多 512 KiB，提取用量、时间和工具类别，最近的工具事件也可能来自另一会话。Claude 通过 `CLAUDE_CODE_PLUGIN_DIRS` 挂载 `claude/mod`，将可用的用量和动作写入 `claude` 下的本地 JSON。若该变量已有其他插件，安装器保留原值并提示。
- Antigravity 只向桌宠报告窗口位置、输入框相对位置、前台标记、活动类别和时间，暂存在 `.local` 用户子目录的 `antigravity.json`。翻译走本机子进程。项目的 Git 忽略规则覆盖个人配置、运行日志、模型与编译产物。

## 验证与卸载

```powershell
# Node.js 22.13+。准备完依赖后会同时测试离线翻译
node --test test/check.mjs

# 构建完成后，在隐藏的本地窗口测试动作、同时工作、自动叠罗汉和落地
npm.cmd --prefix desktop run test:stage

# 注销全部客户端，或用 -Client 指定其中一个
.\Install.ps1 -Uninstall
```

卸载会移除本项目的启动项、插件登记和仍匹配的快捷方式参数。Antigravity 完全退出再打开后生效。本地偏好与源码保留在原目录。如需搬动项目，请先注销再重新安装。

## 来源和许可

MoyuPals 是独立社区衍生项目，采用 GPL-3.0-only。宠物引擎、桌面适配和菜单基于 CryingCamel 的 Pixel Companion，反重力读数及思考摘要适配参考 RMvdesi 的 Obsidian Prism。工作动作与状态分类参考 claude-pet，Claude 桥接层沿用 claude-pet 的 MIT 许可声明。详见 [LICENSE](LICENSE)、[NOTICE](NOTICE)、[上游致谢](THIRD_PARTY_NOTICES.md) 和 [Claude 桥接许可](claude/LICENSE)。

- [Pixel Companion](https://github.com/CryingCamel/Pixel-Companion)
- [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism)
- [Claude 桌面宠物](https://github.com/19856706559tmk-boop/claude-pet)
- [Argos Translate 模型索引](https://github.com/argosopentech/argospm-index) · [OPUS-MT](https://github.com/Helsinki-NLP/Opus-MT)
