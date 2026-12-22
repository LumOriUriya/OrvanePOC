// ORVANE film chapters: four plain sections (video + text), no scroll scrubbing. The stage label at the inline end
// counts the chapter on screen, its ticks jump to a chapter, its 1px line fills as the chapters pass.
// Videos are run by vplay.js; start/stop follow the site's motion toggle.
(function () {
  const $ = (id) => document.getElementById(id);
  const film = document.querySelector(".film");
  const chs = Array.prototype.slice.call(document.querySelectorAll(".ch"));
  const slN = $("slN"), slName = $("slName"), slFill = $("slFill");
  let active = 0;

  function buildTicks() {
    const ol = document.querySelector("#slabel ol");
    ol.innerHTML = "";
    chs.forEach((ch, i) => {
      const h = i + 1, li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.dataset.h = h;
      const name = document.createElement("span"); name.innerHTML = window.I18N.t("st" + h);
      b.setAttribute("aria-label", window.I18N.t("stageGo", { n: h, name: name.textContent }));
      b.onclick = () => goHold(h);
      li.style.top = (((i + 0.5) / chs.length) * 100).toFixed(2) + "%";
      li.appendChild(b); ol.appendChild(li);
    });
  }
  function goHold(h) {
    const ch = chs[h - 1]; if (!ch) return;
    const reduce = document.documentElement.dataset.motion === "off";
    window.scrollTo({ top: ch.getBoundingClientRect().top + window.scrollY, behavior: reduce ? "auto" : "smooth" });
  }
  function setActive(h) {
    if (h === active) return;
    active = h;
    slN.textContent = h + "/4";
    slName.innerHTML = window.I18N.t("st" + h);
    document.querySelectorAll("#slabel button").forEach((b) => {
      if (+b.dataset.h === h) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
    });
  }
  function onScroll() {
    const r = film.getBoundingClientRect(), vh = window.innerHeight;
    const p = Math.max(0, Math.min(1, (vh * 0.5 - r.top) / Math.max(1, r.height)));
    slFill.style.transform = `scaleY(${p.toFixed(4)})`;
    let h = 1;
    chs.forEach((ch, i) => { if (ch.getBoundingClientRect().top <= vh * 0.5) h = i + 1; });
    setActive(h);
  }
  // motion off: the play button on the hero's poster turns motion on, and the hero film plays
  const heroPlay = document.querySelector(".hero-play");
  if (heroPlay) heroPlay.addEventListener("click", () => { if (document.documentElement.dataset.motion === "off") $("motionBtn").click(); });
  buildTicks();
  setActive(1);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);

  window.OrvaneFilm = {
    start() { if (window.VPlay) window.VPlay.sync(); },
    stop() { if (window.VPlay) window.VPlay.sync(); },
    goHold,
  };
})();
