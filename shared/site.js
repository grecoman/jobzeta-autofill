// On jobzeta.com only: opens an employer's form for "Apply with Autofill" (OPEN), several one after another (OPEN_ALL), or
// brings one back to the front (SHOW), and tells the page how each is going. Only from the applicant's own click. The page
// is never given their details.
(() => {
  if (window.top !== window || globalThis.__jzSite) return;
  globalThis.__jzSite = true;
  const version = chrome.runtime.getManifest().version;
  const post = (m) => window.postMessage({ source: "jobzeta-autofill", v: 1, ...m }, location.origin);
  const ready = () => { document.documentElement.dataset.jobzetaAutofill = version; post({ type: "READY", version }); };
  window.addEventListener("message", async (e) => {
    const m = e.data;
    if (e.source !== window || e.origin !== location.origin || m?.source !== "jobzeta-site" || m.v !== 1) return;
    if (m.type === "PING") return ready();
    if (!["OPEN", "OPEN_ALL", "SHOW"].includes(m.type) || typeof m.id !== "string" || m.id.length > 100) return;
    // A form shown on this page itself opens no tab, so it may follow a click by a while (the resume was being tailored).
    const embed = m.type === "OPEN" && m.embed === true;
    if (!embed && !navigator.userActivation?.isActive) return post({ type: "OPENED", id: m.id, ok: false, error: "Click the button to open the form." });
    const job = (j) => ({ jobId: String(j?.jobId ?? ""), url: String(j?.url ?? ""), company: String(j?.company ?? "").slice(0, 80) });
    const ask = m.type === "OPEN_ALL" ? { type: "SITE_OPEN_ALL", jobs: (Array.isArray(m.jobs) ? m.jobs : []).slice(0, 10).map(job) } : { type: m.type === "SHOW" ? "SITE_SHOW" : "SITE_OPEN", ...job(m), ...(embed && { embed }) };
    const r = await chrome.runtime.sendMessage(ask).catch(() => null);
    post({ type: "OPENED", id: m.id, ok: !!r?.ok, ...(r?.ok ? r.url && { url: r.url } : { error: r?.error || "Reload this page and try again." }) });
  });
  chrome.runtime.onMessage.addListener((m) => {
    if (m?.type === "SITE_STATUS") post({ type: "STATUS", jobId: m.jobId, state: m.state, ...(m.filled != null && { filled: m.filled }), ...(m.needs != null && { needs: m.needs }), ...(m.error && { error: m.error }), ...(m.closed && { closed: true }) });
  });
  ready();
})();
