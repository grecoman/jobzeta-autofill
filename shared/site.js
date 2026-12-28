// On jobzeta.com only: opens an employer's form for "Apply with Autofill" (OPEN), several one after another (OPEN_ALL), or
// brings one back to the front (SHOW), and tells the page how each is going. Only from the applicant's own click. The page
// gets a form's questions and answers only for one it opened to review here (shared/mirror.js).
(() => {
  if (window.top !== window || globalThis.__jzSite) return;
  globalThis.__jzSite = true;
  let pressed = 0;
  const version = chrome.runtime.getManifest().version;
  const post = (m) => window.postMessage({ source: "jobzeta-autofill", v: 1, ...m }, location.origin);
  const ready = () => { document.documentElement.dataset.jobzetaAutofill = version; post({ type: "READY", version }); };
  window.addEventListener("message", async (e) => {
    const m = e.data;
    if (e.source !== window || e.origin !== location.origin || m?.source !== "jobzeta-site" || m.v !== 1) return;
    if (m.type === "PING") return ready();
    // Their press on Submit, noted as it happens: the answers they gave just before it go into the form first.
    if (m.type === "PRESSED") { if (navigator.userActivation?.isActive) pressed = Date.now(); return; }
    if (m.type === "ACT" && typeof m.id === "string" && m.id.length <= 100 && ["read", "set", "options", "submit"].includes(m.act)) {
      // Only ever from a press of theirs, just now.
      const just = Date.now() - pressed < 60000;
      if (m.act === "submit") pressed = 0; // one press, one submit
      if (m.act === "submit" && !just) return post({ type: "ACTED", id: m.id, ok: false, error: "Press Submit again." });
      const r = await chrome.runtime.sendMessage({ type: "SITE_ACT", jobId: String(m.jobId ?? ""), act: m.act, key: String(m.key ?? ""), term: String(m.term ?? "").slice(0, 200), values: (Array.isArray(m.values) ? m.values : []).slice(0, 80).map((v) => String(v).slice(0, 20000)) }).catch(() => null);
      return post({ type: "ACTED", id: m.id, ...(r || { ok: false, error: "Reload this page and try again." }) });
    }
    if (!["OPEN", "OPEN_ALL", "SHOW", "ALLOW"].includes(m.type) || typeof m.id !== "string" || m.id.length > 100) return;
    // One that opens behind this page takes them nowhere, so it may follow a click by a while (the resume was being tailored).
    const review = m.type === "OPEN" && m.review === true, allow = m.type === "ALLOW";
    if (!review && !navigator.userActivation?.isActive) return post({ type: "OPENED", id: m.id, ok: false, error: "Click the button to open the form." });
    const job = (j) => ({ jobId: String(j?.jobId ?? ""), url: String(j?.url ?? ""), company: String(j?.company ?? "").slice(0, 80), ...(typeof j?.system === "string" && { system: j.system.slice(0, 40) }) });
    const ask = m.type === "OPEN_ALL" ? { type: "SITE_OPEN_ALL", jobs: (Array.isArray(m.jobs) ? m.jobs : []).slice(0, 10).map(job) } : { type: m.type === "SHOW" ? "SITE_SHOW" : allow ? "SITE_ALLOW" : "SITE_OPEN", ...job(m), ...((review || (allow && m.review === true)) && { review: true }) };
    const r = await chrome.runtime.sendMessage(ask).catch(() => null);
    post({ type: "OPENED", id: m.id, ok: !!r?.ok, ...(r?.ok ? r.review && { review: true } : { error: r?.error || "Reload this page and try again." }) });
  });
  chrome.runtime.onMessage.addListener((m) => {
    if (m?.type === "SITE_FORM") post({ type: "FORM", jobId: m.jobId, form: m.form });
    if (m?.type === "SITE_FILL") post({ type: "FILL", jobId: m.jobId, fill: m.fill });
    if (m?.type === "SITE_STATUS") post({ type: "STATUS", jobId: m.jobId, state: m.state, ...(m.filled != null && { filled: m.filled }), ...(m.needs != null && { needs: m.needs }), ...(m.error && { error: m.error }), ...(m.closed && { closed: true }), ...(m.allow && { allow: m.allow }) });
  });
  ready();
})();
