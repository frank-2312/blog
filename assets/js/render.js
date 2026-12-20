/* =================================================================
   render.js — 用数据渲染各页面
   ================================================================= */
(function () {
  "use strict";

  const DATA = window.__DATA__ || { site: {}, posts: [] };
  const SITE = DATA.site || {};
  const POSTS = (DATA.posts || []).filter((p) => !p.hidden);

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const pad = (n) => String(n).padStart(2, "0");
  function fmt(dateStr, style = "short") {
    const [y, m, d] = String(dateStr).split("-").map(Number);
    if (style === "full") return `${y} 年 ${m} 月 ${d} 日`;
    return `${y}.${pad(m)}.${pad(d)}`;
  }

  const icon = (id, cls = "i") => `<svg class="${cls}"><use href="#${id}"/></svg>`;

  /* ---------------- 站点信息 ---------------- */
  function bindSite() {
    $$("[data-site-title]").forEach((el) => (el.textContent = SITE.title || "在这里写字"));
    $$("[data-site-tagline]").forEach((el) => (el.textContent = SITE.tagline || ""));
    $$("[data-site-author]").forEach((el) => (el.textContent = SITE.author || ""));
    $$("[data-site-bio]").forEach((el) => (el.textContent = SITE.bio || ""));
    $$("[data-site-note]").forEach((el) => (el.textContent = SITE.aboutNote || ""));

    document.title =
      (SITE.title || "博客") + (SITE.tagline ? " · " + SITE.tagline : "");

    // 头像
    const av = $("#avatar");
    if (av) {
      if (SITE.avatar) av.innerHTML = `<img src="${esc(SITE.avatar)}" alt="${esc(SITE.author || "")}">`;
      else av.textContent = (SITE.author || "·").trim().slice(0, 1).toUpperCase();
    }

    // 社交
    const socials = $("#socials");
    if (socials) {
      socials.innerHTML = (SITE.social || [])
        .map(
          (s) =>
            `<a href="${esc(s.url)}" aria-label="${esc(s.label)}" title="${esc(s.label)}"${
              /^https?:/.test(s.url) ? ' target="_blank" rel="noopener"' : ""
            }>${icon("i-" + s.icon)}</a>`
        )
        .join("");
    }

    // 统计
    const stats = $("#stats");
    if (stats && SITE.stats) {
      const rows = [
        ["文章", SITE.stats.posts],
        ["字数", SITE.stats.words.toLocaleString("en-US")],
        ["标签", SITE.stats.tags],
        ["分类", SITE.stats.categories],
      ];
      stats.innerHTML = rows
        .map((r) => `<div class="stats__row"><span>${r[0]}</span><b>${r[1]}</b></div>`)
        .join("");
    }
    const bd = $("#buildDate");
    if (bd) bd.textContent = SITE.buildAt ? "构建 " + SITE.buildAt : "";
  }

  /* ---------------- 卡片 ---------------- */
  function artOf(p, i) {
    return p.cover
      ? `<img src="${esc(p.cover)}" alt="" loading="lazy">`
      : `<div class="art art--${(i % 4) + 1}"></div>`;
  }

  function metaOf(p) {
    return `<div class="post__meta">
      <span>${icon("i-calendar")}${fmt(p.published)}</span>
      <span>${icon("i-clock")}${p.minutes} 分钟</span>
      <span>${icon("i-file")}${p.words} 字</span>
    </div>`;
  }

  function heroCard(p, i) {
    return `<a class="post post--hero reveal" style="--i:${i}" href="post.html?slug=${encodeURIComponent(p.slug)}">
      <div class="post__cover">
        ${artOf(p, i)}
        <div class="post__badges">
          <span class="pill pill--primary">${esc(p.category)}</span>
          ${p.pinned ? `<span class="pill pill--pin">置顶</span>` : ""}
        </div>
      </div>
      <div class="post__body">
        <h2 class="post__title">${esc(p.title)}</h2>
        <p class="post__desc">${esc(p.description)}</p>
        ${metaOf(p)}
        ${
          p.tags.length
            ? `<div class="post__tags">${p.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>`
            : ""
        }
      </div>
    </a>`;
  }

  function rowCard(p, i) {
    return `<a class="post post--row reveal" style="--i:${i}" href="post.html?slug=${encodeURIComponent(p.slug)}">
      <div class="post__thumb">${artOf(p, i)}</div>
      <div class="post__body">
        <h2 class="post__title">${esc(p.title)}</h2>
        <p class="post__desc">${esc(p.description)}</p>
        ${metaOf(p)}
      </div>
    </a>`;
  }

  function emptyState() {
    return `<div class="empty">
      <div class="empty__icon">${icon("i-file")}</div>
      <h3>这里还没有文章</h3>
      <p>在终端运行 <code>node build.mjs --new "标题"</code>，然后开始写。</p>
    </div>`;
  }

  /* ---------------- 首页 ---------------- */
  function renderHome() {
    const feed = $(".feed");
    /* 首页可以没有文章列表（只放装饰），侧栏仍然要渲染 */
    if (!feed && !$("#catList") && !$("#tagCloud")) return;

    const cats = [...new Set(POSTS.map((p) => p.category))];
    const chips = $("#chips");
    let current = "全部";

    if (chips) {
      chips.innerHTML =
        `<button class="chip is-active" data-cat="全部">${icon("i-archive")}全部<b>${POSTS.length}</b></button>` +
        cats
          .map((c) => {
            const n = POSTS.filter((p) => p.category === c).length;
            return `<button class="chip" data-cat="${esc(c)}">${esc(c)}<b>${n}</b></button>`;
          })
          .join("");
      chips.addEventListener("click", (e) => {
        const b = e.target.closest(".chip");
        if (!b) return;
        current = b.dataset.cat;
        $$(".chip", chips).forEach((c) => c.classList.toggle("is-active", c === b));
        paint();
      });
    }

    // 左栏分类
    const catList = $("#catList");
    if (catList) {
      catList.innerHTML = cats
        .map((c) => {
          const n = POSTS.filter((p) => p.category === c).length;
          return `<a href="posts.html?category=${encodeURIComponent(c)}"><span>${esc(c)}</span><b>${n}</b></a>`;
        })
        .join("");
    }

    // 标签云
    const tagCount = {};
    POSTS.forEach((p) => p.tags.forEach((t) => (tagCount[t] = (tagCount[t] || 0) + 1)));
    const cloud = $("#tagCloud");
    if (cloud) {
      cloud.innerHTML = Object.keys(tagCount).length
        ? Object.entries(tagCount)
            .sort((a, b) => b[1] - a[1])
            .map(([t]) => `<a href="posts.html?tag=${encodeURIComponent(t)}">${esc(t)}</a>`)
            .join("")
        : `<span style="font-size:12.5px;color:var(--c-outline)">还没有标签</span>`;
    }

    function paint() {
      const list = current === "全部" ? POSTS : POSTS.filter((p) => p.category === current);
      $$(".post, .empty", feed).forEach((n) => n.remove());

      if (!list.length) {
        feed.insertAdjacentHTML("beforeend", emptyState());
        return;
      }

      const html = list
        .map((p, i) => (i === 0 ? heroCard(p, i) : rowCard(p, i)))
        .join("");
      feed.insertAdjacentHTML("beforeend", html);

      // 入场
      const nodes = $$(".post", feed);
      if (window.__reveal) window.__reveal(nodes);
      else nodes.forEach((n) => n.classList.add("in"));
    }

    if (feed) paint();
  }

  /* ---------------- 归档页 ---------------- */
  function renderArchive() {
    const host = $("#archiveList");
    if (!host) return;

    const params = new URLSearchParams(location.search);
    const cat = params.get("category");
    const tag = params.get("tag");
    let list = POSTS;
    if (cat) list = list.filter((p) => p.category === cat);
    if (tag) list = list.filter((p) => p.tags.includes(tag));

    const title = cat || (tag ? "#" + tag : "全部文章");
    const h = $("#archiveTitle");
    if (h) h.textContent = title;
    const c = $("#archiveCount");
    if (c) c.textContent = list.length + " 篇";

    if (!list.length) {
      host.innerHTML = emptyState();
      return;
    }

    const byYear = {};
    list.forEach((p) => {
      const y = p.published.slice(0, 4);
      (byYear[y] = byYear[y] || []).push(p);
    });

    host.innerHTML = Object.keys(byYear)
      .sort((a, b) => b.localeCompare(a))
      .map(
        (y) => `
      <section class="yeargroup">
        <div class="yeargroup__head"><span>${y}</span><i></i><b>${byYear[y].length}</b></div>
        ${byYear[y]
          .map(
            (p) => `
          <a class="arcrow" href="post.html?slug=${encodeURIComponent(p.slug)}">
            <time>${p.published.slice(5).replace("-", ".")}</time>
            <span class="arcrow__t">${esc(p.title)}</span>
            <span class="arcrow__c">${esc(p.category)}</span>
            <span class="arcrow__m">${p.minutes} 分钟</span>
          </a>`
          )
          .join("")}
      </section>`
      )
      .join("");
  }

  /* ---------------- 文章页 ---------------- */
  function renderPost() {
    const body = $("#prose");
    if (!body) return;

    const slug = new URLSearchParams(location.search).get("slug");
    const idx = POSTS.findIndex((p) => p.slug === slug);
    const post = POSTS[idx];

    if (!post) {
      $(".article").innerHTML = `<div style="max-width:520px;margin:120px auto;text-align:center">
        <h1 style="font-size:24px;font-weight:600">这篇文章不见了</h1>
        <p style="margin-top:12px;color:var(--c-on-surface-var)">可能是链接过期，或者它还没被写出来。</p>
        <a class="crumb" href="posts.html" style="margin-top:24px;background:var(--c-c-low)">${icon("i-left")}回到归档</a>
      </div>`;
      return;
    }

    document.title = `${post.title} · ${SITE.title || ""}`;

    const set = (sel, val) => { const el = $(sel); if (el) el.innerHTML = val; };
    set("#aTitle", esc(post.title));
    set("#aDesc", esc(post.description));
    set("#aCat", `<span class="pill pill--primary">${esc(post.category)}</span>`);
    set("#aDate", `${icon("i-calendar")}${fmt(post.published, "full")}`);
    set("#aRead", `${icon("i-clock")}${post.minutes} 分钟 · ${post.words} 字`);
    set("#aAuthor", `文 / ${esc(SITE.author || "")}`);

    const tags = $("#aTags");
    if (tags) {
      tags.innerHTML = post.tags
        .map((t) => `<a class="chip" href="posts.html?tag=${encodeURIComponent(t)}">${esc(t)}</a>`)
        .join("");
    }

    // 封面
    const cover = $("#aCover");
    if (cover) {
      if (post.cover) cover.innerHTML = `<img src="${esc(post.cover)}" alt="">`;
      else {
        cover.innerHTML = `<div class="art art--${(idx % 4) + 1}"></div>`;
        cover.style.aspectRatio = "24 / 9";
      }
    }

    body.innerHTML = post.html;

    // 代码复制
    $$(".codeblock", body).forEach((block) => {
      const btn = $(".codeblock__copy", block);
      const code = $("code", block);
      if (!btn || !code) return;
      btn.addEventListener("click", () => {
        const text = code.textContent;
        const done = () => {
          btn.textContent = "已复制";
          btn.classList.add("is-done");
          setTimeout(() => { btn.textContent = "复制"; btn.classList.remove("is-done"); }, 1600);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(() => copyFallback(text, done));
        } else copyFallback(text, done);
      });
    });

    function copyFallback(text, done) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); done(); } catch (e) {}
      ta.remove();
    }

    // 目录
    const heads = $$("h2, h3", body);
    const toc = $("#toc");
    if (toc && heads.length) {
      toc.innerHTML =
        `<span class="toc__label">目录</span>` +
        heads
          .map((h) => `<a href="#${h.id}" data-target="${h.id}" data-level="${h.tagName[1]}">${esc(h.textContent)}</a>`)
          .join("");

      const links = $$("a", toc);
      const spy = () => {
        let active = links[0];
        for (const h of heads) {
          if (h.getBoundingClientRect().top <= 140) {
            active = links.find((l) => l.dataset.target === h.id) || active;
          }
        }
        links.forEach((l) => l.classList.toggle("is-active", l === active));
      };
      window.addEventListener("scroll", spy, { passive: true });
      spy();

      links.forEach((l) =>
        l.addEventListener("click", (e) => {
          e.preventDefault();
          const el = document.getElementById(l.dataset.target);
          if (!el) return;
          window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 92, behavior: "smooth" });
        })
      );
    } else if (toc) {
      toc.style.display = "none";
    }

    // 阅读进度
    const bar = $("#readBar");
    if (bar) {
      const onScroll = () => {
        const h = document.documentElement.scrollHeight - window.innerHeight;
        bar.style.transform = `scaleX(${h > 0 ? Math.min(1, window.scrollY / h) : 0})`;
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
    }

    // 上下篇
    const nav = $("#postNav");
    if (nav) {
      const prev = POSTS[idx - 1];
      const next = POSTS[idx + 1];
      nav.innerHTML =
        (prev
          ? `<a class="postnav__item" href="post.html?slug=${encodeURIComponent(prev.slug)}"><span>← 上一篇</span><b>${esc(prev.title)}</b></a>`
          : `<span class="postnav__item is-empty"></span>`) +
        (next
          ? `<a class="postnav__item postnav__item--next" href="post.html?slug=${encodeURIComponent(next.slug)}"><span>下一篇 →</span><b>${esc(next.title)}</b></a>`
          : `<span class="postnav__item is-empty"></span>`);
    }
  }

  /* ---------------- 关于页 ---------------- */
  function renderAbout() {
    const host = $("#aboutBody");
    if (!host) return;
    document.title = `关于 · ${SITE.title || ""}`;
    host.innerHTML = `
      <p class="lead">${esc(SITE.bio || "")}</p>
      <h2>这个站点</h2>
      <p>${esc(SITE.aboutNote || "")}</p>
      <h2>怎么改</h2>
      <p>站点名字、签名、社交链接都在 <code>content/site.json</code> 里；文章写在 <code>content/posts/</code> 下的 Markdown 文件里；改完运行 <code>node build.mjs</code> 就生效。</p>
      <h2>联系</h2>
      <p>${(SITE.social || []).map((s) => `<a href="${esc(s.url)}">${esc(s.label)}</a>`).join(" · ")}</p>
    `;
  }

  /* ---------------- 启动 ---------------- */
  document.addEventListener("DOMContentLoaded", () => {
    bindSite();
    renderHome();
    renderArchive();
    renderPost();
    renderAbout();
  });
})();
