# 捕梦网（dsh-dreamcatcher）功能开发计划与可行性验证

> 状态：实施中（v0.2，2027-01-01）。第 5 节的 M0、M1、M2、部分 M4 已在插件 0.2.0 中落地；实际进展与未完成项见第 9 节，上方的规划与估时保持不变。
> 需求来源：`D:\Dreamcatcher\FEATURES.md`（v0.8.3，560 行，含产品定位、界面、订阅、云同步、任务队列、资源管理、设置、持久化与验收要点）。
> 约束：仓库 `charlotte-lxy/dsh-dreamcatcher` 需继续支持通过 GitHub 链接直接安装；遵循 `AGENT.md` 的自动提交约定；不改动 DSH 本体，不依赖本机的 `dreamcatcher-dsh` 参考插件。

## 1. 目标

把原 Windows 桌面应用「捕梦网」的用户可见功能复刻进本 DSH 插件：左侧“捕梦网”入口打开同名分页，分页内提供资源获取（单资源 / UP 主）、订阅（添加 / 管理 / 自动检测）、资源管理（全部 / 视频 / 音频 / 标签 / 一键打标）、下载与上传任务队列、绿联云同步、设置（订阅下载 / 账号 / 网络 / 更新）。

明确不做（v1）：DRM 内容、直播录制、弹幕/字幕下载、批量抓 B 站收藏夹、多账号同时在线、YouTube 账号登录、YouTube 频道列表、独立上传任务管理界面。

## 2. 可行性结论（先行）

**总体可行，B 站核心链路已经在本机端到端跑通；但 DSH 插件形态要求对 4 处原桌面能力做适配，另有 3 个外部服务受本机网络/账号所限未能端到端验证。**

| 能力 | 结论 | 依据（详见 §3） |
| --- | --- | --- |
| 插件外壳、侧栏“捕梦网”入口、分页 | ✔ 已验证（此前 GitHub 链接安装 + 自检通过；当前占位 UI） | 本仓库既有实现 |
| DSH 宿主加载 Host 代码、注册 HTTP 路由 | ✔ 可行 | `cordis_inspect` 确认 `webServer.register`；本机参考插件已在用 `/api/dreamcatcher/*` 路由 + SSE |
| 外部引擎（yt-dlp / ffmpeg）执行 | ✔ 可执行，但需放在插件私有可写目录 | 原 `D:\Dreamcatcher\bin` 下运行报错；复制到可写目录后 yt-dlp 与 ffmpeg 均工作 |
| B 站解析、下载、合并、时长校验 | ✔ 端到端通过（公有视频 360p，含 ffmpeg 合并与时长比对） | §3.2 |
| B 站 UP 主列表（WBI 签名）、标签 | ✔ 接口直连可达；签名算法上游已有，移植后需实测 | §3.2 |
| B 站登录（原为 Electron 内置窗口） | ✘ 原方案不可用 → 扫码登录可行（生成接口已验证，轮询待真机扫码） | §3.3 |
| YouTube | △ 网络可达，但当前出口被要求“登录确认”；需 cookies 或更换出口 | §3.3 |
| Hanime1.me | △ 本机不可达（直连超时、代理 Cloudflare 403）；需可访问网络/cookie | §3.3 |
| 绿联云同步 | △ 未验证（无账号）；上游 `ugreen.js` 可移植 | §3.4 |
| 任务队列、并发、限速、取消、历史 | ✔ yt-dlp 支持限速/进度；队列与状态机由宿主实现 | 设计 |
| 订阅（4 类源、更新范围、忽略、自动检测） | ✔ B 站路径可行；Hanime 同其网络风险 | 设计 |
| 资源管理 / 标签 / 一键打标 / 回收站 | ✔ 纯本地；回收站需用 PowerShell 替代 `shell.trashItem` | 设计 |
| 应用自更新（替换并重启） | ✘ DSH 插件无法自替换 → 改为“检查更新 + 提示到插件管理器更新” | §3.5 |
| 自动检测 | ✔ 但仅在 DSH 宿主运行期间生效（无独立后台进程） | §3.5 |

## 3. 可行性验证记录（2027-01-01，本机）

环境：DSH NEXT 0.3.0-rc.3（desktop profile）、宿主进程为 `DSH NEXT.exe --expose-internals … lib/host.js`（Electron 的 Node 模式）、Node v24.19.0、yt-dlp `2026.10.26`、ffmpeg `7.1.1-essentials_build-www.gyan.dev`、本机代理 `127.0.0.1:7890` 在线。

### 3.1 引擎必须放在可写目录
- 直接运行 `D:/Dreamcatcher/bin/yt-dlp.exe --version`：`[PYI-45632:ERROR] Could not create temporary directory!`。
- 直接运行 `D:/Dreamcatcher/bin/ffmpeg.exe -f lavfi -i sine=duration=2 -y out.wav`：`Error opening output file out.wav. … Permission denied`（输出到临时目录同样被拒）。
- 把两个 exe 复制到可写目录后：`yt-dlp --version` 输出 `2026.10.26`；`ffmpeg` 生成 2 秒 wav 成功，且 `ffmpeg -hide_banner -i t2.wav` 读出 `Duration: 00:00:02.00`。
- **结论**：插件不能直接调用原程序目录下的引擎；应在插件数据目录（如 `%USERPROFILE%\.dsh\dreamcatcher\bin`）维护可写引擎副本，首次使用时下载或由用户导入，更新时替换副本。

### 3.2 B 站端到端（已通过）
- 直连/代理对比：`https://api.bilibili.com/x/web-interface/view?bvid=BV1GJ411x7h7` 直连 `http=200`（7525 B），经本机代理返回 `http=412`（HTML 风控页）；`space.bilibili.com/2/upload/video` 直连 200；未签名的 `x/space/wbi/arc/search?mid=2` 返回 HTML 风控 → **B 站固定直连 + WBI 签名必需**（上游 `main/bilibili.js` 已有 `mixinKey`、`/x/space/wbi/arc/search` 与充电筛选逻辑）。
- `yt-dlp -J --skip-download --proxy "" --js-runtimes node https://www.bilibili.com/video/BV1GJ411x7h7` 退出 0：标题 `【官方 MV】Never Gonna Give You Up - Rick Astley`、时长 `212.393`、UP 主 `索尼音乐中国`、15 个格式、tags 数组非空。
- 真实下载：`-f 30016+30216 --ffmpeg-location <ffmpeg 副本>` → `sample.mp4` 10,516,158 B（640×360 h264 + AAC 48 kHz，`Merger: Merging formats`）；ffmpeg 读回 `Duration: 00:03:32.39`（212.39 s），与元数据 212.393 s 比值 99.998%（阈值要求 ≥ 90% 才不告警）→ **时长校验（<90% 警告保留文件）可实现**。
- 登录：`GET https://passport.bilibili.com/x/passport-login/web/qrcode/generate` 直连返回 `code=0`，含扫码 `url` 与 `qrcode_key`；`/x/passport-login/web/qrcode/poll?qrcode_key=…` 待人工扫码验证。**上游采用的 Electron 内置登录窗口在本宿主不可用**（宿主为 Node 模式，无 `BrowserWindow`）。
- 标签接口 `/x/tag/archive/tags?bvid=…` 返回 `code=0` 与 `tag_name` 列表。
- 未测：充电专属视频、多 P 视频、试看片段识别（需有权限的账号与样本）。

### 3.3 其他来源与网络
- YouTube：`https://www.youtube.com/` 经代理 `http=200`；`yt-dlp -J` 测试视频 `jNQXAC9IVRw` 失败：`Sign in to confirm you're not a bot… Use --cookies-from-browser or --cookies`（`BaW_jenozKc` 视频不可用）。**代码路径可实现，但当前出口需用户 cookies 或更换网络，未验证通过。**
- Hanime：直连 15 s 超时；经代理 `http=403`，页面标题 `Attention Required! | Cloudflare`；`/search?query=…` 同样 403。**本机不可达；需可访问该站的网络/用户 cookie 才能端到端验收；列为高风险项。**
- GitHub API `api.github.com/repos/yt-dlp/yt-dlp/releases/latest`：`http=200`（引擎/插件发行下载路径可用）。

### 3.4 宿主与参考实现
- `cordis_inspect` 的 Host 服务目录包含：`webServer`（`register(route)`、`getOrigin()` 等）、`subprocess`、`credentials`、`tools`、`timer`、`clientModules`、`sync` 等。
- 本机已安装的另一个插件 `dreamcatcher-dsh`（`D:/DreamCatcherDSH/plugin`，link 安装）通过 `webServer.register` 挂载 `/api/dreamcatcher/{rpc,events,assets,health}`，POST RPC + SSE 事件推送；说明该通信方案在本 DSH 宿主上可用。但它的 `electron-shim.js` 的 `BrowserWindow` 并不真正显示窗口，登录态依赖“沿用原程序数据目录”（本机门槛），**不能作为跨设备登录方案，本插件不依赖它**。
- 当前 `dsh-dreamcatcher` 已注册 `main`（key `dsh-dreamcatcher`）与 `sidebar.panellist`（id 同，label “捕梦网”）两个插槽。
- 上游原工程（Electron，无外部 npm 依赖）中：9 个模块 `require('electron')`（auth / downloader / hanime / main / proxy / store / tags / ugreen / updater），其余为纯 Node 逻辑（`bilibili.js`、`subscription.js` 等），移植到 Host 时主要改写这些 Electron 使用点。

### 3.5 必须调整的 4 处（DSH 形态导致）

| FEATURES 原要求 | DSH 插件现实 | 计划调整 |
| --- | --- | --- |
| 10.2 内置登录窗口 | 宿主无 `BrowserWindow` | 面板内二维码扫码登录（`qrcode/generate` + 轮询 `poll`），登录态存本机并导出 Netscape cookies 供 yt-dlp；可另提供粘贴 Cookie 入口 |
| 10.4 / 10.5 下载并安装更新、自动重启 | 插件不能替换自身，DSH 插件由 DSH 插件管理器/市场更新 | 改为“检查本插件新版本 → 面板提示条 → 到 DSH 插件管理器/市场更新”；下载引擎（yt-dlp/ffmpeg）仍支持独立下载更新 |
| 启动后台检查、自动检测 | 插件仅随 DSH 宿主运行，无独立后台/托盘 | 自动检测与启动后补传在 DSH 运行期间执行 |
| 数据存程序目录 `data`、文件夹选择对话框 | 插件目录会被更新覆盖；无 Electron `dialog` | 数据存 `%USERPROFILE%\.dsh\dreamcatcher`（可用环境变量覆盖）；目录选择用插件内目录浏览弹窗（宿主列目录） |

其余需要 Node 等价实现的小项：回收站删除（PowerShell Shell.Application 或等效）、系统代理探测（Windows 注册表/环境变量）、系统通知改为面板内提示条、复制路径用 `navigator.clipboard`。

## 4. 目标架构

### 4.1 目录结构（拟）

```text
dsh-dreamcatcher/
  package.json / cordis.patch.yml   # 维持现有 dsh.bundle + dsh.client(web) 声明，GitHub 安装
  index.js                          # Host 入口（export function apply(ctx)），加载 src/host
  client.js                         # Client 构建产物（提交仓库；由 src/client 构建）
  src/host/    app.js router.js events.js settings.js engines.js auth-bilibili.js
               bilibili.js hanime.js ytdlp.js queue.js subscription.js ugreen.js
               media.js tags.js updates.js paths.js proxy.js net.js
  src/client/  main.jsx store.js api.js App.jsx Topbar.jsx
               pages/{Get,Up,SubsAdd,SubsManage,Resources,Settings}.jsx
               modals/{Tasks,SubsSettings,Filter,CloudBrowser,FolderPicker,Confirm}.jsx
  src/shared/  protocol.js constants.js
  scripts/     build-client.mjs self-test.mjs
  locale/      zh.json en.json
  docs/        DEVELOPMENT_PLAN.md DETAIL.md
```

- 仍保持零运行时依赖的 Host（纯 Node ESM + 内置模块）；Client 用 `esbuild` 在开发期把 React JSX 打成单文件 `client.js` 提交，安装端无需构建。
- 现有 `client.js` 的 `window.__ModuleLoader__.load({ id, factory(require){ const React = require('react'); … } })` 形式保留，仅把工厂内容改为构建产物。

### 4.2 Host 设计

- **入口**：`export function apply(ctx)`，`inject: ['webServer']`，用 `ctx.effect` 注册清理；异常写入数据目录日志（脱敏）。
- **通信**：同源路由前缀 `/api/dreamcatcher`：`POST /rpc`（`{method, params}` → `{ok, data, error}`）、`GET /events`（SSE，环形缓冲 500 条，带 `lastEventId` 重连补偿）、`GET /health`。客户端 `fetch` 自动携带 DSH 会话 Cookie。
- **事件**：`queue.changed`、`task.progress`、`task.done`、`subs.progress`、`subs.checked`、`subs.auto`、`upload.progress`、`upload.done`、`update.available`、`log`。进度事件 250 ms 节流。
- **持久化**：数据目录默认 `%USERPROFILE%\.dsh\dreamcatcher\`：`settings.json`、`auth/bilibili.json`、`auth/cookies.txt`、`subscriptions.json`、`history.json`、`uploads.json`、`tags.json`、`engines.json`；原子写（临时文件 + rename），带 schema 版本；凭据文件 0600、日志脱敏、永不入库。
- **引擎管理**：`engines.js` 记录 yt-dlp / ffmpeg 的版本、SHA-256、路径；首次使用或用户点“更新下载引擎”时从官方发布源下载到 `bin/` 并校验，解压用内置模块/PowerShell；提供“从本机导入引擎”作为离线兜底。
- **网络**：`proxy.js` 实现 跟随系统（Windows 注册表 `ProxyEnable/ProxyServer` 或环境变量）/ 直连 / 自定义（`http://`、`socks5://`）；B 站相关请求强制直连，其余按设置；Host 侧 `fetch` 通过 undici `ProxyAgent` 支持自定义代理；yt-dlp 传 `--proxy ""` 或 `--proxy <url>`。
- **B 站模块**：`auth-bilibili.js`（二维码生成/轮询/登录状态/退出/cookies 导出）；`bilibili.js`（WBI 签名、空间全部视频含充电、标签、充电/合作区分、`b23.tv` 短链解析、试看/时长提示）。
- **Hanime 模块**：`hanime.js`（观看页解析：标题/上传者/日期/时长/封面/1080p·720p·480p 及标签过滤；清单/上传者/搜索 3 类订阅；分页加载；按订阅类型生成前缀）。
- **yt-dlp 包装**：`ytdlp.js` 负责解析（`-J`）、下载（`--newline` + 自定义 `--progress-template` 解析进度/速度/ETA/总量，`-f` 画质选择、`--merge-output-format mp4`、`--limit-rate`、`--cookies`、`--proxy`、`--js-runtimes node`），进程取消（kill 进程树）；下载完成后：
  - 用 ffmpeg 读回实际时长，`实际/元数据 < 0.9` → 任务标记 ⚠ 警告并保留文件；
  - 拉取并保存标签；
  - 若启用云同步则触发上传。
- **队列**：全局下载队列单例，`maxParallel` 1–10（默认 2，超出按加入顺序）、`limitRate` KB/s（0/空不限）；状态 排队中/下载中/已完成/失败/已取消；取消不占名额；历史持久化；重启后在跑任务标记失败/取消，历史保留。
- **订阅**：模型对齐 FEATURES 第 6 章（名称、类型、来源标识、添加时间、更新范围、仅拉最新、自动下载、忽略清单含时间、更新清单缓存含展示信息、上次检查时间、总数、云同步设置与最近同步记录）。统一 `Item` 结构（`id/title/url/cover/duration/uploadDate/uploader/charging/tags/source/ext`）。待下载 = 范围过滤 → 去忽略 → 去本地已下载 → 去云端同名同大小。`仅拉最新` 遇首个已下载/已上传即停翻页。自动检测用 `ctx.timer`（默认关、5–1440 分钟、首个在间隔之后、逐个订阅串行、首次只建基线、提示最多 3 个订阅名）；自动下载开启则新视频入队，完成后自动上传。
- **资源管理**：`media.js` 递归扫描下载目录识别视频/音频；`tags.js` 标签规范化（去空、不区分大小写去重、≤40）、一键打标（按文件名识别 BV 号 / YouTube 11 位 ID / Hanime 3–10 位数字，统计新打标/无标签/失败/已打标跳过/无法识别）；回收站删除用 PowerShell；`位置`/`复制路径` 由 UI 与 `navigator.clipboard` 处理。
- **云同步**：`ugreen.js` 移植上游（登录 RSA 加密、token 缓存与过期重登、根目录/目录浏览、新建文件夹、上传、同名同大小跳过、删除本地前云端校验、同步记录）；同一订阅同一时间一轮，后续触发排队不丢；启动后自动补跑；上传进度进入事件与任务角标。
- **更新**：`updates.js` 检查本插件 GitHub 最新 Release/tag 并与 `package.json` 版本比较，返回版本列表与更新说明给设置页（仅提示，不做替换/重启）；`engines.js` 负责下载引擎独立更新。
- **设置**：下载目录（校验可写，否则回退默认并提示）、自动检测开关/间隔、代理模式/地址、最大并行/限速、B 站账号状态（扫码/退出）、绿联云账号与密码（密码不回显，留空不改）、更新信息。

### 4.3 Client 设计

- 入口沿用现有 `client.js` 结构（`main` slot key `dsh-dreamcatcher`；`sidebar.panellist` id 同，label “捕梦网”）。
- 组件：顶栏（图标、名称、版本、运行/上传/下载状态、速度、任务角标、更新提示条）；四个主导航模块（资源获取：单资源/UP 主；订阅：添加/管理；资源管理：全部/视频/音频；设置：订阅下载/账号管理/网络/更新）；弹窗（任务列表含下载/上传页签、订阅设置、筛选、选择文件夹、选择云目录、确认、画质/更新说明等）。
- 状态：轻量 store + `api.call()`（POST `/rpc`）+ SSE 订阅；表单即时校验、按钮忙碌禁用；弹窗 Esc 逐层关闭；文案逐条对齐 FEATURES（含空态/错误/忙碌提示）。
- 样式：独立 CSS（`dc-` 前缀），颜色用 `--dsw-alias-*` 主题变量并带回退值，不依赖 Harness Client 内部包。

### 4.4 数据模型（概要）

- `settings.json`：`downloadDir`、`autoCheck{enabled,intervalMin}`、`proxy{mode,url}`、`maxParallel`、`limitRate`、`engine{...}`。
- `auth-bilibili.json`：`{name, face, vip, cookies:{...}, updatedAt}`；`cookies.txt` 为 Netscape 格式（含 `#HttpOnly_`）。
- `subscriptions.json`：`[{ id, type, sourceKey, name, avatar, addedAt, updateRange, latestOnly, autoDownload, ignored:[{id,title,date}], items:[…缓存], lastCheckAt, total, cloud:{target?, autoUpload?, deleteLocalAfter?, lastSync} }]`。
- `history.json` / `uploads.json` / `tags.json`：任务与上传历史、按站点+ID 的标签记录。
- `engines.json`：`{ytdlp:{version,sha256,updatedAt}, ffmpeg:{version,sha256,updatedAt}}`。

## 5. 里程碑与任务分解（估计按单人全职）

| 里程碑 | 主要内容 | 产出的验收点 | 估时 |
| --- | --- | --- | --- |
| **M0 基础骨架** | esbuild 构建链与源码分层；Host 入口/router/SSE/事件总线/settings/数据目录/日志；`engines`（下载、校验、更新、导入）；Client 壳（顶栏、四导航、store、弹窗基座、CSS 主题）；`self-test` 扩展 | 插件可加载；`/api/dreamcatcher/health` 与 RPC 可用；设置读写；引擎状态/更新可用；占位页替换为新壳 | 2 d |
| **M1 登录与下载核心** | B 站二维码登录/退出/cookie 导出；yt-dlp 解析/进度/取消/画质/合并；队列（并发、限速、历史、节流事件）；单资源页（输入校验、解析、预览、画质、标签、日志、错误文案）；UP 主页（WBI 列表、充电、三项筛选、全选、批量）；资源管理 + 标签 + 一键打标 + 回收站/位置/复制；文件名规则；时长校验与 ⚠ | FEATURES 4、5、8、9 与验收 ①–④⑨ | 4 d |
| **M2 订阅体系** | 4 类源解析与“搜索订阅”预览（10 +10、重复更新）；管理列表/展开（一次只一个）/待下载计算/单与批量忽略/订阅设置全部校验与文案；检查更新（本地/云端命中、仅拉最新停翻页、结果文案）；自动检测（间隔、基线、串行、提示条）与自动下载 | FEATURES 6 与验收 ⑤⑥⑩（自动检测部分） | 3 d |
| **M3 云同步与上传** | 绿联云登录/账号管理/会话复用过期重登；目录浏览（根、进入、上一级、新建文件夹、选择校验）；上传引擎（串行排队、同名同大小跳过、自动建目录）；下载完成自动上传、启动补跑、删除本地前校验、同步记录；上传页签进度/历史/清除；订阅设置云同步项 | FEATURES 7 与验收 ⑦⑧（上传部分） | 2.5 d |
| **M4 设置、网络、更新、打磨** | 设置页四组与全部校验文案；代理三模式（跟随系统/直连/自定义）+ B 站固定直连 + 测试连接；更新检查、多版本说明、引擎更新；启动后自动检查新版 + 提示条；全量回归空/错/忙态、Esc、长文本 | FEATURES 10 与验收 ⑩⑪ | 2 d |
| **M5 发布准备** | 版本号与构建产物、`self-test`、README/DETAIL 更新；在干净 profile 用 GitHub 链接重装验证；打 tag/Release；更新 dsh-market 描述与未验证项标注 | 其他设备可经 GitHub 链接安装并加载新功能 | 1 d |

合计约 **14.5 人日**；关键路径 M0 → M1 → M2 → M3 → M4。若先交付核心 MVP，可先做 M0–M2 + M4（约 11 d），云同步与更新提示随后迭代。

## 9. 实施进展（2027-01-01，v0.2.0）

> 本节记录实际落地情况；上方第 1–8 节为初始规划与估算，保持不变。

### 9.1 已完成（0.2.0）
- **M0 基础骨架（完成）**：`src/host/` 按服务拆分（`app.js` 路由/SSE/设置/自动检测、`store.js` 数据目录、`bilibili.js`/`hanime.js` 源解析与 WBI、`ytdlp.js` 下载/探测/引擎更新、`auth.js` 扫码登录与 cookie、`subscriptions.js`、`tasks.js` 队列、`files.js` 资源管理与回收站、`tags.js` 标签、`proxyFetch.js`、`zip.js`、`selftest.mjs`）；`src/client/` React 源码经 esbuild 构建为 `client.js`（IIFE，只 require('react')）；`index.js` 通过 `webServer` 注入挂载 `/api/dsh-dreamcatcher/rpc` 与 `/api/dsh-dreamcatcher/events`。
- **M1 下载核心（基本完成）**：B 站扫码登录/退出/手动导入 Cookie；yt-dlp 探测、画质选择、音频下载、进度/取消/时长校验；B 站 UP 主视频列表（WBI 签名、充电筛选、月份/时长筛选）与批量下载；资源管理列表（全部/视频/音频）、标签显示/打标、一键打标、删除到回收站；命名规则按 FEATURES。
- **M2 订阅体系（基本完成）**：Hanime 播放清单/上传者/搜索 + B 站 UP 空间 4 类预览；添加/重复更新；待下载计算（本地已下载/已上传/忽略排除）；检查更新；单个/批量忽略；订阅设置（名称、更新范围、仅拉最新、自动下载）；自动检测（间隔、基线、提示）。
- **M4 设置/网络/更新（部分完成）**：下载目录、并发、限速、代理三模式与测试连接、订阅下载设置、更新检查（GitHub release）、引擎更新（yt-dlp/ffmpeg 下载与解压）、账号管理（B 站扫码/导入 Cookie/退出）、更新提示条。
- **M5 发布准备（进行中）**：版本 0.2.0；`npm test`、`npm run test:host`；README/DETAIL/DEVELOPMENT_PLAN 更新；待完成：本机/干净 profile 重装验证、打 tag/Release、dsh-market YAML 描述更新。

### 9.2 尚未实现（列入后续迭代）
- **M3 绿联云同步与上传**：未实现（账号管理仅 B 站；暂无云同步设置与上传页签，顶栏无上传状态）。参考源 `D:\Dreamcatcher\main\ugreen.js`、`upload.js` 可移植。
- 订阅忽略清单的界面（后端已支持 `subs:ignore/unignore`，订阅设置弹窗未提供忽略项管理 UI）。
- 订阅设置弹窗中的云同步选项与「仅拉最新」仅 B 站的限制在 UI 层未显式禁用。
- 资源管理「打开位置」「复制路径」按钮：`files:open` 频道当前不存在，点击会给出提示。
- 界面截图与扫码登录、订阅检测的 DSH 真机验证尚未记录（宿主侧引擎更新、解析、下载与取消已在隔离目录实测，见 9.4）。

### 9.3 自动验证结果
- `node --check client.js`：通过。
- `node scripts/self-test.mjs`：通过（`bundle self-test passed: {"version":"0.2.0","slots":["main","sidebar.panellist"],"label":"捕梦网","panelKey":"dsh-dreamcatcher","panelClass":"dc-root"}`）。
- `node src/host/selftest.mjs`：28 组断言全部通过。
- 契约冒烟（隔离数据目录 `.probe/home`，直接调用 `App.handle`）：`app:version`、`settings:get`、`files:list`、`tasks:list`、`folders:list`、`auth:status` 返回符合约定；无引擎时 `video:probe` 给出「下载引擎未就绪」提示；`subs:preview` 拒绝非订阅链接并给出正确提示。
- 引擎下载地址（2027-01-01 实测，HEAD 200）：yt-dlp.exe 23,676,803 字节；FFmpeg zip 208,154,745 字节。

### 9.4 真实验证记录（2027-01-01，隔离数据目录 `.probe/home`，经本机 HTTP 代理）
- **引擎更新**：`engine:update { engine: 'all' }` 成功（约 25.7 秒），下载 `yt-dlp.exe` 23,676,803 字节（`--version` → `2026.12.12`）与 ffmpeg zip 208,154,745 字节，并解压提取 `ffmpeg.exe` 174,881,792 字节（`-version` → `N-131233-gbb18a56c46-20261231`）。
- **代理修复**：`src/host/proxyFetch.js` 新增 `sameProxy` / `envProxyHandles`：当 `NODE_USE_ENV_PROXY=1` 且环境变量代理与解析到的代理一致时改用 Node 内置 `fetch`。此前自实现 CONNECT 读取 `release-assets.githubusercontent.com` 响应体时挂起，导致 `engine:update` 报 `read ECONNRESET`；修复后同一代理路径 25.7 秒完成。
- **解析**：`video:probe` 对 `https://www.bilibili.com/video/BV1GJ411x7h7` 返回标题「【官方 MV】Never Gonna Give You Up - Rick Astley」、UP 主「索尼音乐中国」、时长 212.393 秒、8 档以上 formats（1080p/720p/480p…，含 avc1/hev1/av01）、7 个标签。
- **下载**：`video:download { maxHeight: 360 }` → 任务 `done`，文件 9,617,083 字节，约 3 秒完成；文件名符合 `UP名_上传日期_标题[BV号].mp4` 规则（`downloads/索尼音乐中国/索尼音乐中国_2019-12-31_【官方 MV】Never Gonna Give You Up - Rick Astley [BV1GJ411x7h7].mp4`）；完成后自动抓取标签并写入资源库（`files:list` 中 `tagged: true`，6 个标签）。
- **取消**：启动 1080p 下载约 0.6 秒后 `video:cancel { id }` → `{ ok: true }`，任务状态变为 `canceled`。
- **未通过**：`subs:preview https://space.bilibili.com/2` 无登录态时返回「B 站风控拦截（-352），请稍后重试或确认登录态」，需登录后复测；扫码登录、Hanime 抓取、绿联云同步、自动订阅定时器与界面截图仍未实测。

### 9.5 修复与变更（0.2.1，2027-01-01）
- **扫码登录弹窗不显示二维码**：宿主 `auth:qrStart` 返回 `{ key, url, svg }`（`svg` 为二维码 SVG 字符串），而客户端 `toQrImage` 只识别 `png/image/dataUrl/qrDataUrl`，导致 `qr.image` 为空并显示「未能获取二维码图片」。修复：客户端新增 `svg` → `data:image/svg+xml;charset=utf-8,<encoded>` 的转换并优先使用；宿主同时返回 `dataUrl`（`createDataURL` 生成的 GIF data URL）作为备用字段。`qrPoll` 成功时返回 `status: 'confirmed'`，客户端已有对应判定，无需改动。

### 9.6 修复与变更（0.2.2，2027-01-01）
- **亮色背景上的按钮文字对比度**：DSH 主题的 `--dsw-alias-brand-primary` 在浅色主题下是深色（`bluish-1000`）、深色主题下是亮色（`bluish-50`），且 `src/client/styles.js` 的 `.dc-root button { color: inherit }` 特异性高于 `.dc-btn-primary`，把主按钮文字覆盖为继承色，导致深色主题亮底亮字。修复：新增 `--dc-on-brand`（浅色主题 `#fff`，`body[data-ds-dark-theme]`/`[data-ds-dark-theme]` 下 `#111214`）；把按钮默认规则改为低特异性 `:where(button)`；`.dc-btn` 显式使用 `--dc-text`；`.dc-btn-primary`、`.dc-badge-num.is-on`、`.dc-seg-btn.is-active` 统一改用 `--dc-on-brand`。

### 9.7 新功能（0.2.3，2027-01-01）
- **下载引擎更新进度**：`src/host/proxyFetch.js` 导出 `streamDownload()` 流式写入 `.part` 并回调 `onProgress`（本地分块下载测试 3/3 次进度事件、中断清理 `.part` 通过）；`src/host/ytdlp.js` 的 `downloadTo/updateYtDlp/updateFfmpeg/updateEngines` 改为流式下载并逐步发出进度事件（phase: start / download / extract / done / error / complete，含 current、percent、received、total、speed、eta）；`src/host/app.js` 把事件经 SSE `engine:progress` 广播；`src/client/App.jsx` 订阅并在设置页展示进度条、大小、百分比、速度、剩余时间。`yt-dlp` 真实更新已实测收到 200,000 字节起的进度事件（9.5%→100%，约 4.5 MB/s）；`ffmpeg` 失败分支实测发出 error 事件。
- **缺失引擎启动提示**：`app:version` 返回的 `engines` 中 `ytdlp`/`ffmpeg` 任一为 false 时，`App.jsx` 在启动后弹出「未检测到下载引擎」弹窗；「一键下载并前往设置」把设置页切到「更新」标签并递增 `autoUpdateKey`，`SettingsPage.jsx` 消费后自动调用 `engine:update`，更新结束后刷新 `app:version`。
- 版本：`package.json` 0.2.3；`node scripts/build-client.mjs`（client.js 115.2kb）、`node --check client.js`、`node scripts/self-test.mjs`、`node src/host/selftest.mjs`（28 组）全部通过。

### 9.8 新功能（0.2.4，2027-01-01）
- **搜索记录**：新增宿主模块 `src/host/searchHistory.js`（`search-history.json`，各类型最多 30 条、去重、按时间倒序），在 `src/host/app.js` 注册 `history:list` / `history:add` / `history:remove` 三个频道；`src/client/pages/FetchPage.jsx` 在单资源与 UP 主输入卡片下方渲染 `SearchHistory` 列表（各带标题「单资源搜索记录」/「UP 主搜索记录」），发起解析/获取视频列表时自动记录，点击条目回填输入框，右侧「删除」按钮单独删除；`src/client/styles.js` 增加 `.dc-history-*` 样式（使用主题 token，深浅色自适应）。
- 宿主自测 `src/host/selftest.mjs` 增加 history 断言（分类、去重、有序、删除、非法类型与空内容校验）。

### 9.9 缺陷修复（0.2.5，2027-01-01）
- **订阅 / UP 主列表返回 `B 站接口返回 -403：访问权限不足`**：根因是 `src/host/bilibili.js` 的 `mixinKey()` 把 `img_url` 与 `sub_url` 拼接成一个字符串后只取最后一段路径，得到 32 位 `subKey` 并直接当作 WBI mixin key（未做 `MIXIN_TABLE` 重排），导致 `w_rid` 签名错误，B 站 `x/space/wbi/arc/search` 返回 -403（并非充电权限问题；各 UP 主、直连与代理均复现，card/nav 接口正常）。
- 修复：`mixinKey()` 分别取两个 URL 的文件名（不含扩展名）拼成 64 位 `raw`，再按 `MIXIN_TABLE` 重排取前 32 位；长度不足时抛出「B 站签名数据异常，请稍后重试」（与上游 `D:\Dreamcatcher\main\bilibili.js` 一致）。
- 验证：标准测试向量 `7cd084941338484aae1ad9425b84077c` + `4932caff0ff746eab6f01bf08b70ac45` → `ea1db124af3c7062474693fa704f4ff8`；本机登录态对 UP 主 `3493282111818202`：`up:list` 返回 58 个视频（充电 45、普通 13，作者「陈玺颜」），`subs:preview` 返回 `bilibili:up:3493282111818202`（total 58、已下载 19、待下载 39）。`src/host/selftest.mjs` 增加 WBI mixinKey 回归断言。
- 版本：`package.json` 0.2.5；`node scripts/self-test.mjs`、`node src/host/selftest.mjs` 全部通过。

### 9.10 体验优化与下载前检查（0.2.6，2027-01-01）
- **搜索记录**：`src/host/searchHistory.js` 记录结构升级为 `single: {url, at, title, bvid, thumb, site, probe?}` 与 `up: {url, at, name, face, title, bvid, thumb, data?}`；`sanitizeProbe` / `sanitizeVideo` / `sanitizeUpData` 精简缓存（formats ≤100、UP 视频 ≤500、字符串截断），`addSearchHistory(paths, type, url, meta)` 合并旧缓存（不带 probe/data 时保留），旧版仅 url 记录仍兼容。`src/client/pages/FetchPage.jsx` 的 `SearchHistory` 改为显示缩略图 + 标题 + BV 号与副信息；点击记录直接用缓存结果（`pickHistory` / `pickUpHistory`），旧记录才重新请求；仅解析/获取列表成功后才写入记录摘要。
- **单资源页**：移除「最近任务」卡片，任务统一在顶栏「任务列表」查看。
- **下载前存在性检查**：`src/host/bilibili.js` 新增 `checkVideoAvailable(bvid, opts)`（`x/web-interface/view`，-404/62002/62004/62012 判定为已下架/不可见，其它错误原样抛出）；`src/host/app.js` 的 `enqueueDownload` 改为 async，对 B 站视频先检查再入队并提示原因；`src/host/ytdlp.js` 的 `explainYtDlpError` 增加「视频不存在/已下架/404」分类。
- 验证：`node scripts/build-client.mjs`（client.js 121.2kb）、`node --check client.js`、`node scripts/self-test.mjs`（version 0.2.6）、`node src/host/selftest.mjs`（30 组）全部通过。

### 9.11 绿联云云同步（0.2.7，2027-01-01）
- **宿主新增模块**：`src/host/ugreen.js`（账号配置、RSA 加密登录、会话 20 分钟复用、`/volume1` 共享目录与普通目录浏览、逐级建目录、8MB 分块上传、登录态失效自动重试一次）与 `src/host/uploads.js`（上传任务、`uploads:list/clearHistory/clearLocal`、同名同大小跳过、自动/手动同步、上传进度事件、删除已上传的本地文件、上传历史）。
- **宿主集成**：`src/host/app.js` 新增 `ugreen:config/save/test/logout/listDir/mkdir`、`subs:sync/syncAll`、`uploads:list/clearHistory/clearLocal` 频道；`_subsWithCloud()` 为订阅附加云同步状态；下载任务完成（`onDownloadDone`）时自动触发对应订阅的自动上传；启动后 3 秒补跑一次漏掉的上传任务。`src/host/tasks.js` 的公开任务新增 `subKey` 字段。
- **客户端**：`SettingsPage.jsx` 账号管理新增绿联云账号表单（保存并登录、测试连接、退出登录）；`Dialogs.jsx` 的订阅设置弹窗新增云同步配置与目录选择弹窗（`CloudDirPicker`），任务列表新增「上传」页签（实时进度、上传任务、上传历史）；`SubsPage.jsx` 订阅卡片新增云同步状态与「立即同步」；`App.jsx` 接入上传状态与 SSE 事件。
- **验证**：`node scripts/build-client.mjs`（client.js 144.3kb）、`node --check client.js`、`node scripts/self-test.mjs`（version 0.2.7）、`node src/host/selftest.mjs`（30 组）全部通过；绿联云模块 mock 测试 33 组断言通过；`ugreen.js`/`uploads.js` 的真实 NAS 登录与上传待在用户提供账号后实测。

### 9.12 绿联云视频流（0.2.8，2027-01-01）
- **需求**：用户要求先只实现绿联云的视频流，B 站等其他网站暂不考虑。
- **宿主**：`src/host/ugreen.js` 新增 `openFileStream(paths, remotePath, {method, range})`（校验媒体扩展名、拒绝目录/HTML/ZIP 等非媒体响应、`downloadFile` 直连、token 失效自动重登重试一次；HEAD 用上游 `GET + Range: bytes=0-0` 探测，避免上游不支持 HEAD）；`index.js` 注册只读路由 `/api/dsh-dreamcatcher/stream`（GET/HEAD，透传 Range 206 与 HEAD 完整长度；错误状态 400/401/405/502）。
- **客户端**：`src/client/api.js` 新增 `streamUrl(path)`；新增 `src/client/pages/CloudVideo.jsx`（云视频浏览与播放弹窗，只列视频文件）；`FilesPage.jsx` 工具栏新增「云视频」入口；`styles.js` 补充条目样式。
- **验证**：`node scripts/build-client.mjs`（client.js 150.1kb）、`node --check client.js`、`node scripts/self-test.mjs`（version 0.2.8）、`node src/host/selftest.mjs`（31 组断言）全部通过；真实 NAS 探针：HEAD → 200（`video/mp4`，`content-length: 8753641238`，`accept-ranges: bytes`）、`Range: bytes=1000-1999` → 206（`content-range: bytes 1000-1999/8753641238`，1000 字节，文件头正确）、目录 `/volume1/影音库` → 502「只能选择具体的视频或音频文件」、不存在文件 → 502、POST → 405。
- **范围**：仅绿联云；B 站/YouTube/Hanime 的站内播放暂不实现。

### 9.13 共享文件标签（0.2.9，2027-01-01）
- **需求**：用户要求继续实现绿联云相关功能，并明确 dreamcatcher-dsh 是已弃用项目、不要依赖它，只在本插件内独立实现；共享文件标签的设计参考 `D:/DreamCatcherDSH/SHARED_FILE_TAGS_PLAN.md` 的思路，但代码全部在本仓库独立实现。
- **宿主**：新增 `src/host/filetags.js`（共享标签模型 `{ schema, version, revision, tags, assignments, deviceNames }`，导出 `parseStore/validateStore/applyOperation/FileTagsService`，通过 `ugreen.listDir/ensureDir/uploadFile` 读写共享目录；Revision 校验 + 冲突重读重放 + 最多 3 次重试；pending 持久化、损坏保护）；`src/host/app.js` 新增 `filetags:get/saveConfig/sync/retry/mutate/exportCorrupt` 频道与 `filetags:state` 部署；`src/host/store.js` 新增 `sharedTags` 配置；`src/host/selftest.mjs` 路由断言同步为 3 条。
- **客户端**：新增 `src/client/pages/FileTagsPage.jsx`（共享标签页）并接入 `App.jsx` 导航「共享标签」；支持配置共享标签目录/同步间隔/设备名、立即同步、重试待确认修改、创建/改名/改色/删除标签、给绿联云文件或目录附加/移除标签、查看全部标签分配。
- **验证**：`node scripts/build-client.mjs`（client.js 174.1kb）、`node --check client.js`、`node scripts/self-test.mjs`（0.2.9）、`node src/host/selftest.mjs`（31 组）、`node src/host/filetags.selftest.mjs`（23 组）全部通过（绿联云接口为 mock）。真实 NAS 联调待执行：`/volume1/影音库/DreamCatcherTags/shared-tags.json` 目前是 M0 探针写入的测试内容，首次同步会按「文件损坏」处理，需要先删除或替换为合法空库。

### 9.14 共享标签损坏文件重置（0.2.10，2027-01-01）
- **背景**：真实 NAS 联调发现 `/volume1/影音库/DreamCatcherTags/shared-tags.json` 已是 M0 探针写入的测试内容（非合法标签库），0.2.9 的损坏保护会阻止同步，但界面只能导出不能恢复。
- **实现**：`src/host/filetags.js` 新增 `resetCorrupt()`（先在本机数据目录备份损坏文本；用户确认后上传合法空库并校验读回；远端正常时返回 `alreadyValid: true` 且不改动文件）；`src/host/app.js` 新增 `filetags:reset` 频道；`src/client/pages/FileTagsPage.jsx` 在损坏状态显示「重置为空库」按钮与二次确认弹窗；`src/host/filetags.selftest.mjs` 增至 25 组断言。
- **验证**：`node scripts/build-client.mjs`（client.js 175.9kb）、`node --check client.js`、`node scripts/self-test.mjs`（0.2.10）、`node src/host/selftest.mjs`（31 组）、`node src/host/filetags.selftest.mjs`（25 组）全部通过。

### 9.15 绿联云文件管理（0.2.11，2027-01-01）
- **需求**：用户要求「然后我还需要一个绿联云文件管理模块，可以预览文件夹和文件、展示文件缩略图、支持在线查看视频、音频、图片」。
- **实现**：新增 `src/client/pages/CloudFiles.jsx`（「云文件」页：面包屑/上一级/当前目录搜索/类型筛选，网格卡片，图片缩略图懒加载、视频首帧缩略图 + 播放角标、音频与其他类型图标兜底，点击文件弹出在线查看弹窗；非媒体类型显示文件信息与不支持提示）；`src/client/App.jsx` 导航新增 `{ id: 'cloud', label: '云文件' }` 并挂载页面；`src/client/styles.js` 增加 `.dc-cf-*` 样式；`src/host/ugreen.js` 的 `openFileStream` 白名单加入 `jpg|jpeg|png|gif|webp|bmp|avif` 并新增 `mediaMime()`（video/audio/image MIME 映射）；`index.js` 的流路由在上游 MIME 缺失或为 octet-stream/plain 时用 `mediaMime(file)` 兜底。
- **验证**：`node scripts/build-client.mjs`（client.js 189.2kb）、`node --check client.js`、`node scripts/self-test.mjs`（0.2.11）、`node src/host/selftest.mjs`（31 组）、`node src/host/filetags.selftest.mjs`（25 组）全部通过；真实 NAS 探针：`/volume1/好康的/视频/二次元/3D/kamihikoki_mmd/哔哩哔哩 (゜-゜)つロ 干杯~-bilibili.png`、`/volume1/好康的/视频/三次元/枫花恋/IPX-291/IPX-291 .jpg`、`/volume1/好康的/视频/三次元/枫花恋/IPX-305/IPX-305 .jpg` 的 `openFileStream(range bytes=0-0)` 返回 206 与正确 `image/png` / `image/jpeg`；mp4 与 mp3 仍返回 206。
- **说明**：页面交互与缩略图在 DSH 浏览器内的实际渲染待人工刷新后确认；视频缩略图依赖浏览器对 `<video preload="metadata" src="...#t=0.5">` 的首帧显示，失败时回退为类型图标。

### 9.16 云视频拖动进度条不跳转修复（0.2.12，2027-01-01）
- **问题**：用户反馈「播放过程中调整进度条好像不会跳转到对应位置播放」。复测 NAS 上游对 mp4/mp3 的任意 Range 均正确返回 206；DSH webServer 直接调用插件 handler 无缓冲；无头 Chrome 单视频预览 seek 正常（约 900ms，请求 `bytes=3507617792-`，`content-range: bytes 3507617792-8753641237/8753641238`）。
- **根因**：`CloudFiles.jsx` 原 `Thumb` 用常驻 `<video preload="metadata" src="...#t=0.5">` 渲染视频缩略图，每个缩略图持续保持开放式 Range 请求并占用带宽（先 `bytes=0-` 再 `bytes=24641536-`，直到页面关闭才释放）；无头测试中 8 个缩略图同时存在时 seek 耗时升至约 3.8 秒（预览 metadata 也延迟到约 9 秒）。DSH webServer 源码与源码探针已排除服务端缓冲和 Modal 重挂载（`Modal` 受控、`video` key 稳定）。
- **修复**：`src/client/pages/CloudFiles.jsx` 新增全局缩略图队列：离屏 `<video>`（muted / preload=metadata，`#t=0.5`）在 `loadeddata/canplay/seeked` 时绘制 320px 宽 canvas → JPEG dataURL，随后 `removeAttribute('src')` + `load()` 释放连接；并发上限 `THUMB_CONCURRENCY = 2`，`videoThumbs` 缓存最多 160 条，失败回退类型图标；`Thumb` 新增 `paused` 属性（`paused={!!viewing}`），预览打开时暂停并 `cancel()` 所有排队与进行中的任务（取消的运行中任务也会释放连接），关闭后自动重新请求；`src/client/styles.js` 新增 `.dc-cf-thumb-pending`。
- **验证**：`node scripts/build-client.mjs`（client.js 193.4kb）、`node --check client.js`、`node scripts/self-test.mjs`（0.2.12）、`node src/host/selftest.mjs`（31 组）、`node src/host/filetags.selftest.mjs`（25 组）通过；无头 Chrome + CDP 测试（`.probe/seek-run.mjs` + `.probe/serve-seek.mjs`，本地 HTTP 驱动真实 `createStreamHandler` 访问真实 NAS）：单预览 seek ~900ms；canvas 缩略图 8 个未暂停时 seek 3775ms；预览打开后取消缩略图任务 seek 1208ms，`currentTime` 865.02→865.83 继续播放且无缩略图残留请求。
- **说明**：无头测试页面模拟缩略图与预览结构，未在真实 DSH 页面中人工操作播放器控件；缩略图结果只存于内存缓存（刷新页面后重新捕获）。

### 9.17 桌面端媒体寻址修复、界面记忆与本地缓存（0.2.13，2027-01-01）
- **问题**：用户反馈三点：「1、还是不太行我点击进度条指定位置时依然会闪回原先进度继续播放 2、每次我切回其他界面再切回捕梦网后，都会回到资源获取模块、单资源子模块上，能不能保留我预览的模块，在我再次打开页面时继续保持原先界面？ 3、视频缩略图、文件结构在本地缓存一下，不要每次打开文件列表都重新加载，加载核对文件结构的工作放在后台进行」。
- **根因定位**：DSH 0.4.0-rc.2 桌面页运行在 `dsh-app://app`，主进程 `forwardWebRequest` 代理转发时删除 `content-length` 等响应头；用 Electron 44（Chromium 152）复刻协议做对照：`http` 与保留响应头的 `keep` 模式 seek 正常（`seekable [0, 2163.23]`，seek 865 成功）；`strip` 模式（删除 `Content-Length`）出现 `seekable [0, 0]`、`seeked@0.00` 并继续播放，复现用户现象。上一版只处理了缩略图连接占用，未覆盖该根因。
- **修复**：`index.js` 新增 `createMediaService(app)`（`127.0.0.1:0` 独立 HTTP 服务、`/media/<36hex>/stream` 随机路径、CORS `Access-Control-Allow-Origin: *` 与 expose headers、OPTIONS 204、其余 404、Range 透传），`apply()` 启动并在 cleanup 中关闭；`createRpcHandler(app, opts)` 新增 `media:base`，仅当请求 Host 为 `127.0.0.1` / `localhost` / `[::1]` 时返回媒体基址，远程访问返回空串走同源路由；`src/client/api.js` 新增 `setMediaBase/getMediaBase`，`streamUrl()` 优先使用媒体基址（CloudFiles 预览/缩略图与 CloudVideo 共用）；`App.jsx` 启动时 `await rpc('media:base')`；缩略图离屏 `<video>` 增加 `crossOrigin='anonymous'`。界面记忆：`App.jsx` 持久化 `dc.ui.nav.v1`、`dc.ui.fetchmode.v1`，`FetchPage.jsx` 的 `mode` 改为受控。缓存：新增 `src/client/cloud-cache.js`（目录缓存 `dc.clouddir.v1:<path>`、上次目录、筛选、IndexedDB `dreamcatcher-media-cache/thumbs` 最多 400 条、键 `path|size|mtime`），`CloudFiles.jsx` 先展示缓存再后台 `ugreen:listDir` 核对，失败保留缓存并提示。
- **验证**：`client.js` 201.7kb；`node --check index.js`、`node --check client.js`、`node scripts/self-test.mjs`（0.2.13）、`node src/host/selftest.mjs`（31 组）、`node src/host/filetags.selftest.mjs`（25 组）通过；`.probe/media-base-test.mjs` 11 项断言全部通过；`.probe/cache-test.mjs`（无头 Chrome CDP）17 项缓存断言全部通过；Electron 协议对照实验（`.probe/e-proto/`）与 `media` 模式（`dsh-app://app` 页面加载 `http://127.0.0.1:<port>/media/<secret>/stream`）：`seekable [0, 2163.227733]`，`seeking@865` 后 `seeked@865`（t=4755ms，约 1.15s），随后 866.39 → 867.06 继续播放，跨源缩略图抓帧成功（15399 字符 dataURL）。
- **说明**：媒体地址仅对本机 Host 下发；若从远端浏览器访问 DSH Web 仍使用同源 `/api/dsh-dreamcatcher/stream`（该链路的 Content-Length 由 DSH Web 的正常转发保留）。缓存为浏览器本地数据；视频缩略图与文件结构在文件变化后由后台核对自动更新。尚未在真实 DSH 桌面窗口中人工操作验证。

### 9.18 绿联云账号卡片交互调整（0.2.14，2027-01-01）
- **需求**：用户反馈「连接线路的下拉框在局域网地址和远程地址之前；先选择连接线路之后，下面再显示局域网地址或远程地址；开始没登录时不显示测试连接，而是在保存并登录之后，再出现测试连接以及退出登录」。
- **实现**：`src/client/pages/SettingsPage.jsx` 的 `UgAccountCard`：连接线路字段移到地址字段之前；按 `endpoint` 只渲染对应的地址输入（`local` / `remote`）；`load()` 时若保存的线路地址为空而另一线路有地址，先显示有地址的线路；`doSave()` 按所选线路校验地址；按钮区始终有「保存并登录」，「测试连接」和「退出登录」仅在 `connected`（`status.ok` 为真）时渲染。后端 RPC 行为不变。
- **验证**：`node scripts/build-client.mjs`（client.js 202.2kb）、`node --check index.js`、`node --check client.js`、`node scripts/self-test.mjs`（0.2.14）、`node src/host/selftest.mjs`（31 组）、`node src/host/filetags.selftest.mjs`（25 组）全部通过；编译产物 `client.js` 包含新的顺序与条件渲染逻辑。未在真实 DSH 窗口人工操作验证。

## 6. 测试与验收策略

- **单元测试（node:test）**：WBI 签名、文件名生成/清洗/截断（UP 名 ≤40、标题 ≤60、保留 `[BV号]`）、订阅过滤与待下载计算、忽略清单增删、时长 90% 判断、标签规范化与识别正则、云目录校验、代理模式选择。
- **集成测试（真实网络 + 公有视频）**：B 站解析/下载/合并/时长（本记录已跑通基线：`BV1GJ411x7h7` 360p → 10,516,158 B、212.39 s vs 212.393 s）；二维码登录（人工扫码）；取消与并发/限速；订阅检测（临时测试订阅）；上传（需绿联云账号）。
- **UI 手测清单**：FEATURES 第 14 章 11 条验收要点逐条走查；每模块空态/忙碌态/错误态/长文本/弹窗 Esc 逐层关闭；主题 token 深浅色检查。
- **回归**：每次提交按 `AGENT.md` 运行 `node --check client.js` 与 `node scripts/self-test.mjs`（扩展为 bundle 静态检查 + 路由契约检查）；发布前做 GitHub 链接安装回归。

## 7. 风险登记

| 风险 | 概率/影响 | 缓解 | 当前状态 |
| --- | --- | --- | --- |
| Hanime 被 Cloudflare 拦截 / 直连超时 | 高 / 高 | 可配置代理 + 导入用户 cookie；换可访问网络再验证；实在不可达则该来源交付受限 | 本机 403/超时，未验证 |
| YouTube “确认不是机器人” | 中 / 中 | 提供 cookies 导入（`--cookies`）与出口切换；提示用户 | 本机失败，未验证通过 |
| B 站风控 / WBI 失效 / 充电视频 | 中 / 高 | 固定直连；复用上游 `bilibili.js` 签名；扫码登录；充电样本需有权限账号实测 | 公有视频已验证；WBI/充电待测 |
| 绿联云协议变动 / 无账号 | 中 / 高 | 移植上游 `ugreen.js`（14 KB）；开放账号给验收时再实测 | 未验证 |
| 引擎在 DSH 子进程下的可写目录问题 | 已确认 / 高 | 引擎一律放插件数据目录副本（已验证可行），下载时校验 SHA-256 | 已缓解 |
| 前端工作量大（4 模块、20+ 界面态） | 中 / 中 | JSX + esbuild 构建产物提交；组件原子化；先定协议与 store | 待实施 |
| 应用自更新无法照搬 | 确定 / 中 | 改为 DSH 内提示更新；引擎独立更新 | 已确定调整 |
| 仅 DSH 运行时才可自动检测 | 确定 / 低 | 说明文案；宿主启动后补跑 | 已确定调整 |
| 凭据/数据泄漏 | 中 / 高 | 数据目录 0600、日志脱敏、永不提交；`self-test` 检查 git 忽略 | 规范 |
| 仅 Windows | 确定 / 中 | 首版仅 Windows（路径、回收站、代理、引擎为 Windows 二进制）；其他平台标注不支持 | 范围 |

## 8. 需要你确认的决策点

1. **范围**：按 FEATURES v0.8.3 全量做（约 14.5 人日，含绿联云与 Hanime），还是先交付核心 MVP（M0–M2 + M4 基础，约 11 人日）再迭代？是否要我确认后直接开始写代码？
2. **B 站登录**：内置登录窗口在 DSH 下不可用，改为“面板内二维码扫码登录（+可选 Cookie 粘贴）”是否接受？
3. **更新方式**：应用自更新改为“DSH 内提示新版本 → 到插件管理器/市场更新”，下载引擎仍可独立更新，是否接受？
4. **数据位置**：默认放 `%USERPROFILE%\.dsh\dreamcatcher\`（可用环境变量覆盖），不写插件安装目录，是否接受？
5. **依赖与引擎分发**：允许 devDependencies（esbuild）构建 `client.js` 并提交产物；允许首次使用/设置页把 yt-dlp + ffmpeg 下载到数据目录（约 110 MB，不入仓库）；是否接受？
6. **与已有 `dreamcatcher-dsh` 插件的关系**：本插件独立实现、不依赖不修改它，是否接受？（若允许参考其适配代码可节省工时，但需保留许可与署名）
7. **测试条件**：Hanime/YouTube/绿联云、B 站充电视频与扫码登录需要真实账号或可访问网络；你能提供哪几项的验收条件？没有的将标为“未端到端验证”。

## 附录 A：FEATURES 章节 → 模块 → 里程碑

| FEATURES 章节 | Host/Client 模块 | 里程碑 |
| --- | --- | --- |
| 1 定位、2 运行形态 | 数据目录/设置（§4.2） | M0 |
| 3 界面 | Topbar + 四导航 + 弹窗基座 | M0 |
| 4 单资源获取 | auth-bilibili / bilibili / hanime / ytdlp / 单资源页 | M1 |
| 5 UP 主资源获取 | bilibili（WBI、充电、筛选）/ UP 主页 | M1 |
| 6 订阅 | subscription 模块 + 添加/管理/设置弹窗 + 自动检测 | M2 |
| 7 云同步 | ugreen / 上传队列 / 上传页签 / 账号管理 | M3 |
| 8 下载与任务队列 | queue / ytdlp / 任务列表弹窗 | M1 |
| 9 资源管理 | media / tags / 资源管理页 / 一键打标 | M1 |
| 10 设置（订阅下载、账号、网络、更新） | settings / auth-bilibili / proxy / updates / engines | M1、M4 |
| 11 错误提示、12 持久化 | 各模块文案 + 数据目录 schema | 贯穿 |
| 13 不做 | — | — |
| 14 验收要点 | §6 测试策略 | M1–M5 |

## 附录 B：验证证据速查（2027-01-01）

- yt-dlp 可执行版本：`2026.10.26`（复制到可写目录后）。
- ffmpeg：`7.1.1-essentials_build-www.gyan.dev`；读回时长格式 `Duration: HH:MM:SS.ss`。
- B 站 `BV1GJ411x7h7`：时长 212.393 s；实测下载 30016+30216 → 10,516,158 B；合并后 `Duration: 00:03:32.39`（比值 99.998%）。
- 直连 `view` 200；代理 `view` 412；未签名 `space/wbi/arc/search` 返回风控 HTML；WBI 需签名。
- 二维码登录 `generate` 返回 `code=0`，含 `url`、`qrcode_key`。
- YouTube 代理 200；yt-dlp 报 bot 确认；Hanime 直连超时、代理 403（Cloudflare）；GitHub API 200。
