/* =================================================================
   theme-burn.js — 明暗切换：焚页火线
   仿照 Bruno Delorence 的 burn-delete（MIT，WebGL 火舌 + 2D 余烬）：
   点下明暗按钮的一瞬，整页变成一张旧主题色的"纸"，
   火种从按钮处亮起，火线带着粉紫火舌、焦边和余烬扫过屏幕，
   火线内侧透明处直接露出已经切好的新主题页面。
   支持 WebGL 与 popover 时接管；否则返回 false，由 app.js 走旧方案。
   ================================================================= */
(function (global) {
  "use strict";

  const GROW = 1150;          // 火线扫穿整屏的时长（ms）
  const TAIL_MAX = 2200;      // 扫完后余烬最多再飘多久（ms）
  const EASE_POW = 1.55;      // 火线前段慢、后段加速，和 demo 的 pow(t,1.6) 同味

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const unitOf = (width, height) => Math.min(width, height) / 100;
  const ease = (t) => Math.pow(clamp(t, 0, 1), EASE_POW);
  const reducedMotion = () => {
    try { return global.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
  };

  /* 火线要烧到最远的角才收工（椭圆按 y * 1.14 压扁，和 shader 保持一致） */
  const fullRadius = (width, height, origin) => {
    const far = Math.max(
      Math.hypot(origin.x, origin.y * 1.14),
      Math.hypot(width - origin.x, origin.y * 1.14),
      Math.hypot(origin.x, (height - origin.y) * 1.14),
      Math.hypot(width - origin.x, (height - origin.y) * 1.14)
    );
    return far / 0.72 + unitOf(width, height) * 22;
  };

  /* ---------------- 旧主题色 → RGB（纸面底色） ---------------- */

  const sRgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const linearToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055);

  function oklchToRgb(text) {
    const m = String(text).match(/oklch\(\s*([\d.]+)(%?)\s+([\d.]+)(%?)\s+([-\d.]+)/i);
    if (!m) return null;
    const L = parseFloat(m[1]) / (m[2] === "%" ? 100 : 1);
    const C = parseFloat(m[3]) / (m[4] === "%" ? 100 : 1);
    const H = (parseFloat(m[5]) * Math.PI) / 180;
    const a = C * Math.cos(H);
    const b = C * Math.sin(H);
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.291485548 * b;
    const l = l_ * l_ * l_, mm = m_ * m_ * m_, s = s_ * s_ * s_;
    const r = 4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s;
    const g = -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s;
    const bl = -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s;
    return [r, g, bl].map((v) => clamp(linearToSrgb(clamp(v, 0, 1)), 0, 1));
  }

  function readToken(name) {
    try {
      const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      const rgb = oklchToRgb(raw);
      if (rgb) return rgb;
      /* 退路：万一将来令牌换成 hex */
      const hx = raw.match(/^#([0-9a-f]{6})$/i);
      if (hx) {
        const n = parseInt(hx[1], 16);
        return [sRgbToLinear((n >> 16) & 255), sRgbToLinear((n >> 8) & 255), sRgbToLinear(n & 255)].map((v) =>
          clamp(linearToSrgb(v), 0, 1)
        );
      }
    } catch (e) {}
    return null;
  }

  /* ----------------------------- WebGL 火舌 ----------------------------- */

  const VERTEX = `
attribute vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`;

  /*
    与 burn-delete 的 fragment shader 同源，改了三处：
      · 火线外侧不再只是叠加发光，而是把旧主题纸面（uPaper）一起画出来
        （alpha = 1），所以整张画布就是"旧页面烧掉"；
      · 火线内侧（f < 0）只留火焰带并往深处渐隐成透明，火线后面直接露出
        新主题页面，无需再给页面拍快照；
      · uOldLight（旧页面是浅色？）调焦痕与光晕：浅纸焦边更重、光晕转暖橙。
  */
  const FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform float uDpr;
uniform vec2 uOrigin;
uniform float uRadius;
uniform float uUnit;
uniform float uTime;
uniform float uOldLight;
uniform vec3 uPaper;
uniform vec3 uAccent;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v;
}
vec3 flameRamp(float t) {
  vec3 c = mix(vec3(0.0), vec3(0.2, 0.15, 0.62), smoothstep(0.0, 0.14, t));
  c = mix(c, vec3(0.92, 0.3, 0.42), smoothstep(0.1, 0.35, t));
  c = mix(c, vec3(1.0, 0.66, 0.74), smoothstep(0.32, 0.6, t));
  return mix(c, vec3(1.0, 0.98, 0.98), smoothstep(0.55, 0.85, t));
}
/* 旧页面的"纸"：底色 + 火种附近一点主色光晕 + 极缓的色温起伏 + 两团很淡的柔焦色 */
vec3 paperAt(vec2 q, vec2 uv, float r) {
  float glow = exp(-r / (90.0 * uUnit));
  float mott = fbm(q * 0.012 + 3.7);
  vec3 c = uPaper * (0.955 + 0.065 * glow + 0.035 * mott);
  vec2 d1 = uv - vec2(0.86, 0.14);
  vec2 d2 = uv - vec2(0.08, 0.9);
  c += uAccent * 0.04 * exp(-dot(d1, d1) * 6.0);
  c = mix(c, uAccent * 0.9 + uPaper * 0.1, 0.05 * exp(-dot(d2, d2) * 8.0));
  return mix(c, uAccent, 0.06 * glow * (0.55 + 0.45 * mott));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 q = p / uUnit;
  vec2 uv = p / uRes;
  vec2 d = p - uOrigin;
  d.y *= 1.14;
  float r = length(d);

  /* 大尺度火舌起伏 + 细碎锯齿，火线因此是一圈会呼吸的毛边 */
  float lobes = fbm(q * 0.045 + vec2(0.0, uTime * 0.04));
  float jag = fbm(q * 0.38 - vec2(0.0, uTime * 0.5));
  float grown = smoothstep(0.0, 12.0 * uUnit, uRadius);
  float edge = uRadius * (0.72 + 0.56 * lobes) + (jag - 0.5) * 3.2 * uUnit * grown;
  float f = (r - edge) / uUnit;
  float below = smoothstep(-0.4, 0.5, d.y / max(r, 1.0));
  float above = 1.0 - smoothstep(-0.5, 0.3, d.y / max(r, 1.0));

  /* 整张画布先铺满旧主题纸面（火线还没烧到的地方都是它） */
  vec3 paper = paperAt(q, uv, r);
  vec3 col = paper;
  float alpha = 1.0;

  if (uRadius > 0.5) {
    float tongues = fbm(vec2(q.x * 0.075, q.y * 0.03 + uTime * 0.32));
    /* 火焰带：整圈至少 11u 厚，下侧火舌可鼓到 26u */
    float band = (11.0 + 15.0 * smoothstep(0.25, 0.7, tongues) * mix(0.45, 1.0, below)) * grown;
    if (f < 0.0) {
      float depth = -f;
      float h = 1.0 - depth / max(band, 0.001);
      if (h > 0.0) {
        col = flameRamp(h);
        alpha = 1.0;
      } else {
        /* 火焰带内侧的焦化余温，继续往深处渐隐成透明，露出新主题 */
        float fade = exp(h * band / 2.2);
        col = vec3(0.05, 0.03, 0.045) * fade;
        alpha = fade;
      }
    } else {
      float charLine = exp(-abs(f - 0.5) / 0.35) * (0.5 + 0.5 * jag) * (0.85 + 0.3 * uOldLight);
      float scorch = exp(-f / (1.5 + 3.0 * uOldLight)) * (0.4 + 0.6 * jag) * (0.3 + 0.45 * uOldLight);
      float halo = exp(-f / 3.2) * mix(0.85, 0.55, uOldLight);
      float fl = fbm(vec2(q.x * 0.12, q.y * 0.045 + uTime * 0.7));
      float lick = smoothstep(0.42, 0.8, fl) * exp(-f / 5.0) * above * step(f, 30.0);
      vec4 acc = vec4(vec3(0.5, 0.25, 0.08) * scorch, scorch);
      vec4 hz = vec4(mix(vec3(1.0, 0.82, 0.88), vec3(1.0, 0.58, 0.26), uOldLight) * halo, halo);
      acc = hz + acc * (1.0 - hz.a);
      vec4 lk = vec4(mix(vec3(0.78, 0.7, 1.0), vec3(1.0, 0.72, 0.85), fl) * lick, lick);
      acc = lk + acc * (1.0 - lk.a);
      vec4 ch = vec4(vec3(0.3, 0.14, 0.05) * charLine, charLine);
      acc = ch + acc * (1.0 - ch.a);
      /* 焦痕/光晕叠在旧纸面上，纸面保持不透明 */
      col = acc.rgb + paper * (1.0 - acc.a);
      alpha = 1.0;
    }
  }

  gl_FragColor = vec4(col * alpha, alpha);
}
`;

  function createBurn(canvas) {
    const gl = canvas.getContext("webgl", { premultipliedAlpha: true, antialias: false });
    if (!gl) return null;

    const compile = (type, source) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
    };

    const vs = compile(gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return null;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

    const u = (name) => gl.getUniformLocation(program, name);
    const loc = {
      res: u("uRes"), dpr: u("uDpr"), origin: u("uOrigin"), radius: u("uRadius"),
      unit: u("uUnit"), time: u("uTime"), oldLight: u("uOldLight"),
      paper: u("uPaper"), accent: u("uAccent"),
    };

    const dpr = () => Math.min(global.devicePixelRatio || 1, 1.5);

    const fit = (width, height) => {
      const k = dpr();
      const w = Math.max(1, Math.round(width * k));
      const h = Math.max(1, Math.round(height * k));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      return k;
    };

    return {
      draw(frame) {
        const k = fit(frame.width, frame.height);
        gl.uniform2f(loc.res, frame.width, frame.height);
        gl.uniform1f(loc.dpr, canvas.width / frame.width || k);
        gl.uniform2f(loc.origin, frame.origin.x, frame.origin.y);
        gl.uniform1f(loc.radius, frame.radius);
        gl.uniform1f(loc.unit, unitOf(frame.width, frame.height));
        gl.uniform1f(loc.time, frame.time);
        gl.uniform1f(loc.oldLight, frame.oldLight);
        gl.uniform3f(loc.paper, frame.paper[0], frame.paper[1], frame.paper[2]);
        gl.uniform3f(loc.accent, frame.accent[0], frame.accent[1], frame.accent[2]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      clear() {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      },
    };
  }

  /* ----------------------------- 2D 余烬 -------------------------------- */

  function createFlakes(canvas) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    let flakes = [];
    const MAX = 520;

    const fit = (width, height) => {
      const k = Math.min(global.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(width * k));
      const h = Math.max(1, Math.round(height * k));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(k, 0, 0, k, 0, 0);
    };

    return {
      emit(count, origin, radius, unit) {
        for (let i = 0; i < count && flakes.length < MAX; i += 1) {
          const up = Math.random() < 0.72;
          const angle = up
            ? -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3
            : Math.random() * Math.PI * 2;
          const along = radius * (0.9 + Math.random() * 0.25);
          const dx = Math.cos(angle);
          const dy = Math.sin(angle) / 1.14;
          const speed = unit * (3 + Math.random() * 9);
          const roll = Math.random();
          flakes.push({
            x: origin.x + dx * along,
            y: origin.y + dy * along,
            vx: dx * speed,
            vy: dy * speed - unit * (4 + Math.random() * 8),
            spin: (Math.random() - 0.5) * 8,
            angle: Math.random() * Math.PI * 2,
            size: unit * (0.15 + Math.random() * Math.random() * 0.75),
            life: 1 + Math.random() * 2,
            age: 0,
            kind: roll < 0.2 ? "glow" : roll < 0.45 ? "edge" : "char",
            shape: Array.from({ length: 6 }, () => 0.45 + Math.random() * 0.55),
            phase: Math.random() * Math.PI * 2,
          });
        }
      },
      step(dt, width, height) {
        fit(width, height);
        ctx.clearRect(0, 0, width, height);
        flakes = flakes.filter((flake) => flake.age < flake.life);
        for (const flake of flakes) {
          flake.age += dt;
          flake.vy -= flake.size * 2.4 * dt;
          flake.vx *= 1 - 0.9 * dt;
          flake.vy *= 1 - 0.6 * dt;
          flake.x += (flake.vx + Math.sin(flake.age * 5 + flake.phase) * flake.size * 6) * dt;
          flake.y += flake.vy * dt;
          flake.angle += flake.spin * dt;
          const fade = 1 - flake.age / flake.life;
          if (flake.x < -20 || flake.x > width + 20 || flake.y < -20 || flake.y > height + 20) {
            flake.age = flake.life;
            continue;
          }
          ctx.save();
          ctx.translate(flake.x, flake.y);
          ctx.rotate(flake.angle);
          ctx.globalAlpha = Math.min(1, fade * 1.6);
          const s = flake.size;
          ctx.beginPath();
          flake.shape.forEach((reach, corner) => {
            const turn = (corner / flake.shape.length) * Math.PI * 2;
            ctx.lineTo(Math.cos(turn) * s * reach, Math.sin(turn) * s * reach);
          });
          ctx.closePath();
          if (flake.kind === "glow") {
            ctx.fillStyle = fade > 0.5 ? "#ffe2a0" : "#f2a13c";
            ctx.fill();
          } else {
            ctx.fillStyle = "#1e1612";
            ctx.fill();
            if (flake.kind === "edge") {
              ctx.lineWidth = Math.max(0.6, s * 0.28);
              ctx.strokeStyle = "#e0a24a";
              ctx.stroke();
            }
          }
          ctx.restore();
        }
        return flakes.length;
      },
      clear() {
        flakes = [];
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      },
    };
  }

  /* ----------------------------- 编排 ----------------------------------- */

  const DEFAULT_PAPER = {
    dark: { paper: [0.083, 0.066, 0.1], accent: [0.68, 0.55, 0.82] },
    light: { paper: [0.978, 0.96, 0.99], accent: [0.62, 0.5, 0.78] },
  };

  const S = {
    phase: "idle",      // idle | burning | tail
    origin: { x: 0, y: 0 },
    radius: 0,
    full: 0,
    start: 0,
    last: 0,
    raf: 0,
    applied: false,
    next: null,
    apply: null,
    oldLight: 0,
    paper: [0, 0, 0],
    accent: [0, 0, 0],
    tailStart: 0,
    flakesAlive: 0,
    timeBase: 0,
    seed: 0,
  };

  let layer = null;
  let burn = null;
  let flakes = null;
  let layerReady = false;
  let tried = false;

  function ensureLayer() {
    if (layerReady) return true;
    if (tried) return false;
    tried = true;

    if (typeof HTMLElement === "undefined" || !("showPopover" in HTMLElement.prototype)) return false;
    if (!document.body) return false;

    layer = document.createElement("div");
    layer.id = "burnLayer";
    layer.setAttribute("popover", "manual");
    layer.setAttribute("aria-hidden", "true");
    layer.innerHTML = '<canvas class="burn"></canvas><canvas class="flakes"></canvas>';
    document.body.appendChild(layer);

    const burnCanvas = layer.querySelector(".burn");
    const flakeCanvas = layer.querySelector(".flakes");
    burn = createBurn(burnCanvas);
    flakes = createFlakes(flakeCanvas);
    if (!burn || !flakes) {
      layer.remove();
      layer = null;
      burn = null;
      flakes = null;
      return false;
    }

    burnCanvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      burn = null;
      if (!S.applied && S.apply) {
        try { S.apply(S.next); } catch (e) {}
        S.applied = true;
      }
      finishTail();
    });

    layerReady = true;
    return true;
  }

  function openLayer() {
    if (!layer || S.phase === "idle") return;
    try { layer.showPopover(); } catch (e) {}
  }
  function closeLayer() {
    if (!layer) return;
    try { if (layer.matches(":popover-open")) layer.hidePopover(); } catch (e) {}
  }

  function finishTail() {
    if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; }
    S.phase = "idle";
    S.flakesAlive = 0;
    if (flakes) flakes.clear();
    closeLayer();
  }

  /* 上一轮的余烬还在飘？直接掐掉，开始新一轮 */
  function stopTail() {
    if (S.phase === "tail") finishTail();
  }

  function startLoop() {
    if (S.raf) return;
    S.last = 0;
    S.raf = requestAnimationFrame(frame);
  }

  function drawBurn(width, height, now) {
    if (!burn) return;
    burn.draw({
      width,
      height,
      origin: S.origin,
      radius: S.radius,
      time: (now - S.timeBase) / 1000 + S.seed,
      oldLight: S.oldLight,
      paper: S.paper,
      accent: S.accent,
    });
  }

  function frame(now) {
    S.raf = 0;
    if (S.phase === "idle") return;
    if (!layer || !burn || !flakes) {
      if (!S.applied && S.apply) {
        try { S.apply(S.next); } catch (e) {}
        S.applied = true;
      }
      finishTail();
      return;
    }

    const width = layer.clientWidth || global.innerWidth;
    const height = layer.clientHeight || global.innerHeight;
    const unit = unitOf(width, height);
    const dt = Math.min(0.05, (now - (S.last || now)) / 1000);
    S.last = now;

    if (S.phase === "burning") {
      const t = clamp((now - S.start) / GROW, 0, 1);
      S.radius = S.full * ease(t);

      if (t >= 1) {
        burn.clear();
        S.phase = "tail";
        S.tailStart = now;
      } else {
        drawBurn(width, height, now);
        if (S.radius * 0.72 < S.full * 0.72 - unit * 10 && S.radius > unit * 3) {
          const count = Math.floor(dt * 220 + Math.random());
          if (count > 0) flakes.emit(count, S.origin, S.radius, unit);
        }
      }
    }

    S.flakesAlive = flakes.step(dt, width, height);

    if (S.phase === "tail" && (S.flakesAlive === 0 || now - S.tailStart > TAIL_MAX)) {
      finishTail();
      return;
    }
    S.raf = requestAnimationFrame(frame);
  }

  /**
   * 触发一次焚页切换。
   * @param {{next: "dark"|"light", x: number, y: number, apply: (mode: string) => void, oldTheme?: string}} opts
   * @returns {boolean} true = 已接管；false = 不支持（减少动效 / 无 WebGL），调用方自行降级
   */
  function play(opts) {
    if (S.phase === "burning") return true;   // 正在烧，忽略连点
    if (reducedMotion()) return false;
    if (!ensureLayer()) return false;

    const next = opts.next;
    const apply = opts.apply;
    const width = global.innerWidth;
    const height = global.innerHeight;
    const origin = {
      x: clamp(Number(opts.x) || width - 48, 0, width),
      y: clamp(Number(opts.y) || 40, 0, height),
    };

    stopTail();
    if (flakes) flakes.clear();

    /* 旧主题的纸面底色要在 apply(next) 之前读出来 */
    const fallback = DEFAULT_PAPER[opts.oldTheme === "light" ? "light" : "dark"];
    const paper = readToken("--c-surface") || fallback.paper;
    const accent = readToken("--c-primary") || fallback.accent;

    S.origin = origin;
    S.full = fullRadius(width, height, origin);
    S.radius = 0;
    S.start = performance.now();
    S.next = next;
    S.apply = apply;
    S.oldLight = opts.oldTheme === "light" ? 1 : 0;
    S.paper = paper;
    S.accent = accent;
    S.applied = false;
    S.last = 0;
    S.flakesAlive = 0;
    S.timeBase = S.start;
    S.seed = Math.random() * 40;
    S.phase = "burning";

    openLayer();

    /* 先把整张"旧纸"画出来盖住页面，再切主题，避免新主题闪一帧 */
    const w = layer.clientWidth || width;
    const h = layer.clientHeight || height;
    if (burn) {
      burn.draw({
        width: w, height: h, origin, radius: 0,
        time: S.seed, oldLight: S.oldLight, paper, accent,
      });
    }
    apply(next);
    S.applied = true;

    startLoop();
    return true;
  }

  global.ThemeBurn = {
    play,
    get active() { return S.phase !== "idle"; },
  };

  /* 空闲时先把 WebGL 程序和弹层备好，第一次点击不用等编译 */
  function prewarm() {
    if (reducedMotion()) return;
    ensureLayer();
  }
  if (document.readyState === "complete") {
    global.setTimeout(prewarm, 800);
  } else {
    global.addEventListener("load", () => global.setTimeout(prewarm, 800), { once: true });
  }
})(window);
