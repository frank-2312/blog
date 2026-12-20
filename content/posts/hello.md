---
title: 从这里开始
published: 2026-12-03
description: 这是一篇模板，不是文章。看完格式就把它删掉，写你自己的。
tags: [写作, 格式]
category: 随笔
pinned: false
---

这是一篇**模板**，用来演示写作格式。把它删掉，或者覆盖成你自己的第一篇文章——它没有任何"示例内容"的价值。

## 怎么新建一篇

在终端里跑：

```bash
node build.mjs --new "文章标题"
```

它会在 `content/posts/` 下生成一个带 frontmatter 的 `.md` 文件，然后你只管写正文。

## Frontmatter 字段

每篇开头用两条 `---` 包起来的部分，是这篇文章的元信息：

- `title` 标题，也是页面标题
- `published` 日期，写成 `2026-12-03`
- `description` 摘要，出现在列表和分享卡片里
- `tags` 标签，写成 `[标签一, 标签二]`
- `category` 分类，一个词
- `cover` 封面图路径，可选
- `pinned` 设成 `true` 会置顶
- `hidden` 设成 `true` 则不出现在任何列表里，只能靠链接访问（适合只给某个人看的文章）
- `draft` 设成 `true` 则完全不参与构建

## 支持的写法

普通的**加粗**、*斜体*、`行内代码`、[链接](https://example.com)、~~删除线~~，都不需要额外配置。

### 引用

> 写作是把想不清楚的事，慢慢想清楚。
> —— 某个人，也许是某个深夜的我

### 列表

- 第一项
- 第二项，长得可以换行，没关系
- 第三项

1. 有序列表也可以
2. 编号会自动排

### 代码块

```python
async def stream(prompt: str):
    async for chunk in client.stream(prompt):
        yield chunk
```

代码块右上角有复制按钮，它会自动出现。

### 图片

把图片放进 `assets/img/`，然后按站点根目录写路径：

![一张示意图](assets/img/demo.svg)

图片会自动撑满正文宽度，下面跟一行小字说明（就是 alt）。

### 分割线

---

就这些。剩下的部分，靠你自己写了。
