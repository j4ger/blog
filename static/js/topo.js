(() => {
  const canvas = document.getElementById("bg-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  // Locked Topo parameters for j4ger.dev
  const CONFIG = {
    speed: 0.50,
    opacity: 0.20,
    warp: 1.50,
    levels: 7,
    tint: 0.65,
    cols: 52,
    rows: 32,
    indexSeed: 104
  };

  function hashSlugToSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h) % 9973;
  }

  function getActiveSeed() {
    const slug = canvas.dataset.topoSlug || "";
    return slug ? hashSlugToSeed(slug) : CONFIG.indexSeed;
  }

  function getPalette() {
    const dark = document.documentElement.dataset.theme === "dark";
    const [r, g, b] = dark ? [245, 158, 86] : [200, 90, 30];
    const [sr, sg, sb] = dark ? [190, 95, 110] : [215, 130, 85];
    return {
      dark,
      tintedLine: (a, mix) => {
        const base = dark ? 255 : 24;
        const mr = Math.round(base + (r - base) * mix);
        const mg = Math.round(base + (g - base) * mix);
        const mb = Math.round(base + (b - base) * mix);
        return `rgba(${mr},${mg},${mb},${a})`;
      },
      accent: (a) => `rgba(${r},${g},${b},${a})`,
      secondary: (a) => `rgba(${sr},${sg},${sb},${a})`
    };
  }

  const levels = Array.from({ length: CONFIG.levels }, (_, i) =>
    -0.62 + (1.24 * i) / Math.max(1, CONFIG.levels - 1)
  );

  let animId = null;
  let phase = 0;
  let lastFrame = 0;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function startTopo() {
    if (animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pal = getPalette();
    const dx = w / CONFIG.cols;
    const dy = h / CONFIG.rows;
    const seedOff = getActiveSeed() * 17.31;

    function hash2(ix, iy) {
      const n = Math.sin(ix * 127.1 + iy * 311.7 + seedOff) * 43758.5453123;
      return n - Math.floor(n);
    }

    function noise2(x, y) {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy);
      const b = hash2(ix + 1, iy);
      const c = hash2(ix, iy + 1);
      const d = hash2(ix + 1, iy + 1);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    }

    function fbm(x, y) {
      let v = 0;
      let amp = 0.55;
      let freq = 1.0;
      for (let o = 0; o < 3; o++) {
        v += amp * (noise2(x * freq, y * freq) * 2 - 1);
        freq *= 2.08;
        amp *= 0.48;
      }
      return v;
    }

    function field(x, y, t) {
      const scale = 0.0022;
      const nx = x * scale;
      const ny = y * scale;
      const driftX = Math.sin(t * 0.37) * 0.18 + t * 0.045;
      const driftY = Math.cos(t * 0.29) * 0.15 - t * 0.025;
      const wx = fbm(nx * 0.85 + 3.1 + driftX, ny * 0.85 - 1.7 + driftY);
      const wy = fbm(nx * 0.85 - 4.3 - driftY * 0.7, ny * 0.85 + 5.2 + driftX * 0.6);
      return fbm(nx + wx * CONFIG.warp, ny + wy * CONFIG.warp);
    }

    function interp(v1, v2, iso) {
      if (Math.abs(v2 - v1) < 1e-5) return 0.5;
      return (iso - v1) / (v2 - v1);
    }

    function drawFrame(ms) {
      if (document.hidden) {
        animId = requestAnimationFrame(drawFrame);
        return;
      }
      if (!reducedMotion.matches && lastFrame && ms - lastFrame < 33) {
        animId = requestAnimationFrame(drawFrame);
        return;
      }
      const dt = lastFrame ? Math.min(0.08, (ms - lastFrame) * 0.001) : 0;
      lastFrame = ms;
      if (!reducedMotion.matches) {
        phase += dt * CONFIG.speed * 0.55;
      }

      ctx.clearRect(0, 0, w, h);

      // Soft atmospheric corner tint washes
      const tintAmt = CONFIG.tint * (pal.dark ? 0.14 : 0.11);
      const blobs = [
        { x: w * (0.12 + Math.sin(phase * 0.4) * 0.04), y: h * (0.24 + Math.cos(phase * 0.3) * 0.05), rad: Math.max(w, h) * 0.36, col: pal.accent(tintAmt) },
        { x: w * (0.88 + Math.cos(phase * 0.35) * 0.04), y: h * (0.72 + Math.sin(phase * 0.28) * 0.05), rad: Math.max(w, h) * 0.38, col: pal.accent(tintAmt * 0.92) },
        { x: w * (0.85 - Math.sin(phase * 0.25) * 0.03), y: h * (0.18 + Math.cos(phase * 0.22) * 0.04), rad: Math.max(w, h) * 0.30, col: pal.secondary(tintAmt * 0.75) },
        { x: w * (0.14 + Math.cos(phase * 0.27) * 0.03), y: h * (0.82 - Math.sin(phase * 0.31) * 0.04), rad: Math.max(w, h) * 0.30, col: pal.secondary(tintAmt * 0.70) }
      ];
      for (const b of blobs) {
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.rad);
        g.addColorStop(0, b.col);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }

      const grid = Array.from({ length: CONFIG.rows + 1 }, (_, r) =>
        Array.from({ length: CONFIG.cols + 1 }, (_, c) => field(c * dx, r * dy, phase))
      );

      const baseAlpha = CONFIG.opacity;
      const accentAlpha = Math.min(0.42, CONFIG.opacity * (1.85 + CONFIG.tint * 0.7));
      const minorTintMix = CONFIG.tint * 0.55;

      levels.forEach((iso, li) => {
        const isIndex = li % 3 === 1;
        ctx.strokeStyle = isIndex ? pal.accent(accentAlpha) : pal.tintedLine(baseAlpha, minorTintMix);
        ctx.lineWidth = isIndex ? 1.1 : 0.78;
        ctx.beginPath();
        for (let r = 0; r < CONFIG.rows; r++) {
          for (let c = 0; c < CONFIG.cols; c++) {
            const v0 = grid[r][c], v1 = grid[r][c + 1], v2 = grid[r + 1][c + 1], v3 = grid[r + 1][c];
            const pts = [];
            if ((v0 < iso) !== (v1 < iso)) pts.push([c * dx + interp(v0, v1, iso) * dx, r * dy]);
            if ((v1 < iso) !== (v2 < iso)) pts.push([(c + 1) * dx, r * dy + interp(v1, v2, iso) * dy]);
            if ((v2 < iso) !== (v3 < iso)) pts.push([(c + 1) * dx - interp(v2, v3, iso) * dx, (r + 1) * dy]);
            if ((v3 < iso) !== (v0 < iso)) pts.push([c * dx, (r + 1) * dy - interp(v3, v0, iso) * dy]);
            if (pts.length === 2) {
              ctx.moveTo(pts[0][0], pts[0][1]);
              ctx.lineTo(pts[1][0], pts[1][1]);
            } else if (pts.length === 4) {
              ctx.moveTo(pts[0][0], pts[0][1]);
              ctx.lineTo(pts[1][0], pts[1][1]);
              ctx.moveTo(pts[2][0], pts[2][1]);
              ctx.lineTo(pts[3][0], pts[3][1]);
            }
          }
        }
        ctx.stroke();
      });

      if (!reducedMotion.matches && !document.hidden) {
        animId = requestAnimationFrame(drawFrame);
      }
    }

    drawFrame(performance.now());
  }

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(startTopo, 180);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (animId) {
        cancelAnimationFrame(animId);
        animId = null;
      }
    } else if (!reducedMotion.matches) {
      lastFrame = 0;
      startTopo();
    }
  });

  window.j4TopoRedraw = startTopo;
  if ("requestIdleCallback" in window) {
    requestIdleCallback(startTopo, { timeout: 150 });
  } else {
    setTimeout(startTopo, 80);
  }
})();
