"use strict";

(function () {
  const root = document.documentElement;
  root.classList.add("js");

  /* ---------- Theme ---------- */

  const themeBtn = document.querySelector("[data-theme-toggle]");
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

  const currentTheme = () =>
    root.dataset.theme || (systemDark.matches ? "dark" : "light");

  const syncThemeLabel = () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    themeBtn?.setAttribute("aria-label", `Switch to ${next} theme`);
  };

  themeBtn?.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch (e) { /* storage unavailable */ }
    syncThemeLabel();
  });

  systemDark.addEventListener?.("change", syncThemeLabel);
  syncThemeLabel();

  /* ---------- Header shadow on scroll ---------- */

  const header = document.querySelector("[data-header]");
  const onScroll = () => header?.classList.toggle("is-scrolled", window.scrollY > 8);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* ---------- Mobile menu ---------- */

  const nav = document.querySelector("[data-nav]");
  const menuBtn = document.querySelector("[data-menu-toggle]");

  const setMenu = (open) => {
    if (!nav || !menuBtn) return;
    nav.classList.toggle("is-open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  };

  menuBtn?.addEventListener("click", () => setMenu(!nav.classList.contains("is-open")));
  nav?.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });
  document.addEventListener("click", (e) => {
    if (nav?.classList.contains("is-open") && !e.target.closest("[data-header]")) setMenu(false);
  });
  window.matchMedia("(min-width: 900px)").addEventListener?.("change", () => setMenu(false));

  /* ---------- Active nav link ---------- */

  const links = Array.from(document.querySelectorAll(".nav-link"));
  const sections = links
    .map((a) => document.querySelector(a.getAttribute("href")))
    .filter(Boolean);

  if ("IntersectionObserver" in window && sections.length) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = `#${entry.target.id}`;
        links.forEach((a) => {
          const active = a.getAttribute("href") === id;
          a.classList.toggle("is-active", active);
          if (active) a.setAttribute("aria-current", "true");
          else a.removeAttribute("aria-current");
        });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });

    sections.forEach((s) => spy.observe(s));
  }

  /* ---------- Reveal on scroll ---------- */

  const reveals = document.querySelectorAll(".reveal");

  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });

    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }

  /* ---------- Contact form (Web3Forms) ---------- */

  const form = document.querySelector("[data-contact-form]");
  const status = document.querySelector("[data-form-status]");
  const submit = form?.querySelector("[data-submit]");

  const setStatus = (msg, type) => {
    if (!status) return;
    status.textContent = msg;
    status.classList.remove("is-success", "is-error");
    if (type) status.classList.add(`is-${type}`);
  };

  form?.addEventListener("submit", async (e) => {
    if (!window.fetch) return; // fall back to a normal form post
    e.preventDefault();

    submit.disabled = true;
    const label = submit.textContent;
    submit.textContent = "Sending…";
    setStatus("");

    try {
      const res = await fetch(form.action, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: new FormData(form),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.success !== false) {
        form.reset();
        setStatus("Thank you! Your message has been sent. I'll get back to you soon.", "success");
      } else {
        throw new Error(data.message || "Request failed");
      }
    } catch (err) {
      setStatus("Sorry, the message couldn't be sent. Please email me directly instead.", "error");
    } finally {
      submit.disabled = false;
      submit.textContent = label;
    }
  });

  /* ---------- PDF viewer (PDF.js, loaded on first use) ---------- */

  const PDFJS_BASE = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
  const viewer = document.querySelector("[data-viewer]");

  if (viewer && typeof viewer.showModal === "function") {
    const vTitle = viewer.querySelector("[data-viewer-title]");
    const vMeta = viewer.querySelector("[data-viewer-meta]");
    const vBody = viewer.querySelector("[data-viewer-body]");
    const vPages = viewer.querySelector("[data-viewer-pages]");
    const vDownload = viewer.querySelector("[data-viewer-download]");
    const vOpen = viewer.querySelector("[data-viewer-open]");
    const vZoomLabel = viewer.querySelector("[data-viewer-zoom-label]");
    const vZoomBtns = viewer.querySelectorAll("[data-viewer-zoom]");

    const ZOOMS = [0.75, 1, 1.25, 1.5, 2];
    let zoomIndex = 1;
    let pdfDoc = null;
    let renderToken = 0;
    let lastWidth = 0;
    let libPromise = null;
    let opener = null;

    const loadLib = () => {
      if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
      if (libPromise) return libPromise;
      libPromise = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = `${PDFJS_BASE}pdf.min.js`;
        s.crossOrigin = "anonymous";
        s.onload = () => {
          if (!window.pdfjsLib) return reject(new Error("PDF.js missing"));
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}pdf.worker.min.js`;
          resolve(window.pdfjsLib);
        };
        s.onerror = () => { libPromise = null; reject(new Error("PDF.js failed to load")); };
        document.head.appendChild(s);
      });
      return libPromise;
    };

    const syncZoomUI = () => {
      vZoomLabel.textContent = `${Math.round(ZOOMS[zoomIndex] * 100)}%`;
      vZoomBtns.forEach((b) => {
        const dir = Number(b.dataset.viewerZoom);
        b.disabled = !pdfDoc || (dir < 0 ? zoomIndex === 0 : zoomIndex === ZOOMS.length - 1);
      });
    };

    const availableWidth = () => {
      const cs = getComputedStyle(vBody);
      return vBody.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    };

    const renderPages = async () => {
      if (!pdfDoc) return;
      const token = ++renderToken;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const fitWidth = Math.min(availableWidth(), 860);
      lastWidth = vBody.clientWidth;

      const frag = document.createDocumentFragment();
      const jobs = [];

      for (let n = 1; n <= pdfDoc.numPages; n++) {
        const page = await pdfDoc.getPage(n);
        if (token !== renderToken) return;
        const base = page.getViewport({ scale: 1 });
        const cssScale = (fitWidth * ZOOMS[zoomIndex]) / base.width;
        const vp = page.getViewport({ scale: cssScale * dpr });

        const canvas = document.createElement("canvas");
        canvas.className = "viewer-page";
        canvas.width = Math.floor(vp.width);
        canvas.height = Math.floor(vp.height);
        canvas.style.width = `${Math.floor(vp.width / dpr)}px`;
        canvas.style.height = `${Math.floor(vp.height / dpr)}px`;
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", `Page ${n} of ${pdfDoc.numPages}`);
        frag.appendChild(canvas);
        jobs.push(page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise);
      }

      if (token !== renderToken) return;
      vPages.replaceChildren(frag);
      await Promise.all(jobs).catch(() => { });
    };

    const showFallback = (url) => {
      vPages.innerHTML = "";
      const desktop = window.matchMedia("(min-width: 640px)").matches;
      if (desktop) {
        const frame = document.createElement("iframe");
        frame.className = "viewer-frame";
        frame.src = url;
        frame.title = vTitle.textContent;
        vPages.style.height = "100%";
        vPages.appendChild(frame);
      } else {
        const box = document.createElement("div");
        box.className = "viewer-message";
        box.innerHTML = "<p>This document couldn't be previewed here.</p>";
        const a = document.createElement("a");
        a.className = "btn btn-primary";
        a.href = url;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = "Open PDF";
        box.appendChild(a);
        vPages.appendChild(box);
      }
    };

    const openViewer = async (url, title) => {
      vTitle.textContent = title;
      vMeta.textContent = "PDF";
      vDownload.href = url;
      vDownload.setAttribute("download", url.split("/").pop());
      vOpen.href = url;
      vPages.style.height = "";
      vPages.innerHTML = '<div class="viewer-skeleton" aria-hidden="true"></div>';
      zoomIndex = 1;
      pdfDoc = null;
      syncZoomUI();

      opener = document.activeElement;
      root.classList.add("has-modal");
      viewer.showModal();
      vBody.scrollTop = 0;

      try {
        const lib = await loadLib();
        const doc = await lib.getDocument({ url }).promise;
        if (!viewer.open) { doc.destroy(); return; }
        pdfDoc = doc;
        vMeta.textContent = `PDF · ${doc.numPages} ${doc.numPages === 1 ? "page" : "pages"}`;
        syncZoomUI();
        await renderPages();
      } catch (err) {
        showFallback(url);
      }
    };

    const closeViewer = () => viewer.open && viewer.close();

    viewer.addEventListener("close", () => {
      renderToken++;
      root.classList.remove("has-modal");
      if (pdfDoc) { pdfDoc.destroy(); pdfDoc = null; }
      vPages.innerHTML = "";
      if (opener && typeof opener.focus === "function") opener.focus();
    });

    // Close on backdrop click (the dialog itself, outside the panel)
    viewer.addEventListener("click", (e) => { if (e.target === viewer) closeViewer(); });
    viewer.querySelector("[data-viewer-close]").addEventListener("click", closeViewer);

    vZoomBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = zoomIndex + Number(btn.dataset.viewerZoom);
        if (next < 0 || next >= ZOOMS.length) return;
        zoomIndex = next;
        syncZoomUI();
        renderPages();
      });
    });

    if ("ResizeObserver" in window) {
      let t;
      new ResizeObserver(() => {
        if (!pdfDoc || Math.abs(vBody.clientWidth - lastWidth) < 8) return;
        clearTimeout(t);
        t = setTimeout(renderPages, 150);
      }).observe(vBody);
    }

    document.addEventListener("click", (e) => {
      const link = e.target.closest("a[data-pdf]");
      if (!link || e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      openViewer(link.href, link.dataset.pdf);
    });
  }

  /* ---------- Footer year ---------- */

  const year = document.querySelector("[data-year]");
  if (year) year.textContent = String(new Date().getFullYear());
})();
