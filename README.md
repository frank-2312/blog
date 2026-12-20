# 在这里写字

一个 Material 3 Expressive 风格的个人博客。纯静态、零依赖、内容归你自己写。

- **不是模板站**：仓库里没有一篇虚构文章，唯一一篇是写作格式说明，删掉就能开始。
- **不用装任何东西**：没有 `node_modules`，`build.mjs` 只用 Node 内置模块。
- **配色是活的**：整套界面由一颗种子色生成（OKLCH 色调体系），右上角调色盘可实时切换 6 套配色 + 明暗。
- **数据是你自己的**：文章是本地 Markdown 文件，没有后台、没有数据库、没有埋点。

## 快速开始

```bash
node build.mjs          # 编译 content/ → assets/data/posts.js
```

然后直接双击 `index.html` 就能看（`file://` 可用，不需要起服务器）。

想边写边看：

```bash
node build.mjs --watch # 改内容自动重建，刷新浏览器即可
```

## 新建一篇文章

```bash
node build.mjs --new "标题想好了吗"
```

会在 `content/posts/` 生成一个带 frontmatter 的 `.md`，写正文即可。

### Frontmatter

```yaml
---
title: 标题
published: 2026-12-03     # 日期
description: 列表里显示的一句话摘要
tags: [标签一, 标签二]
category: 随笔            # 一个分类，首页会按它生成筛选
cover: assets/img/x.jpg   # 可选，不填就用种子色生成抽象封面
pinned: false             # true 置顶
hidden: false             # true 不在任何列表出现，只能靠链接访问
draft: false              # true 完全不参与构建
---
```

### 正文支持

标题（`##` / `###`）、加粗、斜体、行内代码、链接、图片、引用、有序/无序列表、分割线、代码块（带复制按钮）。
代码块用三个反引号加语言名，右上角会出现复制按钮；`##` 会自动进右侧目录。

## 改站点信息

编辑 `content/site.json`：

| 字段 | 说明 |
| --- | --- |
| `title` | 站点名，顶栏和横幅都用它 |
| `tagline` | 一句话签名 |
| `author` / `avatar` | 作者名、头像路径（留空则显示首字母） |
| `bio` | 左侧资料卡的自我介绍 |
| `social` | 社交链接数组，`icon` 可选 `github` / `mail` |
| `aboutNote` | 关于页和右栏的说明文字 |

改完记得再跑一次 `node build.mjs`。

## 配色

右上角 🎨 打开调色板，6 颗种子色（藤紫 / 樱粉 / 薄荷 / 天青 / 琥珀 / 石墨）任选；旁边的月亮/太阳切换明暗。选择存在 `localStorage`，下次打开还在。

明暗切换带一层「焚页火线」动效（`assets/js/theme-burn.js` + `theme-burn.css`）：旧主题化作一张纸，WebGL 火舌从按钮处烧开，露出新主题。`prefers-reduced-motion` 时直接切换；没有 WebGL 时自动降级成原来的圆形揭幕。`theme-burn.js` 要排在 `app.js` 前面（`app.js` 会优先调用它）。

想改默认值，编辑 `assets/js/palette.js`：

```js
const PRESETS = [
  { name: "藤紫", hex: "#b69cd6" },  // ← 换成你的色
  ...
];
```

以及页面 `<head>` 里的 `seed` 默认值（三个 HTML 都有）。整套令牌会自动重新推导，不需要手改 CSS。

## 目录结构

```
.
├─ index.html          首页（三栏：资料 / 信息流 / 侧栏）
├─ posts.html          归档（按年分组，支持 ?category= ?tag= 过滤）
├─ post.html           文章页（?slug=xxx）
├─ about.html          关于
├─ build.mjs           构建脚本：Markdown → 数据
├─ content/
│  ├─ site.json        站点配置
│  └─ posts/*.md       你的文章
└─ assets/
   ├─ css/             tokens（令牌）/ app（组件）/ extras（补充）
   ├─ js/              palette（配色）/ app（交互）/ render（渲染）
   ├─ data/posts.js    构建产物，别手改
   └─ img/             图片放这里
```

## 部署与更新

当前已部署在 `121.40.99.173`，站点根目录 `/www/wwwroot/blog`，nginx 配置在 `/etc/nginx/sites-available/blog`。

在本地改完文章后，一条命令构建并发布：

```bash
bash deploy.sh          # 或 npm run deploy
```

它只上传 4 个 HTML 和 `assets/`，不会把 `content/`、构建脚本、README 传到公网。
换服务器时改脚本顶部的 `BLOG_HOST / BLOG_KEY / BLOG_DIR / BLOG_URL` 即可。

如果是别的静态托管（Vercel / Netlify / 对象存储），构建命令填 `node build.mjs`，输出目录填 `.`。

## 已知取舍

- 文章列表由 `assets/data/posts.js` 在浏览器端渲染，所以**部署前必须先构建**；直接改 `content/` 不跑构建是不会生效的。
- 没有内置评论、搜索索引、RSS。搜索是前端对标题/摘要/标签做的字符串匹配，文章上百篇之后会想换 Pagefind。
- 页面切换用了 View Transitions API，Chrome/Edge 有过渡，Firefox 目前是直接跳转，不影响功能。

---

设计语言参考 [Shirone](https://github.com/LyraVoid/Shirone)（MIT）。本项目是按其视觉方向重写的静态实现，没有使用其源码。
