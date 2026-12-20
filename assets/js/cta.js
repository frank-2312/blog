/* =================================================================
   cta.js — BUILD 手风琴
   依赖：gsap + ScrollTrigger（本地 vendor）
   ================================================================= */
(function () {
  "use strict";

  var wrap = document.getElementById("ctaWrapper");
  if (!wrap) return;

  var LAYERS = 6;                     // 1 前层 + 5 回声
  var CX = 905.5, BY = 493;           // 缩放原点：字形底边中点
  var STEP = 0.1245;                  // 每层向外放大的比例（p = 1 时）
  var SW = 80;                        // 底色描边总宽（user units）
  var S_FROM = 1.22, S_TO = 0.92;     // 舞台整体缩放：BUILD 由大变小

  /* 字母 I 在 viewBox 里的真实矩形（字形里已经把它挖掉，由按钮顶替） */
  var I_X0 = 892.485, I_X1 = 976.632, I_Y1 = 480.648;
  var VB_W = 1811, VB_H = 493;

  /* 联系方式：只摆出来，GitHub 可点，QQ 不跳 */
  var GITHUB = "github.com/frank-2312";
  var GITHUB_URL = "https://github.com/frank-2312";
  var QQ = "2312534124";

  /* ---------- 骨架 ---------- */
  var layersHtml = "";
  for (var i = LAYERS - 1; i >= 1; i--) {
    layersHtml += '<g class="cta-layer" data-i="' + i + '">' +
                    '<use class="halo" href="#buildGlyph"/>' +
                  "</g>";
  }

  wrap.innerHTML =
    '<div class="cta-stage" id="ctaStage">' +
      '<svg class="cta-art" id="ctaArt" viewBox="0 0 1811 493" aria-hidden="true">' +
        '<g id="ctaLayers">' + layersHtml + "</g>" +
        /* 字腔补片：把镂空处盖回底色，免得透出后层的杂线 */
        '<g fill="var(--c-surface)">' +
          '<rect x="70" y="55" width="236" height="161"/>' +
          '<rect x="70" y="248" width="258" height="178"/>' +
          '<rect x="515" y="-40" width="234" height="424"/>' +
          '<rect x="1469" y="55" width="271" height="371"/>' +
        "</g>" +
        '<use class="halo" href="#buildGlyph"/>' +
      "</svg>" +
      '<div class="i-btn" id="ctaBtn" role="group" aria-label="联系方式：GitHub ' + GITHUB + '，QQ ' + QQ + '">' +
        '<span class="i-btn__text" id="ctaBtnText">CONTACT ME</span>' +
      "</div>" +
      '<div class="cta-info" id="ctaInfo">' +
        '<span>GitHub · <a href="' + GITHUB_URL + '" target="_blank" rel="noopener">' + GITHUB + "</a></span>" +
        "<span>QQ · <b>" + QQ + "</b></span>" +
      "</div>" +
    "</div>";

  var stage = document.getElementById("ctaStage");
  var frontUse = document.querySelector("#ctaArt > use.halo");
  var layerEls = Array.prototype.slice.call(document.querySelectorAll(".cta-layer"));
  var btn = document.getElementById("ctaBtn");
  var btnText = document.getElementById("ctaBtnText");
  var infoEl = document.getElementById("ctaInfo");

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function eOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function eInOutSine(t) { return -(Math.cos(Math.PI * t) - 1) / 2; }
  function eOutSine(t) { return Math.sin(t * Math.PI / 2); }

  /* ---------- 几何：全部按舞台像素宽换算（1 user unit = k px） ---------- */
  var G = { k: 1, iW: 40, iH: 220, iCx: 0, bW: 300, bH: 48, bTop: 250, bCx: 0, font: 12 };

  function layout() {
    var w = stage.clientWidth || 1;
    var k = w / VB_W;
    G.k = k;
    G.iW = (I_X1 - I_X0) * k;
    G.iH = I_Y1 * k;
    G.iCx = (I_X0 + I_X1) * 0.5 * k;
    G.bW = Math.min(340, Math.max(186, w * 0.40));
    G.bH = Math.min(54, Math.max(36, w * 0.058));
    G.bTop = VB_H * k + Math.max(26, w * 0.085);
    G.bCx = w * 0.5;
    G.font = Math.min(12.5, Math.max(9.5, w * 0.0152));
    btn.style.fontSize = G.font.toFixed(2) + "px";
  }

  /* ---------- 「I」→ CONTACT US ---------- */
  function paintButton(p) {
    // 0 ~ 0.10 先稳稳顶着 I；0.10 ~ 0.90 完成下坠
    var q = clamp01((p - 0.10) / 0.80);
    var fall = eOutSine(q);                             // 下落，尾段收住
    var shrink = eInOutSine(q);                         // 高度一路压扁
    var widen = eOutCubic(clamp01((q - 0.52) / 0.48));  // 落到位才横向撑开

    var top = lerp(0, G.bTop, fall);
    var h = lerp(G.iH, G.bH, shrink);
    var w = lerp(G.iW, G.bW, widen);
    var cx = lerp(G.iCx, G.bCx, eInOutSine(q));

    btn.style.top = top.toFixed(2) + "px";
    btn.style.left = (cx - w / 2).toFixed(2) + "px";
    btn.style.width = w.toFixed(2) + "px";
    btn.style.height = h.toFixed(2) + "px";
    btnText.style.opacity = clamp01((q - 0.66) / 0.26).toFixed(3);
    btn.style.pointerEvents = q > 0.5 ? "auto" : "none";

    /* 联系方式跟在按钮下方，一起淡入 */
    if (infoEl) {
      var gap = Math.max(12, G.bH * 0.42);
      infoEl.style.top = (top + h + gap).toFixed(2) + "px";
      infoEl.style.left = cx.toFixed(2) + "px";
      infoEl.style.opacity = btnText.style.opacity;
    }
  }

  /* ---------- 手风琴：回声逐层外扩 + 舞台收小 ---------- */
  function paintBands(p) {
    var s = lerp(S_FROM, S_TO, eOutSine(p));
    stage.style.transform = "scale(" + s.toFixed(4) + ")";

    if (frontUse) frontUse.style.strokeWidth = (SW * p).toFixed(2) + "px";

    for (var n = 0; n < layerEls.length; n++) {
      var idx = Number(layerEls[n].getAttribute("data-i"));
      var sc = 1 + idx * STEP * p;
      layerEls[n].setAttribute("transform",
        "translate(" + CX + " " + BY + ") scale(" + sc.toFixed(5) + ") translate(" +
        (-CX) + " " + (-BY) + ")");
      var u = layerEls[n].firstChild;
      if (u) u.style.strokeWidth = (SW * p).toFixed(2) + "px";
    }
  }

  var lastP = 0;

  function render(p) {
    lastP = p;
    paintBands(p);
    paintButton(p);
  }

  /* GSAP 未加载 / 减弱动效：直接画终态，不留白 */
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  layout();
  render(0);

  if (typeof gsap === "undefined" || typeof ScrollTrigger === "undefined" || reduce) {
    render(1);
    return;
  }

  gsap.registerPlugin(ScrollTrigger);

  /* ---------- 悬停时把按钮文字重新「解」一遍 ---------- */
  var CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  var TARGET = "CONTACT ME";
  var scrambling = null;

  function scramble() {
    if (window.matchMedia("(hover: none)").matches) return;
    if (scrambling) scrambling.kill();
    var o = { p: 0 };
    scrambling = gsap.to(o, {
      p: 1,
      duration: 0.42,
      ease: "power2.out",
      onUpdate: function () {
        var revealed = Math.floor((0.12 + o.p * 0.88) * TARGET.length);
        var out = "";
        for (var i = 0; i < TARGET.length; i++) {
          out += TARGET.charAt(i) === " " || i < revealed
            ? TARGET.charAt(i)
            : CHARS.charAt((Math.random() * CHARS.length) | 0);
        }
        btnText.textContent = out;
      },
      onComplete: function () { btnText.textContent = TARGET; },
    });
  }

  /* ---------- 主滚动 ---------- */
  var st = ScrollTrigger.create({
    trigger: ".home-cta",
    start: "top 64px",
    end: "top -85%",
    scrub: 1,
    invalidateOnRefresh: true,
    onUpdate: function (self) { render(self.progress); },
    onRefresh: function (self) { layout(); render(self.progress); },
  });

  btn.addEventListener("pointerenter", scramble);
  btn.addEventListener("focus", scramble);

  window.addEventListener("resize", function () {
    layout();
    render(st.progress);
  });

  window.addEventListener("load", function () { ScrollTrigger.refresh(); });
})();
