#!/usr/bin/env node
/**
 * build.mjs — 把 content/posts/*.md 编译成 assets/data/posts.js
 * 零依赖，只用 Node 内置模块。
 *
 *   node build.mjs           构建一次
 *   node build.mjs --watch   监听 content/ 变化并自动重建
 *   node build.mjs --new 标题  新建一篇文章
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const POSTS_DIR = path.join(ROOT, "content", "posts");
const SITE_FILE = path.join(ROOT, "content", "site.json");
const OUT_FILE = path.join(ROOT, "assets", "data", "posts.js");

const log = (...a) => console.log("\x1b[38;5;183m[build]\x1b[0m", ...a);

/* ---------------------------------------------------------------- 工具 */

const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function slugify(str, fallback = "section") {
  const s = String(str)
    .toLowerCase()
    .trim()
    .replace(/[`~!@#$%^&*()+=[\]{};:'",.<>/?\\|]/g, "")
    .replace(/\s+/g, "-");
  return s || fallback;
}

/* ---------------------------------------------------------------- Frontmatter */

function splitFrontmatter(raw) {
  const m = raw.replace(/^\uFEFF/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return [{}, raw];
  const fm = {};
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const i = line.indexOf(":");
    if (i < 0) continue;
    const key = line.slice(0, i).trim();
    let val = line.slice(i + 1).trim();
    if (!key) continue;
    if (val.startsWith("[") && val.endsWith("]")) {
      val = val
        .slice(1, -1)
        .split(",")
        .map((s) => s.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean);
    } else if (/^["'].*["']$/.test(val)) {
      val = val.slice(1, -1);
    } else if (val === "true" || val === "false") {
      val = val === "true";
    }
    fm[key] = val;
  }
  return [fm, raw.slice(m[0].length)];
}

/* ---------------------------------------------------------------- Markdown */

function inline(src) {
  const codes = [];
  let s = esc(src).replace(/`([^`]+)`/g, (_, c) => {
    codes.push(c);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = s.replace(
    /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g,
    (_, alt, src2, title) =>
      `<img src="${src2}" alt="${alt}"${title ? ` title="${title}"` : ""} loading="lazy" />`
  );
  s = s.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    (_, text, href) =>
      `<a href="${href}"${/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : ""}>${text}</a>`
  );
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<em>$1</em>");
  s = s.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
  return s;
}

function renderMarkdown(src) {
  const lines = src.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  const used = new Map();
  let i = 0;

  const headingId = (text) => {
    const plain = text.replace(/[*`_~\[\]]/g, "");
    let id = slugify(plain, "h");
    const n = used.get(id) || 0;
    used.set(id, n + 1);
    return n ? `${id}-${n + 1}` : id;
  };

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) { i++; continue; }

    // 代码块
    const fence = line.match(/^```(\S*)\s*$/);
    if (fence) {
      const lang = fence[1] || "";
      const buf = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(
        `<figure class="codeblock" data-lang="${lang}"><pre><code class="language-${lang}">${esc(
          buf.join("\n")
        )}</code></pre><button class="codeblock__copy" type="button" aria-label="复制代码">复制</button></figure>`
      );
      continue;
    }

    // 标题（一级标题让给文章标题，正文从 h2 起）
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const level = Math.min(4, Math.max(2, h[1].length));
      const id = headingId(h[2]);
      out.push(`<h${level} id="${id}">${inline(h[2])}</h${level}>`);
      i++;
      continue;
    }

    // 分割线
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      out.push("<hr />");
      i++;
      continue;
    }

    // 引用
    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        buf.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      out.push(`<blockquote>${renderMarkdown(buf.join("\n"))}</blockquote>`);
      continue;
    }

    // 无序列表
    if (/^[-*+]\s+/.test(line)) {
      const buf = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i])) {
        buf.push(lines[i].replace(/^[-*+]\s+/, ""));
        i++;
      }
      out.push(`<ul>${buf.map((t) => `<li>${inline(t)}</li>`).join("")}</ul>`);
      continue;
    }

    // 有序列表
    if (/^\d+\.\s+/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        buf.push(lines[i].replace(/^\d+\.\s+/, ""));
        i++;
      }
      out.push(`<ol>${buf.map((t) => `<li>${inline(t)}</li>`).join("")}</ol>`);
      continue;
    }

    // 段落
    const buf = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s|```|>\s?|[-*+]\s|\d+\.\s)/.test(lines[i])
    ) {
      buf.push(lines[i]);
      i++;
    }
    const text = buf.join(" ").trim();
    const img = text.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (img) {
      out.push(
        `<figure class="image"><img src="${img[2]}" alt="${esc(img[1])}" loading="lazy" />` +
          (img[1] ? `<figcaption>${esc(img[1])}</figcaption>` : "") +
          `</figure>`
      );
    } else if (text) {
      out.push(`<p>${inline(text)}</p>`);
    }
  }

  return out.join("\n");
}

/* ---------------------------------------------------------------- 统计 */

function analyze(plain) {
  const cjk = (plain.match(/[\u4e00-\u9fa5]/g) || []).length;
  const latin = (plain.match(/[A-Za-z0-9][A-Za-z0-9'-]*/g) || []).length;
  const words = cjk + latin;
  const minutes = Math.max(1, Math.round(cjk / 320 + latin / 190));
  return { words, minutes };
}

/* ---------------------------------------------------------------- 构建 */

function build() {
  if (!fs.existsSync(POSTS_DIR)) fs.mkdirSync(POSTS_DIR, { recursive: true });

  const site = JSON.parse(fs.readFileSync(SITE_FILE, "utf8"));
  const files = fs
    .readdirSync(POSTS_DIR)
    .filter((f) => f.endsWith(".md"))
    .sort();

  const posts = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(POSTS_DIR, file), "utf8");
    const [fm, body] = splitFrontmatter(raw);
    if (fm.draft === true) continue;

    const slug = fm.slug || file.replace(/\.md$/, "");
    const html = renderMarkdown(body);
    const plain = body
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/[#>*`_~\-\[\]()!]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const { words, minutes } = analyze(plain);

    posts.push({
      slug,
      title: fm.title || file.replace(/\.md$/, ""),
      description: fm.description || plain.slice(0, 78),
      published: String(fm.published || fm.date || "1970-01-01").slice(0, 10),
      updated: fm.updated ? String(fm.updated).slice(0, 10) : null,
      category: fm.category || "未分类",
      tags: Array.isArray(fm.tags) ? fm.tags : fm.tags ? [fm.tags] : [],
      cover: fm.cover || "",
      pinned: fm.pinned === true,
      hidden: fm.hidden === true,
      words,
      minutes,
      html,
      excerpt: plain.slice(0, 160),
    });
  }

  posts.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.published.localeCompare(a.published);
  });

  const visible = posts.filter((p) => !p.hidden);
  site.stats = {
    posts: visible.length,
    words: visible.reduce((s, p) => s + p.words, 0),
    tags: new Set(visible.flatMap((p) => p.tags)).size,
    categories: new Set(visible.map((p) => p.category)).size,
  };
  site.buildAt = new Date().toISOString().slice(0, 10);

  const json = JSON.stringify({ site, posts })
    .replace(/<\//g, "<\\/")
    .replace(/\u2028/g, "\\u2028");

  fs.writeFileSync(
    OUT_FILE,
    `/* 由 build.mjs 生成于 ${new Date().toLocaleString("zh-CN")} —— 不要手改，改 content/ 里的源文件 */\nwindow.__DATA__ = ${json};\n`,
    "utf8"
  );

  log(`站点「${site.title}」· ${posts.length} 篇文章 · ${site.stats.words} 字`);
  return posts;
}

/* ---------------------------------------------------------------- 新建文章 */

function newPost(title) {
  if (!title) {
    console.error("用法: node build.mjs --new \"文章标题\"");
    process.exit(1);
  }
  const date = new Date();
  const slug =
    slugify(title, "post") + "-" + date.toISOString().slice(0, 10);
  const file = path.join(POSTS_DIR, `${slug}.md`);
  const tpl = `---
title: ${title}
published: ${date.toISOString().slice(0, 10)}
description: 一句话说明这篇写的是什么。
tags: []
category: 随笔
# cover: ./cover.jpg
---

在这里开始写。

## 小标题

正文……
`;
  fs.writeFileSync(file, tpl, "utf8");
  log(`已创建 content/posts/${slug}.md`);
}

/* ---------------------------------------------------------------- 入口 */

const args = process.argv.slice(2);

if (args[0] === "--new") {
  newPost(args[1]);
} else {
  build();
  if (args.includes("--watch")) {
    log("监听中… 修改 content/ 后自动重建（Ctrl+C 退出）");
    let timer = null;
    fs.watch(path.join(ROOT, "content"), { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try { build(); } catch (e) { console.error(e.message); }
      }, 120);
    });
  }
}
