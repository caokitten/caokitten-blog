# 参与开发

请先阅读 [README](README.md) 并在本地启动示例站。建议每次提交只处理一个问题。

- 界面和路由在 `src/components/`、`src/features/`、`src/pages/`，服务端逻辑在 `src/server/`。
- 管理命令在 `cli/`。保持站点管理走 SSH，Cortico 写入范围限于小鱼资料、状态、图片和日记。
- 数据库变更新增 SQL 迁移，并更新 `migrations/meta/_journal.json`。保留已发布迁移的顺序。
- 修改桌宠后运行 `pnpm sprites`，检查全身和左侧扒边状态。修改界面时请提供桌面端和移动端截图。
- 提交前运行 `pnpm check` 和 `pnpm test`。在 PR 中写明改动目的、验证结果和已知限制。

## 提交前检查

运行 `git status --short --untracked-files=all`。暂存后用 `git diff --cached --stat` 和 `git diff --cached` 核对内容。

不要提交个人联系方式、私有文章、令牌、SSH 密钥、数据库、备份或真实推送载荷。自定义的 CLI 导出路径不一定在忽略规则内。报告安全问题时，请勿在公开 Issue 中粘贴敏感数据。
