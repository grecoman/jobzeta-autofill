// Which questions are the applicant's alone, which fields are never touched (passwords, ID numbers), and the names of the
// company a form belongs to. From Application Autofill.

(() => {
  const AAF = globalThis.AAF;
  if (!AAF.once("questions")) return;
  const { norm, visible, profileValue, ATTEST, unmark } = AAF;

  // The applicant's details, read by every file through AAF.state (loadState replaces them in place).
  const state = { profile: {} };
  async function loadState() {
    if (AAF.alive()) state.profile = (await chrome.storage.session.get("profile")).profile || {};
  }

  // What may be learned lives in shared/learnrules.js (also used by the background purge and Options).
  const RULES = globalThis.AAF_LEARN_RULES;
  // Credentials and identity numbers: never learned, never sent to Claude, never filled.
  const SENSITIVE = RULES.SENSITIVE;
  const isSecretInput = (el) => el?.type === "password" || /current-password|new-password/.test(el?.getAttribute?.("autocomplete") || "");
  // The application's company names are taken out first ("2Password", "LastPass": a name, not a field).
  const isSensitive = (f) => {
    let l = ` ${f.nl} `;
    for (const c of pageCompanies()) l = l.split(` ${c} `).join(" ");
    if (isSecretInput(f.ctrl)) return true;
    if (!SENSITIVE.test(l)) return false;
    return !(RULES.essayPrompt(l.trim(), f.type) && !RULES.ASKS_SECRET.test(l));
  };
  // "When are you available...", start dates. Not "Are you available to work on-site?".
  const AVAILABILITY_Q = RULES.AVAILABILITY_Q;
  // The company this application is for, as normalized names: the title's "... at Acme", the host
  // (nvexa.wd5.myworkdayjobs.com, careers-hmsy.icims.com) and the board path (jobs.lever.co/palisade,
  // job-boards.greenhouse.io/stripe). A learned question that names one of them is company-specific.
  const GENERIC_HOST = /^(www|jobs?|careers?|boards?|job-boards|apply|wd\d+|myworkdayjobs|myworkday|myworkdaysite|icims|lever|greenhouse|ashbyhq|gem|eu|io|com|co|net|org)$/;
  function pageCompanies() {
    const out = new Set();
    // Headless fixtures run from file://; AAF_TEST_URL (main world only) stands in for the page's URL.
    let loc = location;
    if (globalThis.AAF_TEST_URL) try { loc = new URL(globalThis.AAF_TEST_URL); } catch {}
    const t = (document.title || "").match(/\bat ([A-Z][\w&.' -]{1,40}?)(?:\s*[-|–(:]|\s*$)/);
    if (t) out.add(t[1]);
    for (const h of (loc.hostname || "").split(".")) {
      const x = h.replace(/^careers?-|-careers?$/i, "");
      if (x.length >= 3 && !GENERIC_HOST.test(x)) out.add(x);
    }
    const segs = (loc.pathname || "").split("/").filter(Boolean);
    const seg = segs[0];
    if (seg && /(lever\.co|ashbyhq\.com|gem\.com|greenhouse\.io)$/.test(loc.hostname || "") && !/^(embed|jobs?|job_app|apply)$/.test(seg)) out.add(seg);
    // The embedded Greenhouse form names its board in the query (/embed/job_app?for=<board>).
    if (/greenhouse\.io$/.test(loc.hostname || "")) { const b = new URLSearchParams(loc.search || "").get("for"); if (b && b.length >= 3) out.add(b); }
    // Workday sites whose tenant is in the path, not the host (wd1.myworkdaysite.com/recruiting/<tenant>/..., www.myworkday.com/<tenant>/...):
    // a relationships question there had no company to be kept for, and Haiku's verdict decided it.
    if (/(^|\.)myworkday(site)?\.com$/.test(loc.hostname || "")) {
      const t = segs[0] === "recruiting" ? segs[1] : segs[0];
      if (t && !/^(wday|recruiting|en-us|[a-z]{2}-[a-z]{2})$/i.test(t)) out.add(t);
    }
    return [...new Set([...out].map((x) => RULES.singleName(norm(x))))].filter((x) => x.length >= 3);
  }
  // The page's own company when the question names it among others, in any of its forms ("the current Halvard or Wrenford
  // employee" on Wrenford Capital's form: the page's "wrenford capital", not the first name found, "halvard"). Names are
  // compared as companies (AAF.sameCompany: suffixes, aliases, a shorter form of the name).
  function pageCompanyNamed(label) {
    const named = RULES.companiesIn(label);
    if (!named.length) return "";
    const flat = (x) => x.replace(/\s+/g, "");
    for (const pc of pageCompanies()) if (named.some((n) => n === pc || flat(n) === flat(pc) || !!AAF.sameCompany?.(pc, n))) return pc;
    return "";
  }
  // The company a question names (one of this application's companies, as a whole phrase), or "".
  function companyIn(label) {
    // A possessive is the name ("Fennick’s position in AI": norm drops the apostrophe, "fennicks", and missed it).
    const l = ` ${norm(String(label || "").replace(/(\w)['’]s\b/g, "$1"))} `;
    return pageCompanies().find((c) => l.includes(` ${c} `)) || "";
  }
  // Relationship questions ("any personal or familial relationships with current Sherwood employees?", "Do you know
  // anyone who works at SageWell?"): always stored for one company, Yes or No (learned-answers review; they used to be
  // stored once as a general No with the name taken out and reused everywhere).
  const isRelationship = (q) => RULES.RELATIONSHIP_Q.test(norm(q));
  // Product usage ("Have you used Sherwood?", "Are you a Sherwood customer?"): company-specific.
  function isProductUsage(f) {
    const n = f.nl;
    if (!RULES.PRODUCT_Q.test(n)) return false;
    if (/^(are|were) you\b/.test(n) && /\b(customer|user)s?\b/.test(n)) return true;
    return !!companyIn(f.label) || /\bour (app|apps|product|products|platform|service|services|tools?)\b/.test(n);
  }
  // "Have you previously applied to X?": your answer, for that company only.
  const isApplied = (label) => RULES.APPLIED_BEFORE.test(norm(label)) && !/^if\b/.test(norm(label));
  // Questions that never go to Claude or drafts (yellow until you answer; some are learnable).
  function noClaudeWhy(f) {
    if (RULES.eeoAsks(f.nl, f.type)) return "EEO / demographic";
    // The AI-use / verification question itself ("If LLM assistance ... was used, ..."): yours.
    if (RULES.AI_POLICY.test(`${f.nl} ${f.desc || ""}`)) return "AI-use policy";
    // A bare filter label ("Category", "Location") on a job search page isn't a question for Claude.
    if (RULES.GENERIC_LABEL.test(f.nl.trim())) return "search filter";
    if (/\b(e ?signature|electronic signature|signature)\b/.test(f.nl) && !/\bdate\b/.test(f.nl)) return "e-signature";
    if (isRelationship(f.label)) return "relationships";
    if (isProductUsage(f)) return "product usage";
    if (isApplied(f.label)) return "previous application (applying is not employment)";
    // School / Degree / Major / Field of study / GPA / Graduation date: the education step fills them; one that reaches
    // here (no education step on this portal, or it couldn't decide) is yours, never the classifier or Claude (Steadfast:
    // Degree and Major were classified "education status" and left yellow by the graduation rule).
    if (RULES.eduFixedLabel(f.label)) return "education field (the education step fills it; never the classifier or Claude)";
    if (RULES.countQualifier(f.label)) return "employer count with a qualifier (not computed; your answer for this wording)";
    // Experience level ("experience with generative AI / AWS", "How familiar are you with React?"): a
    // self-assessment (Empirica: Claude answered them). Choice fields and short text; an open textarea can
    // still be drafted. Your own learned answer is reused (checked before this).
    // A plain yes / no experience question is checked against your materials instead (main.js `experienceRound`).
    if (["radio", "dropdown", "checkgroup"].includes(f.type) && RULES.experienceYesNo(f.nl)) return "";
    if (["radio", "dropdown", "checkgroup", "text"].includes(f.type) && RULES.EXPERIENCE_Q.test(f.nl)) return "experience level (a self-assessment)";
    // "Which best describes your hands-on experience building ...?": the same, a multiple-choice self-assessment.
    if (RULES.selfAssess(f.label, f.type)) return "experience level (a self-assessment)";
    return "";
  }
  // A click on the page's own submit / apply button (yours: trusted), or the form's submit event. Capture phase,
  // read-only.
  const SUBMIT_TEXT = /^(submit|apply|apply now|submit application|submit your application|send application|submit profile|finish|complete application)$/i;
  function isSubmitControl(el) {
    const b = el?.closest?.('button, input[type="submit"], [role="button"]');
    if (!b || AAF.isOwnUI?.(b)) return false;
    if (b.matches('button[type="submit"], input[type="submit"]')) return true;
    return SUBMIT_TEXT.test(norm(b.innerText || b.value || ""));
  }
  // Fixtures dispatch untrusted events; only a test page (main world) can set this flag.
  const trusted = (e) => e.isTrusted || !!globalThis.AAF_TEST_TRUSTED_EVENTS;
  AAF.trustedEvent = trusted;
  // You answered a question yourself: its outline goes away (never our own clicks during a fill).
  function answered(f) {
    if (AAF.filling || Date.now() < (AAF.noLearnUntil || 0)) return;
    if (f?.c?.dataset.wdaf) unmark(f.c);
  }

  Object.assign(AAF, { state, loadState, isSubmitControl, answered, pageCompanies, companyIn, isProductUsage, noClaudeWhy, isRelationshipQ: isRelationship, SENSITIVE, AVAILABILITY_Q, isSecretInput, isSensitive });
})();
