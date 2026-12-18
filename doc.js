// Accessibility statement and privacy notice: wording from i18n.js; the contact email (admin "site settings") shows only when it is real.
(function () {
  const I = window.I18N, key = document.body.dataset.doc, DB = window.DB;
  const real = (e) => !!e && !/example\.|placeholder/i.test(e);
  I.apply();
  document.title = I.t(key + "_h") + " | ORVANE";
  function render(email) {
    const contact = real(email) ? I.t(key + "_contact", { email }) : I.t(key + "_nocontact");
    document.getElementById("docBody").innerHTML = I.t(key + "_body", { contact });
  }
  render(window.BRAND.email);
  fetch(`${DB.url}/rest/v1/settings?id=eq.1&select=data`, { headers: { apikey: DB.key, Authorization: "Bearer " + DB.key, "Accept-Profile": DB.schema } })
    .then((r) => (r.ok ? r.json() : null))
    .then((rows) => { const e = rows && rows[0] && rows[0].data && rows[0].data.email; if (real(e)) render(e); })
    .catch(() => {});
  const s = document.getElementById("langSel");
  s.value = I.lang; s.addEventListener("change", () => I.set(s.value));
})();
