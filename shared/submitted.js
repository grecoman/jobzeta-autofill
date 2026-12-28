// Your own submit. A trusted click on the form's submit button only starts watching; nothing counts until the site itself
// says the application went through: its confirmation address, or a sentence like "Thank you for applying" that wasn't
// there before the click. It reads the page and never clicks, delays or blocks anything. Adapted from Application Autofill.
(() => {
  const AAF = globalThis.AAF;
  if (!AAF.once("submitted")) return;
  const { norm, visible } = AAF, H = globalThis.JZ_HOSTS;
  const KEY = "jz-autofill-submit", ARM_MS = 10 * 60e3, docId = `${Date.now()}-${Math.random()}`;
  const get = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch { return null; } };
  const put = (v) => { try { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); } catch {} };
  const here = () => globalThis.AAF_TEST_URL || location.href;
  let filled = false;

  function confirmations() {
    const out = new Set();
    for (const l of (document.body?.innerText || "").split("\n")) { const s = H.confirmText(l); if (s) out.add(s); }
    for (const el of document.querySelectorAll('h1, h2, h3, h4, [role="heading"], [role="alert"], [role="status"], [role="dialog"], [role="alertdialog"]')) {
      if (el.closest('table, ul, ol, [role="table"], [role="grid"], [role="list"]') || !visible(el)) continue;
      const s = H.confirmText(el.innerText, { short: true });
      if (s) out.add(s);
    }
    return [...out];
  }
  function confirmed(a) {
    if (H.thanksPage(here())) return true;
    const seen = confirmations();
    if (a.doc === docId) return seen.some((x) => !a.had.includes(x));
    return seen.length > 0 && !AAF.adapter.isFormPage(); // a new page: the form must be gone (a rejected submit shows it again)
  }
  let timer = 0, sending = false;
  async function check() {
    const a = get();
    if (sending) return;
    if (!a || !AAF.alive() || Date.now() - a.at > ARM_MS) { clearInterval(timer); timer = 0; if (a) put(null); return; }
    if (!confirmed(a)) return;
    sending = true;
    const r = await chrome.runtime.sendMessage({ type: "SUBMITTED" }).catch(() => null);
    sending = false;
    if (!r) return; // the worker was restarting: the next check tries again
    put(null);
    if (r.marked) AAF.toast("Marked as applied on Jobzeta ✓", 6000);
  }
  const poll = () => (timer ||= setInterval(check, 1500));
  const NOT_SUBMIT = /^(next|continue|save\b.*|back|previous|search|cancel|upload|attach|remove|add\b.*|delete|edit|log ?in|sign ?in|sign ?up|create (an )?account|close)$/;
  function arm(el) {
    const b = el?.closest?.('button, input[type="submit"], input[type="button"], [role="button"]');
    if (!filled || AAF.filling || !AAF.adapter.isFormPage() || (b && NOT_SUBMIT.test(norm(b.innerText || b.value || "")))) return;
    AAF.rememberGiven?.(AAF.adapter);
    put({ at: Date.now(), doc: docId, had: confirmations() });
    poll();
  }
  AAF.armSubmission = arm; // the applicant's Submit on Jobzeta (shared/mirror.js)
  // Looks now: true once the site has confirmed it.
  AAF.checkSubmission = async () => { const was = !!get(); await check(); return was && !get(); };
  AAF.noteFill = (stats) => { filled ||= stats.filled + stats.kept > 0; };
  AAF.watchSubmission = () => {
    document.addEventListener("click", (e) => { if (AAF.trustedEvent(e) && AAF.isSubmitControl(e.target)) arm(e.target); }, true);
    document.addEventListener("submit", (e) => { if (AAF.trustedEvent(e)) arm(e.submitter); }, true);
    if (get()) { check(); poll(); }
  };
})();
