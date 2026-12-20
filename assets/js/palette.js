/* =================================================================
   palette.js — 动态配色
   从一颗种子色生成整套 Material 3 语义令牌（OKLCH 空间）
   —— 明暗两套、包含 primary / secondary / tertiary / surface 系列
   ================================================================= */
(function (global) {
  "use strict";

  /* ---------- sRGB ↔ OKLab ---------- */
  const srgbToLinear = (c) => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };

  function hexToOklch(hex) {
    const h = hex.replace("#", "").trim();
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const r = srgbToLinear(parseInt(full.slice(0, 2), 16));
    const g = srgbToLinear(parseInt(full.slice(2, 4), 16));
    const b = srgbToLinear(parseInt(full.slice(4, 6), 16));

    const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

    const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
    const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
    const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

    const C = Math.sqrt(A * A + B * B);
    let H = (Math.atan2(B, A) * 180) / Math.PI;
    if (H < 0) H += 360;
    return { L, C, H };
  }

  /* sRGB 里能容纳的最大彩度（近似），用来避免越界被裁成灰 */
  const maxChroma = (L) =>
    Math.max(0.02, 0.33 * Math.sin(Math.PI * Math.min(1, Math.max(0, L))));

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function makeTone(L, C, H) {
    const cc = clamp(C, 0, maxChroma(L) * 0.94);
    return `oklch(${clamp(L, 0, 1).toFixed(4)} ${cc.toFixed(4)} ${((H % 360) + 360) % 360})`;
  }

  /* ---------- 令牌定义：[亮度, 彩度倍率] ---------- */
  const SPEC = {
    dark: {
      surface: [0.147, 1.0],
      surfaceDim: [0.124, 1.0],
      surfaceBright: [0.30, 1.0],
      cLowest: [0.112, 0.9],
      cLow: [0.205, 1.15],
      cContainer: [0.238, 1.2],
      cHigh: [0.272, 1.25],
      cHighest: [0.305, 1.3],
      onSurface: [0.950, 0.9],
      onSurfaceVar: [0.790, 2.6],
      outline: [0.610, 2.8],
      outlineVar: [0.365, 2.6],
      primary: [0.825, 1.0],
      onPrimary: [0.22, 0.6],
      primaryContainer: [0.365, 0.95],
      onPrimaryContainer: [0.935, 0.38],
      secondary: [0.8, 0.45],
      onSecondary: [0.22, 0.35],
      secondaryContainer: [0.325, 0.5],
      onSecondaryContainer: [0.925, 0.32],
      tertiary: [0.845, 0.75],
      onTertiary: [0.22, 0.35],
      tertiaryContainer: [0.345, 0.72],
      onTertiaryContainer: [0.93, 0.32],
      inverseSurface: [0.925, 0.8],
      inverseOnSurface: [0.2, 1.2],
      scrim: [0.02, 0.4],
    },
    light: {
      surface: [0.988, 0.7],
      surfaceDim: [0.905, 1.0],
      surfaceBright: [1.0, 0.4],
      cLowest: [1.0, 0.2],
      cLow: [0.968, 0.9],
      cContainer: [0.948, 1.05],
      cHigh: [0.928, 1.1],
      cHighest: [0.902, 1.15],
      onSurface: [0.225, 1.8],
      onSurfaceVar: [0.455, 2.8],
      outline: [0.525, 2.6],
      outlineVar: [0.868, 2.0],
      primary: [0.485, 1.0],
      onPrimary: [0.99, 0.2],
      primaryContainer: [0.918, 0.42],
      onPrimaryContainer: [0.3, 0.8],
      secondary: [0.5, 0.42],
      onSecondary: [0.99, 0.2],
      secondaryContainer: [0.93, 0.32],
      onSecondaryContainer: [0.32, 0.72],
      tertiary: [0.5, 0.72],
      onTertiary: [0.99, 0.2],
      tertiaryContainer: [0.925, 0.36],
      onTertiaryContainer: [0.31, 0.7],
      inverseSurface: [0.24, 1.0],
      inverseOnSurface: [0.955, 0.6],
      scrim: [0.1, 0.4],
    },
  };

  /**
   * 生成一套 CSS 变量
   * @param {string} seedHex 种子色
   * @param {"dark"|"light"} mode
   * @returns {Record<string,string>}
   */
  function build(seedHex, mode = "dark") {
    const seed = hexToOklch(seedHex);
    const H = seed.H;
    const cBase = clamp(seed.C * 1.42, 0.062, 0.170);
    const cNeutral = clamp(seed.C * 0.19, 0.006, 0.026);

    const spec = SPEC[mode];
    const out = {};
    for (const [key, [L, mul]] of Object.entries(spec)) {
      const isNeutral = /^(surface|cLow|cContainer|cHigh|cHighest|onSurface|onSurfaceVar|outline|outlineVar|inverse|scrim|surfaceDim|surfaceBright)/.test(key);
      const isTertiary = /^tertiary|^onTertiary/.test(key);
      const chroma = isNeutral ? cNeutral * mul : isTertiary ? cBase * mul : cBase * mul;
      const hue = isTertiary ? H + 58 : isNeutral ? H : H;
      out["--c-" + key.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase())] = makeTone(L, chroma, hue);
    }

    out["--seed-hue"] = String(Math.round(H));
    out["--seed"] = seedHex;
    return out;
  }

  /* 预设种子色 */
  const PRESETS = [
    { name: "藤紫", hex: "#b69cd6" },
    { name: "樱粉", hex: "#e6a2b6" },
    { name: "薄荷", hex: "#8ec7a9" },
    { name: "天青", hex: "#8ab2e6" },
    { name: "琥珀", hex: "#dfb078" },
    { name: "石墨", hex: "#9a9aa6" },
  ];

  function apply(seedHex, mode) {
    const vars = build(seedHex, mode);
    const root = document.documentElement;
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    root.style.setProperty("color-scheme", mode);
    root.dataset.theme = mode;
  }

  global.Palette = { build, hexToOklch, apply, PRESETS };
})(typeof window !== "undefined" ? window : globalThis);
