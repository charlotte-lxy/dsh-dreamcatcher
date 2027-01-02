# AGENT.md

本文件记录在本仓库中工作的 AI 代理需要遵守的约定。

## 每次修改后自动提交并推送

- 每次完成对仓库的任何修改（代码、文档、配置、图标、上架材料等）后，必须立即自动执行 `git add`、`git commit`、`git push`，把变更提交并推送到 `origin` 的当前分支（通常是 `main`），不要停下来等待用户手动提交。
- 提交信息用中文简明描述本次变更，例如 `docs: 补充安装说明`。
- 提交前先运行 `node --check client.js` 与 `node scripts/self-test.mjs`；如失败，先修复再提交。
- 不要提交 `node_modules/`、`.probe/`、日志或其他临时文件；不要提交任何账号、令牌、Cookie 等凭据。
- 推送后确认 `git status` 干净，且远端分支包含最新提交。
- 只有用户明确要求「不要提交」时，才可跳过本规则。

## 提交后同步更新本机 DSH 插件

- 本机 `desktop` profile 中的 `dsh-dreamcatcher` 以链接方式指向本仓库（`D:\DSH Plugins\DSH-DreamCatcher`），运行的就是本仓库文件，不再是 GitHub 上的旧副本。
- 每次 `git commit` + `git push` 完成后，必须调用 `plugin_manager` 的 `set_plugin`（target 为入口 `include:dsh-dreamcatcher`，`enabled: true`）触发 profile 重新组合，让运行中的 DSH 重新加载刚提交的 Host 与 Client 代码。
- 如发现本机插件仍是旧版本或来源不是本仓库，先用 `plugin_manager` `remove_bundle`（target 为 `dsh-dreamcatcher`），再用 `install_bundle`（target 为本仓库绝对路径 `D:\DSH Plugins\DSH-DreamCatcher`）重新安装。
- 完成后读取 `C:\Users\ovo\.dsh\profiles\desktop\node_modules\dsh-dreamcatcher\package.json` 的版本号，确认与本仓库 `package.json` 一致，并在回复中说明本机版本。
- 修改了界面代码时，`client.js` 构建产物已包含在提交中；本机页面刷新后加载新界面。

## 其他约定

- 这是一个面向 DeepSeek Harness 的轻量占位插件：保持「侧边栏『捕梦网』条目 + 只显示『捕梦网』字样的分页，暂不做其他功能」的范围，除非用户另有要求。
- 新增功能时保持零第三方运行时依赖、无构建步骤，并继续通过 `scripts/self-test.mjs`。
- 文档中不要声称尚未验证的界面效果；界面预览图待真机截图后再补充。
