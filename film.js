// ORVANE scroll film: a pinned canvas scrubs three clips (k1 w1->w2, k2 w2->w3, k3 w3->w4) through smoothstep,
// At each of the 4 holds a living loop (film/loop/h<n>) plays on the still canvas: hold 1 is a AI video clip of the hero still (start image only,
// ping-ponged with a cosine time curve by tools/loop3.py pp 340 1580 960; parts float, sparks drift, light sweeps) - before that a seamless AI video loop of the
// hero still, holds 2-4 are AI video loops of their own 4K stills (first = last frame: float, light sweep, drifting sparks), so the scene never freezes.
// The 4K still stays as the fallback until the loop's first frame is ready. The scrub glides toward the scroll target.
// Coordinates are in "1920 units" (the 1920x1080 clip frame). The camera is computed per hold so that the headline
// column on the inline-start side never touches the watch: landscape zooms out and pans the watch toward the inline end;
// portrait fits the full vertical stack in the upper part of the screen on a #0A0A0B field, centred at x 50%.
(function () {
  const $ = (id) => document.getElementById(id);
  const H = document.documentElement;
  const film = document.querySelector(".film");
  const stage = $("stage"), cv = $("cv"), sv = $("still"), poster = $("poster");
  const stexts = $("stexts"), loader = $("loader"), ldN = $("ldN"), ldBar = $("ldBar");
  const slN = $("slN"), slName = $("slName"), slFill = $("slFill"), slabel = $("slabel");
  const cx = cv.getContext("2d", { alpha: false }), sx = sv.getContext("2d", { alpha: false });
  const N = 121, LAST = N - 1, HOLD = 22, FIELD = "#0A0A0B";
  // the watch per hold, in 1920 units: [x1, y1, x2, y2, core]. core: 1 = the watch, 0 = a strap (stays in frame), 2 = the stone (may run off the inline-end edge).
  const SUBJ = {
    1: [[742, 36, 1178, 1012, 1], [378, 578, 642, 1080, 0], [1182, 578, 1582, 1080, 0]],
    2: [[706, 36, 1254, 1080, 1]],
    3: [[648, 186, 1312, 892, 1]],
    4: [[636, 76, 1274, 972, 1], [1150, 56, 1590, 820, 0], [186, 818, 1650, 1080, 2]],
  };
  const HOLDFRAME = { 1: [1, 0], 2: [1, LAST], 3: [2, LAST], 4: [3, LAST] };

  let portrait = false, total = 460, segs = [], W = 0, Ht = 0, dpr = 1, sdpr = 1, CAMS = {};
  let running = false, inited = false, last = {}, drawn = { k: 0, i: -1, kind: "" }, stillDrawn = "";
  const frames = {}, stills = {}, vids = {};
  let vidKind = "", liveHold = 0;
  const smooth = (t) => t * t * (3 - 2 * t);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rtl = () => H.dir === "rtl";

  function buildSegs() {
    portrait = matchMedia("(orientation: portrait)").matches;
    total = portrait ? 380 : 460;              // scroll distance in vh: section 480vh / 560vh minus one screen
    const C = (total - 4 * HOLD) / 3;
    const L = [
      { t: "hold", h: 1, len: HOLD }, { t: "clip", k: 1, a: 1, b: 2, len: C },
      { t: "hold", h: 2, len: HOLD }, { t: "clip", k: 2, a: 2, b: 3, len: C },
      { t: "hold", h: 3, len: HOLD }, { t: "clip", k: 3, a: 3, b: 4, len: C },
      { t: "hold", h: 4, len: HOLD },
    ];
    let s = 0; L.forEach((g) => { g.start = s; s += g.len; });
    segs = L;
  }

  // ---------- camera ----------
  // a camera is a view: X -> X*s + ox, Y -> Y*s + oy (canvas CSS pixels)
  function pad() { return Math.max(24, Math.min(72, W * 0.05)); }
  function textWidth() { return Math.min(560, Math.max(300, W * 0.32)); }
  function camLand(h) {
    const cover = Math.max(W / 1920, Ht / 1080), P = pad(), TW = textWidth(), GAP = 40, END = Math.min(150, W * 0.1);
    const rs = SUBJ[h];
    let best = null;
    for (let z = 1; z >= 0.6; z -= 0.02) {
      const s = cover * z;
      // inline-start edge of the whole subject (straps and stone included) goes just past the text column
      let ox;
      if (!rtl()) { const xmin = Math.min(...rs.map((r) => r[0])); ox = P + TW + GAP - xmin * s; }
      else { const xmax = Math.max(...rs.map((r) => r[2])); ox = W - P - TW - GAP - xmax * s; }
      // the watch itself must stay clear of the stage label at the inline end
      const core = rs.filter((r) => r[4] === 1), strap = rs.filter((r) => r[4] === 0);
      let ok = !rtl() ? Math.max(...core.map((r) => r[2])) * s + ox <= W - END : Math.min(...core.map((r) => r[0])) * s + ox >= END;
      // the watch's top stays below the header
      ok = ok && Math.min(...core.map((r) => r[1])) * s + (Ht - 1080 * s) / 2 >= 74;
      if (strap.length) ok = ok && (!rtl() ? Math.max(...strap.map((r) => r[2])) * s + ox <= W - 8 : Math.min(...strap.map((r) => r[0])) * s + ox >= 8);
      best = { s, ox, oy: (Ht - 1080 * s) / 2 };
      if (ok) break;
    }
    return best;
  }
  function camPortrait() {
    const top = (W < 600 ? 60 : 68) + 6;
    const zone = Ht * (W < 600 ? 0.64 : 0.62);
    const s = Math.min((zone - top) / 976, (W - 24) / 664);
    return { s, ox: W / 2 - 960 * s, oy: top - 36 * s };
  }
  function buildCams() { CAMS = {}; for (let h = 1; h <= 4; h++) CAMS[h] = portrait ? camPortrait() : camLand(h); }
  const camLerp = (A, B, e) => ({ s: lerp(A.s, B.s, e), ox: lerp(A.ox, B.ox, e), oy: lerp(A.oy, B.oy, e) });

  // ---------- loading ----------
  const kind = () => (portrait ? "m" : "d");
  const pad3 = (i) => String(i + 1).padStart(3, "0");
  function clipSet(kd, k) {
    frames[kd] = frames[kd] || {};
    if (!frames[kd][k]) frames[kd][k] = new Array(N).fill(null);
    return frames[kd][k];
  }
  function loadClip(kd, k, onEach) {
    const set = clipSet(kd, k);
    return new Promise((res) => {
      let next = 0, left = N, active = 0;
      const pump = () => {
        while (active < 8 && next < N) {
          const i = next++;
          if (set[i] && set[i].complete && set[i].naturalWidth) { left--; continue; }
          const im = new Image(); im.decoding = "async"; active++;
          const url = `film/k${k}/${kd}/${pad3(i)}.webp`;
          let tries = 0;
          const done = () => { active--; left--; set[i] = im; if (im.decode) im.decode().catch(() => {}); onEach && onEach(N - left); dirty = true; if (left <= 0) res(); else pump(); };
          im.onload = done;
          // a CDN hiccup (503) gets two more tries before the frame is skipped; the engine shows the nearest frame meanwhile
          im.onerror = () => { if (++tries <= 2) setTimeout(() => { im.src = url + "?r=" + tries; }, 500 * tries); else done(); };
          im.src = url;
        }
        if (left <= 0) res();
      };
      pump();
    });
  }
  function stillUrl(h) {
    if (portrait) return `img/w${h}-m.webp`;
    const s = (CAMS[h] ? CAMS[h].s : Math.max(W / 1920, Ht / 1080)) * (window.devicePixelRatio || 1);
    return `img/w${h}-${s > 0.75 ? 3840 : 1920}.webp`;   // the 4K master whenever the screen shows more than ~1440 px of it
  }
  function loadStill(url) {
    if (stills[url]) return stills[url].p;
    const im = new Image(); im.decoding = "async";
    im.p = new Promise((res) => {
      im.onload = () => { dirty = true; res(im); };
      im.onerror = () => { setTimeout(() => { if (stills[url] === im) delete stills[url]; }, 800); res(null); };
    });
    im.src = url; stills[url] = im;
    return im.p;
  }
  const ready = (im) => im && im.complete && im.naturalWidth > 0;

  // ---------- living hold loops ----------
  function makeVids() {
    const kd = kind();
    if (vidKind === kd) return;
    vidKind = kd;
    for (let h = 1; h <= 4; h++) {
      let v = vids[h];
      if (!v) {
        v = document.createElement("video");
        v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true;
        v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true"); v.tabIndex = -1;
        v.className = "loopsrc"; v.preload = h === 1 ? "auto" : "metadata";
        v.addEventListener("playing", () => { dirty = true; });
        stage.appendChild(v); vids[h] = v;
      }
      // hold 1 is the hero: the whole watch film (k1 + k2 + k3 + the finished watch), plays by itself from load, no scroll needed
      v.src = h === 1 ? `film/loop/hero-${kd}.mp4?v=1` : `film/loop/h${h}-${kd}.mp4`;
      v.loaded = false;
    }
  }
  function warmVids() { for (let h = 2; h <= 4; h++) { vids[h].preload = "auto"; vids[h].load(); } }
  const vReady = (v) => v && v.readyState >= 2 && !v.seeking && v.videoWidth > 0;
  function enterHold(h) {
    for (let k = 1; k <= 4; k++) { const v = vids[k]; if (v && k !== h && !v.paused) v.pause(); }
    liveHold = h;
    const v = vids[h];
    if (!v) return;
    // every loop starts on the frame the scrub just landed on (hold 1: the hero still; holds 2-4: the clip's last frame)
    try { v.currentTime = 0; } catch (e) {}
    const p = v.play(); if (p && p.catch) p.catch(() => {});
  }
  // autoplay refused (data saver, low-power mode): the hero film starts on the first touch, click or key
  const kick = () => { const v = vids[1]; if (liveHold === 1 && v && v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } };
  ["pointerdown", "touchstart", "keydown"].forEach((ev) => window.addEventListener(ev, kick, { passive: true }));
  // reduced motion: the play button on the hero's first frame turns motion on, and the hero film plays
  const heroPlay = document.querySelector(".hero-play");
  if (heroPlay) heroPlay.addEventListener("click", () => { if (H.dataset.motion === "off") $("motionBtn").click(); });
  function leaveHold() { if (liveHold && vids[liveHold]) vids[liveHold].pause(); liveHold = 0; }

  async function preload() {
    const kd = kind();
    makeVids();
    if (liveHold) enterHold(liveHold);
    loader.classList.remove("done");
    await loadClip(kd, 1, (n) => { const p = Math.round((n / N) * 100); ldN.textContent = p; ldBar.style.transform = `scaleX(${p / 100})`; });
    loader.classList.add("done");
    for (let h = 1; h <= 4; h++) await loadStill(stillUrl(h));
    warmVids();
    for (const k of [2, 3]) await loadClip(kd, k);
  }

  // ---------- drawing ----------
  // image space: x0 = the image's left edge in 1920 units, u = image pixels per 1920 unit
  function space(url) {
    if (url.includes("/loop/")) return url.includes("-m.mp4") ? { x0: 340, u: 960 / 1240 } : { x0: 0, u: 1 };
    if (url.includes("/m/")) return { x0: 340, u: 1 };
    if (url.includes("-m.webp")) return { x0: 340, u: 2 };
    if (url.includes("-3840")) return { x0: 0, u: 2 };
    return { x0: 0, u: 1 };
  }
  function paint(ctx, im, url, scale, cam) {
    const isV = im && im.tagName === "VIDEO";
    if (isV ? !vReady(im) : !ready(im)) return false;
    const iw = isV ? im.videoWidth : im.naturalWidth, ih = isV ? im.videoHeight : im.naturalHeight;
    const w = ctx.canvas.width, h = ctx.canvas.height, sp = space(url);
    const s = cam.s * scale, ox = cam.ox * scale, oy = cam.oy * scale;
    const dx = sp.x0 * s + ox, dy = oy, dw = (iw / sp.u) * s, dh = (ih / sp.u) * s;
    ctx.fillStyle = FIELD; ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(im, 0, 0, iw, ih, dx, dy, dw, dh);
    // where the frame ends inside the screen, it melts into the #0A0A0B field (frame edges only, never the whole photo)
    const FV = Math.min(140 * scale, dh * 0.14), FH = Math.min(180 * scale, dw * 0.12);
    const fade = (x0, y0, x1, y1, rx, ry, rw, rh) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, "rgba(10,10,11,1)"); g.addColorStop(0.45, "rgba(10,10,11,.55)"); g.addColorStop(1, "rgba(10,10,11,0)");
      ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh);
    };
    if (dy > 0.5) fade(0, dy, 0, dy + FV, 0, dy - 1, w, FV + 1);
    if (dy + dh < h - 0.5) fade(0, dy + dh, 0, dy + dh - FV, 0, dy + dh - FV, w, FV + 1);
    if (dx > 0.5) fade(dx, 0, dx + FH, 0, dx - 1, 0, FH + 1, h);
    if (dx + dw < w - 0.5) fade(dx + dw, 0, dx + dw - FH, 0, dx + dw - FH, 0, FH + 1, h);
    ctx.fillStyle = FIELD;
    if (dy > 0.5) ctx.fillRect(0, 0, w, dy);
    if (dy + dh < h - 0.5) ctx.fillRect(0, dy + dh, w, h - dy - dh);
    if (dx > 0.5) ctx.fillRect(0, 0, dx, h);
    if (dx + dw < w - 0.5) ctx.fillRect(dx + dw, 0, w - dx - dw, h);
    return true;
  }

  function placePoster() {
    const img = poster.querySelector("img"), c = CAMS[1];
    if (!img || !c) return;
    // the poster shows exactly what the canvas will draw at hold 1
    img.style.objectFit = "fill"; img.style.inset = "auto";
    const x0 = portrait ? 340 : 0, wu = portrait ? 1240 : 1920;
    img.style.left = (x0 * c.s + c.ox) + "px"; img.style.top = c.oy + "px";
    img.style.width = (wu * c.s) + "px"; img.style.height = (1080 * c.s) + "px";
    poster.classList.toggle("edged", c.s < Math.max(W / 1920, Ht / 1080) - 0.001 || portrait);
  }

  function resize() {
    buildSegs();
    W = stage.clientWidth; Ht = stage.clientHeight;
    buildCams();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    sdpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.width = Math.round(W * dpr); cv.height = Math.round(Ht * dpr);
    sv.width = Math.round(W * sdpr); sv.height = Math.round(Ht * sdpr);
    drawn = { k: 0, i: -1, kind: "" }; stillDrawn = ""; last = {}; dirty = true;
    placeText(); placePoster();
  }

  // headline column width: from the inline-start padding to the watch (computed from the hold's camera)
  function placeText() {
    const P = pad();
    stexts.style.setProperty("--pad", P + "px");
    document.querySelectorAll(".stext").forEach((el) => {
      const h = +el.dataset.h, c = CAMS[h];
      if (portrait) { el.style.width = ""; return; }
      const rs = SUBJ[h];
      const edge = !rtl() ? Math.min(...rs.map((r) => r[0] * c.s + c.ox)) : W - Math.max(...rs.map((r) => r[2] * c.s + c.ox));
      el.style.width = Math.max(220, Math.min(620, edge - P - 32)) + "px";
    });
  }

  // ---------- state ----------
  function progress() {
    const r = film.getBoundingClientRect();
    const scrollable = film.offsetHeight - stage.clientHeight;
    return clamp(-r.top / Math.max(1, scrollable), 0, 1) * total;
  }
  function stateAt(p) {
    let g = segs[segs.length - 1];
    for (const s of segs) { if (p < s.start + s.len) { g = s; break; } }
    const t = clamp((p - g.start) / g.len, 0, 1);
    const st = { hold: 0, still: 0, k: 1, i: 0, cam: CAMS[1], active: 1 };
    if (g.t === "hold") {
      st.hold = g.h; st.still = g.h; [st.k, st.i] = HOLDFRAME[g.h]; st.cam = CAMS[g.h]; st.active = g.h;
    } else {
      const e = smooth(t);
      st.k = g.k; st.i = Math.round(e * LAST); st.cam = camLerp(CAMS[g.a], CAMS[g.b], e); st.active = g.a;
    }
    return st;
  }
  function nearestReady(set, i) {
    if (!set) return -1;
    for (let d = 0; d < N; d++) {
      if (i - d >= 0 && ready(set[i - d])) return i - d;
      if (i + d < N && ready(set[i + d])) return i + d;
    }
    return -1;
  }

  // the playhead glides toward the scroll target (time-based easing), so a wheel notch never jumps frames
  let dirty = true, lastP = -1, gp = -1, lastT = 0;
  function frame(now) {
    if (!running) return;
    const target = progress();
    const dt = Math.min(100, Math.max(0, (now || 0) - lastT)); lastT = now || 0;
    if (gp < 0 || Math.abs(target - gp) > total * 0.5) gp = target;
    else gp += (target - gp) * (1 - Math.exp(-dt / 140));
    if (Math.abs(target - gp) < 0.02) gp = target;
    const p = gp;
    if (p !== lastP || dirty || liveHold) { lastP = p; update(stateAt(p), p); dirty = false; }
    requestAnimationFrame(frame);
  }

  function update(st, p) {
    const kd = kind();
    const set = frames[kd] && frames[kd][st.k];
    const idx = nearestReady(set, st.i);
    const camKey = st.cam.s.toFixed(4) + "," + st.cam.ox.toFixed(1) + "," + st.cam.oy.toFixed(1);
    if (idx >= 0 && (drawn.k !== st.k || drawn.i !== idx || drawn.kind !== kd || drawn.cam !== camKey)) {
      if (paint(cx, set[idx], `film/k${st.k}/${kd}/x`, dpr, st.cam)) { drawn = { k: st.k, i: idx, kind: kd, cam: camKey }; poster.classList.add("gone"); }
    }
    // at a hold the living loop plays on the still canvas, crossfading in over the matching scrub frame;
    // the 4K still covers the moments before the loop's first frame is ready
    if (st.still) {
      if (liveHold !== st.still) enterHold(st.still);
      const v = vids[st.still];
      let on = false;
      if (v && vReady(v) && !v.paused && v.currentTime > 0) {
        const vk = "v" + st.still + "|" + v.currentTime.toFixed(3) + "|" + camKey;
        on = vk === stillDrawn || paint(sx, v, `film/loop/h${st.still}-${kind()}.mp4`, sdpr, st.cam);
        if (on) stillDrawn = vk;
      }
      if (!on) {
        const url = stillUrl(st.still), im = stills[url];
        if (!ready(im)) loadStill(url);
        const key = url + "|" + camKey;
        if (ready(im) && stillDrawn !== key) { paint(sx, im, url, sdpr, st.cam); stillDrawn = key; }
        on = ready(im) && stillDrawn === key;
      }
      sv.classList.toggle("on", on);
    } else {
      if (liveHold) leaveHold();
      sv.classList.remove("on");
    }
    // progress line: fills through the whole film
    slFill.style.transform = `scaleY(${(p / total).toFixed(4)})`;
    // once the film starts to scroll away, its text goes too (it would otherwise slide up under the header)
    if (film.getBoundingClientRect().bottom < stage.clientHeight - 4) st.hold = 0;
    if (last.hold !== st.hold) {
      stexts.querySelectorAll(".stext").forEach((el) => el.classList.toggle("on", +el.dataset.h === st.hold));
    }
    if (last.active !== st.active) {
      slN.textContent = st.active + "/4";
      slName.innerHTML = window.I18N.t("st" + st.active);
      document.querySelectorAll("#slabel button").forEach((b) => {
        if (+b.dataset.h === st.active) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
      });
    }
    last = st;
  }

  // ---------- stage ticks ----------
  function buildTicks() {
    const ol = document.querySelector("#slabel ol");
    ol.innerHTML = "";
    for (let h = 1; h <= 4; h++) {
      const li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.dataset.h = h;
      const name = document.createElement("span"); name.innerHTML = window.I18N.t("st" + h);
      b.setAttribute("aria-label", window.I18N.t("stageGo", { n: h, name: name.textContent }));
      b.onclick = () => goHold(h);
      li.appendChild(b); ol.appendChild(li);
    }
  }
  function placeTicks() {
    document.querySelectorAll("#slabel li").forEach((li, i) => {
      const g = segs.find((s) => s.t === "hold" && s.h === i + 1);
      li.style.top = (((g.start + g.len * 0.5) / total) * 100).toFixed(2) + "%";
    });
  }
  function goHold(h) {
    const g = segs.find((s) => s.t === "hold" && s.h === h);
    const scrollable = film.offsetHeight - stage.clientHeight;
    const top = film.getBoundingClientRect().top + window.scrollY + ((g.start + g.len * 0.5) / total) * scrollable;
    window.scrollTo({ top, behavior: "smooth" });
  }

  let rz = 0, lastW = 0;
  function onResize() {
    clearTimeout(rz);
    rz = setTimeout(() => {
      // phones fire resize when the URL bar slides; only a width or orientation change re-lays the film
      const was = portrait;
      if (window.innerWidth === lastW && matchMedia("(orientation: portrait)").matches === was && Math.abs(stage.clientHeight - Ht) < 120) return;
      lastW = window.innerWidth;
      resize(); placeTicks(); if (was !== portrait) preload();
    }, 120);
  }

  function start() {
    if (H.dataset.motion === "off") return;
    if (!inited) {
      inited = true;
      buildTicks(); resize(); placeTicks(); lastW = window.innerWidth;
      // frames start after the page's load event, so they never hold back first paint, the poster or onload
      if (document.readyState === "complete") preload(); else window.addEventListener("load", () => preload(), { once: true });
      window.addEventListener("resize", onResize);
    }
    if (!running) { running = true; dirty = true; requestAnimationFrame(frame); }
  }
  function stop() { running = false; leaveHold(); }

  window.OrvaneFilm = {
    start, stop, goHold, stateAt,
    // for tests: which hold's loop is playing and where its playhead is
    loop() { const v = vids[liveHold]; return { hold: liveHold, t: v ? v.currentTime : -1, playing: !!(v && !v.paused), src: v ? v.currentSrc : "" }; },
    get segs() { return segs; }, get total() { return total; },
    // for tests: the watch rectangles of a hold in CSS pixels
    subject(h) { const c = CAMS[h]; return SUBJ[h].map((r) => ({ x1: r[0] * c.s + c.ox, y1: r[1] * c.s + c.oy, x2: r[2] * c.s + c.ox, y2: r[3] * c.s + c.oy, core: r[4] === 1 })); },
  };
})();
