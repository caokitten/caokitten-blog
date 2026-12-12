---
title: 关于这个小窝的诞生与管理｜ck 命令行指南
description: 从发布第一篇 Markdown 到更换首页插画、管理友链和小鱼日记，跟着实例用 ck 打理整个站点。
category: 技术
tags: [Astro, CLI, 博客搭建]
published: 2026-12-12
image: ./cover.webp
pinned: true
draft: false
---

搭这个小窝时，我想把写作和部署分开。改一个错字、换张头像、给小鱼添一篇日记，都应该像保存文件一样简单。于是有了 `ck`，一套既能在电脑上试用，也能通过 SSH 管理线上博客的命令。

Astro 每次打开页面时从 SQLite 读取内容。文章上传成功，刷新就能看到变化。改动页面代码或样式，才需要重新构建应用。

## 先确认你在操作哪一个站点

在项目根目录运行命令。下文统一使用 `pnpm ck`，Windows 也可以用 `.\ck.cmd`。第一次尝试请加上 `--local`，这样只操作本机数据库。

```sh
pnpm ck --help
pnpm ck post --help
pnpm ck --local status
pnpm ck --local post list
```

如果本机还没有数据，先执行 `pnpm migrate`。它会初始化数据库，已有站点不会被示例文章覆盖。

远程操作需要先完成服务器部署。把下面的 `my-blog` 换成 SSH 配置中的主机别名，先核对主机指纹，确认密钥可以正常登录。加密密钥要先加载到 SSH Agent。

```sh
pnpm ck init my-blog
pnpm ck connect
pnpm ck doctor
pnpm ck status
```

`init` 只需要执行一次。它创建用户目录下的 `.ck.yaml`，默认部署路径是 `/opt/caokitten-blog`。如果实际路径不同，请修改文件中的 `server.directory`。多站点可用环境变量 `CK_CONFIG` 指向不同文件。

`connect`、`doctor` 和 `status` 目前返回相同的检查结果。先核对站名、SQLite 检查结果、公开文章和草稿数量，再开始修改。**下文不加 --local 的管理命令会操作远程站点。**

## 从空白草稿到公开文章

先在电脑上建一个写作目录。这里把稿件放在仓库外，避免未公开的文字被提交到 Git。

```sh
pnpm ck post new first-note --out ../writing/first-note/index.md
```

打开生成的文件，保留开头和结尾的三条短横线。下面是一份可以直接使用的例子。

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

目录名 `first-note` 就是文章地址中的标识。使用小写字母、数字和短横线。上传单个 Markdown 文件时默认使用文件名，也可以通过元数据里的 `slug` 指定标识。

想加封面，在同目录放入 cover.webp，并在元数据中添加 `image: ./cover.webp`。正文图片可以放在子目录，通过 Markdown 图片语法引用相对路径。支持 JPEG、PNG、WebP 和 GIF，每张最大 10 MiB。同一张图片重复上传会按内容去重。

```sh
pnpm ck post upload ../writing/first-note
pnpm ck post list
pnpm ck post publish first-note
```

上传时 `draft: true` 表示先保存草稿。发布后访问 `/posts/first-note/`，再按 `/` 搜索标题。若想直接发布，把草稿标记设为 false。置顶由 `pinned` 控制，分类和标签随文章一起保存。

## 改稿、撤回和找回误删的文章

编辑已发布文章前，先拉取最新版本到一个尚不存在的目录。

```sh
pnpm ck post pull first-note --out ../editing/first-note-v2
pnpm ck post history first-note
```

编辑其中的 index.md，保留返回的 `slug` 和 `version`，然后把整个目录上传。

```sh
pnpm ck post upload ../editing/first-note-v2
```

如果提示版本冲突，说明服务器内容已更新。重新拉取到新目录，合并修改后再上传。发布和撤回也会增加版本号。只有明确知道稿件基于第 2 版时，才使用 `--version-id 2` 指定基准版本。

| 要做的事 | 命令 | 结果 |
| --- | --- | --- |
| 暂停公开 | `pnpm ck post unpublish first-note` | 退回草稿 |
| 再次公开 | `pnpm ck post publish first-note` | 恢复公开访问 |
| 移到回收站 | `pnpm ck post delete first-note` | 从列表、搜索和站点地图移除 |
| 找回文章 | `pnpm ck post restore first-note` | 恢复删除前的发布状态 |
| 永久清除 | `pnpm ck post purge first-note --yes` | 清除回收站中的文章和历史版本 |

永久清除前请先备份。已经共享的媒体文件和已有备份不会随文章一起删除。

## 换站名、导航和首页插画

用 `pull` 查看当前配置。加上 `--out` 会保存到新文件，已有同名文件时请换一个路径。

```sh
pnpm ck config pull --out site.yaml
```

只想改几项时，可以另建一个 site-change.yaml，只写需要修改的字段。例如下面的配置会让站点跟随系统主题，每页显示八篇文章。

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

`theme` 可以选 system、light 或 dark。主题色要加引号，避免 YAML 把井号当成注释。导航 `nav` 是路径和名称组成的数组，首页路径为空字符串。修改导航或分类时保留需要的全部条目，数组会整体替换。访客手动选择的主题保存在自己的浏览器中。

## 名片、关于页和首页小纸条

```sh
pnpm ck profile pull --out profile.yaml
```

在文件里修改 `author`、`signature`、`github` 和 `bilibili`。邮箱、QQ 和微信分别对应 `email`、`qq`、`wechat`，这些字段会在关于页公开。号码请用引号包裹，留空使用空字符串。

```sh
pnpm ck profile push profile.yaml
pnpm ck profile avatar ./avatar.jpg
pnpm ck about pull --out about.md
```

编辑 about.md 后单独推送。这里的 Markdown 只用于关于页，不需要文章元数据。不要误用项目根目录的 README 覆盖个人介绍。

```sh
pnpm ck about push about.md
pnpm ck note set "正在整理书架，欢迎来坐坐。"
pnpm ck quote add "今天也要保持好奇心。"
pnpm ck quote list
```

`note set` 替换侧栏便签，`quote add` 给欢迎卡增加一句随机短句。删除前先看列表里的 ID，例如 `pnpm ck quote remove 3` 只移除编号为 3 的短句。

### 编辑欢迎卡语料库

只改一句时，用 list 查编号。下面的 edit 会保留其他短句。需要整理整个语料库时，用 pull 导出一个新的 YAML 文件。

```sh
pnpm ck quote list
pnpm ck quote edit 1 "慢一点，云朵也在散步。"
pnpm ck quote pull --out ../quotes.yaml
```

导出的文件是一列短句，每行以短横线和空格开头。建议保留原文件，另存为 ../quotes-edited.yaml 再编辑。

```yaml
- "愿今天有阳光，也有猫。"
- "把喜欢的事情，慢慢做完。"
```

```sh
pnpm ck quote push ../quotes-edited.yaml
pnpm ck quote list
```

**push 会整体替换语料库，按文件顺序从 1 重新编号。** 至少保留一句非空文字。想撤销，可把原来的 ../quotes.yaml 推回去。刷新首页后点击欢迎卡的换一句按钮即可查看。

## 友链和 GitHub 作品

友链按网址识别。依次传入网址、图片路径、描述和可选站名。同一个网址再次添加会更新卡片。

```sh
pnpm ck friend add https://example.com ./friend.png "写作与摄影" "朋友的小站"
pnpm ck friend list
```

移除时使用列表中的完整网址，例如 `pnpm ck friend remove https://example.com`。

```sh
pnpm ck project sync
pnpm ck project list
```

同步使用个人资料中的 GitHub 主页，展示该账户公开且非 Fork 的仓库。部署中的 jobs 每天自动同步，失败时保留上次快照。想暂时隐藏某个仓库，用列表中的仓库名替换下面的 demo。

```sh
pnpm ck project hide demo
pnpm ck project show demo
```

这两条命令只改变作品页的展示，不修改 GitHub 上的仓库。

## 管理小鱼的窝

### 名片、状态和动画

```sh
pnpm ck xiaoyu profile pull --out xiaoyu.yaml
pnpm ck xiaoyu asset upload ./portrait.webp
```

名片只展示名字和介绍。编辑 xiaoyu.yaml 时可只保留下面两个字段，介绍支持 Markdown。如需自定义待机立绘，可另加 portrait 字段，填写上一步返回的资源 ID。使用默认动画时无需上传图片。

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

状态可用 idle、happy、sleeping、reading、writing 和 thinking。页面会定期刷新状态，超过十分钟未更新时回到本地待机逻辑。动画上传支持 idle、blink、wave、happy、sleep、asleep、wake、enter。左侧扒边动画 cling 随站点素材发布。

小鱼的窝和日记页面不显示浮动桌宠，其他页面的小鱼固定扒在左下角，点击直接进入小窝，不支持展开或拖动。在名片前停留 90 秒没有操作，或收到 sleeping 状态时，小鱼先播放一次 sleep，然后循环 asleep。点击熟睡的小鱼会播放 wake，随后恢复待机。系统减少动态效果时显示静态图。

### 上传和维护日记

在本机创建 diary.md。普通 upload 新建的日记会立即公开。私密内容请使用下文的 private 命令。请只写适合公开展示的内容。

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

修改已有日记时，在元数据中加入返回的 `id` 再上传。以下命令中的 ID 请替换成列表中的实际值。

| 操作 | 命令 |
| --- | --- |
| 隐藏 | `pnpm ck xiaoyu diary hide ID` |
| 撤回，效果同隐藏 | `pnpm ck xiaoyu diary unpublish ID` |
| 重新公开 | `pnpm ck xiaoyu diary publish ID` |
| 删除 | `pnpm ck xiaoyu diary delete ID` |
| 撤销删除 | `pnpm ck xiaoyu diary restore ID` |

恢复日记不会取消之前的隐藏状态。若要公开一篇先隐藏后删除的日记，先 restore，再 publish。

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

## 备份、导出和恢复

改动大量文章或升级服务前，先生成快照，记下返回的文件名。

```sh
pnpm ck backup create
pnpm ck backup list
pnpm ck backup download --out ../blog-copy.zip
pnpm ck export ../blog-export
```

不指定名称时下载最新备份。也可以用 `pnpm ck backup download NAME.zip --out ../copy.zip` 指定文件。ZIP 适合整站恢复，包含数据库和上传资源。export 生成方便阅读的 Markdown、YAML、JSON 和图片目录，目标目录必须尚不存在。

恢复会替换当前数据。暂停写入，确认目标站点和备份日期，把 NAME.zip 换成服务器备份列表中的文件名，再执行 `pnpm ck backup restore NAME.zip --yes`。恢复过程会先备份当前状态。完成后用 `pnpm ck status` 核对数量，打开文章、图片和日记抽查。

部署中的定时任务默认保留 14 天备份。记得把重要快照下载到另一台设备，并单独保管部署配置和密钥。
