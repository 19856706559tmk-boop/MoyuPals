# 摸鱼搭子 · MoyuPals

给 Windows 上的 Antigravity、Codex、ChatGPT 和 Claude 加一排像素宠物。小紫猫、白龙和螃蟹可以在输入框上方散步、叠放、接力招手，也可以隔着窗口一起喝咖啡。

![紫猫、白龙与螃蟹在输入框上方互动](docs/companions.png)

## 开始使用

需要 Windows 10 或 11 x64、PowerShell 7、Node.js 22.12 或更新版本、Python 3.11 至 3.13 x64 和 pip。桌面浮窗用 Windows 自带的 .NET Framework 编译器构建。此版本在 Node.js 26、Python 3.13 上验证。

把源码放在长期使用的可写目录，用 PowerShell 7 进入项目根目录。首次安装会下载翻译模型、Python 依赖和桌面组件，已校验的本地 Electron 缓存可以复用。

```powershell
# 安装全部客户端
.\Install.ps1

# 或者按客户端安装
.\Install.ps1 -Client Antigravity
.\Install.ps1 -Client OpenAI
.\Install.ps1 -Client Claude
```

`OpenAI` 包括 ChatGPT 与 Codex。仅构建和检查依赖时运行 `.\Install.ps1 -PrepareOnly`。已有 Argos 英译中 1.9 安装包时，可加 `-TranslationPackage .\translate-en_zh-1_9.argosmodel`。安装器会核对 SHA-256。

- **Antigravity** 默认显示紫猫。点击输入框上沿的圆环或按 `Alt+Shift+J` 打开监控面板。已有 AGY-Context 时自动精简读数。要一直显示数字，可把「输入框上沿」切到「显示读数」。安装后若宠物没出现，完全退出后用原来的桌面或开始菜单快捷方式重开。自定义启动入口需加 `--remote-debugging-port=0`。
- **Codex 和 ChatGPT** 默认显示白龙。右键选择「摸鱼搭子 · 用量与翻译」进入面板。窗口切换后，白龙会重新定位到当前输入框。
- **Claude** 默认显示小螃蟹。免费账号可以在面板的「Claude 方案」中手动选择「免费账号」。即使没有 Claude Code 用量回报，桌面伙伴也可以运行。找不到输入框时，宠物靠近 Claude 窗口底边。该客户端仅做了离线逻辑测试。

## 一起玩

右键宠物，选择「登场伙伴 → 三位搭子」使紫猫、白龙和螃蟹同屏。「全员登场」还会加入蓝鲸、牛仔蟹、墨镜蟹和巫师蟹。用「编辑默认布局」保存站位或堆叠。右键里的「自定义设置」可以调整活动时间、散步频率和互动概率。

「伙伴互动」支持接力招手、一起喝咖啡和全队庆祝。开启跨客户端联动后，另一个已运行的客户端也会收到动作。后台收到的最近动作可在返回前台时补播，有效期 30 秒。Codex 和 ChatGPT 属于同一组，切换模式共用一个浮窗。联动可在各端独立关闭。

节能模式默认开启，移动动画最高 30 帧，后台暂停走动。关闭节能模式后，前台移动最高 60 帧。表情和像素姿态保持独立节拍。

## 读数与翻译

| 客户端 | 额度与上下文 | 本机英译中 |
| --- | --- | --- |
| Antigravity | 显示客户端提供的 5 小时、周额度和重置时间。上下文优先使用当前会话的估算值，缺失时可显示 AGY-Context 提供的百分比 | 展开可识别的英文思考摘要，译文显示在原文下方 |
| Codex | 读取本地最近的用量事件。上下文为最近一次请求的总 token 数除以该请求的窗口大小，可能来自另一个会话 | 先选择可见英文摘要，在面板里读取选区或粘贴，点击「翻译」 |
| ChatGPT | 普通聊天模式缺少可用数据时显示「暂无」 | 同上 |
| Claude | 读取 Claude Code 插件实际回报的数值。免费模式仅显示可用的 5 小时额度，周额度显示「暂无」 | 同上 |

重置时间已过的旧额度会失效，等客户端返回新读数后更新。工作结束联动依赖客户端的状态变化，切换会话、断流或取消任务也可能触发动作。翻译基于本机 OPUS-MT 模型，专业术语、混合中英文和长句可能译得不准。只处理界面已展示或手动提供的文字。模型按需加载，空闲 90 秒后释放。

## 本机集成

- Antigravity 通过用户目录 `.gemini/config/plugins/moyupals` 下的 Sidecar 加载，在本机临时调试端口连接客户端。安装器为识别到的 Antigravity 快捷方式补充启动参数，把恢复记录放在 `antigravity/data`。模型和会话接口随客户端版本可能变化。
- OpenAI 和 Claude 使用 Windows UI Automation 定位输入框，透明浮窗跟随客户端。各有一个当前用户登录启动项，名称为 `MoyuPals OpenAI` 和 `MoyuPals Claude`。偏好保存在 `%APPDATA%\MoyuPals`。
- Codex 从本机 sessions 目录最近 4 个日志末尾各读取最多 512 KiB，只解析用量事件。Claude 通过 `CLAUDE_CODE_PLUGIN_DIRS` 挂载 `claude/mod`，将可用的用量和动作写入 `claude` 下的本地 JSON。若该变量已有其他插件，安装器保留原值并提示。
- 跨端动作写在 `%LOCALAPPDATA%\MoyuPals\relay` 下，每端仅保留最近一条动作、事件编号和时间。翻译走本机子进程。项目的 Git 忽略规则覆盖个人配置、运行日志、模型与编译产物。

## 验证与卸载

```powershell
# Node.js 22.13+。准备完依赖后会同时测试离线翻译
node --test test/check.mjs

# 注销全部客户端，或用 -Client 指定其中一个
.\Install.ps1 -Uninstall
```

卸载会移除本项目的启动项、插件登记和仍匹配的快捷方式参数。Antigravity 完全退出再打开后生效。本地偏好与源码保留在原目录。如需搬动项目，请先注销再重新安装。

## 来源和许可

MoyuPals 是独立社区衍生项目，采用 GPL-3.0-only。宠物引擎、桌面适配和菜单基于 CryingCamel 的 Pixel Companion，反重力读数及思考摘要适配参考 RMvdesi 的 Obsidian Prism。Claude 桥接层沿用 claude-pet 的 MIT 许可声明。详见 [LICENSE](LICENSE)、[NOTICE](NOTICE)、[上游致谢](THIRD_PARTY_NOTICES.md) 和 [Claude 桥接许可](claude/LICENSE)。

- [Pixel Companion](https://github.com/CryingCamel/Pixel-Companion)
- [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism)
- [Claude 桌面宠物](https://github.com/19856706559tmk-boop/claude-pet)
- [Argos Translate 模型索引](https://github.com/argosopentech/argospm-index) · [OPUS-MT](https://github.com/Helsinki-NLP/Opus-MT)
