# 捕梦网

把原 Dreamcatcher 桌面软件的常用能力搬进 DeepSeek Harness：在左侧边栏打开「捕梦网」面板，解析并下载视频、管理 UP 主投稿与订阅、查看共享下载队列，并整理带标签的本地媒体库。

> 界面预览待真机截图后补充。当前版本 0.2.3（核心 MVP）。

## 功能

- **资源获取**
  - 单资源：粘贴链接解析预览（封面、标题、作者、时长、可选画质），支持仅音频下载；覆盖 B 站、Hanime1.me 与 yt-dlp 支持的站点（YouTube 等）。
  - UP 主投稿：输入 B 站空间链接 / UID / b23 短链，列出全部投稿（含充电专属标记），可按充电状态、上传月份、时长筛选后批量下载。
- **订阅**
  - 四类订阅：B 站 UP、Hanime 合集、Hanime 上传者、Hanime 搜索词。
  - 添加前预览头像、名称、总数与已下载 / 待下载数量；重复添加只更新设置与忽略清单。
  - 待下载清单可批量下载、批量忽略、单条忽略，忽略项可在订阅设置中恢复。
  - 支持更新范围（全部 / 仅普通 / 仅充电）、仅拉最新、自动下载开关，以及全局后台自动检测（默认关闭，间隔 5–1440 分钟，首次仅建立基线）。
- **下载队列**
  - 所有入口共享同一队列，最大并行 1–10、可限速；实时显示进度、速度与剩余时间；任务可取消，历史可清除（下载 / 上传两个页签）。
- **资源管理**
  - 扫描下载目录中的视频 / 音频文件，展示大小、时间与标签；支持全部 / 视频 / 音频筛选、复制路径、打开位置、移到回收站。
  - 标签：下载完成自动拉取并保存；一键打标可按文件名中的 BV 号、YouTube ID、Hanime 数字 ID 补齐标签。
- **设置**
  - 下载目录、订阅自动检测与间隔；
  - B 站扫码登录、Cookie 导入 / 退出；
  - 网络：系统 / 直连 / 自定义代理、最大并行、限速、测试连接；
  - 更新：检查插件新版本，下载或更新 yt-dlp / ffmpeg 下载引擎。

**暂未包含**：绿联云账号、上传与云同步（入口保留但禁用）；B 站充电专属视频的完整下载（若只拿到试看片段会给出时长告警）；YouTube 登录。

## 兼容性

面向 DSH 0.3 系列（开发环境为 0.3.0-rc.3），主要面向 Windows 桌面端。使用宿主提供的 `main` 与 `sidebar.panellist` 插槽，并通过 `dsh.client.inject` 声明对 `@deepseek-ai/dsh-client-ui-layout`、`@deepseek-ai/dsh-client-ui-sidebar` 的依赖；宿主侧通过 `webServer` 服务注册 `/api/dsh-dreamcatcher` 接口，不依赖第三方运行时 npm 包。

## 安装

在 DSH 中打开「插件」→「添加插件」，粘贴 GitHub 仓库链接并安装启用：

```
https://github.com/charlotte-lxy/dsh-dreamcatcher
```

或在终端中通过 DSH CLI 安装：

```bash
dsh plugin --profile desktop add https://github.com/charlotte-lxy/dsh-dreamcatcher
```

把 `desktop` 换成你的 DSH profile 名。

首次使用建议进入 **设置 → 更新 → 更新下载引擎** 拉取 yt-dlp 与 ffmpeg（外部可执行文件不随插件包分发）；在 **设置 → 订阅下载** 选择下载目录；B 站登录为可选项（扫码或导入 Cookie）。

## 数据与隐私

设置、订阅、历史、标签与 B 站登录态只保存在本机 DSH 数据目录下的插件目录中；不会上传到第三方。下载与解析请求由本机直接发往对应站点，或经你在设置中指定的代理。

## 设计说明

“捕梦网”取自 Dream Catcher：侧边栏图标以圆环、菱形织网与下方羽毛组成捕梦网的简化意象。面板使用宿主主题令牌（`--dsw-alias-*`），随亮色 / 暗色主题切换；不使用 iframe 或官方私有控件包，所有 UI 为自有 React 组件。

## 上架准备

面向 dsh-market 的上架条目见仓库的 `market/charlotte-lxy__dsh-dreamcatcher.yml`（dsh-market 收录来自 awesome-dsh-plugin 仓库的 `data/plugins/` YAML）。已向 awesome-dsh-plugin 提交 PR [#28505](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/28505)，自动检查已通过，等待维护者审核合并。180px 图标已随仓库提供；详情页截图与 `screenshots.json` 待界面截图验证后补充。条目合并进 awesome-dsh-plugin 后即可在插件市场搜到并直接安装。

## 合规提示

本插件仅用于个人离线观看与学习。请遵守各视频站点的服务条款与版权法律，不用于绕过付费墙或 DRM。

## 更新记录

### 0.2.3

- **下载引擎更新进度**：点击「更新下载引擎」后，设置页的更新卡片会实时显示当前引擎（yt-dlp / ffmpeg）、已下载 / 总大小、百分比、下载速度与预计剩余时间；ffmpeg 解压阶段有单独状态提示。
- **缺失引擎启动提示**：启动时若检测到 yt-dlp 或 ffmpeg 尚未安装，会弹出「未检测到下载引擎」提示；点击「一键下载并前往设置」会跳到「设置 → 更新」并自动开始下载。
