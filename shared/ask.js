// What the rules couldn't place, answered from the applicant's own details by Jobzeta (POST /api/extension/answers): each
// employer words and lays out its questions differently. Only the questions still blank are sent, never what's typed on
// the page. Every answer is outlined to check. Anything only the applicant can say is held back here, and again there.
(() => {
  const AAF = globalThis.AAF;
  if (!AAF.once("ask")) return;
  const { dbg, visible, setField, mark, unmark } = AAF;
  const R = globalThis.AAF_QUESTION_RULES;
  const TYPES = new Set(["text", "textarea", "radio", "dropdown", "checkgroup"]);
  const words = (el) => (el?.innerText || "").replace(/\s+/g, " ").trim();
  // A label that says nothing by itself ("3. Questions", "Select...", none): the text around the field goes along.
  const VAGUE = /^(\d+[.)]?\s*)?(questions?|select( an option)?|choose( one)?|please select|answer|input|text|field|other)?[\s.:…*]*$/i;

  // Criminal, medical and legal history. The server refuses these too (THEIRS in src/lib/extension/answers.ts).
  const PERSONAL = /\b(convict\w*|felon\w*|misdemeano\w*|criminal|arrest\w*|probation|legal proceedings|bankrupt\w*|bond(ing|ed)?|medical|disabilit\w*|disabled|(?<!personal )injur\w*|illness|disease|vaccin\w*|covid|pregnan\w*|colou?r ?blind|smok\w*|tobacco|drugs?)\b/i;
  function theirs(f, target) {
    const q = `${f.label || ""} ${f.desc || ""}`, n = f.nl || "";
    if (target === AAF.ATTEST) return "agreement";
    if (AAF.isSensitive(f)) return "private";
    const S = AAF.scope;
    if (S.signs(f.label)) return "agreement";
    if (S.KNOWS.test(n) || S.FAMILY.test(n)) return "who they know, or family";
    if (f.theirs || target?.theirs) return "work rights in another country";
    if (R.ATTEST_Q.test(n) || /\b(consent|e ?signature|signature)\b/.test(n)) return "agreement";
    if (AAF.isRelationshipQ(q) || /\brefer(s|red|ral|rals|rer|ring)?\b/.test(R.norm(String(f.label || "").replace(/\([^)?]*\b(etc|linkedin|indeed|job board)\b[^)?]*\)/gi, " ")))) return "who they know there";
    if (R.APPLIED_BEFORE.test(n)) return "applied before";
    if (R.eeoAsks(n, f.type)) return "demographic";
    if (PERSONAL.test(q)) return "personal";
    if (R.AI_POLICY.test(`${n} ${f.desc || ""}`) || R.aiUsageQuestion?.(q) || R.TRAP_Q.test(R.norm(q))) return "about AI";
    return "";
  }

  // Questions the rules left open on this page, by type and label. When the applicant sends the step on (their own Submit or
  // Next), the ones they answered or changed themselves go to Jobzeta, which keeps what another form may ask again.
  const left = new Map();
  AAF.rememberGiven = (A) => {
    if (!left.size || AAF.filling || !AAF.alive()) return;
    const answers = [];
    for (const f of A.discoverFields()) {
      const q = left.get(`${f.type}|${String(f.label || "").slice(0, 1200)}`);
      if (!q || !f.c?.isConnected || !A.isFilled(f) || AAF.ours(f) || theirs(f)) continue;
      const v = String(A.learnValue?.(f) ?? A.currentValue?.(f) ?? "").trim();
      const values = (f.type === "checkgroup" ? v.split(" | ") : [v]).map((x) => x.trim()).filter(Boolean);
      if (values.length && values.every((x) => x.length <= 2000)) answers.push({ label: q.label, type: q.type, ...(q.options && { options: q.options }), values: values.slice(0, 40) });
    }
    if (answers.length) chrome.runtime.sendMessage({ type: "JOBZETA_REMEMBER", answers: answers.slice(0, 60) }).catch(() => {});
  };

  // What this run has asked already, and the answers on their way.
  let run = null, before = new Set(), coming = [];
  const once = (f) => `${f.type}|${f.id}|${f.nl}`;
  // The questions still open and not asked yet, sent off. `targetOf(f)`: what the rules said about the field.
  async function ask(A, targetOf) {
    if (run !== AAF.run) { run = AAF.run; before = new Set(); coming = []; }
    const open = A.discoverFields().filter((f) => TYPES.has(f.type) && f.c?.isConnected && visible(f.c) && !A.isFilled(f) && !A.isDisabled?.(f) && !A.isSectionField(f) &&
      !f.notMine && !before.has(once(f)) && !["trap", "honesty"].includes(f.c.dataset.wdaf) && (f.required || f.c.dataset.wdaf === "needs"));
    if (!open.length) return;
    // An employer who wants no AI writing gets none: short facts only.
    const ownWords = R.AI_POLICY.test(R.norm(A.formText?.() || ""));
    const asked = [];
    for (const f of open.slice(0, 60)) {
      before.add(once(f));
      const why = theirs(f, targetOf(f)) || (ownWords && f.type === "textarea" ? "their own writing" : "");
      if (why) { dbg(`left for you (${why}): ${(f.label || "").slice(0, 80)}`); continue; }
      const q = { id: asked.length, label: String(f.label || "").slice(0, 1200), type: f.type };
      if (VAGUE.test(q.label)) { const near = words(f.c).slice(0, 400) || words(f.c.parentElement).slice(0, 400); if (near) q.near = near; else continue; }
      if (["radio", "dropdown", "checkgroup"].includes(f.type)) {
        q.options = ((await A.readOptions?.(f)) || []).map((o) => String(o).trim().slice(0, 300)).filter((o) => o && !/^(select|choose|please select)\b.{0,20}$|^-+$/i.test(o)).slice(0, 80);
        if (!q.options.length) continue;
        AAF.keepOptions?.(f, q.options);
      }
      asked.push({ f, q });
    }
    if (!asked.length) return;
    // Theirs to answer if this doesn't: what they put there is worth keeping (AAF.rememberGiven).
    for (const { q } of asked) if (!q.near) left.set(`${q.type}|${q.label}`, q);
    dbg(`asking Jobzeta about ${asked.length} question${asked.length === 1 ? "" : "s"} the rules don't cover`);
    coming.push({ asked, reply: chrome.runtime.sendMessage({ type: "JOBZETA_ANSWERS", questions: asked.map((x) => x.q) }).catch(() => null) });
  }
  AAF.askEarly = ask;
  // Fills what it can and returns how many.
  AAF.askJobzeta = async (A, targetOf, stats) => {
    await ask(A, targetOf);
    let n = 0;
    for (const c of coming.splice(0)) n += await fill(A, c, stats);
    return n;
  };
  async function fill(A, { asked, reply }, stats) {
    const r = await AAF.untilCancel(reply);
    AAF.checkStop();
    let n = 0;
    for (const a of r?.answers || []) {
      const x = asked[a.id];
      if (!x || !Array.isArray(a.values) || !a.values.length) continue;
      const f = x.f.c.isConnected ? x.f : A.discoverFields().find((y) => y.id === x.f.id && y.nl === x.f.nl && y.type === x.f.type);
      if (!f || A.isFilled(f)) continue; // they answered it meanwhile
      // A date in the form's own format: a masked box turned 2027-02-01 into 02/02/7020 (Workable).
      const day = f.type === "text" && String(a.values[0]).match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (day) a.values = [AAF.startText(f, { year: +day[1], month: +day[2], day: +day[3] })];
      // A box for a whole date takes nothing less ("August 2027" became "2d mon 0yyy" in BambooHR's).
      else if (f.type === "text" && /^\W*(dd|mm|yyyy)\W+(dd|mm|mon|month)\W+(dd|yyyy|yy)\W*$/i.test(f.ctrl?.getAttribute?.("placeholder") || "")) continue;
      if (!(await setField(f, f.type === "checkgroup" ? { checkAll: a.values, what: "your details" } : a.values[0]))) continue;
      unmark(f.c);
      mark(f, "review");
      f.c.title = a.source === "saved" ? "Jobzeta Autofill: your answer from an earlier form, double-check it" : a.source === "draft" ? "Jobzeta Autofill: a draft from your resume. Read it and make it yours." : "Jobzeta Autofill: worked out from your details, double-check it";
      dbg(`answered from your details (${a.source}, blue): ${(f.label || "").slice(0, 80)}`);
      stats.review++;
      n++;
    }
    dbg(`answered ${n} of ${asked.length}${r?.answers ? "" : " (Jobzeta couldn't be asked)"}`);
    return n;
  }
})();
