# caokitten的小窝

一个可以自己部署的中文个人博客。用 Markdown 写文章，通过 SSH 发布，读者刷新页面就能看到更新。屏幕左下角有一只扒边的小鱼，点她可以去看角色名片和日记。

[快速开始](#快速开始) · [ck 命令行指南](src/content/posts/hello/index.md) · [部署与管理手册](docs/guide.md) · [Cortico 接收协议](docs/cortico.md) · [贡献指南](CONTRIBUTING.md)

![浅色主题下的首页，包含欢迎插画、文章列表、作者名片和左下角的小鱼](docs/home.jpg)

小鱼的角色形象来自 [@这个刀子真甜](https://space.bilibili.com/23315338)（哔哩哔哩）。

## 能做什么

- **写作**　上传 Markdown 和本地图片，管理草稿、置顶、版本历史与回收站。文章、搜索和站点地图随发布状态更新。
- **阅读**　按分类、标签和月份浏览，按 `/` 搜索，按 `Esc` 关闭。文章支持目录、阅读进度、代码高亮和复制。
- **个性化**　切换昼夜插画与主题色，更新个人名片、手账便签、友链和 GitHub 项目。
- **小鱼的窝**　九组动画。除小鱼的窝和日记页外，桌宠固定在屏幕左下角，点击直达小鱼的窝，不支持展开或拖动。名片展示名字和介绍，点击熟睡的小鱼可以唤醒她。日记可以手动发布，也可以接收另一台服务器的推送。
- **自托管**　Astro SSR 和 Svelte 负责页面，Drizzle 与 SQLite 保存数据。Docker Compose 启动应用、定时任务和 Caddy，管理命令走 SSH。

## 快速开始

在仓库根目录使用 Node.js 24.12+ 和 pnpm 12.14.0。首次启动无需域名、SSH、GitHub 令牌或 Cortico 服务。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开 [本地首页](http://localhost:4321/) 或 [小鱼的窝](http://localhost:4321/xiaoyu/)。首次启动仅导入一篇置顶的 [ck 命令行指南](http://localhost:4321/posts/hello/) 和独立的关于页。没有其他示例文章或草稿。已有数据库不会随初始化重置。

### 发布第一篇文章

保持开发服务运行，在另一个终端执行以下命令。

```sh
pnpm ck --local post new first-note --out ../writing/first-note/index.md
```

编辑 `../writing/first-note/index.md`，保留文件顶部的元数据。保存后上传并发布。

```sh
pnpm ck --local post upload ../writing/first-note/
pnpm ck --local post publish first-note
```

访问 [第一篇文章](http://localhost:4321/posts/first-note/)。后续修改先用 `post pull` 拉取最新版本，详见[文章工作流](docs/guide.md#文章工作流)。

> 草稿标记只控制网站可见性。公开仓库中的 Markdown 文件仍可被任何人阅读。私人草稿请放在仓库外，再通过 CLI 上传。

### 常用管理命令

以下示例操作本机数据。远程站点先运行 `pnpm ck init my-blog`，把 my-blog 换成已配置的 SSH 别名。去掉 `--local`，用 `pnpm ck status` 核对站名后再写入。

| 任务 | 本地示例 |
| --- | --- |
| 核对站点和文章版本 | `pnpm ck --local status`、`pnpm ck --local post list` |
| 拉取置顶指南和封面 | `pnpm ck --local post pull hello --out ../editing/hello` |
| 发布修改后的指南 | `pnpm ck --local post upload ../editing/hello` |
| 更换首页小纸条 | `pnpm ck --local note set "欢迎来坐坐"` |
| 查看友链和作品 | `pnpm ck --local friend list`、`pnpm ck --local project list` |
| 查看小鱼日记 | `pnpm ck --local xiaoyu diary list` |
| 创建备份 | `pnpm ck --local backup create` |

### 编辑首页短句和小鱼名片

```sh
pnpm ck --local quote list
pnpm ck --local quote edit 1 "今天也要保持好奇心。"
pnpm ck --local quote pull --out ../quotes.yaml
pnpm ck --local xiaoyu profile pull --out ../xiaoyu.yaml
```

短句文件是 YAML 字符串列表。备份后编辑，运行 `pnpm ck --local quote push ../quotes.yaml` 整体替换并重新编号。单条增删使用 `quote add` 和 `quote remove`。名片修改 `name` 和 `bio` 两项，再运行 `pnpm ck --local xiaoyu profile push ../xiaoyu.yaml`。

更多示例见 [完整 CLI 指南](src/content/posts/hello/index.md)。查看单个命令的参数可运行 `pnpm ck post upload --help`。

### 换成自己的站点

首次导入后，站点使用 `data/blog.db` 和 `data/uploads/`。修改种子文件不会覆盖现有数据。以下命令导出当前配置，编辑 YAML 后再推回。

```sh
pnpm ck --local config pull --out site.yaml
pnpm ck --local profile pull --out profile.yaml
# 先编辑 site.yaml 修改站名和问候语，再在 profile.yaml 中修改个人资料和 GitHub 主页
pnpm ck --local config push site.yaml
pnpm ck --local profile push profile.yaml
pnpm ck --local project sync
```

还可以用 `about push` 更新关于页，用 `profile avatar` 和 `config image` 更换头像与插画。远程管理时先配置 SSH 并去掉 `--local`。

## 部署到 Linux

准备 Docker Compose V2、已解析的域名和 TCP 80、443 端口。在服务器项目根目录运行以下命令。

```sh
cp .env.example .env
# 编辑 .env，将 DOMAIN 改成自己的域名，不带协议
sudo sh deploy/init.sh
docker compose ps
```

`CORTICO_TOKEN` 留空时禁用集成写入。启用后，通过 HTTP 新建的日记会**立即公开**。本仓库包含博客侧接收接口，Cortico 扩展需独立部署。

部署前请阅读[持久化、SSH 密钥和恢复说明](docs/guide.md)。定时任务每日备份，默认保留 14 天。请另存异地副本。

## 私密日记

通过 SSH 管理通道运行 `pnpm ck xiaoyu diary private ../private-diary.yaml`，首次写入即隐藏。普通 `diary upload` 和 HTTP 新建仍会公开。私密记录对管理员可见，备份包含正文，媒体地址不具备私密访问控制。参见[文件格式和重试规则](docs/guide.md#直接创建私密日记)。

## 开发与验证

| 命令 | 用途 |
| --- | --- |
| `pnpm check` | 检查 Astro、Svelte 和 TypeScript |
| `pnpm build` | 构建 Node SSR 应用 |
| `pnpm preview` | 启动已构建的应用 |
| `pnpm test` | 构建并运行集成测试，需本机 Chrome 和空闲端口 4458 |
| `pnpm sprites` | 从 `art/keys.png` 重新生成并校验桌宠素材 |

## 代码与素材

项目源代码和技术文档采用 [MIT 许可证](LICENSE)。文章、头像、欢迎插画、小鱼角色、动画和截图（包括 `src/content/`、`public/`、`art/`、`docs/home.jpg`）不在该许可范围内。发布自己的站点前请换用自己拥有或获准使用的内容。
