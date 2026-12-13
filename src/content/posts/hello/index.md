---
title: ck 命令行指南｜从 SSH 环境搭建到博客远程管理
description: 在 Windows、macOS 或 Linux 上配置 SSH 和 ck，跟着示例管理文章、首页、作品、小鱼日记与整站备份
category: 技术
tags: [Astro, CLI, 博客搭建]
published: 2026-12-12
image: ./cover.webp
pinned: true
draft: false
style: guide
---

搭这个小窝时，我想把写作和部署分开。改一个错字、换张头像、给小鱼添一篇日记，都应该像保存文件一样简单。于是有了 `ck`，一套既能在电脑上试用，也能通过 SSH 管理线上博客的命令

Astro 每次打开页面时从 SQLite 读取内容。文章上传成功，刷新就能看到变化。改动页面代码或样式，才需要重新构建应用

## :icon[command] 常用命令速查

| 任务 | 命令 | 说明 |
|:---:|:---|:---|
| 查询 | `ck status` | 先核对站点和数据库检查结果 |
| 拉取 | `ck post pull hello --out ./review/hello` | 将文章拉入新的本地目录，保留原稿 |
| 检查 | `ck lint ./review/hello` | 在本地核对格式、公式、图片和路径 |
| 预览 | `ck preview ./review/hello` | 仅在本机临时数据库查看实际排版 |
| 上传 | `ck post upload ./review/hello` | 会写入当前目标，先核对版本和公开状态 |

::: tip 本地写作
在源码目录安装依赖并运行 `pnpm build`。在写作目录运行新版 `ck preview`，打开终端列出的地址。修改正文或图片会自动刷新，按 Ctrl+C 停止。检查和预览均可一次传入多个目录
:::

## 先认识一次远程操作

假设今天只想改首页的小纸条。你在电脑上输入 `ck note set "今天在整理书架"`，本地程序将文字打包成 JSON，通过系统 OpenSSH 送到服务器。服务器在博客目录执行 `docker compose exec -T app node cli/server.ts`，容器把内容写入 SQLite。命令返回后刷新首页就能看到结果。图片和文章也走同一条连接

**如果你是来管理已经上线的博客，只需要配置自己的电脑和 SSH 登录。** 不必在本机安装 Docker、启动开发服务器、填写 GitHub 令牌或取得 Cortico 集成令牌。第一次自建站点才需要下面的服务器准备步骤

![本机通过 SSH 调用固定管理入口，版本冲突时先合并](./images/ssh.webp "图 1 · 文章上传与版本检查")

## :icon[prepare] 一、准备 Linux 服务端

### 已部署的站点

先向管理员确认四项信息：SSH 主机和端口、登录用户名、博客部署目录、SSH 主机密钥指纹。网页登录地址和 SSH 主机可以不同，网站使用 443 端口并不意味着 SSH 也用 443

在服务器上用实际管理账号运行下面的只读检查。示例中的目录要换成部署根目录，里面应当有 compose.yaml

```sh
cd /opt/caokitten-blog
docker compose version
docker compose ps
docker compose exec -T app node cli/index.ts --local status
```

确认 app 正在运行，最后一条能输出站名和数据库状态。这里的 `--local` 是指**当前容器内**的数据库。远程 ck 要求该账号可以直接执行 Docker Compose；如果需要交互输入 sudo 密码，自动化调用就会失败

### 新部署的站点

在已经安装 Git、Docker Engine 和 Compose V2 的 Linux 主机上执行。以下示例适用于新目录、独立域名和空闲的 80、443 端口

```sh
sudo git clone https://github.com/caokitten/caokitten-blog.git /opt/caokitten-blog
cd /opt/caokitten-blog
sudo cp .env.example .env
sudoedit .env
```

将 DOMAIN 改为解析到服务器的域名，只填主机名。CORTICO_TOKEN 可以留空。保存后运行：

```sh
sudo sh deploy/init.sh
sudo docker compose ps
curl -fsS https://blog.example.com/api/v1/health
```

把示例网址换成自己的域名。健康检查预期返回 `{"ok":true}`。如果已有 Nginx 接管 HTTPS，先调整部署方案，避免另一个 Caddy 抢占端口。已有站点不需要重新初始化。升级、存储和恢复细节见[部署手册](https://github.com/caokitten/caokitten-blog/blob/main/docs/guide.md)

## :icon[install] 二、在电脑上安装 ck

### Windows PowerShell

安装 Git、Node.js 24.12 或更新版本，并在 Windows 可选功能中确认已安装 OpenSSH 客户端。打开新终端检查版本。若已有项目目录，直接进入该目录，跳过 clone

```powershell
git --version
node --version
ssh -V
npm install --global pnpm@12.14.0
git clone https://github.com/caokitten/caokitten-blog.git
cd caokitten-blog
pnpm install --frozen-lockfile
.\ck.cmd --help
```

项目提供了三个等价入口，任选一个。下文用 `pnpm ck`，都在仓库根目录运行

| 入口 | 使用场景 |
|:---|:---|
| `pnpm ck post list` | Windows、macOS 和 Linux 都可以用 |
| `.\ck.cmd post list` | Windows 下直接使用项目脚本 |
| `node cli/index.ts post list` | 已安装依赖，想直接调用 Node 入口 |

想在其他目录直接输入 `ck`，可以在项目根目录为当前 PowerShell 会话设置别名

```powershell
Set-Alias -Name ck -Value (Resolve-Path .\ck.cmd).Path
Get-Command ck
ck --help
```

长期使用时，在 PowerShell 的 `$PROFILE` 中写入 `Set-Alias -Name ck -Value '<项目目录>\ck.cmd'`，改为自己的绝对路径。别名调用时，文件参数相对于当前工作目录解析，因此在写作目录运行 `ck post upload ./first-note` 也可以

### macOS 或 Linux

准备相同版本的 Node.js、pnpm、Git 和 OpenSSH。使用上面的 clone、cd 和安装命令，把最后一行换成 `pnpm ck --help`。可选地在终端配置文件中定义函数，路径替换成实际项目位置

```sh
ck() { node "$HOME/code/caokitten-blog/cli/index.ts" "$@"; }
```

## :icon[connect] 三、配置 SSH 密钥和主机

已有可用密钥可以直接复用。需要单独管理博客时，先确认目标文件不存在，再在本机生成专用密钥。以下示例使用 PowerShell

```powershell
ssh-keygen -t ed25519 -f "$HOME/.ssh/ck_blog" -C "blog-admin"
Get-Content "$HOME/.ssh/ck_blog.pub"
```

只把 **.pub 公钥** 交给服务器管理员。私钥留在电脑上，不放进 Git 仓库、文章或 YAML。管理员将公钥追加到目标账号的 ~/.ssh/authorized_keys，保留原有登录方式。Linux 上通常将 .ssh 目录权限设为 700，authorized_keys 设为 600，并确保归属登录账号

Docker 权限很高。专门供 ck 使用的密钥可以在 authorized_keys 中限制为固定入口。下面整行是格式示例，替换部署目录和公钥部分后再使用

```text
restrict,command="cd /opt/caokitten-blog && docker compose exec -T app node cli/server.ts" ssh-ed25519 PUBLIC_KEY_DATA blog-admin
```

这把密钥仍能管理全部博客数据和备份。不要给日常登录密钥直接加上这个限制，否则它将无法打开普通终端

在本机 ~/.ssh/config 中追加一组主机配置。Windows 对应 `$HOME\.ssh\config`，文件名不带 .txt

```text
Host my-blog
    HostName blog.example.com
    User blog
    Port 22
    IdentityFile ~/.ssh/ck_blog
    IdentitiesOnly yes
```

如果私钥有口令，先启动系统 SSH Agent 并用 `ssh-add "$HOME/.ssh/ck_blog"` 加载，用 `ssh-add -l` 检查。ck 开启批处理模式，不会弹出口令或密码提示

首次连接时，由管理员通过服务器控制台提供对应主机公钥的指纹，例如在服务器执行 `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`。本机运行下面的命令，对照同一算法的指纹，确认一致再接受

```powershell
'{"cmd":"status","args":[]}' | ssh -T my-blog 'cd /opt/caokitten-blog && docker compose exec -T app node cli/server.ts'
```

该测试同时适用于固定入口密钥。正常结果是一段 JSON。若指纹不一致，先停止连接并联系管理员核对。不要关闭主机校验

## :icon[config] 四、让 ck 找到目标站点

### 两种配置方式任选一种

**方式 A，引用 SSH 别名。** 在项目根目录执行一次 `pnpm ck init my-blog`。它会新建用户目录下的 .ck.yaml，不覆盖已有配置。如果部署路径不同，编辑生成文件中的 directory

```yaml
server:
  host: my-blog
  directory: /opt/caokitten-blog
```

**方式 B，直接填写连接参数。** 不使用别名时，手动在同一个 .ck.yaml 中填写以下内容。首次建立主机信任也要使用相同的实际地址和端口

```yaml
server:
  host: blog.example.com
  user: blog
  port: 22
  identity: ~/.ssh/ck_blog
  directory: /opt/caokitten-blog
```

host 不带 https:// 或网页路径。directory 是服务器上包含 compose.yaml 的绝对路径，不是本机写作目录。需要指定另一份 SSH 配置时，可在 server 下添加 `sshConfig`，填写本机文件的绝对路径

### 怎样确认连对了服务器

```sh
pnpm ck connect
pnpm ck doctor
pnpm ck status
pnpm ck post list
```

当前版本的 connect、doctor 和 status 调用同一项检查。connect 可用于验证通道，doctor 可查看 SQLite 快速检查结果，status 适合在写入前核对站点。它们不会创建长连接。下面是返回格式示例，数量以你的站点为准

```json
{"title":"我的小窝","sqlite":{"quick_check":"ok"},"posts":1,"drafts":0,"diaries":0,"friends":0}
```

确认站名和文章清单符合预期，再尝试写入。管理多个站点时，在当前 PowerShell 会话中切换配置文件。若目标文件还不存在，可在设置变量后执行一次 init

```powershell
$env:CK_CONFIG = "$HOME/.ck-staging.yaml"
pnpm ck status
Remove-Item Env:CK_CONFIG
pnpm ck status
```

移除环境变量后恢复默认配置，文件仍在。macOS 和 Linux 可用 `CK_CONFIG="$HOME/.ck-staging.yaml" pnpm ck status` 只切换一次

### 五个常用选项

| 选项 | 实际作用 |
|:---:|:---|
| `--help` | 查看帮助，例如 `pnpm ck post upload --help` |
| `--local` | 在当前项目直接执行管理程序；本机试用先运行 `pnpm migrate`，再运行 `pnpm ck --local status` |
| `--out` | 指定本机输出位置。导出配置写文件，拉取文章写目录，目标已存在时换新路径 |
| `--version-id` | 指定文章更新所基于的版本，优先于元数据里的 version |
| `--yes` | 确认永久清除文章或整站恢复，仅在核对对象和备份后使用 |

**下文默认操作远程站点。** init 和 post new 只创建本机文件。pull、download 和 export 读取服务器数据并写到本机。要在本机演练其他命令，把 `pnpm ck` 换成 `pnpm ck --local`

## 从空白草稿到公开文章

先在电脑上建一个写作目录。这里把稿件放在仓库外，避免未公开的文字被提交到 Git

```sh
pnpm ck post new first-note --out ../writing/first-note/index.md
```

打开生成的文件，保留开头和结尾的三条短横线。下面是一份可以直接使用的例子

```markdown
---
title: 第一篇笔记
published: 2026-12-12
description: 记录一次小小的尝试。
category: 生活
tags: [日常, 写作]
draft: true
pinned: false
---

## 今天想记下的事

窗台上多了一盆薄荷。
```

目录名 `first-note` 就是文章地址中的标识。使用小写字母、数字和短横线。上传单个 Markdown 文件时默认使用文件名，也可以通过元数据里的 `slug` 指定标识

想加封面，在同目录放入 cover.webp，并在元数据中添加 `image: ./cover.webp`。正文图片可以放在子目录，通过 Markdown 图片语法引用相对路径。支持 JPEG、PNG、WebP 和 GIF，每张最大 10 MiB。同一张图片重复上传会按内容去重

```sh
pnpm ck post upload ../writing/first-note
pnpm ck post list
pnpm ck post publish first-note
```

上传时 `draft: true` 表示先保存草稿。发布后访问 `/posts/first-note/`，再按 `/` 搜索标题。若想直接发布，把草稿标记设为 false。置顶由 `pinned` 控制，分类和标签随文章一起保存

## 改稿、撤回和找回误删的文章

::: danger 永久清除前核对目标
优先撤回或移入回收站。清除前确认 slug、历史版本和可恢复的备份，遇到冲突先重新拉取并合并
:::

编辑已发布文章前，先拉取最新版本到一个尚不存在的目录

```sh
pnpm ck post pull first-note --out ../editing/first-note-v2
pnpm ck post history first-note
```

编辑其中的 index.md，保留返回的 `slug` 和 `version`，然后把整个目录上传

```sh
pnpm ck post upload ../editing/first-note-v2
```

post list 中的 id 就是命令里的 slug，version 是当前版本，draft 和 deleted 分别表示草稿与回收站状态。post history 按新到旧列出历史内容。要回退正文，先 pull 最新版，把选中的历史正文复制进去，保留最新 version 后再上传

如果提示版本冲突，说明服务器内容已更新。重新拉取到新目录，合并修改后再上传。发布和撤回也会增加版本号。只有明确知道稿件基于第 2 版时，才使用 `--version-id 2` 指定基准版本

| 要做的事 | 命令 | 结果 |
|:---:|:---|:---|
| 暂停公开 | `pnpm ck post unpublish first-note` | 退回草稿 |
| 再次公开 | `pnpm ck post publish first-note` | 恢复公开访问 |
| 移到回收站 | `pnpm ck post delete first-note` | 从列表、搜索和站点地图移除 |
| 找回文章 | `pnpm ck post restore first-note` | 恢复删除前的发布状态 |
| 永久清除 | `pnpm ck post purge first-note --yes` | 清除回收站中的文章和历史版本 |

永久清除前请先备份。已经共享的媒体文件和已有备份不会随文章一起删除

## 换站名、导航和首页插画

用 `pull` 查看当前配置。加上 `--out` 会保存到新文件，已有同名文件时请换一个路径

```sh
pnpm ck config pull --out site.yaml
```

只想改几项时，可以另建一个 site-change.yaml，只写需要修改的字段。例如下面的配置会让站点跟随系统主题，每页显示八篇文章

```yaml
title: 我的小窝
greeting: 欢迎来坐坐！
intro: 写点代码，也记下生活。
theme: system
primary: "#729BC3"
pageSize: 8
pet: true
```

```sh
pnpm ck config push site-change.yaml
pnpm ck config image day ./day.webp
pnpm ck config image night ./night.webp
pnpm ck config image logo ./logo.png
```

`theme` 可以选 system、light 或 dark。主题色要加引号，避免 YAML 把井号当成注释。导航 `nav` 是路径和名称组成的数组，首页路径为空字符串。修改导航或分类时保留需要的全部条目，数组会整体替换。访客手动选择的主题保存在自己的浏览器中

## 名片、关于页和首页小纸条

```sh
pnpm ck profile pull --out profile.yaml
```

在文件里修改 `author`、`signature`、`github` 和 `bilibili`。邮箱、QQ 和微信分别对应 `email`、`qq`、`wechat`，这些字段会在关于页公开。号码请用引号包裹，留空使用空字符串

```sh
pnpm ck profile push profile.yaml
pnpm ck profile avatar ./avatar.jpg
pnpm ck about pull --out about.md
```

编辑 about.md 后单独推送。这里的 Markdown 只用于关于页，不需要文章元数据。不要误用项目根目录的 README 覆盖个人介绍

```sh
pnpm ck about push about.md
pnpm ck note set "正在整理书架，欢迎来坐坐。"
pnpm ck quote add "今天也要保持好奇心。"
pnpm ck quote list
```

`note set` 替换侧栏便签，`quote add` 给欢迎卡增加一句随机短句。删除前先看列表里的 ID，例如 `pnpm ck quote remove 3` 只移除编号为 3 的短句

### 编辑欢迎卡语料库

只改一句时，用 list 查编号。下面的 edit 会保留其他短句。需要整理整个语料库时，用 pull 导出一个新的 YAML 文件

```sh
pnpm ck quote list
pnpm ck quote edit 1 "慢一点，云朵也在散步。"
pnpm ck quote pull --out ../quotes.yaml
```

导出的文件是一列短句，每行以短横线和空格开头。建议保留原文件，另存为 ../quotes-edited.yaml 再编辑

```yaml
- "愿今天有阳光，也有猫。"
- "把喜欢的事情，慢慢做完。"
```

```sh
pnpm ck quote push ../quotes-edited.yaml
pnpm ck quote list
```

**push 会整体替换语料库，按文件顺序从 1 重新编号。** 至少保留一句非空文字。想撤销，可把原来的 ../quotes.yaml 推回去。刷新首页后点击欢迎卡的换一句按钮即可查看

## 友链和 GitHub 作品

友链按网址识别。依次传入网址、图片路径、描述和可选站名。同一个网址再次添加会更新卡片

```sh
pnpm ck friend add https://example.com ./friend.png "写作与摄影" "朋友的小站"
pnpm ck friend list
```

移除时使用列表中的完整网址，例如 `pnpm ck friend remove https://example.com`

```sh
pnpm ck project sync
pnpm ck project list
```

同步使用个人资料中的 GitHub 主页，展示该账户公开且非 Fork 的仓库。部署中的 jobs 每天自动同步，失败时保留上次快照。想暂时隐藏某个仓库，用列表中的仓库名替换下面的 demo

```sh
pnpm ck project describe demo "一个记录天气变化的开源项目"
pnpm ck project hide demo
pnpm ck project show demo
```

describe 接收仓库名和 1 至 500 字的自定义简介。同一仓库 URL 下次同步仍会保留这段文字。hide 暂时隐藏，show 恢复显示。三条命令只影响博客作品页，不修改 GitHub 仓库。仓库改名或转移后请重新检查列表

## 管理小鱼的窝

### 名片、状态和动画

```sh
pnpm ck xiaoyu profile pull --out xiaoyu.yaml
pnpm ck xiaoyu asset upload ./portrait.webp
```

名片只展示名字和介绍。编辑 xiaoyu.yaml 时可只保留下面两个字段，介绍支持 Markdown。如需自定义待机立绘，可另加 portrait 字段，填写上一步返回的资源 ID。使用默认动画时无需上传图片

```yaml
name: 小鱼
bio: |
  你好，欢迎来我的小窝看日记。
```

```sh
pnpm ck xiaoyu profile push xiaoyu.yaml
pnpm ck xiaoyu status set happy "今天心情很好"
pnpm ck xiaoyu animation upload idle ./idle.webp
```

status set 的第一个参数是状态，第二个参数是可选的展示文字。animation upload 依次接收动作名和本机图片路径；上传会替换该动作的资源，请保留原图。状态可用 idle、happy、sleeping、reading、writing 和 thinking。页面会定期刷新状态，超过十分钟未更新时回到本地待机逻辑。动画上传支持 idle、blink、wave、happy、sleep、asleep、wake、enter。左侧扒边动画 cling 随站点素材发布

小鱼的窝和日记页面不显示浮动桌宠，其他页面的小鱼固定扒在左下角，点击直接进入小窝，不支持展开或拖动。在名片前停留 90 秒没有操作，或收到 sleeping 状态时，小鱼先播放一次 sleep，然后循环 asleep。点击熟睡的小鱼会播放 wake，随后恢复待机。系统减少动态效果时显示静态图

### 上传和维护日记

在本机创建 diary.md。普通 upload 新建的日记会立即公开。私密内容请使用下文的 private 命令。请只写适合公开展示的内容

```markdown
---
title: 窗边的薄荷
publishedAt: "2026-12-12T20:30:00+08:00"
mood: happy
weather: sunny
---

今天长出了两片新叶子。
```

```sh
pnpm ck xiaoyu diary upload ./diary.md
pnpm ck xiaoyu diary list
```

diary list 会列出隐藏和已删除的记录，避免在公开演示时直接运行。修改已有日记时，在元数据中加入返回的 `id` 再上传。以下命令中的 ID 请替换成列表中的实际值

| 操作 | 命令 |
|:---:|:---|
| 隐藏 | `pnpm ck xiaoyu diary hide ID` |
| 撤回，效果同隐藏 | `pnpm ck xiaoyu diary unpublish ID` |
| 重新公开 | `pnpm ck xiaoyu diary publish ID` |
| 删除 | `pnpm ck xiaoyu diary delete ID` |
| 撤销删除 | `pnpm ck xiaoyu diary restore ID` |

恢复日记不会取消之前的隐藏状态。若要公开一篇先隐藏后删除的日记，先 restore，再 publish

### 直接创建私密日记

::: warning 先核对可见范围
私密内容从创建时就要指定私密状态。不要先公开再隐藏，也不要把真实日记、访问令牌或备份放入公共仓库
:::

在仓库外新建 ../private-diary.yaml。每篇使用唯一的 externalId，重试时保持原标识、时间和内容不变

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

支持 YAML 和 JSON。写入时直接隐藏，不经过公开列表。返回 id 和 duplicate，首次创建为 false，重复提交相同记录为 true。标识与公开、已删除或内容不同的日记冲突时拒绝写入。失败时不要改用普通 upload 或 HTTP 推送

私密指不对访客展示。管理员可通过 diary list、导出和备份读取，执行 diary publish 会公开。媒体链接仍可直接访问，请勿上传敏感图片。私密文件和备份应存放在仓库外

## 备份、导出和恢复

![变更前备份，变更后回读，异常时确认恢复范围](./images/backup.webp "图 2 · 备份和回退流程")

改动大量文章或升级服务前，先生成快照，记下返回的文件名

```sh
pnpm ck backup create
pnpm ck backup list
pnpm ck backup download --out ../blog-copy.zip
pnpm ck export ../blog-export
```

backup create 在服务器创建快照，backup list 列出服务器已有的文件名。backup download 不指定名称时下载最新备份。也可以用 `pnpm ck backup download NAME.zip --out ../copy.zip` 指定文件。ZIP 适合整站恢复，包含数据库和上传资源。export 生成方便阅读的 Markdown、YAML、JSON 和图片目录，目标目录必须尚不存在

恢复会替换当前数据。暂停写入，确认目标站点和备份日期，把 NAME.zip 换成服务器备份列表中的文件名，再执行 `pnpm ck backup restore NAME.zip --yes`。恢复过程会先备份当前状态。完成后用 `pnpm ck status` 核对数量，打开文章、图片和日记抽查

部署中的定时任务默认保留 14 天备份。记得把重要快照下载到另一台设备，并单独保管部署配置和密钥

## 遇到错误时，按这个顺序排查

::: details 按错误现象查询处理方法

| 现象 | 先做什么 |
|:---|:---|
| 找不到 ck 或 pnpm | 回到项目根目录，运行 `node --version` 和 `node cli/index.ts --help`。缺模块时按锁文件重新安装依赖 |
| 提示先运行 ck init | 检查用户目录里的 .ck.yaml 和当前终端的 CK_CONFIG；多台电脑需要分别配置 |
| SSH 连接超时 | 核对地址、SSH 端口和网络访问范围。浏览器能打开网站不代表 SSH 可达 |
| Host key verification failed | 按前面的步骤核实主机指纹，确认更换原因后更新本机记录 |
| Permission denied (publickey) | 用 `ssh-add -l` 查看已加载的密钥，核对登录账号、IdentityFile 和服务器公钥 |
| 找不到 Compose 配置或容器 | 检查 directory 指向的目录、Compose V2 和 app 服务状态 |
| 返回内容无法解析为 JSON | 检查登录脚本和远程包装脚本，避免在标准输出中混入欢迎词 |
| 文件已存在或版本冲突 | 使用新的 --out 路径重新拉取，核对版本后合并，不要覆盖未提交的稿件 |
| 本地成功但线上没变 | 检查是否用了 --local，再用远程 status 和 post list 核对站点、草稿及删除状态 |

:::

**写之前确认站点，改之前拉取最新版本，大批量修改之前先备份** 若上传过程中断，先检查列表或历史，确认服务器是否已经保存，再决定是否重试
