(() => {
  const canvas = document.getElementById("bg-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  // Locked Jaeger Flight Topo parameters for j4ger.dev
  const CONFIG = {
    glideSpeed: 0.02,
    speedCadence: 0.60,
    headingDeg: 45,
    headingWander: 30,
    warpBreath: 0.00,
    warp: 2.00,
    gustMult: 1.0,
    scrollFactor: 0.05,
    parallax: 0.01,
    levels: 10,
    opacity: 0.10,
    aerialHaze: 0.20,
    dashedCoast: true,
    tint: 0.65,
    cellPx: 22,
    maxCols: 96,
    maxRows: 60,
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
        return `rgba(${mr},${mg},${mb},${a.toFixed(4)})`;
      },
      accent: (a) => `rgba(${r},${g},${b},${a.toFixed(4)})`,
      secondary: (a) => `rgba(${sr},${sg},${sb},${a.toFixed(4)})`
    };
  }

  let animId = null;
  let lastFrame = 0;
  let posX = 0;
  let posY = 0;
  let flightTime = 0;
  let breathPhase = 0;
  let elapsedSec = 0;
  let curSpeedMult = 1.0;
  let smoothScroll = 0;
  let prevSmoothScroll = 0;
  let targetMouseX = 0;
  let targetMouseY = 0;
  let smoothMouseX = 0;
  let smoothMouseY = 0;
  let wanderDeg = 0;
  let wanderVel = 0;
  let wanderTargetDeg = 4;
  let nextTurnTimer = 3.5;
  let surgeNorm = 0;
  let surgeVel = 0;
  let surgeTarget = 0.25;
  let nextSurgeTimer = 4.2;
  let gustHovered = false;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const brandLink = document.querySelector(".brand-link");
  if (brandLink && CONFIG.gustMult > 1.0) {
    brandLink.addEventListener("mouseenter", () => { gustHovered = true; });
    brandLink.addEventListener("mouseleave", () => { gustHovered = false; });
  }

  if (CONFIG.parallax > 0) {
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      targetMouseX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      targetMouseY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    }, { passive: true });
  }

  function startTopo() {
    if (animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pal = getPalette();
    const targetCell = Math.max(CONFIG.cellPx, Math.ceil(w / CONFIG.maxCols), Math.ceil(h / CONFIG.maxRows));
    const cols = Math.max(20, Math.ceil(w / targetCell));
    const rows = Math.max(16, Math.ceil(h / targetCell));
    const dx = w / cols;
    const dy = h / rows;
    const seedOff = getActiveSeed() * 17.31;
    const scale = 0.0022;
    const stepX = dx * scale;
    const stepY = dy * scale;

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
        elapsedSec += dt;

        // Organic time-varying airspeed cadence (5.4s glide cycle + slow wind surge)
        if (CONFIG.speedCadence > 0) {
          nextSurgeTimer -= dt;
          if (nextSurgeTimer <= 0) {
            surgeTarget = Math.random() * 2 - 1;
            nextSurgeTimer = 6.0 + Math.random() * 8.0;
          }
        } else {
          surgeTarget = 0;
        }
        const sAccel = (surgeTarget - surgeNorm) * 0.48 - surgeVel * 1.38;
        surgeVel += sAccel * dt;
        surgeNorm += surgeVel * dt;

        const glideCycle = Math.sin((elapsedSec / 5.4) * Math.PI * 2 - 0.6) * 0.35;
        const naturalWave = Math.max(-1, Math.min(1, surgeNorm * 0.65 + glideCycle));
        const naturalMult = Math.max(0.35, 1.0 + naturalWave * CONFIG.speedCadence);
        const targetMult = gustHovered ? CONFIG.gustMult * naturalMult : naturalMult;
        curSpeedMult += (targetMult - curSpeedMult) * Math.min(1, dt * 5.0);

        // Occasional smooth random heading drift (critically damped spring)
        if (CONFIG.headingWander > 0) {
          nextTurnTimer -= dt;
          if (nextTurnTimer <= 0) {
            wanderTargetDeg = (Math.random() * 2 - 1) * CONFIG.headingWander;
            nextTurnTimer = 5.5 + Math.random() * 7.5;
          }
        } else {
          wanderTargetDeg = 0;
        }
        const wAccel = (wanderTargetDeg - wanderDeg) * 0.55 - wanderVel * 1.48;
        wanderVel += wAccel * dt;
        wanderDeg += wanderVel * dt;

        const targetScroll = window.scrollY * 0.00095 * CONFIG.scrollFactor;
        prevSmoothScroll = smoothScroll;
        smoothScroll += (targetScroll - smoothScroll) * Math.min(1, dt * 6.0);
        const deltaScroll = smoothScroll - prevSmoothScroll;

        smoothMouseX += (targetMouseX - smoothMouseX) * Math.min(1, dt * 4.5);
        smoothMouseY += (targetMouseY - smoothMouseY) * Math.min(1, dt * 4.5);

        const effectiveHeadingDeg = CONFIG.headingDeg + wanderDeg;
        const rad = (effectiveHeadingDeg * Math.PI) / 180;
        const stepDist = dt * CONFIG.glideSpeed * 0.42 * curSpeedMult + deltaScroll;
        posX += Math.cos(rad) * stepDist;
        posY += -Math.sin(rad) * stepDist;
        flightTime += dt * CONFIG.glideSpeed * 0.42 * curSpeedMult;
        breathPhase += dt * CONFIG.warpBreath * 0.55;

        document.documentElement.style.setProperty("--jaeger-bank", `${(-wanderDeg * 0.45).toFixed(2)}deg`);
      }

      const trackX = posX - smoothMouseX * CONFIG.parallax;
      const trackY = posY - smoothMouseY * CONFIG.parallax;

      ctx.clearRect(0, 0, w, h);

      // Soft atmospheric corner tint washes
      const tintAmt = CONFIG.tint * (pal.dark ? 0.14 : 0.11);
      const p = flightTime * 0.7 + breathPhase;
      const blobs = [
        { x: w * (0.12 + Math.sin(p * 0.4) * 0.04), y: h * (0.24 + Math.cos(p * 0.3) * 0.05), rad: Math.max(w, h) * 0.36, col: pal.accent(tintAmt) },
        { x: w * (0.88 + Math.cos(p * 0.35) * 0.04), y: h * (0.72 + Math.sin(p * 0.28) * 0.05), rad: Math.max(w, h) * 0.38, col: pal.accent(tintAmt * 0.92) },
        { x: w * (0.85 - Math.sin(p * 0.25) * 0.03), y: h * (0.18 + Math.cos(p * 0.22) * 0.04), rad: Math.max(w, h) * 0.30, col: pal.secondary(tintAmt * 0.75) },
        { x: w * (0.14 + Math.cos(p * 0.27) * 0.03), y: h * (0.82 - Math.sin(p * 0.31) * 0.04), rad: Math.max(w, h) * 0.30, col: pal.secondary(tintAmt * 0.70) }
      ];
      for (const b of blobs) {
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.rad);
        g.addColorStop(0, b.col);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }

      // World-locked marching-squares lattice (eliminates vertex crawling & twitching)
      const baseCol = Math.floor(trackX / stepX);
      const baseRow = Math.floor(trackY / stepY);
      const offX = ((trackX / stepX) - baseCol) * dx;
      const offY = ((trackY / stepY) - baseRow) * dy;
      const sampleCols = cols + 1;
      const sampleRows = rows + 1;
      const driftX = CONFIG.warpBreath > 0 ? Math.sin(breathPhase * 0.37) * 0.18 + breathPhase * 0.045 : 0;
      const driftY = CONFIG.warpBreath > 0 ? Math.cos(breathPhase * 0.29) * 0.15 - breathPhase * 0.025 : 0;

      const grid = new Array(sampleRows + 1);
      for (let r = 0; r <= sampleRows; r++) {
        const rowArr = new Float32Array(sampleCols + 1);
        const ny = (baseRow + r) * stepY;
        for (let c = 0; c <= sampleCols; c++) {
          const nx = (baseCol + c) * stepX;
          const wx = fbm(nx * 0.85 + 3.1 + driftX, ny * 0.85 - 1.7 + driftY);
          const wy = fbm(nx * 0.85 - 4.3 - driftY * 0.7, ny * 0.85 + 5.2 + driftX * 0.6);
          rowArr[c] = fbm(nx + wx * CONFIG.warp, ny + wy * CONFIG.warp);
        }
        grid[r] = rowArr;
      }

      const lvlCount = CONFIG.levels;
      const baseAlpha = CONFIG.opacity;
      const accentAlpha = Math.min(0.48, CONFIG.opacity * (1.85 + CONFIG.tint * 0.7));
      const minorTintMix = CONFIG.tint * 0.55;

      for (let li = 0; li < lvlCount; li++) {
        const elevNorm = lvlCount > 1 ? li / (lvlCount - 1) : 0.5;
        const iso = -0.62 + 1.24 * elevNorm;
        const isCoast = CONFIG.dashedCoast && li === 0;
        const isIndex = !isCoast && (li % 3 === 1 || li === lvlCount - 1);
        const hazeFactor = 1 - CONFIG.aerialHaze * (1 - elevNorm) * 0.68;
        const warmMix = Math.min(1, minorTintMix + CONFIG.aerialHaze * elevNorm * 0.35);

        ctx.setLineDash(isCoast ? [4, 6] : []);
        if (isIndex) {
          ctx.strokeStyle = pal.accent(accentAlpha * hazeFactor);
          ctx.lineWidth = 1.05 + elevNorm * 0.35;
        } else if (isCoast) {
          ctx.strokeStyle = pal.tintedLine(baseAlpha * 0.92, 0.25);
          ctx.lineWidth = 0.85;
        } else {
          ctx.strokeStyle = pal.tintedLine(baseAlpha * hazeFactor, warmMix);
          ctx.lineWidth = 0.75 + elevNorm * 0.15;
        }

        ctx.beginPath();
        for (let r = 0; r < sampleRows; r++) {
          const gRow = grid[r];
          const gNext = grid[r + 1];
          const ry = r * dy - offY;
          const ry1 = ry + dy;
          for (let c = 0; c < sampleCols; c++) {
            const v0 = gRow[c], v1 = gRow[c + 1], v2 = gNext[c + 1], v3 = gNext[c];
            const cx = c * dx - offX;
            const cx1 = cx + dx;
            const pts = [];
            if ((v0 < iso) !== (v1 < iso)) pts.push([cx + interp(v0, v1, iso) * dx, ry]);
            if ((v1 < iso) !== (v2 < iso)) pts.push([cx1, ry + interp(v1, v2, iso) * dy]);
            if ((v2 < iso) !== (v3 < iso)) pts.push([cx1 - interp(v2, v3, iso) * dx, ry1]);
            if ((v3 < iso) !== (v0 < iso)) pts.push([cx, ry1 - interp(v3, v0, iso) * dy]);
            if (pts.length === 2) {
              ctx.moveTo(pts[0][0], pts[0][1]);
              ctx.lineTo(pts[1][0], pts[1][1]);
            } else if (pts.length === 4) {
              const vc = 0.25 * (v0 + v1 + v2 + v3);
              if ((vc >= iso) === (v0 >= iso)) {
                ctx.moveTo(pts[0][0], pts[0][1]);
                ctx.lineTo(pts[1][0], pts[1][1]);
                ctx.moveTo(pts[2][0], pts[2][1]);
                ctx.lineTo(pts[3][0], pts[3][1]);
              } else {
                ctx.moveTo(pts[0][0], pts[0][1]);
                ctx.lineTo(pts[3][0], pts[3][1]);
                ctx.moveTo(pts[1][0], pts[1][1]);
                ctx.lineTo(pts[2][0], pts[2][1]);
              }
            }
          }
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);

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
