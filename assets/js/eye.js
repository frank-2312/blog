/* ══ Eye tracker ═══════════════════════════════════════════
   一颗长着两只眼睛的方块。眼珠是球面上的点，跟着球的转动
   投影到屏幕：靠边的那只变小、变窄，整对还会歪一下。
   移植自 Bencho 的同名 block，原生实现，零依赖。
   ─────────────────────────────────────────────────────── */
(function () {
  "use strict";

  var stage = document.getElementById("eyeStage");
  var eyt = document.getElementById("eyt");
  var ball = document.getElementById("eyeBall");
  var bodyEl = document.getElementById("eyeBody");
  var clipEl = document.getElementById("eyeClipPath");
  var sayEl = document.getElementById("eyeSay");
  var typedEl = document.getElementById("eyeTyped");
  var eyeEls = [document.getElementById("eyeG0"), document.getElementById("eyeG1")];
  if (!stage || !eyt || !ball) return;

  var reduce = false;
  try { reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  /* 方形身体：圆角方块，尖角朝上 */
  var BODY = "M30 6 H70 A24 24 0 0 1 94 30 V70 A24 24 0 0 1 70 94 H30 A24 24 0 0 1 6 70 V30 A24 24 0 0 1 30 6 Z";
  bodyEl.setAttribute("d", BODY);
  clipEl.setAttribute("d", BODY);

  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };

  /* 眼睛：竖条 */
  var EYE = { w: 9, h: 15, r: 4.5 };
  var GAP = 0.19;   /* 两眼间距的一半，按半径算 */
  var TILT = 64;    /* 看角落时整对眼睛歪多少度 */
  var R = 50;

  var t = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 };
  var prev = 0;
  var blink = 0;
  var nextBlink = performance.now() + 2200;
  var raf = 0;

  /* 没人理它的时候，隔一会儿自己瞟一眼——页面不会死 */
  var inside = false;
  var lastMove = performance.now();
  var glance = null;
  var nextGlance = performance.now() + 6000;

  function draw(now) {
    /* 眨眼：160ms 压下去再弹回来 */
    var lid = 1;
    if (now > nextBlink) {
      blink = now;
      nextBlink = now + 2800 + Math.random() * 3200;
    }
    var since = now - blink;
    if (since < 160) lid = 1 - 0.9 * Math.sin((since / 160) * Math.PI);

    function as(v) { return Math.asin(clamp(v, -0.92, 0.92)); }
    var yaw = as(t.x);
    var pitch = -as(t.y);
    var cy = Math.cos(yaw), sy = Math.sin(yaw);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    var tilt = TILT * t.x * t.y;

    [-GAP, GAP].forEach(function (x0, i) {
      var g = eyeEls[i];
      if (!g) return;
      /* 眼睛是球面上的一个点，跟着球一起转 */
      var z0 = Math.sqrt(1 - x0 * x0);
      var x1 = x0 * cy + z0 * sy;
      var z1 = -x0 * sy + z0 * cy;
      var y2 = -z1 * sp;
      var z2 = z1 * cp;

      /* 越靠边缘离你越远：整体变小，横向再压一点 */
      var near = clamp(z2, 0, 1);
      var k = 0.45 + 0.55 * near;
      var sx = k * (0.7 + 0.3 * near);

      var w = EYE.w * sx;
      var h = Math.max(0.6, EYE.h * k * lid);
      var rect = g.firstElementChild;
      if (rect) {
        rect.setAttribute("x", (-w / 2).toFixed(2));
        rect.setAttribute("y", (-h / 2).toFixed(2));
        rect.setAttribute("width", w.toFixed(2));
        rect.setAttribute("height", h.toFixed(2));
        rect.setAttribute("rx", Math.min(EYE.r, w / 2, h / 2).toFixed(2));
      }
      g.setAttribute("transform",
        "translate(" + (50 + x1 * R).toFixed(2) + " " + (50 + y2 * R).toFixed(2) + ")" +
        " rotate(" + tilt.toFixed(2) + ")");
      g.style.opacity = z2 < 0.05 ? "0" : "1";
    });
  }

  function tick(now) {
    if (document.hidden) { raf = 0; prev = 0; return; }
    var dt = prev ? Math.min(2.5, (now - prev) / 16.67) : 1;
    prev = now;

    /* 没人动指针时，偶尔朝某个方向看一眼，再收回正中 */
    if (!glance && now - lastMove > 5200 && now > nextGlance) {
      var a = Math.random() * Math.PI * 2;
      var far = 0.42 + Math.random() * 0.26;
      t.tx = Math.cos(a) * far;
      t.ty = Math.sin(a) * far;
      glance = { until: now + 900 };
    }
    if (glance && now > glance.until) {
      glance = null;
      nextGlance = now + 3600 + Math.random() * 2000;
      /* 瞟完一眼，如果指针还在，就转回来看它 */
      if (inside && lastPointer) aimAt(lastPointer.x, lastPointer.y);
      else { t.tx = 0; t.ty = 0; }
    }

    if (reduce) {
      t.x = t.tx; t.y = t.ty;
    } else {
      var k = 0.06;
      var d = 0.34 - 0.3 * 0.22;
      t.vx += ((t.tx - t.x) * k - t.vx * d) * dt;
      t.vy += ((t.ty - t.y) * k - t.vy * d) * dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
    }

    draw(now);
    raf = requestAnimationFrame(tick);
  }
  raf = requestAnimationFrame(tick);

  /* 指针在窗口的任何地方，它都看过去——不再局限在这一条区域 */
  var lastPointer = null;

  function aimAt(x, y) {
    inside = true;
    glance = null;
    lastMove = performance.now();

    var r = eyt.getBoundingClientRect();
    var dx = x - (r.left + r.width / 2);
    var dy = y - (r.top + r.height / 2);
    var dist = Math.hypot(dx, dy) || 1;
    /* 用视口当"臂长"：近处柔和，远处才慢慢转到极限 */
    var reach = Math.max(180, Math.min(window.innerWidth, window.innerHeight) * 0.5);
    var far = Math.min(0.72, Math.tanh(dist / reach) * 0.6 * 1.5);
    t.tx = (dx / dist) * far;
    t.ty = (dy / dist) * far;
  }

  window.addEventListener("pointermove", function (e) {
    lastPointer = { x: e.clientX, y: e.clientY };
    aimAt(e.clientX, e.clientY);
  }, { passive: true });

  /* 球自己在页面上的位置会变，滚动时重算一下方向 */
  window.addEventListener("scroll", function () {
    if (lastPointer) aimAt(lastPointer.x, lastPointer.y);
  }, { passive: true });

  document.documentElement.addEventListener("pointerleave", function () {
    inside = false;
    lastPointer = null;
    lastMove = performance.now();
    t.tx = 0;
    t.ty = 0;
  });

  /* ── 点一下，说一句 ──────────────────────────────────── */
  var LINES = [
    "Hey, I see you.",
    "Boop.",
    "That tickles.",
    "Hi there!",
    "Stop poking me.",
    "I'm watching you.",
    "Again? Okay.",
    "You found me."
  ];
  var TINTS = ["#3b5bff", "#179c52", "#e0307f"];
  var KEY_MS = 38, HOLD_MS = 1500;
  var talkToken = 0, lastLine = -1;

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  async function poke() {
    var mine = ++talkToken;
    var pool = LINES.map(function (_, i) { return i; }).filter(function (i) { return i !== lastLine; });
    var idx = pool[Math.floor(Math.random() * pool.length)];
    lastLine = idx;
    var line = LINES[idx];

    sayEl.style.setProperty("--tint", TINTS[Math.floor(Math.random() * TINTS.length)]);
    typedEl.textContent = "";
    sayEl.setAttribute("data-on", "");

    for (var k = 1; k <= line.length; k++) {
      await wait(KEY_MS + Math.random() * 30);
      if (mine !== talkToken) return;
      typedEl.textContent = line.slice(0, k);
    }
    await wait(HOLD_MS);
    if (mine !== talkToken) return;
    sayEl.removeAttribute("data-on");
  }

  ball.addEventListener("click", poke);

  /* 暂停：滚出视口或切到后台时不烧帧 */
  var seen = true;
  new IntersectionObserver(function (entries) {
    seen = entries[0].isIntersecting;
    if (!seen && raf) { cancelAnimationFrame(raf); raf = 0; prev = 0; }
    else if (seen && !raf) raf = requestAnimationFrame(tick);
  }).observe(stage);
})();
