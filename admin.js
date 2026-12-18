// ORVANE admin: Google sign-in (LumOriUriya only), dials (orvane.variants) with image upload, viewing requests (read), site settings.
(function () {
  const ADMIN_EMAIL = "lumoriuriya@gmail.com";
  const SCHEMA = window.DB.schema, BUCKET = "orvane";
  const sb = window.supabase.createClient(window.DB.url, window.DB.key);
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ils = (n) => "₪" + Number(n).toLocaleString("he-IL");
  const L = ["he", "en", "ru", "ar"];
  const imgUrl = (v) => (/^w\d$/.test(v || "") ? `img/${v}-1920.webp` : v || "");
  const variants = () => sb.schema(SCHEMA).from("variants");
  let rows = [], editing = null, newImage = null;

  function toast(t) {
    const el = $("toast"); el.textContent = t; el.classList.add("show");
    clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 2200);
  }

  // ---------- auth ----------
  async function route() {
    const { data } = await sb.auth.getSession();
    const email = data.session?.user?.email?.toLowerCase();
    if (email && email !== ADMIN_EMAIL) {
      await sb.auth.signOut();
      $("loginMsg").textContent = `${email} לא מורשה לניהול האתר.`;
      return route();
    }
    $("loginView").hidden = !!email;
    $("appView").hidden = !email;
    if (email) load();
  }
  $("googleBtn").onclick = async () => {
    $("loginMsg").textContent = "";
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: location.origin + location.pathname, queryParams: { login_hint: ADMIN_EMAIL, prompt: "select_account" } },
    });
    if (error) $("loginMsg").textContent = error.message;
  };
  $("logoutBtn").onclick = async () => { await sb.auth.signOut(); route(); };

  // ---------- tabs ----------
  document.querySelector(".tabs").onclick = (e) => {
    const b = e.target.closest("[data-tab]"); if (!b) return;
    document.querySelectorAll(".tabs [data-tab]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
    $("productsTab").hidden = b.dataset.tab !== "products";
    $("resTab").hidden = b.dataset.tab !== "res";
    if (b.dataset.tab === "res") loadRes(); else load();
  };

  // ---------- dials ----------
  async function load() {
    $("list").innerHTML = `<p class="empty">טוען…</p>`;
    const { data, error } = await variants().select("*").order("sort");
    if (error) { $("list").innerHTML = `<p class="empty">שגיאה בטעינה: ${esc(error.message)}. צריך להריץ את supabase/setup.sql ולהוסיף את orvane ל־Exposed schemas.</p>`; return; }
    rows = data;
    $("countLine").textContent = `${rows.length} חוגות, ${rows.filter((r) => r.available).length} מוצגות באתר`;
    $("listStatus").textContent = $("countLine").textContent;
    $("list").innerHTML = !rows.length ? `<p class="empty">אין עדיין חוגות. לחצו על "חוגה חדשה".</p>` : rows.map((r) => `
      <button type="button" class="item${r.available ? "" : " is-off"}" data-id="${r.id}" aria-label="עריכת ${esc(r.name?.he || r.slug)}">
        <span class="item-media"><img src="${esc(imgUrl(r.image))}" alt="" loading="lazy" /></span>
        <span class="item-body">
          <span class="item-cat">${r.available ? "מוצגת" : "מוסתרת"}</span>
          <b><span class="sw-prev" style="background:${esc(r.dial_hex)}"></span>${esc(r.name?.he || r.slug)}</b>
          <small>${esc(r.strap?.he || "")}</small>
          <span class="price">${ils(r.price)}</span>
        </span>
      </button>`).join("");
  }
  $("list").onclick = (e) => { const it = e.target.closest(".item"); if (it) openEdit(rows.find((r) => r.id === +it.dataset.id)); };

  function openEdit(r) {
    editing = r || null; newImage = null; $("f_file").value = "";
    $("editTitle").textContent = r ? "עריכת חוגה" : "חוגה חדשה";
    const d = r || { slug: "", price: 38500, sort: (rows.at(-1)?.sort || 0) + 1, name: {}, strap: {}, dial_hex: "#BFD3E0", text_hex: "#BFD3E0", image: "", available: true };
    $("f_slug").value = d.slug; $("f_price").value = d.price; $("f_sort").value = d.sort ?? 0;
    $("f_dial").value = d.dial_hex || "#BFD3E0"; $("f_text").value = d.text_hex || d.dial_hex || "#BFD3E0";
    L.forEach((l) => { $("f_name_" + l).value = d.name?.[l] || ""; $("f_strap_" + l).value = d.strap?.[l] || ""; });
    $("f_available").checked = !!d.available;
    $("f_thumb").src = imgUrl(d.image); $("f_thumb").dataset.image = d.image || "";
    $("deleteBtn").hidden = !r; $("editMsg").textContent = "";
    $("editDlg").showModal();
  }
  $("f_file").onchange = () => { const f = $("f_file").files[0]; if (f) { newImage = f; $("f_thumb").src = URL.createObjectURL(f); } };
  $("addBtn").onclick = () => openEdit(null);
  $("cancelBtn").onclick = () => $("editDlg").close();
  $("editForm").onsubmit = async (e) => {
    e.preventDefault();
    const btn = $("saveBtn"); btn.disabled = true; $("editMsg").textContent = "";
    try {
      const slug = $("f_slug").value.trim().toLowerCase();
      if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("מזהה: אותיות באנגלית, ספרות ומקף בלבד");
      let image = $("f_thumb").dataset.image || "";
      if (newImage) {
        const path = `variants/${slug}-${Date.now()}.${(newImage.name.split(".").pop() || "webp").toLowerCase()}`;
        const up = await sb.storage.from(BUCKET).upload(path, newImage, { upsert: true, contentType: newImage.type });
        if (up.error) throw up.error;
        image = sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      }
      const name = {}, strap = {};
      L.forEach((l) => { name[l] = $("f_name_" + l).value.trim(); strap[l] = $("f_strap_" + l).value.trim(); });
      const rec = {
        slug, price: Math.round(+$("f_price").value || 0), sort: Math.round(+$("f_sort").value || 0),
        dial_hex: $("f_dial").value, text_hex: $("f_text").value, name, strap, image,
        available: $("f_available").checked, updated_at: new Date().toISOString(),
      };
      const { error } = editing ? await variants().update(rec).eq("id", editing.id) : await variants().insert(rec);
      if (error) throw error;
      $("editDlg").close(); toast("נשמר, מופיע באתר"); load();
    } catch (err) { $("editMsg").textContent = err.message || String(err); }
    finally { btn.disabled = false; }
  };
  $("deleteBtn").onclick = async () => {
    if (!editing || !confirm(`למחוק את החוגה ${editing.name?.he || editing.slug}?`)) return;
    const { error } = await variants().delete().eq("id", editing.id);
    if (error) { $("editMsg").textContent = error.message; return; }
    $("editDlg").close(); toast("נמחק"); load();
  };

  // ---------- viewing requests (read only for the admin; anon can only insert) ----------
  async function loadRes() {
    $("resList").innerHTML = `<p class="empty">טוען…</p>`;
    const { data, error } = await sb.schema(SCHEMA).from("viewings").select("*").order("created_at", { ascending: false }).limit(500);
    if (error) { $("resList").innerHTML = `<p class="empty">שגיאה בטעינה: ${esc(error.message)}</p>`; return; }
    $("resCount").textContent = `${data.length} בקשות`;
    $("resList").innerHTML = !data.length ? `<p class="empty">עוד אין בקשות צפייה.</p>` : data.map((r) => `
      <article class="res-row">
        <p><b>${esc(r.name)}</b></p>
        <p dir="ltr"><a class="link" href="mailto:${esc(r.email)}">${esc(r.email)}</a></p>
        <p>${esc(r.dial)}${r.preferred_date ? ` · <time datetime="${esc(r.preferred_date)}">${esc(r.preferred_date)}</time>` : ""}</p>
        <p><time datetime="${esc(r.created_at)}">${new Date(r.created_at).toLocaleString("he-IL")}</time> <span class="muted">(${esc(r.lang || "")})</span></p>
        ${r.note ? `<p class="msg-t">${esc(r.note)}</p>` : ""}
      </article>`).join("");
  }

  // ---------- site settings ----------
  const settings = () => sb.schema(SCHEMA).from("settings");
  let sData = {};
  $("settingsBtn").onclick = async () => {
    $("setMsg").textContent = "טוען…";
    const { data, error } = await settings().select("data").eq("id", 1).maybeSingle();
    $("setMsg").textContent = error ? "טבלת ההגדרות עוד לא קיימת: צריך להריץ את supabase/setup.sql" : "";
    sData = data?.data || {};
    $("s_email").value = sData.email || "";
    $("setDlg").showModal();
  };
  $("setCancel").onclick = () => $("setDlg").close();
  $("setForm").onsubmit = async (e) => {
    e.preventDefault();
    const btn = $("setSave"); btn.disabled = true; $("setMsg").textContent = "";
    try {
      const d = { ...sData, email: $("s_email").value.trim() };
      const { error } = await settings().upsert({ id: 1, data: d, updated_at: new Date().toISOString() });
      if (error) throw error;
      $("setDlg").close(); toast("נשמר, מופיע באתר");
    } catch (err) { $("setMsg").textContent = err.message || String(err); }
    finally { btn.disabled = false; }
  };

  sb.auth.onAuthStateChange(() => {});
  route();
})();
