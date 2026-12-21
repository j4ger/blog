(() => {
  // 1. Theme Toggle + OS Sync + Giscus Theme Sync
  const themeBtn = document.getElementById("theme-toggle");
  const iconSun = document.getElementById("icon-sun");
  const iconMoon = document.getElementById("icon-moon");
  const mediaDark = window.matchMedia("(prefers-color-scheme: dark)");

  function syncThemeUI(theme) {
    document.documentElement.dataset.theme = theme;
    if (iconSun && iconMoon) {
      iconSun.style.display = theme === "dark" ? "block" : "none";
      iconMoon.style.display = theme === "light" ? "block" : "none";
    }
    const giscusFrame = document.querySelector("iframe.giscus-frame");
    if (giscusFrame && giscusFrame.contentWindow) {
      giscusFrame.contentWindow.postMessage(
        { giscus: { setConfig: { theme: "https://j4ger.dev/css/giscus-" + theme + ".css?v=3" } } },
        "https://giscus.app"
      );
    }
    if (typeof window.j4TopoRedraw === "function") {
      window.j4TopoRedraw();
    }
  }

  syncThemeUI(document.documentElement.dataset.theme || (mediaDark.matches ? "dark" : "light"));

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem("j4-theme", next); } catch (e) {}
      themeBtn.classList.remove("is-spinning");
      void themeBtn.offsetWidth;
      themeBtn.classList.add("is-spinning");
      syncThemeUI(next);
    });
  }

  mediaDark.addEventListener("change", (e) => {
    let saved = null;
    try { saved = localStorage.getItem("j4-theme"); } catch (_) {}
    if (!saved) syncThemeUI(e.matches ? "dark" : "light");
  });

  // 1b. Lazily load Maple Mono CN only on pages that actually contain code
  if (document.querySelector("pre, code")) {
    const monoLink = document.createElement("link");
    monoLink.rel = "stylesheet";
    monoLink.href = "https://fontsapi.zeoseven.com/442/main/result.css";
    document.head.appendChild(monoLink);
  }

  // Sync lazy-loaded Giscus iframe with saved Dark/Light preference on boot + graceful timeout fallback
  let giscusBootSynced = false;
  let giscusFallbackTimer = null;
  const giscusFallback = document.getElementById("giscus-fallback");
  const commentsWrap = document.querySelector(".comments-wrap");

  if (giscusFallback && commentsWrap) {
    const startFallbackTimer = () => {
      if (giscusBootSynced || giscusFallbackTimer) return;
      giscusFallbackTimer = setTimeout(() => {
        if (!giscusBootSynced) giscusFallback.hidden = false;
      }, 5000);
    };
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          startFallbackTimer();
          io.disconnect();
        }
      }, { rootMargin: "300px 0px" });
      io.observe(commentsWrap);
    } else {
      startFallbackTimer();
    }
  }

  window.addEventListener("message", (event) => {
    if (giscusBootSynced || event.origin !== "https://giscus.app") return;
    if (event.data && typeof event.data === "object" && "giscus" in event.data) {
      giscusBootSynced = true;
      if (giscusFallbackTimer) clearTimeout(giscusFallbackTimer);
      if (giscusFallback) giscusFallback.hidden = true;
      const cur = document.documentElement.dataset.theme || (mediaDark.matches ? "dark" : "light");
      const frame = document.querySelector("iframe.giscus-frame");
      if (frame && frame.contentWindow) {
        frame.contentWindow.postMessage(
          { giscus: { setConfig: { theme: "https://j4ger.dev/css/giscus-" + cur + ".css?v=3" } } },
          "https://giscus.app"
        );
      }
    }
  });

  // 2. Archive Category Filter Pills (Writing Index)
  const filterBar = document.querySelector("[data-filter-bar]");
  if (filterBar) {
    filterBar.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-filter]");
      if (!btn) return;
      const active = btn.dataset.filter;
      filterBar.querySelectorAll("[data-filter]").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      document.querySelectorAll(".year-block").forEach((block) => {
        let visible = 0;
        block.querySelectorAll("li[data-kind]").forEach((li) => {
          const match = active === "All" || li.dataset.kind === active;
          li.style.display = match ? "" : "none";
          const badge = li.querySelector(".post-badge");
          if (badge) badge.classList.toggle("accent", active !== "All" && match);
          if (match) visible++;
        });
        block.style.display = visible > 0 ? "" : "none";
        const countEl = block.querySelector(".yr-count");
        if (countEl) countEl.textContent = String(visible).padStart(2, "0");
      });
    });
  }

  // 3. Sticky Margin TOC Scroll Spy
  const tocLinks = Array.from(document.querySelectorAll(".toc-link"));
  if (tocLinks.length > 0) {
    const headings = tocLinks
      .map((a) => document.getElementById(a.getAttribute("href").slice(1)))
      .filter(Boolean);
    const onScroll = () => {
      let current = headings[0]?.id;
      for (const h of headings) {
        if (h.getBoundingClientRect().top <= 120) current = h.id;
      }
      tocLinks.forEach((a) => {
        a.classList.toggle("active", a.getAttribute("href") === `#${current}`);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  // 3b. Responsive Table Scroll Wrappers
  document.querySelectorAll(".article-body table").forEach((table) => {
    if (table.parentElement?.classList.contains("table-scroll")) return;
    const wrap = document.createElement("div");
    wrap.className = "table-scroll";
    table.parentNode.insertBefore(wrap, table);
    wrap.appendChild(table);
  });

  // 4. Code Block Copy Buttons
  document.querySelectorAll(".article-body pre").forEach((pre) => {
    const shell = document.createElement("div");
    shell.className = "code-shell";
    pre.parentNode.insertBefore(shell, pre);
    shell.appendChild(pre);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy-code-btn";
    btn.textContent = "Copy";
    btn.addEventListener("click", () => {
      const text = pre.innerText;
      navigator.clipboard?.writeText(text).then(() => {
        btn.textContent = "Copied ✓";
        btn.classList.add("is-copied");
        setTimeout(() => {
          btn.textContent = "Copy";
          btn.classList.remove("is-copied");
        }, 1500);
      });
    });
    shell.appendChild(btn);
  });

  // 5. Image Click-to-Zoom Lightbox (<dialog>)
  const lightbox = document.getElementById("lightbox-dialog");
  const lightboxImg = document.getElementById("lightbox-img");
  if (lightbox && lightboxImg) {
    document.querySelectorAll(".article-body img").forEach((img) => {
      img.addEventListener("click", () => {
        lightboxImg.src = img.currentSrc || img.src;
        lightboxImg.alt = img.alt || "";
        lightbox.showModal();
      });
    });
    lightbox.addEventListener("click", () => lightbox.close());
  }

  // 6. Lazy Cmd+K Search Modal (CJK + English friendly)
  const searchDialog = document.getElementById("search-dialog");
  const searchTrigger = document.getElementById("search-trigger");
  const searchInput = document.getElementById("search-input");
  const searchResults = document.getElementById("search-results");
  let cachedDocs = null;
  let selectedIdx = 0;

  async function loadSearchIndex() {
    if (cachedDocs) return cachedDocs;
    try {
      const res = await fetch("/search_index.en.json");
      if (!res.ok) throw new Error("Index not found");
      const data = await res.json();
      const store = data.documentStore?.docs || {};
      cachedDocs = Object.values(store).map((doc) => ({
        url: doc.id,
        title: doc.title || "",
        description: doc.description || "",
        body: doc.body || ""
      }));
    } catch (_) {
      cachedDocs = [];
    }
    return cachedDocs;
  }

  function renderResults(query) {
    if (!searchResults) return;
    const q = query.trim().toLowerCase();
    if (!q) {
      searchResults.innerHTML = `<li class="search-empty">Type to search posts and notes (English or 中文)...</li>`;
      return;
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    const scored = [];
    for (const doc of cachedDocs || []) {
      const titleL = doc.title.toLowerCase();
      const descL = doc.description.toLowerCase();
      const bodyL = doc.body.toLowerCase();
      let score = 0;
      let allMatch = true;
      for (const tok of tokens) {
        if (titleL.includes(tok)) score += 10;
        else if (descL.includes(tok)) score += 5;
        else if (bodyL.includes(tok)) score += 2;
        else {
          allMatch = false;
          break;
        }
      }
      if (allMatch && score > 0) scored.push({ doc, score });
    }
    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, 8);
    selectedIdx = 0;
    if (top.length === 0) {
      searchResults.innerHTML = `<li class="search-empty">No matching entries found.</li>`;
      return;
    }
    searchResults.innerHTML = top
      .map(
        ({ doc }, idx) => `
      <li class="search-item">
        <a href="${doc.url}" class="${idx === 0 ? "selected" : ""}">
          <span class="search-item-title">${doc.title}</span>
          ${doc.description ? `<span class="search-item-desc">${doc.description}</span>` : ""}
        </a>
      </li>`
      )
      .join("");
  }

  async function openSearch() {
    if (!searchDialog || !searchInput) return;
    searchDialog.showModal();
    searchInput.value = "";
    searchResults.innerHTML = `<li class="search-empty">Loading index...</li>`;
    await loadSearchIndex();
    renderResults("");
    searchInput.focus();
  }

  if (searchTrigger) searchTrigger.addEventListener("click", openSearch);
  if (searchDialog) {
    searchDialog.addEventListener("click", (e) => {
      if (e.target === searchDialog) searchDialog.close();
    });
  }
  if (searchInput) {
    searchInput.addEventListener("input", (e) => renderResults(e.target.value));
    searchInput.addEventListener("keydown", (e) => {
      const items = Array.from(searchResults.querySelectorAll(".search-item a"));
      if (items.length === 0) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        selectedIdx = (selectedIdx + 1) % items.length;
        items.forEach((el, i) => el.classList.toggle("selected", i === selectedIdx));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        selectedIdx = (selectedIdx - 1 + items.length) % items.length;
        items.forEach((el, i) => el.classList.toggle("selected", i === selectedIdx));
      } else if (e.key === "Enter" && items[selectedIdx]) {
        e.preventDefault();
        window.location.href = items[selectedIdx].href;
      }
    });
  }

  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (searchDialog?.open) searchDialog.close();
      else openSearch();
    }
  });
  // Reading Progress Bar (article pages)
  const progressBar = document.getElementById("read-progress");
  if (progressBar) {
    let rafId = 0;
    const updateProgress = () => {
      rafId = 0;
      const doc = document.documentElement;
      const scrollable = doc.scrollHeight - window.innerHeight;
      if (scrollable <= 120) {
        progressBar.classList.remove("is-visible");
        progressBar.style.transform = "scaleX(0)";
        return;
      }
      const pct = Math.min(1, Math.max(0, window.scrollY / scrollable));
      progressBar.style.transform = `scaleX(${pct.toFixed(4)})`;
      progressBar.classList.toggle("is-visible", window.scrollY > 40);
    };
    window.addEventListener("scroll", () => {
      if (!rafId) rafId = requestAnimationFrame(updateProgress);
    }, { passive: true });
    window.addEventListener("resize", updateProgress, { passive: true });
    updateProgress();
  }
})();
