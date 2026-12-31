# 捕梦网 · DSH DreamCatcher

为 DeepSeek Harness（DSH）左侧边栏添加一个名为“捕梦网”的条目；点击后打开同名分页，分页中央只显示“捕梦网”字样。当前为占位版本，不做其他功能。

> 界面预览待真机验证后补充。

## 功能

- **左侧边栏条目**：文字为“捕梦网”，配自绘线描捕梦网图标，跟随宿主主题、折叠态与选中态。
- **占位面板**：点击条目切换到 `dsh-dreamcatcher` 分页，只渲染标题“捕梦网”。
- **无额外行为**：无网络请求、无数据读写、无第三方运行时依赖、无需构建步骤。

## 安装

仓库地址：<https://github.com/charlotte-lxy/dsh-dreamcatcher>

### 在 DSH 界面中安装

打开左侧边栏「插件」→「添加插件」（或插件市场里的安装入口），粘贴 GitHub 链接：

```
https://github.com/charlotte-lxy/dsh-dreamcatcher
```

安装并启用后，侧边栏会出现“捕梦网”条目。其他设备上的 DSH 同样可用这条 GitHub 链接直接安装。

### 通过 DSH CLI 安装

```bash
dsh plugin --profile desktop add https://github.com/charlotte-lxy/dsh-dreamcatcher
```

把 `desktop` 换成你的 profile 名（如 `web`、`tui`）。安装完成后刷新或重开对应的 DSH 窗口即可看到条目。

> 说明：直接通过 GitHub 链接安装即可，不依赖 npm 发布。若日后发布到 npm，`package.json` 的 `repository` 字段已指回本仓库。

## 兼容性

- 面向 DSH 0.3 系列客户端；开发环境为 DSH 0.3.0-rc.3。已在本机 DSH 中用 GitHub 链接完成安装与启用（profile 依赖记录为 `github:charlotte-lxy/dsh-dreamcatcher`），宿主侧加载无报错、无浏览器自检通过；渲染器中的实际界面呈现与点击切换尚未经过截图验证，请在安装后刷新窗口查看。
- 使用宿主提供的根作用域 `main`（keyed）与 `sidebar.panellist`（list）插槽；客户端模块声明 `dsh.client.inject` 注入 `@deepseek-ai/dsh-client-ui-layout` 与 `@deepseek-ai/dsh-client-ui-sidebar`。
- 不依赖任何第三方运行时包，也没有构建步骤。

## 项目结构

| 路径 | 说明 |
| --- | --- |
| `package.json` | 包清单、`dsh.bundle` 补丁与 `dsh.client` 声明 |
| `cordis.patch.yml` | 插入 `dsh-dreamcatcher` 条目的 bundle 补丁 |
| `index.js` | 宿主侧空 `apply()` 入口 |
| `client.js` | 侧边栏条目与面板注册（`window.__ModuleLoader__.load`） |
| `locale/zh.json`、`locale/en.json` | 中文 / 英文插件元数据 |
| `icon.svg`、`assets/icon-180.png` | 插件图标（矢量版 / 供市场卡片使用的 180px 位图） |
| `docs/DETAIL.md` | 插件详情文档 |
| `market/charlotte-lxy__dsh-dreamcatcher.yml` | 可直接提交到 awesome-dsh-plugin 的上架条目 |
| `scripts/self-test.mjs` | 无浏览器环境下的清单 / 槽位注册自检 |
| `scripts/build_icon.py` | 用 Pillow 重建位图图标的脚本（依赖 Pillow） |

## 上架 dsh-market 准备

dsh-market 的插件列表来自精选仓库 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)：向它提交 PR，在 `data/plugins/` 新增一个 YAML 条目，合并后 dsh-market 通常会在一天内收录，之后就能在市场里搜到并一键安装。

本仓库已经备好可直接提交的材料：

- 条目文件：`market/charlotte-lxy__dsh-dreamcatcher.yml`，提交时原样放到 awesome-dsh-plugin 的 `data/plugins/charlotte-lxy__dsh-dreamcatcher.yml`。
- `category: ui`；`description.en` / `description.zh` 各一句、无营销用语；`icon` 指向本仓库 `assets/icon-180.png`（GitHub 托管的位图）。
- `package.json` 已声明 `dsh.bundle.patch`（上架硬性要求），仓库包含真实可用的插件代码。
- 界面预览图与 `screenshots.json` 尚未提供，待真机验证后补充。

提交 PR 的步骤（以 GitHub CLI 为例）：

```bash
gh repo fork awesome-dsh-plugin/awesome-dsh-plugin --clone
cd awesome-dsh-plugin
git checkout -b add-dsh-dreamcatcher
mkdir -p data/plugins
cp <本仓库路径>/market/charlotte-lxy__dsh-dreamcatcher.yml data/plugins/
git add data/plugins/charlotte-lxy__dsh-dreamcatcher.yml
git commit -m "Add dsh-dreamcatcher"
git push -u origin add-dsh-dreamcatcher
gh pr create --title "Add dsh-dreamcatcher" --body "Adds a placeholder sidebar entry and panel for DeepSeek Harness."
```

对照 awesome-dsh-plugin 的 `contributing.md`：一个 PR 只加一个条目文件；不要手改生成的 README；不要写 `npm` 字段；仓库需设置 GitHub topic `dsh-plugin`，并在创建满一天后接受检查。本仓库已公开，并已设置 topic `dsh-plugin`。

## 开发与验证

```bash
node --check client.js
node scripts/self-test.mjs
```

`scripts/self-test.mjs` 会校验清单、导出路径、补丁、语言元数据，以及 `client.js` 在不依赖浏览器时注册的插槽（`main` key `dsh-dreamcatcher` 与 `sidebar.panellist` id `dsh-dreamcatcher`、label `捕梦网`）和组件渲染出的唯一文本“捕梦网”。

开发机验证记录（DSH 0.3.0-rc.3）：先用本地路径安装，确认宿主启用无报错；随后移除本地安装，改用 `https://github.com/charlotte-lxy/dsh-dreamcatcher` 安装。安装器返回启用成功，profile 的依赖记录为 `github:charlotte-lxy/dsh-dreamcatcher`，宿主日志中该插件启用为 applied 且无新的错误。自动截图验证因窗口捕获限制未能完成，界面外观以实际打开结果为准。

## 许可证

[MIT](LICENSE) © 2026 charlotte-lxy
