# 捕梦网

> 界面预览待真机验证后补充。

捕梦网（Dream Catcher）是一个轻量的 DeepSeek Harness（DSH）渲染器插件，在左侧边栏加一个入口，并打开一个安静的空面板。

## 功能

- **左侧边栏条目**：在侧边栏新增“捕梦网”条目，配自绘线描捕梦网图标，跟随宿主主题与选中态。
- **占位面板**：点击条目后切换到对应分页，面板中央只显示“捕梦网”标题。
- **无额外行为**：当前版本（0.1.0）不做其他功能，不发起网络请求，不读写数据，没有第三方运行时依赖。

## 兼容性

面向 DSH 0.3 系列客户端（开发环境为 0.3.0-rc.3）。使用宿主提供的根作用域 `main` 与 `sidebar.panellist` 插槽，并通过 `dsh.client.inject` 声明对 `@deepseek-ai/dsh-client-ui-layout`、`@deepseek-ai/dsh-client-ui-sidebar` 的依赖；这些客户端能力随官方 DSH 桌面端 / Web 端一起提供。

## 验证状态

已在 DSH 0.3.0-rc.3 中以 GitHub 链接完成安装与启用（依赖记录为 `github:charlotte-lxy/dsh-dreamcatcher`），宿主加载与无浏览器自检通过；渲染器中的实际界面与点击切换尚未经过截图验证。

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

## 设计说明

“捕梦网”取自 Dream Catcher：侧边栏图标以圆环、菱形织网与下方羽毛组成捕梦网的简化意象。面板文字色使用宿主令牌 `--dsw-alias-label-primary`，在亮色与暗色主题下都保持可读；没有额外背景，随宿主面板底色。

## 上架准备

面向 dsh-market 的上架条目见仓库的 `market/charlotte-lxy__dsh-dreamcatcher.yml`（dsh-market 收录来自 awesome-dsh-plugin 仓库的 `data/plugins/` YAML）。已向 awesome-dsh-plugin 提交 PR [#28505](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/28505)，自动检查已通过，等待维护者审核合并。180px 图标已随仓库提供；详情页截图与 `screenshots.json` 待界面截图验证后补充。当前版本为占位版，条目合并进 awesome-dsh-plugin 后可在插件市场搜到并直接安装。
