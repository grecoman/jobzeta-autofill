// The last look at a filled form, whatever built it: every required question that is still blank gets the "needs you"
// outline, even one the engine didn't recognise, and a blank optional one is told apart from it. Reads the page only.
(() => {
  const AAF = globalThis.AAF;
  if (!AAF.once("leftover")) return;
  const { visible, norm } = AAF;
  const STAR = /[*✱]|\(\s*required\s*\)/i;
  const SKIP = '[type=hidden], [type=submit], [type=button], [type=image], [type=reset], [type=search], [type=password], [role=search] *, nav *, footer *, [aria-hidden="true"], [aria-hidden="true"] *, [id*="captcha" i], [name*="captcha" i], [id^="ot-"], #onetrust-consent-sdk *, [class*="cookie" i] *';
  const words = (el) => (el?.innerText || "").replace(/\s+/g, " ").trim(), text = words;
  const isTrap = (el) => /^hp_|honeypot/i.test(`${el.name} ${el.id}`) || /\bleave (this )?(field |box )?(blank|empty)\b/i.test(`${el.getAttribute("aria-label") || ""} ${text(el.labels?.[0])}`);
  // The question's wrapper: as far up as no other question's control comes in.
  function wrapOf(group, all) {
    let c = group.length > 1 ? group[0].parentElement : group[0];
    while (c && !group.every((x) => c.contains(x))) c = c.parentElement;
    for (let i = 0; i < 7 && c?.parentElement && !c.parentElement.matches("form, body, main"); i++) {
      if (all.some((o) => !group.includes(o) && c.parentElement.contains(o))) break;
      c = c.parentElement;
    }
    return c;
  }
  const chosen = (el) => el.closest('[class*="control"]')?.querySelector('[class*="single-value"], [class*="singleValue"], [class*="multi-value"], [class*="multiValue"]');
  function blank(group, wrap) {
    const el = group[0];
    if (["radio", "checkbox"].includes(el.type)) return !group.some((x) => x.checked);
    // The other file's name (the cover letter's, once its box is redrawn) says nothing about this one.
    const others = (AAF.run?.files || []).filter((r) => r.input !== el && (/cover/i.test(`${el.id} ${el.name}`) ? r.what !== "cover letter" : r.what !== "resume")).map((r) => r.file.name);
    const text = (x) => others.reduce((t, n) => t.replaceAll(n, ""), words(x));
    if (el.type === "file") return !group.some((x) => x.files.length) && !/\.(pdf|docx?|rtf|txt|odt)\b/i.test(text(wrap)) && !/\.(pdf|docx?|rtf|txt|odt)\b/i.test(text(wrap.parentElement).slice(0, 400));
    return !String(el.value || "").trim() && !chosen(el);
  }
  const shown = (el) => visible(el) || ((el.type === "file" || el.type === "radio" || el.type === "checkbox") && visible(el.parentElement) && !!el.offsetParent !== !!el.hidden);

  // ---- Whatever kind of control it is: a question the applicant has touched, with nothing blank left in it, is answered.
  const touched = new WeakSet();
  function nowAnswered(c) {
    if (!touched.has(c)) return false;
    const all = [...(c.matches("input, select, textarea") ? [c] : c.querySelectorAll("input, select, textarea"))].filter((el) => !el.disabled && !el.matches(SKIP) && !isTrap(el));
    const files = all.filter((el) => el.type === "file"), rest = all.filter((el) => el.type !== "file" && shown(el)), done = new Set();
    // A file box may lose its input once it has the file: then its name is there instead.
    if (files.length ? blank(files, c) : !rest.length && !/\.(pdf|docx?|rtf|txt|odt)\b/i.test(words(c)) && !c.querySelector('[class*="single-value"], [class*="singleValue"]')) return false;
    return rest.every((el) => {
      if (done.has(el)) return true;
      const group = ["radio", "checkbox"].includes(el.type) && el.name ? rest.filter((x) => x.type === el.type && x.name === el.name) : [el];
      group.forEach((x) => done.add(x));
      return !blank(group, c);
    });
  }
  AAF.settleTouched = () => { for (const c of document.querySelectorAll(AAF.OPEN)) if (nowAnswered(c)) AAF.unmark(c); };
  const later = new Map();
  for (const type of ["change", "focusout", "click", "drop"]) document.addEventListener(type, (e) => {
    const c = AAF.trustedEvent?.(e) && !AAF.filling && e.target.closest?.(AAF.OPEN);
    if (!c || AAF.isOwnUI?.(e.target)) return;
    touched.add(c);
    if (type === "click") return; // opening it: judged when they leave it, change it, or press Show
    for (const t of later.get(c) || []) clearTimeout(t);
    // Ticks in a group settle first; an upload takes its time to show.
    const waits = e.target.type === "file" || type === "drop" ? [800, 4000, 12000] : e.target.type === "checkbox" ? [2000] : [500];
    later.set(c, waits.map((ms) => setTimeout(() => { if (!AAF.filling && c.matches(AAF.OPEN) && nowAnswered(c)) AAF.unmark(c); }, ms)));
  }, true);

  // A file the applicant has to attach, even where the form calls it optional. box: where (none: nowhere to outline).
  // unsure: the form may have it without showing it.
  AAF.missing = (what, box, unsure = false) => {
    (AAF.run.missing ||= new Map()).set(what, { what, box, unsure });
    if (box) (AAF.run.lost ||= new Set()).add(box);
  };
  // Marks what was missed and returns { optional }: how many blank questions the form itself says are optional.
  AAF.lastLook = (adapter, { stopped } = {}) => {
    if (!adapter.isFormPage()) return { optional: 0 };
    const all = [...document.querySelectorAll("input, select, textarea")].filter((el) => !el.disabled && !el.matches(SKIP) && !AAF.isOwnUI?.(el) && !isTrap(el) && shown(el));
    const known = adapter.discoverFields().filter((f) => f.type);
    const seen = new Set();
    let required = 0;
    for (const el of all) {
      if (seen.has(el)) continue;
      const f = known.find((x) => x.group?.includes(el) || x.ctrl === el);
      const group = f?.group?.length ? f.group.filter((x) => x.matches?.("input, select, textarea")) : ["radio", "checkbox"].includes(el.type) && el.name ? all.filter((x) => x.type === el.type && x.name === el.name) : [el];
      if (!group.length) continue;
      for (const x of group) seen.add(x);
      const wrap = wrapOf(group, all);
      if (!wrap) continue;
      const label = text(el.labels?.[0]) || el.getAttribute("aria-label") || "";
      const words = text(wrap);
      const must = f?.required || group.some((x) => x.required || x.getAttribute("aria-required") === "true") || STAR.test(label) || (words.length < 300 && STAR.test(words));
      if (!must) continue;
      required++;
      if (el.type === "file" && adapter.name === "icims") continue; // its resume on file is not shown beside the box (adapters/icims.js decides)
      const ai = wrap.closest('[data-wdaf="honesty"]') || wrap.querySelector('[data-wdaf="honesty"]');
      if (ai && blank(group, wrap)) ai.dataset.wdafMust = "1";
      if (stopped || wrap.closest("[data-wdaf]") || wrap.querySelector("[data-wdaf]") || (f && (f.c.closest("[data-wdaf]") || adapter.isFilled(f))) || !blank(group, wrap)) continue;
      AAF.dbg(`last look: a required question is still blank, left for you: ${(label || words).slice(0, 80)}`);
      AAF.mark({ c: f?.c?.isConnected ? f.c : wrap }, "needs");
    }
    // On a form that says which questions are required, a blank one without that sign is the applicant's choice.
    let optional = 0;
    if (required >= 2) for (const c of document.querySelectorAll('[data-wdaf="needs"]')) {
      if (AAF.run?.lost?.has(c)) continue;
      const f = known.find((x) => x.c === c);
      const inside = [...c.querySelectorAll("input, select, textarea, [aria-required]")];
      if (f?.required || STAR.test(text(c).slice(0, 600)) || inside.some((x) => x.required || x.getAttribute("aria-required") === "true") || [...c.querySelectorAll('[class*="asterisk"]')].some(visible)) continue;
      AAF.mark({ c }, "optional");
      optional++;
    }
    return { optional };
  };
})();
