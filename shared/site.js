// On jobzeta.com only: lets a job page's "Apply with Autofill" button open the employer's form, and shows how it's going.
// The page can ask for exactly one thing, and only from the applicant's own click. It is never given their details.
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
    if (m.type !== "OPEN" || typeof m.id !== "string" || m.id.length > 100) return;
    if (!navigator.userActivation?.isActive) return post({ type: "OPENED", id: m.id, ok: false, error: "Click the button to open the form." });
    const r = await chrome.runtime.sendMessage({ type: "SITE_OPEN", jobId: String(m.jobId ?? ""), url: String(m.url ?? "") }).catch(() => null);
    post({ type: "OPENED", id: m.id, ok: !!r?.ok, ...(r?.ok ? {} : { error: r?.error || "Reload this page and try again." }) });
  });
  chrome.runtime.onMessage.addListener((m) => {
    if (m?.type === "SITE_STATUS") post({ type: "STATUS", jobId: m.jobId, state: m.state, ...(m.filled != null && { filled: m.filled }), ...(m.needs != null && { needs: m.needs }) });
  });
  ready();
})();
