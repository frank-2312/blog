/* ══ ASCII wake ═══════════════════════════════════════════
   一个由墨点组成的立方体。指针划过时，手下的一格变最密并停住，
   沿来路往回逐级退回点阵。移植自 Bencho 的同名 block，原生实现。
   ─────────────────────────────────────────────────────── */
(function () {
  "use strict";

  var stage = document.getElementById("wakeStage");
  var cv = document.getElementById("wakeCanvas");
  if (!stage || !cv) return;

  var W = 360, H = 240;
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };

  /* 从最疏到最密；第一格永远是空白 */
  var RAMPS = {
    Classic: [" ", ".", ":", "-", "=", "+", "*", "#", "%", "@"],
    Blocks:  [" ", "·", "░", "▒", "▓", "█"],
    Dots:    [" ", "·", "•", "●"],
    Binary:  [" ", ".", ":", "0", "1"]
  };
  var RAMP = RAMPS.Classic;

  /* ── 形状：一个正对着棱角的立方体 ─────────────────────
     三个可见面拼成六边形，光从上方来，每个面有自己的亮度。
     返回 0..1 的点密度，所以半调能一直密到轮廓线上。 */
  var CUBE = 112;
  function cube(x, y, dark) {
    var lit = function (v) { return 0.35 + 0.65 * clamp(dark ? v : 1.09 - v, 0, 1); };
    var R = CUBE;
    var c = Math.cos(Math.PI / 6) * R, h = R / 2;
    var T = [0, -R], UR = [c, -h], B = [0, R], LL = [-c, h], UL = [-c, -h];

    var along = function (o, p, q) {
      var ax = p[0] - o[0], ay = p[1] - o[1], bx = q[0] - o[0], by = q[1] - o[1];
      var dx = x - o[0], dy = y - o[1];
      var det = ax * by - ay * bx;
      return [(dx * by - dy * bx) / det, (ax * dy - ay * dx) / det];
    };
    var inside = function (st) { return st[0] >= 0 && st[0] <= 1 && st[1] >= 0 && st[1] <= 1; };
    var seam = function (v) { return v < 0.045 ? 1 : 0; };

    var top = along(T, UR, UL);
    if (inside(top)) {
      var s = top[0], t = top[1];
      return seam(1 - s) || seam(1 - t) ? 1 : lit(0.96 - 0.1 * (s + t) / 2);
    }
    var left = along(UL, [0, 0], LL);
    if (inside(left)) {
      var s2 = left[0], t2 = left[1];
      return seam(s2) ? 1 : lit(0.56 - 0.12 * t2);
    }
    var right = along([0, 0], UR, B);
    if (inside(right)) {
      var s3 = right[0], t3 = right[1];
      return seam(s3) || seam(t3) ? 1 : lit(0.13 - 0.05 * s3);
    }
    return 0;
  }

  /* 每格一个稳定的 0..1，按“发牌”次数变化：闪烁是几帧的噪声，
     而不是每帧乱抖 */
  function hash(k, n) {
    var h = (k * 374761393 + n * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  var knobs = { glyphs: "Classic", size: 10, reach: 50, trail: 1.2, pull: 40 };

  var s = {
    cols: 0, rows: 0, cw: 0, ch: 0, ox: 0, oy: 0, font: "",
    heat: new Float32Array(0),
    mask: new Float32Array(0),
    hx: -999, hy: -999, lx: NaN, ly: NaN, near: 0, inside: false,
    rings: [],
    deal: 0, tick: 0,
    raf: 0, zoom: 1, dpr: 1
  };

  var COLD = 0.04;
  var RING_S = 2.2;
  var REDUCE = false;
  try { REDUCE = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  /* 明暗决定点阵的读法：暗底上点是亮的，亮底上按油墨正片印 */
  function isDark() {
    var attr = document.documentElement.getAttribute("data-theme");
    if (attr) return attr !== "light";
    return true; /* 站点默认是暗色 */
  }

  var lastW = 0;

  function build(force) {
    var rect = cv.getBoundingClientRect();
    var cssW = rect.width || 360;
    if (!force && Math.abs(cssW - lastW) < 0.5) return;
    lastW = cssW;

    var zoom = cssW / W;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    s.zoom = zoom;
    s.dpr = dpr;
    cv.width = Math.round(W * zoom * dpr);
    cv.height = Math.round(H * zoom * dpr);

    var dark = isDark();
    var size = knobs.size;
    s.ch = size * 0.82;
    s.cw = size * 0.62;
    s.cols = Math.floor(W / s.cw - 0.5);
    s.rows = Math.floor(H / s.ch);
    s.font = "500 " + size + 'px ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace';
    s.heat = new Float32Array(s.cols * s.rows);
    s.mask = new Float32Array(s.cols * s.rows);

    var ox = (s.ox = (W - s.cols * s.cw) / 2);
    var oy = (s.oy = (H - s.rows * s.ch) / 2);
    for (var j = 0; j < s.rows; j++) {
      for (var i = 0; i < s.cols; i++) {
        /* 奇数行错开半格：半调筛网 */
        var x = ox + (i + 0.5 + (j & 1) * 0.5) * s.cw - W / 2;
        var y = oy + (j + 0.5) * s.ch - H / 2;
        s.mask[j * s.cols + i] = cube(x, y, dark);
      }
    }
  }

  /* 在网格上某个点落下一团柔和的热 */
  function stamp(x, y, rad, amt) {
    x -= s.ox; y -= s.oy;
    var c0 = Math.max(0, Math.floor((x - rad) / s.cw));
    var c1 = Math.min(s.cols - 1, Math.ceil((x + rad) / s.cw));
    var r0 = Math.max(0, Math.floor((y - rad) / s.ch));
    var r1 = Math.min(s.rows - 1, Math.ceil((y + rad) / s.ch));
    var R2 = rad * rad;
    for (var j = r0; j <= r1; j++) {
      var dy = (j + 0.5) * s.ch - y;
      for (var i = c0; i <= c1; i++) {
        var dx = (i + 0.5) * s.cw - x;
        var q = (dx * dx + dy * dy) / R2;
        if (q >= 1) continue;
        var t = 1 - q;
        var k = j * s.cols + i;
        s.heat[k] = Math.min(1, s.heat[k] + amt * t * t);
      }
    }
  }

  function radius() {
    return 12 + (clamp(knobs.reach, 0, 100) / 100) * 58;
  }

  function paint() {
    if (!s.cols) return;
    var g = cv.getContext("2d");
    var k = s.zoom * s.dpr;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, W, H);

    g.fillStyle = getComputedStyle(cv).color;
    var dot = Math.min(s.cw, s.ch) * 0.44;
    g.font = s.font;
    g.textAlign = "center";
    g.textBaseline = "middle";

    var ramp = RAMP;
    var top = ramp.length - 1;
    var lean = (clamp(knobs.pull, 0, 100) / 100) * s.near;
    var rad = radius();
    var far = rad * 2;
    var far2 = far * far;
    var R2 = rad * rad;

    var rings = s.rings.map(function (r) {
      var p = r.t / RING_S;
      var e = 1 - Math.pow(1 - p, 3);
      return { x: r.x, y: r.y, R: 8 + e * 260, amp: 0.6 * (1 - p) * (1 - p) * Math.min(1, p * 6) };
    });

    for (var j = 0; j < s.rows; j++) {
      var y = s.oy + (j + 0.5) * s.ch;
      for (var i = 0; i < s.cols; i++) {
        var kk = j * s.cols + i;
        var m = s.mask[kk];
        if (m <= 0) continue;

        var cx = s.ox + (i + 0.5 + (j & 1) * 0.5) * s.cw;
        var h = s.heat[kk];

        /* 指针的实时热量：手停着，那块也一直热 */
        if (s.near > 0.002) {
          var q = ((cx - s.hx) * (cx - s.hx) + (y - s.hy) * (y - s.hy)) / R2;
          if (q < 1) h = Math.max(h, 0.95 * s.near * (1 - q) * (1 - q));
        }

        for (var ri = 0; ri < rings.length; ri++) {
          var r = rings[ri];
          var d = (Math.hypot(cx - r.x, y - r.y) - r.R) / 24;
          if (d > -2.5 && d < 2.5) h += r.amp * Math.exp(-d * d);
        }

        /* 淡的面吃到的热少一点，但只少一点 */
        h *= 0.55 + 0.45 * m;
        var v = Math.min(1, h);

        var u = v * top + 0.5;
        /* 热的部分闪烁，冷的场不动；减弱动效时关掉闪烁 */
        if (h > COLD && !REDUCE) u += (hash(kk, s.deal) - 0.5) * 1.6 * Math.min(1, h * 2);

        var idx = clamp(Math.floor(u), 1, top);
        var px = cx, py = y;

        if (lean > 0.002) {
          var dx = s.hx - px, dy = s.hy - py;
          var d2 = dx * dx + dy * dy;
          if (d2 < far2) {
            var f = 1 - d2 / far2;
            var dd = Math.sqrt(d2) || 1;
            var mm = Math.min(dd * 0.6, 14 * lean * f * f);
            px += (dx / dd) * mm;
            py += (dy / dd) * mm;
          }
        }

        /* 冷的，或最亮的一级：画点；越靠轮廓点越小 */
        if (h <= COLD || idx === 1) {
          g.beginPath();
          g.arc(px, py, Math.max(0.45, dot * Math.sqrt(m)), 0, Math.PI * 2);
          g.fill();
          continue;
        }
        g.fillText(ramp[idx], px, py);
      }
    }
  }

  /* 只有还热着、或手还在动时才跑循环 */
  function run() {
    if (s.raf) return;
    var prev = performance.now();
    var step = function (t) {
      var dt = Math.min(0.05, (t - prev) / 1000);
      prev = t;

      var keep = Math.exp(-dt * 3 / Math.max(0.1, knobs.trail));
      var warm = 0;
      for (var i = 0; i < s.heat.length; i++) {
        var h = s.heat[i] * keep;
        s.heat[i] = h < 0.003 ? 0 : h;
        if (h > warm) warm = h;
      }

      s.rings = s.rings.filter(function (r) { return (r.t += dt) < RING_S; });
      s.near += ((s.inside ? 1 : 0) - s.near) * (1 - Math.pow(0.004, dt));

      s.tick += dt;
      if (s.tick > 0.07) { s.tick = 0; s.deal++; }

      paint();

      var still = warm === 0 && !s.rings.length && Math.abs((s.inside ? 1 : 0) - s.near) < 0.004;
      s.raf = still ? 0 : requestAnimationFrame(step);
    };
    s.raf = requestAnimationFrame(step);
  }

  function where(e) {
    var rect = stage.getBoundingClientRect();
    var k = rect.width / W;
    return { x: (e.clientX - rect.left) / k, y: (e.clientY - rect.top) / k };
  }

  /* 手沿上一帧到这一帧的整条线盖章，每三分之一半径一次 */
  function move(e) {
    var pt = where(e);
    var x = pt.x, y = pt.y;
    var rad = radius();
    if (isNaN(s.lx)) { s.lx = x; s.ly = y; }
    var d = Math.hypot(x - s.lx, y - s.ly);
    var n = Math.max(1, Math.ceil(d / (rad / 3)));
    for (var i = 1; i <= n; i++) {
      var f = i / n;
      stamp(s.lx + (x - s.lx) * f, s.ly + (y - s.ly) * f, rad, 0.5);
    }
    s.lx = x; s.ly = y; s.hx = x; s.hy = y;
    s.inside = true;
    run();
  }

  stage.addEventListener("pointerenter", function (e) { s.lx = NaN; move(e); });
  stage.addEventListener("pointermove", move);
  stage.addEventListener("pointerleave", function () { s.inside = false; s.lx = NaN; run(); });
  stage.addEventListener("pointerdown", function (e) {
    var pt = where(e);
    s.rings.push({ x: pt.x, y: pt.y, t: 0 });
    run();
  });

  /* 主题/配色切换都要重建：明暗决定点阵读法 */
  new MutationObserver(function () { build(true); paint(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  new ResizeObserver(function () { build(); paint(); }).observe(stage);

  build(true);
  paint();
})();
