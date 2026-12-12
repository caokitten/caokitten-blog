# 部署与管理手册

Astro SSR、Svelte、Node.js 24、SQLite、Drizzle、Caddy。应用与 Cortico 分开运行。写作管理走 SSH，Cortico 只使用独立集成接口。无需公开管理面板。

## 本地开发

使用 Node.js 24.12 或更新版本及 pnpm 12.14。命令从项目根目录运行。

```sh
pnpm install --frozen-lockfile
pnpm migrate
pnpm dev
pnpm ck --local status
pnpm check
pnpm test
```

开发和预览都会运行初始化，手动迁移可单独执行。首次从 src/content、src/data、src/config.ts 导入数据，包括 一篇[置顶 CLI 指南](../src/content/posts/hello/index.md)和关于页。之后以 data/blog.db 与 data/uploads 为准，修改种子文件不会更新已经导入的内容。新建数据库前请保留原文件。数据库迁移按 migrations/meta/_journal.json 的顺序运行，禁止修改已上线的迁移序号。

pnpm test 会构建，再用本机 Chrome 和独立的 .cache 测试库验证页面、CLI、备份恢复和模拟 Cortico 请求。测试使用 4458 端口。生产预览用 pnpm build 和 pnpm preview，可通过 HOST、PORT、SITE_URL 指定监听地址、端口、公开根地址。开发服务器仅供本机使用。

## Linux 部署

1. 将源码放到 /opt/caokitten-blog。安装 Docker Engine 和 Compose V2。把域名指向这台服务器，开放 TCP 80、443，只对管理来源开放现有 SSH。不要将 data、backups、.env、caddy 目录发布到 Git 或放进 public。
2. 首次运行 `cp .env.example .env`，填写 DOMAIN（裸域名）。如需启用集成，使用 `openssl rand -hex 32` 在服务器生成独立密钥，存入 CORTICO_TOKEN。没有密钥时博客仍可使用。
3. 执行 `sudo sh deploy/init.sh`。脚本将 data 和 backups 目录所有者设为镜像内 node 用户的 UID 1000。使用本机磁盘保存 SQLite，勿挂载跨机网络盘。
4. 使用 `docker compose ps`、`docker compose logs --tail 80 app jobs caddy` 和 `curl -f https://你的域名/api/v1/health` 检查状态。证书由 Caddy 管理，续期数据保存在 caddy/。只有 Caddy 映射网页端口。
5. 发布程序更新时同步源文件并保留数据目录，执行 `sudo sh deploy/upgrade.sh`。升级前自动备份。若新版本失败，回退应用和匹配的数据库备份，停止写入后再恢复。

**上线检查** 先在隔离环境检查置顶指南、确认关于页公开联系方式和图片。若要直接发布本地已编辑站点，使用下文的离线迁移方式预置数据。

## 远程控制

Windows 可从项目根目录运行 `.\\ck.cmd`。以下的 ck 在所有平台均可替换为 `pnpm ck` 或 `node cli/index.ts`。本机调试加全局选项 `--local`。不带此选项时只通过系统 ssh 执行命令。

```sh
ck init my-blog
ck connect
ck doctor
ck status
```

init 创建 ~/.ck.yaml，不覆盖已有配置。可用 CK_CONFIG 指定其他路径。推荐 host 填 ~/.ssh/config 里的别名。也可使用：

```yaml
server:
  host: blog.example.com
  user: blog
  port: 22
  identity: ~/.ssh/id_ed25519
  directory: /opt/caokitten-blog
```

客户端启用严格主机校验与批处理模式。先通过可信渠道核对主机指纹并记录到 known_hosts。带密码的密钥请先加入 Agent。服务器账户需能在部署目录执行 `docker compose exec -T app node cli/server.ts`。Docker 操作权限很高，建议为专用管理密钥限制入口，在服务端 authorized_keys 对该密钥使用下列前缀，替换路径为实际部署位置，密钥公钥接在空格之后。

```text
restrict,command="cd /opt/caokitten-blog && docker compose exec -T app node cli/server.ts"
```

该密钥能管理全部博客数据，包括下载备份和恢复。不要与 Cortico 共用。CLI 将参数与文件通过标准输入传给固定的远程命令，返回 JSON、YAML 或文件。SSH 登录脚本请勿向标准输出写欢迎文字。

## 文章工作流

```sh
ck post new first-note --out ../writing/first-note/index.md
ck post upload ../writing/first-note/
ck post list
ck post publish first-note
ck post pull first-note --out ./editing
ck post upload ./editing
ck post history first-note
ck post unpublish first-note
ck post delete first-note
ck post restore first-note
```

new 创建本地草稿，支持 `--out ./dir/index.md`。可继续使用 pnpm new-post。目录名或单个 .md 文件名为英文小写 slug，支持数字和短横线。也可在 frontmatter 指定 slug。

```md
---
title: 第一篇笔记
published: 2026-12-12
description: 一句话摘要
image: ./cover.webp
tags: [写作]
category: 生活
draft: true
pinned: false
---

## 标题

![图片](./images/demo.png)
```

支持普通 Markdown 内联图片语法、相对路径、JPEG、PNG、WebP 和 GIF，每张不超过 10 MiB。可移除 image。文中图片应位于文章目录下，不执行 MDX 和原始 HTML，不下载远程图片。资源按 SHA-256 去重。已知 /media/ 地址的图片可以直接读取，勿上传机密附件。删除文章不会自动删除共享资源、历史备份或访客已缓存的图片。

新文章首次上传后返回版本号。更新前 pull 到新目录，编辑后上传，保留返回的 version 与 slug。发布、撤回和删除也会递增版本。若已确认本地副本的基准版本，可使用 `ck post upload ./first-note --version-id 2`。冲突时重新 pull 合并。草稿和回收站内容不会进入前台。永久清除仅对回收站文章执行 `ck post purge first-note --yes`，包括历史版本。

## 管理内容

```sh
ck config pull --out site.yaml
ck config push site.yaml
ck config image day ./day.webp
ck config image night ./night.webp
ck config image logo ./logo.png
ck profile pull --out profile.yaml
ck profile push profile.yaml
ck profile avatar ./avatar.jpg
ck about pull --out about.md
ck about push about.md
ck note set "今天也要保持好奇心"
ck quote add "一起去看海吧"
ck quote list
ck quote edit 1 "今天也要保持好奇心。"
ck quote pull --out ../quotes.yaml
# 编辑副本后再执行，以下命令会替换全部短句并重新编号
ck quote push ../quotes-edited.yaml
ck quote remove 3
ck friend add https://example.com ./avatar.png "个人博客" "名称"
ck friend list
ck friend remove https://example.com
ck project sync
ck project list
ck project hide repository-name
ck project show repository-name
```

配置支持部分字段更新。primary 为十六进制主题色或空字符串，theme 取 system、light、dark。pet 控制全站桌宠。导航 nav 使用 [路径, 显示名] 数组。联系人邮箱、QQ、微信仅显示于关于页。友链同网址重复上传时更新，pnpm friend 使用同一入口。项目任务每日同步个人资料中 GitHub 用户的公开非 Fork 仓库。失败保留快照并在下次小时检查重试。

## 小鱼

```sh
ck xiaoyu profile pull --out xiaoyu.yaml
ck xiaoyu profile push xiaoyu.yaml
ck xiaoyu diary upload ./diary.md
ck xiaoyu diary list
ck xiaoyu diary hide <id>
ck xiaoyu diary publish <id>
ck xiaoyu diary delete <id>
ck xiaoyu diary restore <id>
ck xiaoyu asset upload ./portrait.webp
ck xiaoyu animation upload idle ./idle.webp
ck xiaoyu status set happy "今天心情很好"
```

日记使用 Markdown，元数据包括 title、publishedAt（带时区的 ISO 时间）、mood、weather。第一次上传后记录返回的 id，编辑同一篇时在元数据填入 id。hide 或 unpublish 隐藏，publish 重新公开，restore 仅撤销删除。名片展示 name 和 bio，可用 portrait 设置待机立绘的资源 ID。

动画名称为 idle、blink、wave、happy、sleep、asleep、wake、enter。默认文件在 public/xiaoyu，pnpm sprites 从 art/keys.png 重新合成 GIF、透明 WebP 和静态素材。小鱼的窝和日记页之外的桌宠固定使用 cling 动画扒住屏幕左下角，不支持展开或拖动。九组动画均为 75 帧，支持 ImageDecoder 的浏览器按 30 FPS 播放，原生 GIF 交替使用 30 和 40 毫秒帧间隔，平均 30 FPS。点击进入 /xiaoyu/。窗口失焦隐藏时暂停调度，支持系统减少动画偏好。

[Cortico 接收协议](cortico.md)

### 直接创建私密日记

在仓库外新建 ../private-diary.yaml。每篇使用唯一的 externalId，重试时保持原标识、时间和内容不变。

```yaml
externalId: diary-20261212-01
title: 一条个人记录
publishedAt: "2026-12-12T20:30:00+08:00"
content: |
  这里可以写 Markdown。
assets: []
```

```sh
pnpm ck xiaoyu diary private ../private-diary.yaml
```

支持 YAML 和 JSON。写入时直接隐藏，不经过公开列表。返回 id 和 duplicate，首次创建为 false，重复提交相同记录为 true。标识与公开、已删除或内容不同的日记冲突时拒绝写入。失败时不要改用普通 upload 或 HTTP 推送。

私密指不对访客展示。管理员可通过 diary list、导出和备份读取，执行 diary publish 会公开。媒体链接仍可直接访问，请勿上传敏感图片。私密文件和备份应存放在仓库外。

## 备份与迁移

```sh
ck backup create
ck backup list
ck backup download <名称.zip> --out ./copy.zip
ck backup restore <名称.zip> --yes
ck export ./exported
```

jobs 每小时检查一次，按 UTC 日期每天执行一次备份和 GitHub 同步。备份使用 SQLite VACUUM INTO 快照和快照关联的上传资源，保留 14 天。手动备份也参与清理，定期下载异地副本。恢复指定服务器 backups/ 中的可信 ZIP，先生成安全备份，再检查数据库、资源摘要和事务恢复。建议暂停推送和其他管理操作后执行。导出会生成可读 Markdown、YAML、JSON 和资源目录，不会覆盖已有目录。归档使用内存压缩与 Base64 传输，CLI 输出缓冲 512 MiB，大型站点改用离线传输。

离线迁移时在源站生成备份，停止目标应用与 jobs，取可信 ZIP 中的 blog.db 和 uploads/ 放入空的 data/，确认权限后启动服务。不要将旧 WAL 文件和新数据库混用。代码内置的默认素材、.env 和 Caddy 数据需另行保留。
