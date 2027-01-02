# 捕梦网 · DSH DreamCatcher

为 DeepSeek Harness（DSH）侧边栏添加“捕梦网”条目，在原位打开一个视频下载与订阅管理面板：解析并下载 B 站 / Hanime1.me / yt-dlp 支持的站点视频，获取 UP 主投稿，管理订阅、共享下载队列，并整理带标签的本地媒体库。

功能来源是原 Windows 桌面软件 Dreamcatcher，本仓库是它在 DSH 里的插件版（核心 MVP）。完整开发计划与可行性验证记录见 [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md)。

> 界面预览待真机截图后补充。

## 功能

- **单资源获取**：粘贴链接后解析预览（封面、标题、UP 主、时长、画质），可选画质或仅音频，加入下载队列；支持 B 站、Hanime1.me 与 yt-dlp 支持的站点（如 YouTube，不支持登录类站点）。
- **UP 主投稿**：B 站空间链接 / UID / b23 短链 → 拉取全部投稿（含充电专属标记），按充电状态、上传月份、时长筛选，全选当前可见项批量下载。
- **订阅**：B 站 UP、Hanime 合集 / 上传者 / 搜索词共四类；添加前可预览并比较本地（已下载 / 待下载），重复添加会更新范围与忽略清单而不新增；手动检查更新、可选后台自动检测（首次仅建立基线）；订阅设置支持更新范围（全部 / 仅普通 / 仅充电）、仅拉最新、自动下载与忽略清单；取消订阅会删除订阅及设置但保留已下载文件。
- **下载队列**：全部入口共用一个队列，最大并行 1–10（默认 2），限速 KB/s（0 不限）；实时进度、速度、剩余时间；可取消、清除历史（下载与上传两个页签）。
- **资源管理**：扫描下载目录的媒体文件，支持全部 / 视频 / 音频筛选，展示标签；复制路径、打开位置（桌面端支持时）、移到回收站；一键打标（按文件名识别 BV 号、YouTube 11 位 ID、Hanime 数字 ID 拉取标签）。
- **设置**：下载目录、订阅自动检测开关与间隔（5–1440 分钟，默认 60）、B 站扫码登录 / Cookie 导入 / 退出、网络（系统 / 直连 / 自定义代理、并发、限速、测试连接）、更新（检查插件版本、更新下载引擎）。

**暂未包含**：绿联云账号、上传与云同步（设置页与订阅设置里保留入口并禁用）；B 站充电专属视频的完整下载（可能只下载到试看片段并给出时长告警）；YouTube 登录；定时追更的除订阅自动检测之外的能力。

## 安装

仓库地址：<https://github.com/charlotte-lxy/dsh-dreamcatcher>

### 在 DSH 界面中安装

打开左侧边栏「插件」→「添加插件」（或插件市场里的安装入口），粘贴 GitHub 链接：

```
https://github.com/charlotte-lxy/dsh-dreamcatcher
```

安装并启用后，侧边栏会出现“捕梦网”条目。其他设备上的 DSH 同样用这条 GitHub 链接直接安装，不依赖 npm 发布。

### 通过 DSH CLI 安装

```bash
dsh plugin --profile desktop add https://github.com/charlotte-lxy/dsh-dreamcatcher
```

把 `desktop` 换成你的 profile 名（如 `web`、`tui`）。

## 首次使用

1. 打开「捕梦网」面板，进入 **设置 → 更新**，如本机没有 yt-dlp 与 ffmpeg，点击更新下载引擎（引擎是外部可执行文件，按需下载到插件数据目录，不随插件包分发，目前仅支持 Windows）。
2. 在 **设置 → 订阅下载** 选择下载目录并保存（不设置时使用插件默认目录）。
3. B 站登录为可选项：**设置 → 账号管理** 可扫码登录或粘贴 Cookie 导入；未登录也可以解析普通视频。

## 兼容性

面向 DSH 0.3 系列客户端（开发环境为 DSH 0.3.0-rc.3），主要面向 Windows 桌面端；使用宿主提供的根作用域 `main`（keyed）与 `sidebar.panellist`（list）插槽，客户端模块通过 `dsh.client.inject` 声明对 `@deepseek-ai/dsh-client-ui-layout` 与 `@deepseek-ai/dsh-client-ui-sidebar` 的依赖。宿主侧以 `webServer` 服务注册 `/api/dsh-dreamcatcher` 的 HTTP/SSE 接口，基于 Node 内置能力（`fetch`、`child_process`），安装后无需在用户机器上执行构建。

## 数据与隐私

- 设置、订阅、忽略清单、下载/上传历史、标签索引与 B 站登录态保存在 `%USERPROFILE%\.dsh\dreamcatcher\`（可用环境变量 `DSH_DREAMCATCHER_HOME` 覆盖），不写入插件安装目录；默认下载目录是其中的 `downloads\`。
- Cookie 与登录态只保存在本机，不会上传到第三方。
- 插件运行时只有两个外部依赖：`yt-dlp` 与 `ffmpeg`，位于数据目录的 `bin\`（由设置页的引擎更新下载；也可用环境变量 `DSH_DREAMCATCHER_YTDLP`、`DSH_DREAMCATCHER_FFMPEG` 指定本机已有文件）。

## 项目结构

| 路径 | 说明 |
| --- | --- |
| `package.json` | 包清单、`dsh.bundle` 补丁与 `dsh.client` 声明 |
| `cordis.patch.yml` | 插入 `dsh-dreamcatcher` 条目的 bundle 补丁 |
| `index.js` | 宿主侧入口（导出 `apply`） |
| `src/host/` | 宿主侧实现：B 站 / Hanime 解析、下载引擎封装、队列、订阅、标签、媒体扫描、设置与 HTTP/SSE 路由 |
| `src/client/` | 客户端 React 源码：六个页面（资源获取 / 订阅 / 资源管理 / 云文件 / 共享标签 / 设置）、弹窗、API 与样式 |
| `client.js` | 客户端构建产物（`window.__ModuleLoader__.load`） |
| `locale/zh.json`、`locale/en.json` | 中文 / 英文插件元数据 |
| `icon.svg`、`assets/icon-180.png` | 插件图标（矢量版 / 供市场卡片使用的 180px 位图） |
| `docs/DETAIL.md` | 插件详情文档 |
| `docs/DEVELOPMENT_PLAN.md` | 开发计划、可行性验证与风险记录 |
| `market/charlotte-lxy__dsh-dreamcatcher.yml` | 可直接提交到 awesome-dsh-plugin 的上架条目 |
| `scripts/self-test.mjs` | 清单 / 槽位注册自检 |
| `scripts/build-client.mjs` | 客户端打包脚本（esbuild） |
| `src/host/selftest.mjs` | 宿主侧离线自检 |
| `AGENT.md` | 仓库约定（每次修改后自动提交） |

## 开发与验证

```bash
npm install          # 仅安装开发依赖 esbuild（打包）；运行时不依赖 node_modules
npm run build        # 重新打包 client.js
node --check client.js
npm test             # 清单 / 构建产物 / 槽位自检
npm run test:host    # 宿主侧自检（不联网）
```

`npm test` 校验清单、导出路径、补丁、语言元数据，以及 `client.js` 在不依赖浏览器时注册的插槽（`main` key `dsh-dreamcatcher` 与 `sidebar.panellist` id `dsh-dreamcatcher`、label `捕梦网`）和面板结构。

开发机验证记录（DSH 0.3.0-rc.3）：0.1.0 占位版已通过本地路径与 `https://github.com/charlotte-lxy/dsh-dreamcatcher` 完成安装与启用（依赖记录为 `github:charlotte-lxy/dsh-dreamcatcher`）。0.2.0 已在隔离数据目录实测：引擎更新（yt-dlp 2026.12.12 + ffmpeg N-131233）、B 站公有视频 `BV1GJ411x7h7` 的解析、360p 下载（9,617,083 字节，命名符合规则并自动打标签）与取消任务通过；扫码登录、订阅/UP 主列表（当前环境 B 站接口返回风控 -352/412）与绿联云同步尚未实测。详细记录见 `docs/DEVELOPMENT_PLAN.md` 第 9 节。

0.2.1 修复扫码登录弹窗显示「未能获取二维码图片」的问题：宿主 `auth:qrStart` 返回的 `svg` 字段现在由客户端转换为可渲染的 SVG data URL（宿主同时补充 `dataUrl` 备用字段）。

0.2.2 修复深色主题下「背景为亮色的按钮文字也是亮色」看不清的问题：新增 `--dc-on-brand` 变量，浅色主题（品牌色为深色）下用白字、深色主题（品牌色为亮色）下改用深色字；同时修正 `.dc-root button { color: inherit }` 覆盖具体按钮类颜色的问题，主按钮、激活态分段按钮和数字角标统一使用该变量。

0.2.3 两项更新体验改进：点击「更新下载引擎」时，设置页实时显示下载进度（当前引擎、已下载 / 总大小、百分比、速度、剩余时间，ffmpeg 解压阶段有状态提示）；启动时若检测到 yt-dlp 或 ffmpeg 未安装，会自动弹出提示，点击「一键下载并前往设置」会跳到「设置 → 更新」并自动开始下载。

0.2.4 新增搜索记录：单资源与 UP 主两个输入区下方分别展示各自最近的搜索记录（各最多 30 条，自动去重，保存在本机数据目录 `data/search-history.json`），点击记录可重新填入输入框，每条右侧带「删除」按钮可单独删除。

0.2.5 修复 B 站订阅报「B 站接口返回 -403：访问权限不足」的问题：原 WBI 签名密钥计算只取了 subKey、未按标准表重排，导致 `x/space/wbi/arc/search` 验签失败；现已修正 `mixinKey`，UP 主订阅与视频列表恢复正常（与是否充电无关）。

0.2.6 优化搜索记录与下载前检查：搜索记录改为显示缩略图、视频标题与 BV 号，点击记录直接用上次缓存的解析结果/视频列表恢复展示（不再重新搜索，旧记录才重新解析）；单资源页移除「最近任务」，统一在右上角「任务列表」查看；点击下载（含 UP 主批量）时先检查视频仍存在且可连通，已下架/消失或无法连接会明确提示且不加入队列。

0.2.7 新增绿联云（UGREEN）云同步：在「设置 → 账号管理」中填写绿联云账号、密码与局域网/远程地址即可保存并登录；订阅设置里可选择绿联云上传目录、开启自动上传与「上传成功后删除本地文件」，订阅卡片可手动「立即同步」；右上角任务列表新增「上传」页签，显示上传进度、上传任务与上传历史，可删除已上传的本地文件。云同步模块基于原 Dreamcatcher 的绿联云协议移植，账号密码只保存在本机数据目录（尽量使用 Electron 加密存储），真实 NAS 登录与上传需在有账号的环境下验证。

0.2.8 新增绿联云视频在线播放：在「资源管理」右上角点击「云视频」，即可浏览绿联云 NAS 的媒体目录并点击视频直接在面板内播放，无需下载到本地。视频经本机插件路由 `/api/dsh-dreamcatcher/stream` 流式转发，透传 NAS 的 Range 响应（支持拖动进度条），只允许具体的视频/音频文件；需先在「设置 → 账号管理」登录绿联云。本版本暂不包含 B 站等其他网站的在线播放。

0.2.9 新增「共享标签」页：在绿联云共享目录中建立共享标签文件 `shared-tags.json`，为文件或目录创建/改名/改色/删除标签并附加标签；修改通过 Revision 校验与冲突重读重放同步，未确认的修改会保留并可重试，远端文件损坏时停止同步且不覆盖。本功能完全在本插件内独立实现，不依赖已弃用的 dreamcatcher-dsh 插件。

0.2.10 为「共享标签」补充损坏文件的恢复入口：若远端 `shared-tags.json` 已存在但不是合法标签库，界面会显示「导出损坏内容」与「重置为空库」；点「重置为空库」并确认后，先把损坏内容备份到本机数据目录，再用合法空标签库覆盖远端并校验读回。远端文件正常时不会改动。

0.2.11 新增「云文件」页：在左侧「捕梦网」面板中打开「云文件」，即可浏览绿联云上的共享文件夹与文件，支持面包屑、上一级、当前目录搜索与按视频 / 音频 / 图片 / 其他筛选；图片会加载缩略图、视频以首帧作为缩略图，点击文件可直接在线查看视频、音频、图片（媒体经本机流式路由转发，支持拖动进度），其余类型显示文件信息。需先在「设置 → 账号管理」登录绿联云。

0.2.12 修复「云文件」在线播放时拖动进度条不跳转或跳转很慢的问题：目录里的视频缩略图原先用常驻的 `<video preload="metadata">` 渲染，每个缩略图都会长期占用一条流式 Range 连接与带宽，占满浏览器同源连接池后播放器发出的 seek 请求只能排队。现在视频缩略图改为离屏 `<video>` 捕获首帧到 canvas 后立即释放连接（并发 2、结果按路径缓存），并在打开在线预览时取消所有缩略图任务、关闭后自动恢复加载。无头 Chrome 实测：单视频预览 seek 约 0.9 秒；8 个视频的目录中打开播放后，seek 由 3.8 秒降至约 1.2 秒并能继续正常播放。

0.2.13 修复 DSH 桌面端「云文件」拖动进度条仍会闪回原进度的问题，并改进浏览体验：根因是 DSH 桌面页经 `dsh-app://` 协议转发请求时会移除响应中的 `Content-Length`，浏览器拿不到文件总长度（`seekable` 只有 `[0, 0]`），无法跳到指定位置。现在在本机 `127.0.0.1` 启动一个只允许访问媒体流的独立 HTTP 服务（随机路径、仅本机 Host 下发地址，远程浏览器访问时仍走同源 `/api/dsh-dreamcatcher/stream`），视频、音频、图片预览及「云视频」都改用它，实测桌面协议页面可正常跳到 865 秒并继续播放。同时：「捕梦网」会记住上次所在的页面与「资源获取」的单资源 / UP 主子模块，切换回其他页面或重启后保持原界面；云文件列表按目录缓存在本机（先显示缓存，后台核对并更新，核对失败时继续显示缓存并提示），视频缩略图缓存在 IndexedDB（最多 400 张，文件大小 / 修改时间变化后自动失效）。

0.2.14 调整「设置 → 绿联云」账号卡片：「连接线路」下拉框移到地址输入框之前，选择线路后只显示对应线路的地址输入框（局域网或远程）；未登录时只显示「保存并登录」，保存并登录成功后才会出现「测试连接」和「退出登录」，退出登录后再次隐藏。

0.2.15 新增自动标签治理：在「资源管理」点击「整理标签」，可按文件数查看全部自动标签并改名、合并、删除，或一键规范化（去首尾空白、全半角/大小写统一、去重与内置同义词映射）；下载完成后与「一键打标」拉取的标签也会先规范化再写入。共享标签页支持「合并」一个标签到另一个标签：分配改挂到目标标签、同一目标不重复、源标签墓碑化并记录 mergedInto。逻辑与接口由自检脚本覆盖，界面未在真实设备上手工点验。

0.2.16 云文件页新增右侧详情侧边栏：单击文件或文件夹选中并在右侧展开（双击文件在线播放、双击文件夹进入），侧边栏顶部也可直接打开或播放。文件详情显示文件名、格式、大小、创建日期、上传日期、修改日期、访问日期与路径（绿联云列表接口没有单独的上传时间字段，上传日期显示为 —）。标签板块显示当前目标的共享标签，可搜索已有标签点击添加、输入新名称回车创建并添加，鼠标悬浮在已添加的标签上会显示 ×，点击移除。评分板块分为总评与个人评分：总评显示平均分与 1–5 星各档数量/总评分数的进度条；个人评分为 5 颗星，悬浮时高亮到当前等级，点击设置评分，再次点击已选中的星清除为 0 分（0 分不计入总评，最高 5 分）。评分写入共享标签文件 `shared-tags.json` 的 `ratings` 字段并随文件同步到 NAS，每台设备对同一目标各一条，所有设备的评分共同构成总评；旧版不含 `ratings` 的文件保持兼容。云文件列表接口同时返回 `ctime`、`atime` 与 `ext`。逻辑与接口由自检脚本覆盖，界面未在真实设备上手工点验。

## 上架 dsh-market 准备

dsh-market 的插件列表来自精选仓库 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)：向它提交 PR，在 `data/plugins/` 新增一个 YAML 条目，合并后 dsh-market 通常会在一天内收录，之后就能在市场里搜到并一键安装。

### 上架状态

已向 awesome-dsh-plugin 提交 PR：[awesome-dsh-plugin#28505](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/28505)（2026-12-31，分支 `add-dsh-dreamcatcher`，仅新增 `data/plugins/charlotte-lxy__dsh-dreamcatcher.yml` 一个文件）。

- 自动检查（`PR check`，含条目校验与 awesome-lint）已全部通过。
- PR 当前为打开、可合并状态（`mergeable_state: clean`），等待维护者审核与合并。
- 合并后 dsh-market 收录即可在市场内搜到并直接安装；若维护者提出修改，在 fork 的 `charlotte-lxy/awesome-dsh-plugin` 的 `add-dsh-dreamcatcher` 分支更新并推送即可。

提交 PR 所需材料（已随本仓库保存）：

- 条目文件：`market/charlotte-lxy__dsh-dreamcatcher.yml`，对应 awesome-dsh-plugin 的 `data/plugins/charlotte-lxy__dsh-dreamcatcher.yml`。
- `category: ui`；`description.en` / `description.zh` 各一句、无营销用语；`icon` 指向本仓库 `assets/icon-180.png`（GitHub 托管的位图）。
- `package.json` 已声明 `dsh.bundle.patch`（上架硬性要求），仓库包含真实可用的插件代码。
- 界面预览图与 `screenshots.json` 尚未提供，待真机截图后补充。
- 仓库已公开并设置 topic `dsh-plugin`。

## 合规提示

捕梦网仅用于个人离线观看与学习。请遵守 Bilibili、Hanime1.me、YouTube 等站点的服务条款与版权法律，不用于绕过付费墙或 DRM、不用于传播受版权保护的内容。部分站点（如 YouTube）在特定网络或数据条件下可能触发风控校验，解析失败属站点侧限制。

## 许可证

[MIT](LICENSE) © 2026 charlotte-lxy
