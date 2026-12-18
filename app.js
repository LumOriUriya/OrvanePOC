// ORVANE page behaviour: language, header, motion control, the dial switcher (orvane.variants, sets --dial), viewing form.
(function () {
  const $ = (id) => document.getElementById(id);
  const H = document.documentElement;
  const I = window.I18N, t = I.t, lang = I.lang;
  const DB = window.DB;
  const isPlaceholder = (e) => !e || /example\.|placeholder|הדוגמה|примерн|المثال/i.test(e);

  I.apply();

  // ---------- language selects ----------
  ["langSel", "langSel2"].forEach((id) => {
    const s = $(id); if (!s) return;
    s.value = lang;
    s.addEventListener("change", () => I.set(s.value));
  });

  // ---------- header ----------
  const hdr = $("hdr"), film = document.querySelector(".film");
  function hdrState() {
    const solid = H.dataset.motion === "off" ? window.scrollY > 8 : film.getBoundingClientRect().bottom <= 70;
    hdr.classList.toggle("solid", solid);
  }
  window.addEventListener("scroll", hdrState, { passive: true });
  hdrState();
  const burger = $("burger"), nav = $("nav");
  function menu(open) {
    burger.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("open", open);
    burger.setAttribute("aria-label", t(open ? "close" : "menu"));
  }
  burger.addEventListener("click", () => menu(burger.getAttribute("aria-expanded") !== "true"));
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) menu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { menu(false); burger.focus(); } });

  // ---------- motion control ----------
  const mBtn = $("motionBtn");
  function seqImages() {
    document.querySelectorAll("#seq img[data-src]").forEach((im) => {
      const n = im.dataset.src;
      im.srcset = `img/w${n}-1920.webp 1920w, img/w${n}-3840.webp 3840w`;
      im.sizes = "100vw"; im.loading = "lazy"; im.decoding = "async";
      im.src = `img/w${n}-1920.webp`;
      im.removeAttribute("data-src");
    });
  }
  function motion(m, save) {
    H.dataset.motion = m;
    if (save) { try { localStorage.setItem("siteMotion", m); } catch (e) {} }
    mBtn.textContent = t(m === "on" ? "motion_on" : "motion_off");
    mBtn.setAttribute("aria-pressed", String(m === "on"));
    if (m === "off") { window.OrvaneFilm.stop(); seqImages(); } else window.OrvaneFilm.start();
    hdrState();
  }
  mBtn.addEventListener("click", () => motion(H.dataset.motion === "on" ? "off" : "on", true));
  motion(H.dataset.motion, false);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => window.dispatchEvent(new Event("resize")));

  // ---------- the dial switcher ----------
  const fmt = (n) => "₪" + Number(n).toLocaleString(lang === "ar" ? "en-US" : lang === "he" ? "he-IL" : lang);
  const nm = (o) => (o && (o[lang] || o.en)) || "";
  let variants = window.VARIANTS.slice(), current = null;
  try { current = sessionStorage.getItem("orvaneDial"); } catch (e) {}
  const chosen = () => variants.find((v) => v.slug === current) || variants.find((v) => v.slug === "glacier") || variants[0];

  function render() {
    const media = $("dMedia"), row = $("swRow"), sel = $("fDial");
    media.innerHTML = ""; row.innerHTML = ""; sel.innerHTML = "";
    const active = chosen();
    variants.forEach((v) => {
      const im = document.createElement("img");
      const base = /^w\d$/.test(v.image) ? `img/${v.image}` : null;
      if (base) { im.src = `${base}-1920.webp`; im.srcset = `${base}-1920.webp 1920w, ${base}-3840.webp 3840w`; im.sizes = "(min-width: 980px) 64vw, 100vw"; }
      else im.src = v.image;
      im.width = 3840; im.height = 2160; im.loading = "lazy"; im.decoding = "async";
      im.alt = t("alt_" + v.slug) || nm(v.name); im.dataset.slug = v.slug;
      im.className = v.slug === active.slug ? "on" : "";
      if (v.slug !== active.slug) im.setAttribute("aria-hidden", "true");
      media.appendChild(im);

      const lab = document.createElement("label"); lab.className = "sw";
      const inp = document.createElement("input");
      inp.type = "radio"; inp.name = "dial"; inp.value = v.slug; inp.checked = v.slug === active.slug;
      inp.disabled = v.available === false;
      const dot = document.createElement("span"); dot.className = "sw-dot"; dot.style.setProperty("--sw", v.dial_hex); dot.setAttribute("aria-hidden", "true");
      const txt = document.createElement("span"); txt.className = "sw-t"; txt.textContent = nm(v.name);
      lab.append(inp, dot, txt); row.appendChild(lab);
      inp.addEventListener("change", () => { if (inp.checked) choose(v.slug, true); });

      const o = document.createElement("option"); o.value = v.slug; o.textContent = nm(v.name); sel.appendChild(o);
    });
    choose(active.slug, false);
  }
  function choose(slug, user) {
    const v = variants.find((x) => x.slug === slug); if (!v) return;
    current = slug;
    H.style.setProperty("--dial", v.text_hex || v.dial_hex);
    H.style.setProperty("--dial-fill", v.dial_hex);
    H.dataset.dial = slug;
    if (user) { try { sessionStorage.setItem("orvaneDial", slug); } catch (e) {} }
    document.querySelectorAll("#dMedia img").forEach((im) => {
      const on = im.dataset.slug === slug;
      im.classList.toggle("on", on);
      if (on) { im.loading = "eager"; im.removeAttribute("aria-hidden"); } else im.setAttribute("aria-hidden", "true");
    });
    $("dStrap").textContent = nm(v.strap);
    $("price").textContent = fmt(v.price);
    $("fDial").value = slug;
  }
  // the other dials load as soon as the section is near, so the crossfade never waits
  new IntersectionObserver((es, ob) => { if (es.some((e) => e.isIntersecting)) { document.querySelectorAll("#dMedia img").forEach((im) => (im.loading = "eager")); ob.disconnect(); } }, { rootMargin: "600px" }).observe($("dial"));
  render();

  async function loadVariants() {
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch(`${DB.url}/rest/v1/variants?select=slug,name,dial_hex,text_hex,strap,image,price,available,sort&available=eq.true&order=sort.asc`, {
        headers: { apikey: DB.key, Authorization: "Bearer " + DB.key, "Accept-Profile": DB.schema }, signal: ctl.signal,
      });
      clearTimeout(to);
      if (!r.ok) return;
      const rows = await r.json();
      if (Array.isArray(rows) && rows.length) {
        variants = rows.map((x) => ({ ...x, price: +x.price, name: x.name || {}, strap: x.strap || {} }));
        render();
      }
    } catch (e) { /* keep the data.js fallback */ }
  }
  loadVariants();

  // ---------- viewing form ----------
  const form = $("vForm"), out = $("fOut"), send = $("fSend");
  const today = new Date(); $("fDate").min = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    out.textContent = ""; out.classList.remove("err");
    let bad = null;
    ["fName", "fEmail", "fDial", "fDate", "fConsent"].forEach((id) => {
      const el = $(id), ok = el.checkValidity();
      el.setAttribute("aria-invalid", String(!ok));
      if (!ok && !bad) bad = el;
    });
    if (bad) { bad.reportValidity(); bad.focus(); return; }
    send.disabled = true; send.textContent = t("f_sending");
    try {
      const r = await fetch(`${DB.url}/rest/v1/viewings`, {
        method: "POST",
        headers: { apikey: DB.key, Authorization: "Bearer " + DB.key, "Content-Type": "application/json", "Content-Profile": DB.schema, Prefer: "return=minimal" },
        body: JSON.stringify({
          name: $("fName").value.trim().slice(0, 120), email: $("fEmail").value.trim().slice(0, 200),
          dial: $("fDial").value, preferred_date: $("fDate").value || null,
          note: $("fNote").value.trim().slice(0, 2000), consent: true, lang,
        }),
      });
      if (!r.ok) throw new Error(String(r.status));
      form.reset(); $("fDial").value = current;
      out.textContent = t("f_ok");
    } catch (err) {
      out.textContent = t("f_err"); out.classList.add("err");
    } finally { send.disabled = false; send.textContent = t("f_send"); }
  });

  window.ORVANE_CONTACT = isPlaceholder(window.BRAND.email) ? "" : window.BRAND.email;
})();
