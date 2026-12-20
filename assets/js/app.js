/* =================================================================
   app.js — 主题、配色、搜索、交互
   ================================================================= */
(function () {
  "use strict";

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const store = {
    get(k, d) { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };

  const state = {
    theme: document.documentElement.dataset.theme || "dark",
    seed: store.get("nb-seed", "#b69cd6"),
  };

  const root = document.documentElement;
  const hasVT = typeof document.startViewTransition === "function" && !reduce;

  /* ---------------- 主题 ---------------- */
  function paintTheme(mode) {
    state.theme = mode;
    Palette.apply(state.seed, mode);
    store.set("nb-theme", mode);
    const icon = $("#themeIcon use");
    if (icon) icon.setAttribute("href", mode === "dark" ? "#i-moon" : "#i-sun");
    $$("#segmented button").forEach((b) =>
      b.classList.toggle("is-on", b.dataset.mode === mode)
    );
    const toggle = $("#themeBtn");
    if (toggle) toggle.setAttribute("aria-label", mode === "dark" ? "切换到浅色模式" : "切换到深色模式");
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", mode === "dark" ? "#15111a" : "#faf5fb");
  }

  /* 火种从按钮中心亮起；拿不到位置时退回点击点 */
  function originOf(ev) {
    const el = ev && ev.currentTarget;
    if (el && el.getBoundingClientRect) {
      const r = el.getBoundingClientRect();
      if (r.width || r.height) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    if (ev && (ev.clientX || ev.clientY)) return { x: ev.clientX, y: ev.clientY };
    const btn = $("#themeBtn");
    if (btn) {
      const r = btn.getBoundingClientRect();
      if (r.width || r.height) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return { x: window.innerWidth - 48, y: 40 };
  }

  function setTheme(mode, ev) {
    if (mode === state.theme) return;

    const origin = originOf(ev);
    if (window.ThemeBurn && ThemeBurn.play({
      next: mode,
      x: origin.x,
      y: origin.y,
      apply: paintTheme,
      oldTheme: state.theme,
    })) return;

    if (!hasVT) return paintTheme(mode);

    // 从点击位置扩散的圆形揭幕（ThemeBurn 不可用时的降级）
    const x = origin.x;
    const y = origin.y;
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    root.classList.add("vt-theme");
    const vt = document.startViewTransition(() => paintTheme(mode));
    vt.ready
      .then(() => {
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${radius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 520,
            easing: "cubic-bezier(.2,0,0,1)",
            pseudoElement: "::view-transition-new(root)",
          }
        );
      })
      .catch(() => {});
    vt.finished.catch(() => {}).finally(() => root.classList.remove("vt-theme"));
  }

  function setSeed(hex) {
    state.seed = hex;
    store.set("nb-seed", hex);
    const apply = () => {
      Palette.apply(hex, state.theme);
      $$(".swatch").forEach((s) => s.classList.toggle("is-on", s.dataset.seed === hex));
    };
    if (!hasVT) return apply();
    document.startViewTransition(apply);
  }

  /* ---------------- 配色面板 ---------------- */
  function initPalettePanel() {
    const panel = $("#palettePanel");
    const btn = $("#paletteBtn");
    const swatches = $("#swatches");
    if (!panel || !btn || !swatches) return;

    swatches.innerHTML = Palette.PRESETS.map(
      (p) =>
        `<button class="swatch" data-seed="${p.hex}" title="${p.name}"><i style="--sw:${p.hex}"></i><span>${p.name}</span></button>`
    ).join("");

    const place = () => {
      const r = btn.getBoundingClientRect();
      const w = 264;
      const left = Math.min(window.innerWidth - w - 12, Math.max(12, r.right - w));
      panel.style.left = left + "px";
      panel.style.top = r.bottom + 10 + "px";
    };

    const open = () => {
      place();
      panel.classList.add("is-open");
      btn.setAttribute("aria-expanded", "true");
    };
    const close = () => {
      panel.classList.remove("is-open");
      btn.setAttribute("aria-expanded", "false");
    };

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      panel.classList.contains("is-open") ? close() : open();
    });

    swatches.addEventListener("click", (e) => {
      const b = e.target.closest(".swatch");
      if (b) setSeed(b.dataset.seed);
    });

    $$("#segmented button").forEach((b) => {
      b.addEventListener("click", (e) => setTheme(b.dataset.mode, e));
    });

    document.addEventListener("click", (e) => {
      if (!panel.contains(e.target) && !btn.contains(e.target)) close();
    });
    window.addEventListener("resize", () => {
      if (panel.classList.contains("is-open")) place();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });

    // 初始状态
    $$(".swatch").forEach((s) => s.classList.toggle("is-on", s.dataset.seed === state.seed));
    $$("#segmented button").forEach((b) =>
      b.classList.toggle("is-on", b.dataset.mode === state.theme)
    );
  }

  /* ---------------- 搜索 ---------------- */
  function initSearch() {
    const overlay = $("#searchOverlay");
    const input = $("#searchInput");
    const results = $("#searchResults");
    const btn = $("#searchBtn");
    if (!overlay || !input) return;

    let cursor = -1;
    let list = [];

    const posts = () => ((window.__DATA__ && window.__DATA__.posts) || []).filter((p) => !p.hidden);

    const escapeHtml = (s) =>
      s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

    const mark = (text, q) => {
      const safe = escapeHtml(text);
      if (!q) return safe;
      const i = safe.toLowerCase().indexOf(escapeHtml(q).toLowerCase());
      if (i < 0) return safe;
      return (
        safe.slice(0, i) +
        "<mark>" + safe.slice(i, i + q.length) + "</mark>" +
        safe.slice(i + q.length)
      );
    };

    function render(q) {
      cursor = -1;
      const query = q.trim().toLowerCase();
      list = !query
        ? posts().slice(0, 6)
        : posts()
            .filter((p) =>
              (p.title + " " + p.description + " " + p.tags.join(" ") + " " + p.category)
                .toLowerCase()
                .includes(query)
            )
            .slice(0, 8);

      if (!list.length) {
        results.innerHTML = `<p class="searchbox__empty">没有找到「${escapeHtml(q)}」相关的文章</p>`;
        return;
      }

      results.innerHTML = list
        .map(
          (p) => `
        <a class="result" href="post.html?slug=${encodeURIComponent(p.slug)}">
          <span class="result__icon"><svg class="i"><use href="#i-file"/></svg></span>
          <span>
            <span class="result__t">${mark(p.title, q.trim())}</span>
            <span class="result__m">${p.category} · ${p.published}</span>
          </span>
        </a>`
        )
        .join("");
    }

    function open() {
      overlay.classList.add("is-open");
      document.body.style.overflow = "hidden";
      input.value = "";
      render("");
      setTimeout(() => input.focus(), 40);
    }
    function close() {
      overlay.classList.remove("is-open");
      document.body.style.overflow = "";
    }

    btn && btn.addEventListener("click", open);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    input.addEventListener("input", () => render(input.value));

    document.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        overlay.classList.contains("is-open") ? close() : open();
        return;
      }
      if (e.key === "Escape" && overlay.classList.contains("is-open")) return close();
      if (!overlay.classList.contains("is-open")) return;

      const items = $$(".result", results);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        cursor = Math.min(items.length - 1, cursor + 1);
        items.forEach((el, i) => el.classList.toggle("is-cursor", i === cursor));
        items[cursor] && items[cursor].scrollIntoView({ block: "nearest" });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        cursor = Math.max(0, cursor - 1);
        items.forEach((el, i) => el.classList.toggle("is-cursor", i === cursor));
        items[cursor] && items[cursor].scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter" && cursor >= 0 && items[cursor]) {
        e.preventDefault();
        location.href = items[cursor].getAttribute("href");
      }
    });
  }

  /* ---------------- 顶栏 / 波纹 ---------------- */
  function initThemeToggle() {
    const btn = $("#themeBtn");
    if (!btn) return;
    btn.addEventListener("click", (e) => {
      setTheme(state.theme === "dark" ? "light" : "dark", e);
    });
  }

  function initChrome() {
    const bar = $("#appbar");
    if (bar) {
      const onScroll = () => bar.classList.toggle("is-scrolled", window.scrollY > 8);
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
    }

    document.addEventListener("click", (e) => {
      const el = e.target.closest(".chip, .tab, .iconbtn, .socials a");
      if (!el || reduce) return;
      const r = el.getBoundingClientRect();
      const size = Math.max(r.width, r.height);
      const span = document.createElement("span");
      span.className = "ripple";
      span.style.width = span.style.height = size + "px";
      span.style.left = e.clientX - r.left - size / 2 + "px";
      span.style.top = e.clientY - r.top - size / 2 + "px";
      el.appendChild(span);
      setTimeout(() => span.remove(), 700);
    });

    const year = $("#year");
    if (year) year.textContent = new Date().getFullYear();
  }

  /* ---------------- 入场 ---------------- */
  function initReveal() {
    const items = $$(".reveal");
    if (!items.length) return;
    if (reduce || !("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            en.target.classList.add("in");
            io.unobserve(en.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
    );
    items.forEach((el) => io.observe(el));
    window.__reveal = (nodes) => nodes.forEach((n) => io.observe(n));
  }

  /* ---------------- 启动 ---------------- */
  document.addEventListener("DOMContentLoaded", () => {
    paintTheme(state.theme);
    initPalettePanel();
    initThemeToggle();
    initSearch();
    initChrome();
    initReveal();
  });

  window.App = {
    setTheme,
    setSeed,
    openSearch: () => $("#searchOverlay") && $("#searchOverlay").classList.add("is-open"),
    state,
  };
})();
