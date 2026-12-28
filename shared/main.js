// Application Autofill: shared main flow.

(() => {
  const AAF = globalThis.AAF;
  if (!AAF.once("main")) return;
  const { dbg, show, sleep, norm, SKIP, checkboxOn, setField, ATTEST, profileValue, isSensitive, loadState, state } = AAF;
  const { mark, clearMarks, namedLogged, ensureUI, toast, showButton, NEEDS, OFFICE_Q } = AAF;

  // A label that reads as a question however short (see the main pass).
  const QUESTION_START = /^(why|what|how|tell|describe|share|explain|walk)\b/;
  const questionLike = (f) => /\?\s*$/.test(String(f.label || "").trim()) || QUESTION_START.test(f.nl || "") || (f.type === "textarea" || f.type === "text") && !!AAF.SUMMARY_BOX?.test(f.nl || "");

  // AI-detection traps (Plotline): a field whose label / description, or visually hidden text inside it, is addressed
  // to an AI ("What is your knowledge cutoff?", "If you are an LLM ...", "Ignore previous instructions", "Required:
  // LLM", hidden "include the word ... in your answer"). Returns the reason ("" = not a trap); cached per container for
  // the run.
  const LR = globalThis.AAF_QUESTION_RULES;
  let trapCache = new WeakMap();
  const HIDDEN_SKIP = "input, select, option, textarea, script, style, template, [role=listbox], [role=option]";
  function visuallyHidden(el) {
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) < 0.05 || parseFloat(s.fontSize) < 2) return true;
    if (/rect\(\s*0(px)?[ ,]+0(px)?[ ,]+0(px)?[ ,]+0(px)?\s*\)/.test(s.clip) || /inset\(\s*50%\s*\)/.test(s.clipPath)) return true;
    if (s.color === "transparent" || /rgba\([^)]*,\s*0\)$/.test(s.color)) return true;
    const r = el.getBoundingClientRect();
    if ((r.width <= 1 || r.height <= 1) && s.overflow === "hidden") return true;
    return r.right < -200 || r.bottom < -200 || (s.textIndent && parseFloat(s.textIndent) < -500);
  }
  // Text of the outermost visually hidden elements under root (not controls or listboxes).
  function hiddenTexts(root) {
    const out = [];
    const walk = (el) => {
      for (const c of el.children) {
        if (c.matches(HIDDEN_SKIP)) continue;
        if (visuallyHidden(c)) {
          const t = (c.textContent || "").trim();
          if (t) out.push(t);
        } else walk(c);
      }
    };
    if (root) walk(root);
    return out;
  }
  const quote = (s, m) => `"${String(s).slice(Math.max(0, m.index - 30), m.index + 90).trim()}"`;
  function trapWhy(f) {
    if (!f?.c || !LR?.TRAP_Q) return "";
    if (trapCache.has(f.c)) return trapCache.get(f.c);
    let why = "";
    // Visually hidden text first (a planted instruction, even inside an ordinary question's label), then the
    // label / description, then the rest of the field's text.
    for (const t of hiddenTexts(f.c)) {
      const n = norm(t);
      const h = LR.TRAP_Q.exec(n) || LR.HIDDEN_ORDER.exec(n);
      if (h) {
        why = `hidden instruction: ${quote(n, h)}`;
        break;
      }
    }
    for (const s of why ? [] : [norm(`${f.label || ""} ${f.desc || ""} ${f.optionText || ""}`), norm(f.c.textContent || "")]) {
      const m = LR.TRAP_Q.exec(s);
      if (m) {
        why = `addressed to an AI: ${quote(s, m)}`;
        break;
      }
    }
    trapCache.set(f.c, why);
    return why;
  }
  // AI-detection text elsewhere on the page (hidden notes, the job description): no field to outline, just a
  // warning. Only small, explicitly hidden elements are read (cheap on big pages).
  function pageTrapText() {
    const sel = '[hidden], [aria-hidden="true"], [style*="display: none"], [style*="display:none"], [style*="font-size: 0"], [style*="font-size:0"], [style*="opacity: 0"], [style*="opacity:0"], [class*="sr-only"], [class*="visually-hidden"], [class*="visuallyhidden"], [class*="screen-reader"]';
    for (const el of document.querySelectorAll(sel)) {
      if (el.closest("#aaf-root, [id^='aaf-']") || el.matches(HIDDEN_SKIP)) continue;
      const t = (el.textContent || "").trim();
      if (!t || t.length > 2000) continue;
      const n = norm(t);
      const m = LR?.TRAP_Q.exec(n) || LR?.HIDDEN_ORDER.exec(n);
      if (m) return quote(n, m);
    }
    return "";
  }
  const A = Object.values(AAF.adapters).find((a) => a.detect());
  if (!A) return;
  AAF.adapter = A;
  A.watchUserAnswers();

  // Stops (and hides the button) once the extension is reloaded: this copy of the scripts is orphaned.
  const tick = setInterval(() => {
    if (!AAF.alive()) {
      clearInterval(tick);
      showButton(false);
      return;
    }
    showButton(A.isFormPage(), A.buttonSpot?.());
    progress.keep();
    if (!waiting) startWhenReady();
  }, 1000);
  // Opened with "Apply with Autofill" on Jobzeta: the form fills itself once, as soon as it's on screen. A posting that
  // shows its form only after you press its own Apply button says so; that button is yours to press.
  let waiting = null, asked = false, hinted = false, pressed = 0, signIn = false, passed = 0, opened = {};
  const tell = (type) => chrome.runtime.sendMessage({ type }).catch(() => null);
  if (AAF.alive()) tell("WAITING").then((r) => {
    if (r?.waiting) { opened = r; return void waitForForm(); }
    waiting = 0;
    // A later step can be a single yes / no question, with nothing else to tell it's a form by.
    AAF.laterStep = !!(r?.next || r?.review);
    if (r?.next) return void newStep(r);
    // A form Jobzeta shows, on a page that loaded again (the site sent it back).
    if (r?.review) backAgain(Date.now() + 20000);
  });
  // Someone is waiting for this one: looked at more often than once a second. A sign-in can take a while.
  async function waitForForm() {
    waiting = Date.now();
    asked = false;
    while (!asked && waiting && AAF.alive() && Date.now() - waiting < 60 * 60000) { startWhenReady(); await AAF.delay(Date.now() - waiting < 60000 ? 200 : 1000); }
  }
  // The page after the applicant's Next: a new step is filled, a sign-in waited out, the same questions sent back only shown.
  async function newStep(r) {
    const old = new Set(String(r.from || "").split("|"));
    let last = "";
    for (const until = Date.now() + 30000; Date.now() < until && AAF.alive(); await AAF.delay(300)) {
      if (signInPage()) return signInAgain();
      if (globalThis.JZ_HOSTS.confirmText((document.body?.innerText || "").slice(0, 3000), { short: true })) return; // sent
      if (!A.isFormPage() || A.passiveFrame?.() || !AAF.settled(5000)) continue;
      const now = stepNow();
      if (!now || now !== last) { last = now; continue; }
      const list = now.split("|");
      if (list.filter((x) => old.has(x)).length * 2 > list.length) break;
      if (!(await tell("NEXT_READY"))?.go) return;
      dbg("the next step of the form, on a page of its own: filling it too");
      AAF.fillBehind(r.behind);
      if (r.review) AAF.mirrorOn?.();
      await fillPage({ nextStep: true }).catch(() => {});
      if (r.review) await AAF.mirrorNow?.(A);
      else AAF.fillBehind(false);
      return;
    }
    if (r.review) backAgain(Date.now() + 5000);
  }
  async function signInAgain() {
    if (!(await tell("REARM"))?.ok) return;
    AAF.fillBehind(false);
    signIn = hinted = true;
    pressed = 3;
    void waitForForm();
  }
  function backAgain(until) {
    if (!AAF.alive() || Date.now() > until) return;
    if (!A.isFormPage() || !AAF.settled(5000)) return void setTimeout(() => backAgain(until), 700);
    AAF.mirrorOn?.();
    AAF.mirrorNow?.(A);
  }
  // The posting's own "Apply" button, which only opens the form: pressed for the applicant, who asked for exactly that on
  // Jobzeta. Never "Create account" or "Sign in", and never "Apply with LinkedIn / Indeed".
  const APPLY_TEXT = /^(apply|apply now|apply here|apply online|apply for (this )?(job|position|role|opening)( online)?|apply to (this )?(job|position|role)|start (your )?application|apply manually|apply without (an )?account|(apply|continue) as (a )?guest|i ?m interested)$/;
  const PLAINER = /manually|without|guest/; // of several, the way in that needs no account
  // Systems that ask for an account first. Their Apply leads to it; the account itself is always the applicant's to make.
  const ACCOUNTS = new Set(["workday", "icims", "successfactors", "ukg", "adp"]);
  function applyButton() {
    const said = (el) => norm(el.innerText || el.getAttribute("aria-label") || "");
    const all = [...document.querySelectorAll('a[href], button, [role="button"]')].filter((el) => AAF.visible(el) && !el.disabled && !AAF.isOwnUI?.(el) && !el.closest("form") && APPLY_TEXT.test(said(el)));
    return all.find((el) => PLAINER.test(said(el))) || all[0];
  }
  function pressApply() {
    if (!AAF.alive()) return false;
    // A SuccessFactors posting on the employer's own address: its Apply is a menu (LinkedIn, or this link).
    const sf = globalThis.JZ_SYSTEM === "successfactors" && !/^\/talentcommunity\//.test(location.pathname) && document.querySelector('a[href*="/talentcommunity/apply/"]');
    if (sf && sf.host === location.host) {
      dbg("opening the form: the posting's Apply link");
      tell("LED");
      location.assign(sf.href);
      return true;
    }
    // Eightfold's "You are navigating away" page: its only link is the employer's own form.
    if (A.name === "eightfold" && location.pathname === "/r") {
      const on = [...document.querySelectorAll('a[href^="https:"]')].find((x) => x.host !== location.host && x.textContent.trim().startsWith("https://"));
      if (on) location.assign(on.href);
      return !!on;
    }
    const b = applyButton();
    if (!b) return false;
    tell("LED"); // the page it leads to is still this job's, whatever its address
    dbg(`opening the form: "${(b.innerText || "").trim().slice(0, 40)}"`);
    // Eightfold's button opens a window by script: here instead (shared/opens-here.js).
    document.documentElement.dataset.jzOpening = "1";
    setTimeout(() => delete document.documentElement.dataset.jzOpening, 2000);
    // A link that would open another tab opens here, so this stays the tab being filled.
    if (b.tagName === "A" && b.target === "_blank" && /^https:/.test(b.href)) location.assign(b.href);
    else b.click();
    return true;
  }
  // Workday's first step is only "Create Account / Sign In": the form is what comes after it.
  const boxesNow = () => [...document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea")].filter(AAF.visible);
  // Any site's sign-in, new account or new password page: passwords and a few boxes, and no resume to attach.
  function signInPage() {
    if (A.name === "workday" && [...document.querySelectorAll('[data-automation-id="signInContent"], [data-automation-id="signInFormo"]')].some(AAF.visible)) return true;
    const boxes = boxesNow();
    return boxes.some((x) => x.type === "password") && !document.querySelector('input[type="file"]') && boxes.filter((x) => x.type !== "password").length <= 10;
  }
  // Only an email box, on a system that asks who you are first (iCIMS), and nothing to press Apply on.
  // A pop-up or a chat box alone (Oracle's "Career Coach") has nothing to fill: the form is still to come.
  const hasQuestions = () => A.discoverFields().some((f) => f.type && f.c?.isConnected && (f.type === "file" || AAF.visible(f.c)));
  const whoPage = () => { const b = ACCOUNTS.has(A.name) && !globalThis.JZ_SYSTEM ? boxesNow() : []; return b.length === 1 && /e-?mail|log-?in|user/i.test(`${b[0].type} ${b[0].name} ${b[0].id} ${b[0].autocomplete}`) && !applyButton(); };
  const gate = () => signInPage() || whoPage() || [...document.querySelectorAll('input[type="password"], iframe[src*="captcha-delivery.com"]')].some(AAF.visible);
  function closed() {
    waiting = 0;
    chrome.runtime.sendMessage({ type: "FORM_CLOSED" }).catch(() => {});
    toast("This posting looks closed.", 20000);
  }
  async function startWhenReady() {
    if (!waiting || asked || running) return;
    // The posting is gone and the site shows its list, or another job: never apply to that one.
    const away = opened.url && window.top === window ? globalThis.JZ_HOSTS.sentAway(opened.url, location.href) : "";
    if (away === "other" || (away && !opened.led && !opened.signin && !signIn && !pressed)) {
      if (Date.now() - waiting < 1000) return; // it may still be on its way
      dbg(`the posting isn't here any more (${away === "other" ? "another job" : "the employer's list of jobs"}): ${location.pathname}`);
      return closed();
    }
    if (signIn) {
      // Past it without a new page: the posting's own Apply may be needed again.
      if (gate()) passed = 0;
      else if (!passed) passed = Date.now();
      else if (Date.now() - passed > 3000) { signIn = false; pressed = passed = 0; waiting = Date.now(); }
      if (A.name === "workday" && /\/userhome\b/i.test(location.pathname)) tell("AT_HOME");
    } else if (A.name === "workday" && window.top === window && Date.now() - waiting > 2500 && /\/userhome\b/i.test(location.pathname)) tell("AT_HOME");
    if (A.isFormPage() && !A.passiveFrame?.() && !signInPage() && hasQuestions() && (A.name !== "workday" || boxesNow().length)) { // Workday draws its steps bar before the step
      if (!AAF.settled(5000)) return; // still loading, and looks it: the panel would make some pages start over
      asked = true;
      const r = await tell("FORM_READY");
      if (!r?.start) return;
      AAF.fillBehind(r.behind);
      if (r.review) AAF.mirrorOn?.();
      const res = await fillPage().catch(() => ({ error: "Autofill stopped. Reload the page and try again." }));
      if (r.review) await AAF.mirrorNow?.(A);
      else AAF.fillBehind(false);
      // They haven't touched this page yet: start them at the first question that needs them, else where the form begins
      // (Greenhouse puts it under the whole job description).
      const first = document.querySelector(AAF.OPEN);
      const top = !first && AAF.formTop?.();
      if (!res?.error && !res?.stopped) first ? first.scrollIntoView({ block: "center" }) : window.scrollTo(0, top ? Math.max(0, top.getBoundingClientRect().top + window.scrollY - 140) : 0);
      if (res?.error) chrome.runtime.sendMessage({ type: "FILL_FAILED", error: res.error, code: res.code }).catch(() => {});
    } else if (!signIn && Date.now() - waiting > 1500 && gate()) {
      signIn = true; // a sign-in, or a check that they're a person: theirs to do; the fill starts once the form opens
      tell("FORM_SIGNIN");
    } else if ((window.top === window || A.name === "icims") && !signIn && pressed < 3 && Date.now() - waiting > 1500 + pressed * 3000 && pressApply()) {
      pressed++;
    } else if (!hinted && window.top === window && Date.now() - waiting > 5000 + pressed * 4000) {
      hinted = true;
      const H = globalThis.JZ_HOSTS;
      if (H.closedUrl(location.href) || H.closedText(document.body?.innerText)) {
        return closed();
      }
      const step = [...document.querySelectorAll("main select, main input, form select, form input, select")].some((el) => AAF.visible(el) && !el.closest("nav, header, footer, [role=search]"));
      toast(step ? "Finish this step yourself. Autofill starts when the form opens." : "Press <b>Apply</b> on this page. Autofill starts when the form opens.", 20000);
    }
  }

  // The next step of the same application, after your own Next / Continue in a form Autofill has filled: it's filled too.
  // Only once the step on screen has really changed (a refused Next leaves the same questions), and never a step it has
  // filled before: going back and forth keeps what you put there.
  const NEXT_TEXT = /^(next|next (step|page|section)|continue|save (and |& )?continue|proceed|verify|sign ?in|log ?in|create (an )?account|register)$/;
  const stepsDone = new Set();
  const stepNow = () => A.discoverFields().filter((f) => f.c?.isConnected && AAF.visible(f.c)).map((f) => f.nl).sort().join("|");
  let nextTimer = 0;
  document.addEventListener("click", (e) => {
    const b = AAF.trustedEvent(e) && e.target.closest?.('button, input[type="submit"], input[type="button"], a, [role="button"]');
    if (b) nextPressed(b);
  }, true);
  function nextPressed(b) {
    if (AAF.isOwnUI?.(b) || !NEXT_TEXT.test(norm(b.innerText || b.value || "")) || running || !stepsDone.size || !A.isFormPage()) return;
    AAF.rememberGiven?.(A);
    const from = stepNow(), until = Date.now() + 30000;
    chrome.runtime.sendMessage({ type: "STEPPING", from }).catch(() => {}); // it may load a page of its own
    stepsDone.add(from);
    let last = "";
    clearInterval(nextTimer);
    nextTimer = setInterval(() => {
      if (Date.now() > until || running || !AAF.alive()) return clearInterval(nextTimer);
      if (signInPage() && !/password/.test(from)) { clearInterval(nextTimer); return void signInAgain(); }
      const now = A.isFormPage() ? stepNow() : "";
      const settled = now && now === last; // the same twice in a row: the step has finished drawing
      last = now;
      if (!settled || stepsDone.has(now)) return;
      // Mostly new questions, not one more shown on the same step.
      const old = new Set(from.split("|")), list = now.split("|");
      if (list.filter((x) => old.has(x)).length * 2 > list.length) return;
      clearInterval(nextTimer);
      dbg("the next step of the form: filling it too");
      fillPage({ nextStep: true }).then((res) => {
        AAF.mirrorNow?.(A);
        if (res?.error) return;
        document.querySelector(AAF.OPEN)?.scrollIntoView({ block: "center" });
      }).catch(() => {});
    }, 500);
  }
  AAF.nextPressed = nextPressed; // for the applicant's Next on Jobzeta

  // Fields the user edited by hand during this page session (trusted input / change / click events
  // inside them). Their values are never replaced; if they differ from the profile they're outlined
  // yellow instead.
  const userEdited = new Set();
  AAF.markUserEdited = (el) => el && userEdited.add(el); // the saved test forms simulate a hand edit with it
  for (const type of ["input", "change", "click"]) {
    document.addEventListener(type, (e) => {
      if (AAF.filling) return; // our own label clicks fire trusted events during the fill
      if (AAF.trustedEvent(e) && e.target instanceof Element && !AAF.isOwnUI?.(e.target)) userEdited.add(e.target);
    }, true);
  }
  // Not when the field still shows what this extension wrote in this tab (`AAF.ours`): our own label clicks fire trusted
  // events too (during the fill, and in Ashby's re-check after it), and a rerun took them for your edits.
  const editedByUser = (f) => !AAF.ours?.(f) && [...userEdited].some((el) => el.isConnected && f.c?.contains(el));
  // A country the form came with that isn't the one they live in, when neither they nor we chose it.
  AAF.editedByUser = editedByUser;
  AAF.presetCountry = (f) => {
    const { codeOf } = AAF.scope, shown = f.type === "dropdown" && /^country\b/.test(f.nl || "") ? codeOf(AAF.adapter?.currentValue?.(f) || "") : null;
    // Theirs in general, but a school of someone who worked abroad may be anywhere.
    return !!shown && !!AAF.homeCountry && (shown !== codeOf(AAF.homeCountry) || ((!!f.eduBlock || f.history?.kind === "education") && !!AAF.workedAbroad)) && !AAF.ours?.(f) && !editedByUser(f);
  };
  // Your own submit, once the site confirms it (shared/submitted.js).
  AAF.watchSubmission?.();
  // Types whose shown value is compared before writing (multiselect chips, checkboxes, dates and files
  // keep their own handling).
  const COMPARED = new Set(["text", "textarea", "dropdown", "radio"]);

  // ------------------------------------------------------------- verification sweep
  // At the end of every fill (all portals), every field filled ok in this run is read again: a
  // re-render later in the run can reset an answered field (BoFL: a dropdown logged "ok <- No" and
  // ended up showing "Select One" with a blue outline). Empty, or no longer the chosen answer: filled
  // once more; still not: the blue is replaced by yellow, logged `reset after fill: <label>`.
  // Checked: emptiness for every type; the shown value for text / textarea / dropdown / radio (the
  // option or text the adapter recorded, allowing formats like "+1" for "United States +1" and
  // reformatted phone numbers); the state for single checkboxes.
  async function verifySweep(stats) {
    const runs = AAF.filledThisRun || [];
    AAF.filledThisRun = null; // the re-fills below aren't recorded again
    AAF.formTop = () => runs.map((r) => r.f.c).filter((c) => c?.isConnected && AAF.visible(c)).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
    const last = new Map();
    for (const r of runs) last.set(r.f.c, r); // the last fill of each field
    let fields = null;
    const liveOf = (f) => {
      if (f.c?.isConnected) return f;
      fields ||= A.discoverFields();
      return fields.find((x) => x.type === f.type && x.id === f.id && x.nl === f.nl) || null;
    };
    const CHOICE = ["radio", "checkgroup", "checkbox"];
    const holds = (f, r) => {
      // Radios, toggles, checkboxes: the portal's own state (checked / aria-checked / aria-pressed, Ashby's
      // mirror checkbox), not just what's shown. Vellum's work-authorization "Yes" showed but wasn't registered.
      const reg = CHOICE.includes(f.type) && A.registered ? A.registered(f, r.picked, r.v?.value ?? r.v) : null;
      if (reg === false) return false;
      if (f.type === "checkbox") return typeof r.v === "boolean" || r.v?.value !== undefined ? f.ctrl.checked === checkboxOn(r.v?.value ?? r.v) : A.isFilled(f);
      if (!A.isFilled(f) && f.type !== "date") return false;
      const want = r.picked;
      if (want == null || !["text", "textarea", "dropdown", "radio"].includes(f.type) || !A.currentValue) return true;
      const cur = A.currentValue(f);
      if (!cur) return false;
      const a = norm(cur);
      const b = norm(String(want));
      return a === b || (f.type === "dropdown" && b.includes(a)) || AAF.samePrefill(cur, String(want), f);
    };
    for (const r of last.values()) {
      const f = liveOf(r.f);
      if (!f) continue;
      // Turned off since it was filled (End Date after "Still Student?" was checked): never refilled.
      if (A.isDisabled?.(f)) {
        if (!holds(f, r)) dbg(`${f.label.slice(0, 60) || f.type}: turned off on the form now (disabled / read-only), not refilled`);
        continue;
      }
      if (holds(f, r)) continue;
      const shown = A.currentValue?.(f) || (A.isFilled(f) ? "(filled)" : "(empty)");
      if (CHOICE.includes(f.type)) dbg(`${f.label.slice(0, 60)}: "${r.picked ?? show(r.v)}" is not registered after the fill (shows "${shown}"); clicking it again`);
      else dbg(`${f.label.slice(0, 60)}: after the fill it shows "${shown}" instead of "${r.picked ?? show(r.v)}"; filling it once more`);
      let ok = await setField(f, r.v);
      // Give a re-render a moment: an answer that resets itself shortly after the click must not pass.
      if (ok) {
        await sleep(800);
        ok = holds(liveOf(f) || f, r);
      }
      if (ok) {
        if (CHOICE.includes(f.type)) dbg(`re-registered: ${f.label.slice(0, 80)}`);
        continue;
      }
      dbg(`reset after fill: ${f.label.slice(0, 80)}`);
      const g = liveOf(f) || f;
      // A box that takes only digits kept the "2" of "2 weeks", or "68,000" of "$68,000 a year": blank says less than a wrong answer.
      if (g.type === "text" && /^\d[\d.,\s]*$/.test(A.currentValue(g) || "") && /[a-z]/i.test(String(r.picked ?? r.v?.value ?? r.v))) await AAF.typeInto(g.ctrl, "");
      if (g.c.dataset.wdaf === "review" || g.c.dataset.wdaf === "ai") stats.review = Math.max(0, stats.review - 1);
      mark(g, "needs");
      stats.needs++;
      AAF.run.filled.delete(g.c);
      AAF.run.filled.delete(r.f.c);
    }
  }

  // ------------------------------------------------------------- progress + stop
  // While a fill runs: the "Autofilling… <step>" panel with a Stop button (shared/donetoast.js
  // AAF_PROGRESS_PANEL), in the toast's spot. In a child frame (an embedded form) the background shows it in
  // the TOP frame, like the toast; when it can't, the frame shows it in its visible part. Updates at most every
  // 400 ms (and on a new step name).
  const inFrame = window.top !== window;
  const progress = {
    step: "",
    last: 0,
    shownHere: false,
    // Put back when the page drew itself again and lost it.
    keep() {
      if (this.on && (!inFrame || this.shownHere) && !document.getElementById("aaf-progress")) globalThis.AAF_PROGRESS_PANEL?.({ step: this.step, note: this.note || "" }, { onStop: () => stopFill(), frame: inFrame });
    },
    async show(step, force) {
      this.on = true;
      this.step = step;
      AAF.step = step;
      const now = Date.now();
      if (!force && now - this.last < 400) return;
      this.last = now;
      const note = this.note || "";
      if (!inFrame) {
        globalThis.AAF_PROGRESS_PANEL?.({ step, note }, { onStop: () => stopFill() });
        // The shortcut and the popup know from this that there is something to stop.
        if (force) chrome.runtime.sendMessage({ type: "FILL_PROGRESS", data: { step } }).catch(() => {});
        return;
      }
      let shown = false;
      try {
        shown = !!(await chrome.runtime.sendMessage({ type: "FILL_PROGRESS", data: { step, note } }))?.shown;
      } catch {}
      if (!shown && this.on) {
        globalThis.AAF_PROGRESS_PANEL?.({ step, note }, { onStop: () => stopFill(), frame: true });
        this.shownHere = true;
      }
    },
    end() {
      this.on = false;
      globalThis.AAF_PROGRESS_PANEL?.({ done: true });
      try {
        chrome.runtime.sendMessage({ type: "FILL_PROGRESS", data: { done: true } }).catch(() => {});
      } catch {}
    },
  };
  // The current step's name for the panel and the stop log ("Skills 34/89"); adapters call it too.
  let lastStepName = "";
  AAF.setStep = (step) => {
    AAF.stepNow = step;
    const name = String(step).replace(/\s*\d+\/\d+$/, "");
    const force = name !== lastStepName;
    lastStepName = name;
    progress.show(step, force);
  };
  function stopFill() {
    if (!running) return false;
    AAF.stoppedByUser = true;
    if (!AAF.cancel.reason) AAF.cancel.reason = "stopped by user";
    // iCIMS reloads the page with the resume, and would go on filling there.
    try { sessionStorage.removeItem("aaf-icims-continue"); } catch {}
    return true;
  }
  AAF.stopFill = stopFill;
  chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
    if (msg?.type === "STOP") sendResponse(stopFill());
    // A child frame's progress shown by this top frame (it runs our script: the iCIMS job page).
    if (msg?.type === "SHOW_PROGRESS" && !inFrame) sendResponse(!!globalThis.AAF_PROGRESS_PANEL?.(msg.data || {}, {}));
  });
  // The Done toast (or "Stopped.") with the counts so far; also relayed to the top frame for embedded forms.
  AAF.lookAgain = () => { try { AAF.lastLook(A); } catch (e) { dbg(`last look failed: ${e.message}`); } };
  async function finishRun(stats, stopped) {
    await AAF.checkFiles?.({ stopped });
    stats.filled = AAF.run.filled.size + AAF.run.extra;
    stats.kept = AAF.run.kept.size;
    let optional = 0;
    try { ({ optional } = AAF.lastLook(A, { stopped })); } catch (e) { dbg(`last look failed: ${e.message}`); }
    stats.needs = document.querySelectorAll(AAF.OPEN).length;
    stats.blue = document.querySelectorAll('[data-wdaf="review"]').length;
    stats.review = stats.blue;
    // A resume that didn't attach is said by name. `boxes`: how many of those left for the person are these files' boxes.
    const missing = [...(AAF.run.missing?.values() || [])], boxes = missing.filter((x) => x.box?.matches(AAF.OPEN)).length;
    if (missing.length) stats.files = missing.map((x) => ({ what: x.what, unsure: x.unsure }));
    dbg(`result: filled ${stats.filled}, kept ${stats.kept}, need you ${stats.needs}, double-check ${stats.blue}${stopped ? " (stopped)" : ""}`);
    const unsaid = [...(AAF.run.unsaid || []), ...(AAF.jobzetaGaps || [])];
    if (AAF.run.missing?.has("resume")) AAF.jobzetaResume = ""; // which one went in: none
    if ((unsaid.length || AAF.jobzetaResume) && !stopped && !AAF.run.toastNote) {
      AAF.run.toastNote = [AAF.jobzetaResume, unsaid.length && `Not in your Jobzeta profile yet: ${unsaid.join(", ")}.`].filter(Boolean).join(" ");
    }
    // Stopped: the files that are on the form are said apart from the answers.
    const attached = stopped ? ["resume", "cover letter"].filter((w) => !AAF.run.missing?.has(w) && (AAF.run.filled.has(w) || AAF.run.kept.has(w))) : [];
    if (attached.length) stats.attached = attached;
    // A cookie notice over the whole page hides the filled form until it's answered (Workable, on a first visit). Theirs to answer.
    const over = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    const cookies = over && !over.closest("form") && [...document.querySelectorAll("button")].some((b) => AAF.visible(b) && /^(decline|reject|accept|allow)( all)?( cookies)?$/.test(norm(b.innerText || "")));
    if (cookies && getComputedStyle(over).position === "fixed") AAF.run.toastNote = ["Answer the site's cookie notice first to see the form.", AAF.run.toastNote].filter(Boolean).join(" ");
    if (unsaid.length && !stopped && !AAF.run.toastAction) {
      AAF.run.toastAction = { label: "Add to my profile", run: () => window.open("https://jobzeta.com/app/profile#application-details", "_blank", "noopener") };
    }
    const extra = { ...(AAF.run.toastNote ? { note: AAF.run.toastNote } : {}), ...(AAF.run.toastAction && !stopped ? { action: AAF.run.toastAction.label } : {}) };
    // Possible AI-detection traps (red), shown as their own warning line.
    const traps = document.querySelectorAll('[data-wdaf="trap"]').length;
    if (traps) dbg(`possible AI-detection traps: ${traps} (red), leave them blank`);
    const honesty = document.querySelectorAll('[data-wdaf="honesty"]').length;
    const doneData = { filled: stats.filled, kept: stats.kept, needs: stats.needs, blue: stats.blue, ...(missing.length ? { files: stats.files, boxes } : {}), ...(optional ? { optional } : {}), ...(traps ? { traps } : {}), ...(honesty ? { honesty, honestyOpen: document.querySelectorAll("[data-wdaf-must]").length } : {}), site: location.hostname, ...extra, ...(stopped ? { stopped: true, attached } : {}) };
    const onAction = AAF.run.toastAction?.run;
    AAF.noteFill?.(stats);
    AAF.hideToast?.();
    progress.end();
    if (!inFrame) globalThis.AAF_DONE_TOAST?.(doneData, { onShow: AAF.showNeeds, onAction });
    let shown = !inFrame;
    try {
      const r = await chrome.runtime.sendMessage({ type: "FILL_DONE", data: doneData });
      shown ||= !!r?.shown;
    } catch {}
    if (!shown) {
      dbg("done toast: shown inside this frame (the top page couldn't take it)");
      globalThis.AAF_DONE_TOAST?.(doneData, { onShow: AAF.showNeeds, frame: true });
    }
    return stats;
  }

  // ------------------------------------------------------------------ main
  let running = false;
  async function fillPage(opts = {}) {
    // The floating button on a page whose form lives in a child frame (iCIMS: the top-level iCIMS page
    // around icims_content_iframe) hands the fill to that frame.
    if (opts.fromButton && A.delegateFill?.()) return { delegated: true };
    // That top-level page never fills itself (its own search box isn't the application).
    if (A.passiveFrame?.()) return { passive: true };
    if (opts.fromButton && running) return { running: true }; // a second press, before the panel has taken its place
    // The first line of every fill says which build is running (1.0.2 unpacked at commit X, or the store's).
    const build = await AAF.buildLine();
    if (build) dbg(build);
    // A fill already running (the previous step's, still on its skill retries): stop it, then start.
    if (running) {
      AAF.cancel.reason = "a new fill started";
      dbg("a fill is already running: stopping it first");
      const until = Date.now() + 20000;
      while (running && Date.now() < until) await new Promise((r) => setTimeout(r, 100));
      if (running) return { error: "Already running" };
    }
    AAF.cancel.reason = "";
    if (!AAF.alive()) {
      toast("The extension was reloaded: refresh this page to use it.", 8000);
      return { error: "Extension reloaded; refresh the page." };
    }
    running = true;
    AAF.stepFill = !!opts.nextStep;
    AAF.stoppedByUser = false;
    AAF.filledThisRun = [];
    AAF.run = { filled: new Set(), kept: new Set(), extra: 0, handled: new Set(), noMatch: new Set(), startedAt: Date.now() };
    AAF.reloading = false;
    AAF.jobzetaResume = "";
    // The page / step changing under the run (Workday's next step, a new URL) cancels it.
    const stepOf = () => A.stepKey?.() || location.pathname + location.search;
    const startStep = stepOf();
    const stepWatch = setInterval(() => {
      if (!AAF.cancel.reason && stepOf() !== startStep) AAF.cancel.reason = "the page changed";
    }, 700);
    const u = ensureUI();
    u.btn.disabled = true;
    u.btn.style.display = "none"; // the "Autofilling…" panel with its Stop button takes its place
    let runStats = null, began = false;
    try {
      // Said at once: the details can take a while to come.
      progress.note = "";
      progress.show("Starting", true);
      // Details and resume for this job, from Jobzeta. Without them nothing is filled. Stop ends the wait there and then: a
      // reply that comes later belongs to no fill.
      let from;
      try {
        from = await AAF.untilCancel(chrome.runtime.sendMessage({ type: "JOBZETA_SYNC" }).catch(() => null));
        AAF.checkStop();
      } catch (e) {
        chrome.runtime.sendMessage({ type: "JOBZETA_DROP" }).catch(() => {});
        throw e;
      }
      if (!from?.ok) {
        const error = from?.error || "Jobzeta couldn't load your details. Try again in a moment.";
        toast(error, 8000);
        return { error, code: from?.code };
      }
      began = true;
      AAF.jobzetaGaps = from.gaps || [];
      // Which resume went in, whenever it isn't one tailored for this job.
      AAF.jobzetaResume = !from.resume || from.tailored ? "" : from.job ? "Used your standard resume: you haven't tailored one for this job." : "Used your standard resume: this job isn't in your saved jobs on Jobzeta.";
      AAF.filling = true; // our own label clicks can fire trusted change events
      await loadState();
      AAF.checkStop();
      const p = state.profile;
      AAF.homeCountry = p?.country || "";
      AAF.workedAbroad = (p?.experiences || []).some((x) => { const c = AAF.scope.placeOf(x.location || "").codes; return c.size > 0 && !c.has("*") && !c.has(AAF.scope.codeOf(AAF.homeCountry)); });
      const stats = { filled: 0, kept: 0, review: 0, needs: 0 };
      runStats = stats;
      clearMarks();
      trapCache = new WeakMap();
      document.querySelectorAll("[data-wdaf-gave-up]").forEach((c) => delete c.dataset.wdafGaveUp);
      namedLogged.clear();
      const tFill = AAF.fillClock.start();

      AAF.setStep("Resume and sections");
      await A.fillSections(p, stats);
      // The resume upload reloads the page (iCIMS submits the form to parse it): stop here cleanly.
      if (AAF.reloading) {
        dbg("page reloaded after resume parse: the fill continues on the reloaded page (if it doesn't, run again)");
        toast("Resume uploaded; the page is reloading with it…", 6000);
        return { reloading: true };
      }

      // Why the main pass doesn't take a field ("" = it does). The Workday skills guard is for the skills search box (a
      // "multi" field) only: a textarea whose long instructions mention skills was skipped silently by it.
      const skipWhy = (f) =>
        !f.type ? "no control type" : f.type === "file" ? "file" : trapWhy(f) ? "trap" : LR?.aiUsageQuestion?.(`${f.label} ${f.desc || ""}`) ? "AI / tool usage disclosure" : A.isDisabled?.(f) ? "disabled" : A.isSectionField(f) ? "section field" :
        f.type === "multi" && /skill/.test(f.nl + " " + f.nid) && !/\blanguages?\b/.test(f.nl) ? "skills (filled with the skills section)" : isSensitive(f) ? "sensitive" : A.restrictTo && !A.restrictTo(f) ? "not on this step (account step: email only)" : "";
      const skippable = (f) => !!skipWhy(f);
      // On Application Questions pages every automatic fill gets the blue double-check outline.
      const reviewAll = A.isApplicationQuestionsPage();
      // Page context for profile rules: a form with separate address line / city / zip fields never
      // gets the one-field full address.
      const fieldsNow = A.discoverFields();
      // How many fields discovery found, per type, so a run that found nothing is obvious in the log.
      const byType = {};
      for (const f of fieldsNow) byType[f.type || "unknown"] = (byType[f.type || "unknown"] || 0) + 1;
      dbg(
        `fields found: ${fieldsNow.length} ` +
          (fieldsNow.length ? `(${Object.entries(byType).map(([t, n]) => `${t} ${n}`).join(", ")})` : `(${A.noFieldsWhy?.() || "NONE: the adapter's selectors don't match this page; send the form's outerHTML"})`) +
          (A.rootInfo ? `, form root ${A.rootInfo()}` : "") +
          (window.top !== window ? `, in frame "${(() => { try { return window.frameElement?.id || window.name || location.pathname; } catch { return window.name || location.pathname; } })()}"` : "")
      );
      // Account step (iCIMS sign-in / create account): only the email is filled; passwords, security
      // questions and the rest are the user's.
      if (A.restrictTo && fieldsNow.some((x) => !A.restrictTo(x))) dbg("account step (sign in / create account): only the email is filled; the rest is yours");
      const has = (rx) => fieldsNow.some((x) => rx.test(x.nl + " | " + x.nid));
      const ctx = { splitAddress: has(/address line 1|addressline1|street address|address 1\b/) || (has(/\bcity\b/) && has(/postal|\bzip\b/)) };
      ctx.fieldValues = () => A.discoverFields().map((x) => ({ c: x.c, label: x.label, type: x.type, section: x.section || "", v: A.isFilled(x) && A.currentValue ? A.currentValue(x) : "" }));
      // The how-did-you-hear dropdown's current answer, for its "Please specify" follow-up (read when asked).
      ctx.hearValue = () => {
        const h = A.discoverFields().find((x) => !["text", "textarea"].includes(x.type) && /how did you (hear|learn|find)|\bsource\b/.test(x.nl));
        return h && A.currentValue ? A.currentValue(h) : "";
      };
      // The job's location, only when an office-attendance question is on the page (read + logged once).
      if (fieldsNow.some((x) => AAF.scope.WORK_RIGHT.test(x.nl) || /\brelocat/.test(x.nl) || OFFICE_Q.test(x.nl) || (x.desc && x.nl.length <= 150 && OFFICE_Q.test(x.desc)))) ctx.job = await AAF.jobInfo();
      const profileTarget = (f, extra) => {
        const r = profileValue(f, p, extra ? { ...ctx, ...extra } : ctx);
        if (r === SKIP || r === undefined || r === ATTEST || r === NEEDS) return r;
        const hasReview = r && typeof r === "object" && !Array.isArray(r) && "review" in r;
        const value = hasReview ? r.value : r;
        const empty = value == null || value === "" || (Array.isArray(value) && !value.some(Boolean));
        // confirm: filled, but outlined yellow for you to confirm (true, or a function asked after the fill:
        // a degree-in-field Yes when the form has no in-progress option).
        const confirm = hasReview && r.confirm ? (typeof r.confirm === "function" ? r.confirm : () => true) : null;
        return { value, hasReview, empty, confirm };
      };
      // The outline after a successful fill: yellow when the rule asks you to confirm, else blue when it
      // asks for a double-check (or `blue` is forced: a replaced value).
      const markFilled = (f, t, blue = false) => {
        if (t.confirm?.()) {
          dbg(`${f.label.slice(0, 60)}: filled, yellow so you confirm it`);
          mark(f, "needs");
          stats.needs++;
        } else if (blue || t.hasReview || reviewAll) { mark(f, "review"); stats.review++; }
      };
      // Fields with the same id + label (e.g. legal vs. preferred First Name) are told apart by order.
      const keyOf = (f) => f.id + "|" + f.nl;
      const withKeys = (list) => {
        const seen = {};
        return list.map((f) => ((f.key = keyOf(f) + "#" + (seen[keyOf(f)] = (seen[keyOf(f)] ?? -1) + 1)), f));
      };
      const scan = () => withKeys(A.discoverFields());

      const questions = [];
      const filledKeys = new Set();
      // A queue, not a one-time list: answering a question can reveal a follow-up (DataPilot: "If hired,
      // can you provide proof of eligibility?" appears only after "Are you legally permitted to work..." =
      // Yes, and was never discovered). A MutationObserver notes new elements; before the next field the
      // form is re-scanned and unseen fields are inserted right after the one just handled ("new field
      // revealed: ..."). When the queue runs out, up to 3 more passes look for anything still unseen.
      const queue = scan();
      const seenKeys = new Set(queue.map((f) => f.key));
      let added = false;
      const revealObs = new MutationObserver((ms) => {
        if (!added && ms.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1))) added = true;
      });
      revealObs.observe(document.body, { childList: true, subtree: true });
      let sectionRevealed = 0;
      const revealNew = (at) => {
        const fresh = scan().filter((x) => !seenKeys.has(x.key));
        for (const x of fresh) {
          seenKeys.add(x.key);
          if (!skippable(x)) dbg(`new field revealed: ${x.label.slice(0, 80)}`);
          else if (x.type && A.lateField?.(x)) sectionRevealed++;
        }
        queue.splice(at, 0, ...fresh);
        return fresh.filter((x) => !skippable(x)).length;
      };
      let qi = 0;
      let extraPasses = 0;
      // The queue, from `qi`: run once for the main pass, and again for fields revealed later (late reveals).
      const runQueue = async () => {
      while (true) {
        if (added) {
          added = false;
          revealNew(qi);
        }
        if (qi >= queue.length) {
          if (extraPasses >= 3 || !(extraPasses++, revealNew(queue.length))) break;
          continue;
        }
        let f = queue[qi++];
        AAF.setStep(`Questions ${qi}/${queue.length}`);
        AAF.reached?.(queue[qi - 1], queue);
        // Earlier fills (Country -> State) can re-render a field, detaching the container we captured.
        if (!f.c.isConnected) {
          f = scan().find((x) => x.key === f.key);
          if (!f) continue;
        }
        const trap = f.type ? trapWhy(f) : "";
        if (trap) {
          if (!namedLogged.has("trap|" + f.label)) {
            namedLogged.add("trap|" + f.label);
            dbg(`possible AI-detection trap, left blank : ${f.label.slice(0, 80)} (${trap})`);
          }
          mark(f, "trap");
          continue;
        }
        if (f.type && LR?.aiUsageQuestion?.(`${f.label} ${f.desc || ""}`)) {
          if (!namedLogged.has("aiusage|" + f.label)) {
            namedLogged.add("aiusage|" + f.label);
            dbg(`AI / tool usage disclosure (an honesty check): answer it yourself, never filled (red): ${f.label.slice(0, 80)}`);
          }
          mark(f, "honesty");
          continue;
        }
        if (f.type && isSensitive(f)) {
          // Never silent: an over-broad SENSITIVE pattern once hid a required BoFL question ("Bank of Fictionland").
          dbg(`sensitive field skipped : ${f.label.slice(0, 80)}`);
          if (f.required && !A.isFilled(f)) { mark(f, "needs"); stats.needs++; }
          continue;
        }
        // Turned off on the form (disabled / read-only): never filled, no outline.
        if (f.type && A.isDisabled?.(f) && !A.isSectionField(f)) {
          if (!namedLogged.has("off|" + f.label)) {
            namedLogged.add("off|" + f.label);
            dbg(`turned off on the form (disabled / read-only), not filled: ${f.label.slice(0, 80)}`);
          }
          continue;
        }
        const skip = skipWhy(f);
        if (skip) {
          // Said once for the kinds no other step logs (sections, files, traps and sensitive fields log their own).
          if (/skills|not on this step/.test(skip) && !namedLogged.has("skip|" + f.label)) {
            namedLogged.add("skip|" + f.label);
            dbg(`not in the main pass (${skip}): ${f.label.slice(0, 80)}`);
          }
          if (/skills|not on this step/.test(skip)) AAF.handled(f);
          continue;
        }
        const t = profileTarget(f);
        if (t === SKIP) {
          // A rule leaves it blank (SMS consent, former names, a follow-up ...): one line, so no field ends without one.
          if (!namedLogged.has("rskip|" + f.label)) {
            namedLogged.add("rskip|" + f.label);
            dbg(`left blank by a rule: ${f.label.slice(0, 80)}`);
          }
          AAF.handled(f);
          continue;
        }
        // A rule decided this one is the user's (office attendance for a job outside the metro list, relationships, an
        // attestation ...). An attestation stays yellow even when the field holds a value: it's theirs to confirm.
        if (t === NEEDS || t === ATTEST) {
          if (t === ATTEST) dbg(`attestation left for you: ${f.label.slice(0, 80)}`);
          if (t === ATTEST || !A.isFilled(f)) {
            mark(f, "needs");
            stats.needs++;
          }
          continue;
        }
        if (t !== undefined) {
          if (t.empty) {
            if (f.required && !A.isFilled(f)) {
              dbg(`profile value is blank, left for you: ${f.label.slice(0, 80)}`);
              mark(f, "needs");
              stats.needs++;
            }
            continue;
          }
          // Already holds a value (a portal's resume parse, or the user): compare before writing.
          // Dates (Workday Month / Day / Year boxes): compared box by box (`dateMatches`), and they count as
          // holding a value once any box has digits.
          const isDate = f.type === "date" && !!A.dateMatches;
          const cur = isDate || (COMPARED.has(f.type) && A.isFilled(f)) ? (A.currentValue?.(f) || "") : "";
          const before = isDate && !/\d/.test(cur) ? "" : cur;
          if (before) {
            const same = isDate ? A.dateMatches(f, t.value) : AAF.matchesValue(before, t.value, f);
            if (editedByUser(f)) {
              // Typed / chosen by hand on this page: never replaced.
              if (same === false) {
                dbg(`${f.label.slice(0, 60)}: you entered "${before.slice(0, 80)}", your profile says ${show(t.value)}; left yours (yellow)`);
                mark(f, "needs");
                stats.needs++;
              } else {
                dbg(`${f.label.slice(0, 60)}: kept your entry "${before.slice(0, 80)}"`);
                AAF.countKept(f);
              }
              filledKeys.add(f.key);
              continue;
            }
            if (same === true) {
              dbg(`${f.label.slice(0, 60)}: kept "${before.slice(0, 80)}" (matches your profile)`);
              AAF.countKept(f);
              filledKeys.add(f.key);
              markFilled(f, t);
              continue;
            }
          }
          let ok = await setField(f, t.value);
          // A named rule's answer that no option matches (BlackRidge: the minors rule's "N/A" on a Yes / No list): that
          // rule is skipped and the rules asked again, so the next one can try; up to 3 times.
          let tt = t;
          // The option exists but the click didn't register (shared/controls.js setChoice): another rule's answer would
          // mean something else, so it isn't asked; the field is left for you.
          if (!ok && f.clickFailed) dbg(`click didn't register on "${f.clickFailed}"; left for you, the next rule isn't tried: ${f.label.slice(0, 80)}`);
          for (let n = 0; !ok && !f.clickFailed && f.ruleName && ["radio", "dropdown", "checkgroup"].includes(f.type) && n < 3; n++) {
            const was = f.ruleName;
            (f.skipRules ||= new Set()).add(was);
            const next = profileTarget(f);
            const nextOk = next && typeof next === "object" && next !== NEEDS && next !== SKIP && next !== ATTEST && !next.empty;
            dbg(`rule "${was}" answered ${show(tt.value)}, but no option matches; ${nextOk ? `the next rule${f.ruleName ? ` ("${f.ruleName}")` : ""} answers ${show(next.value)}` : "no other rule answers it"}: ${f.label.slice(0, 80)}`);
            if (!nextOk) break;
            tt = next;
            ok = await setField(f, tt.value);
          }
          if (ok) {
            filledKeys.add(f.key);
            // It held something else: say what changed, and outline it blue.
            const after = before && (isDate || A.isFilled(f)) ? (A.currentValue?.(f) || "") : "";
            if (before && after && norm(after) !== norm(before)) {
              dbg(`${f.label.slice(0, 60)}: replaced "${before.slice(0, 80)}" with "${after.slice(0, 80)}"`);
              markFilled(f, tt, true);
            } else markFilled(f, tt);
          }
          // Not filled yet: the retry pass below handles it (and marks it yellow if that fails too).
          continue;
        }
        // Unknown field: treat as an application question. One that already shows an answer (yours, or ours from an
        // earlier fill in this tab) is kept and counts as handled (Dodecal's rerun listed kept checkgroups as "unhandled").
        if (A.isFilled(f)) {
          if (!AAF.ours?.(f)) {
            // The employer's page came with it chosen: nobody answered it. A yes / no question is asked again; a box that
            // agrees to being kept or written to is cleared.
            if (!editedByUser(f) && ["radio", "dropdown"].includes(f.type) && /^(yes|no|y|n|true|false)\b/i.test(A.currentValue?.(f) || "") && f.label) {
              dbg(`the form came with "${A.currentValue(f)}" chosen, not by you: left for you: ${f.label.slice(0, 80)}`);
              f.c.dataset.wdafPreset = "1";
              mark(f, "needs");
              stats.needs++;
              f.markedNeeds = true;
              continue;
            }
            if (!editedByUser(f) && f.type === "checkbox" && f.ctrl.checked && !f.required && /\b(future (applications?|opportunit\w+|roles?|openings?)|newsletter|marketing|job alerts?|talent (community|network|pool))\b/i.test(f.label)) {
              dbg(`an opt-in the form came with ticked: cleared: ${f.label.slice(0, 80)}`);
              await A.setField(f, false);
              AAF.handled(f);
              continue;
            }
            dbg(`${f.label.slice(0, 60)}: kept "${String(A.currentValue?.(f) || "(filled)").slice(0, 60)}" (already answered)`);
            AAF.handled(f);
          }
          continue;
        }
        // A fixed education label is a question however short ("CGPA", an optional text box, was skipped here without a
        // word: it never reached the education fallback below). A bare "Website" / "Portfolio" / "Pronouns" stays as
        // before (its own rule, else not a question).
        const isQuestion = f.required || f.label.length > 25 || ["radio", "dropdown", "textarea", "checkgroup"].includes(f.type) || !!globalThis.AAF_QUESTION_RULES?.eduFixedLabel(f.label) || questionLike(f);
        if (!isQuestion || !f.label) continue;
        const why = AAF.leaveWhy(f);
        // A fixed education label in the main pass: the education step didn't take it (no block / education section
        // found for it). Its value is asked of the education step here before it's left for you, and the log says why
        // (Steadfast: School, Degree and Major went yellow with no education line at all).
        if (why && /^education field/.test(why)) {
          const v = A.eduValueFor?.(f, p);
          if (v !== undefined && v !== SKIP && v !== NEEDS) {
            dbg(`education step: no block found for ${f.label.slice(0, 80)}; filled from your education entry 1`);
            if (await setField(f, v)) {
              markFilled(f, { value: v, hasReview: true }, true);
              continue;
            }
          }
          const nothing = /\bc?gpa\b|\bgrade point\b/.test(f.nl) ? "no GPA in your profile" : "nothing in your education for it";
          dbg(`education step: no block found for ${f.label.slice(0, 80)}; ${v === undefined ? nothing : "it couldn't be filled"}, left for you `);
          mark(f, "needs");
          stats.needs++;
          continue;
        }
        if (why) {
          dbg(`${why}: left for you: ${f.label.slice(0, 80)}`);
          mark(f, "needs");
          stats.needs++;
          continue;
        }
        questions.push(f);
      }
      };
      await runQueue();
      // Retry pass: fields that re-rendered or appeared after a dependent fill (e.g. State after Country).
      // Checkboxes count as done when they match the wanted state (unchecked can be the right answer).
      // Radios / toggles / checkbox groups: done = registered in the portal's own state, not just shown.
      const done = (f, v) => {
        if (f.type === "checkbox") return f.ctrl.checked === checkboxOn(v);
        if (["radio", "checkgroup"].includes(f.type) && A.registered?.(f) === false) return false;
        return A.isFilled(f);
      };
      AAF.setStep("Checking answers");
      for (const f of scan()) {
        if (skippable(f)) continue;
        const t = profileTarget(f);
        if (!t || t === SKIP || t === ATTEST || t === NEEDS || t.empty || done(f, t.value)) continue;
        if (AAF.run.noMatch?.has(`${f.type}|${f.nl}`)) {
          dbg(`not retried (no option matched on the first try, the same fill would fail again): ${f.label.slice(0, 80)}`);
          mark(f, "needs");
          stats.needs++;
          continue;
        }
        // The adapter gave up on this field safely (e.g. a category browse found nothing): no second try.
        if (f.c.dataset.wdafGaveUp) {
          mark(f, "needs");
          stats.needs++;
          continue;
        }
        if ((await setField(f, t.value)) && done(f, t.value)) {
          // Filled earlier in this run, then lost (a re-render: Vellum's survey reset a main-form answer).
          if (filledKeys.has(f.key)) {
            if (["radio", "checkgroup", "checkbox"].includes(f.type)) dbg(`re-registered: ${f.label.slice(0, 80)}`);
            continue;
          }
          markFilled(f, t);
        } else {
          mark(f, "needs");
          stats.needs++;
        }
      }

      const markLeft = () => {
        for (const f of questions) if (!f.done && !f.markedNeeds) { mark(f, "needs"); stats.needs++; f.markedNeeds = true; }
      };
      // Asked now, so Jobzeta works on them while the sections below fill.
      markLeft();
      await AAF.askEarly?.(A, (f) => profileTarget(f));

      // Optional adapter step after the main pass (Greenhouse: education, after the resume re-render).
      AAF.setStep("Education");
      if (A.fillLate) await A.fillLate(p, stats);

      const pageTrap = pageTrapText();
      if (pageTrap) dbg(`possible AI-detection text on the page (not a field), ignored: ${pageTrap}`);
      // "5a. Up to 2 rounds each time.
      const lateReveal = async (when) => {
        for (let round = 0; round < 2; round++) {
          // The portal gets 400 ms to render the follow-up, counted from the last thing done on the form.
          await sleep(Math.max(0, 400 - (performance.now() - (AAF.actedAt || 0))));
          added = false;
          const at = queue.length;
          sectionRevealed = 0;
          const n = revealNew(at);
          if (!n && !sectionRevealed) return;
          dbg(`late reveal ${when}: ${n} new field${n === 1 ? "" : "s"}${sectionRevealed ? `, ${sectionRevealed} education / work field${sectionRevealed === 1 ? "" : "s"}` : ""}`);
          if (sectionRevealed && A.fillLate) await A.fillLate(p, stats, { late: true });
          qi = at;
          extraPasses = 2; // one more look at the end of the queue, not three
          await runQueue();
        }
      };
      AAF.setStep("Looking for follow-up questions");
      await lateReveal("after the main pass");
      markLeft();
      // What no rule could place, worked out from their details (shared/ask.js). An answer can reveal a follow-up.
      AAF.setStep("Reading the other questions");
      for (let round = 0; round < 2 && (await AAF.askJobzeta?.(A, (f) => profileTarget(f), stats)); round++) {
        await lateReveal("after the other questions");
        markLeft();
      }

      AAF.setStep("Final check");
      await verifySweep(stats);
      stepsDone.add(stepNow());
      await lateReveal("after the final sweep");
      markLeft();
      revealObs.disconnect();
      // Adapter re-checks after the fill (Ashby: every Yes / No checked now, then answers reset by a late resume parse
      // re-checked in the background).
      await A.afterFill?.();
      // Every field ends with an outcome (Notional: "New Grad 2027 Application Questions : Why are you interested in
      // Notional? ..." got no log line at all): one that no step filled, kept, outlined or logged is said here and
      // outlined yellow when required and empty. Files (the resume step) and Workday's search prompts (its sections)
      // are left out.
      for (const f of A.discoverFields()) {
        if (!f.type || f.type === "file" || f.type === "multi" || AAF.run.handled.has(f.c) || AAF.run.handled.has(`${f.type}|${f.nl}`) || f.c.dataset.wdaf) continue;
        const ours = AAF.ours?.(f);
        if (ours) {
          dbg(`${f.label.slice(0, 60)}: kept (filled by this extension earlier)`);
          AAF.countKept(f);
          continue;
        }
        const empty = !A.isFilled(f);
        // Taken for part of a job or school entry, which no entry then filled ("Current Employer" on its own): asked again.
        if (empty && f.label && ["text", "dropdown", "radio"].includes(f.type)) {
          const t = profileTarget({ ...f, section: "" });
          if (t && typeof t === "object" && !t.empty && (await setField(f, t.value))) { markFilled(f, t, true); continue; }
        }
        // An employer's or school's country the form came with, for someone who lives elsewhere.
        if (!empty && f.type === "dropdown" && /^country\b/.test(f.nl) && !editedByUser(f) && AAF.scope.codeOf(A.currentValue?.(f) || "") && AAF.scope.codeOf(p.country) !== AAF.scope.codeOf(A.currentValue(f))) {
          dbg(`country the form came with ("${A.currentValue(f)}"), not yours: left for you`);
          f.c.dataset.wdafPreset = "1"; mark(f, "needs"); stats.needs++;
          continue;
        }
        dbg(`unhandled field: ${(f.label || "(no label)").slice(0, 80)} (${f.type}, ${empty ? "empty" : "holds a value"})${empty && f.required ? "; left for you (yellow)" : ""}${f.label ? "" : `; no question label found, its markup: ${AAF.fieldHtml(f)}`}`);
        if (empty && f.required) {
          mark(f, "needs");
          stats.needs++;
        }
      }
      dbg(`fill time: ${Date.now() - tFill} ms (paused ${AAF.fillClock.end()} ms)`);
      try {
        chrome.runtime.sendMessage({ type: "PAUSED", paused: false, done: true }).catch(() => {});
      } catch {}

      // The counts: filled / kept from the run tally (counted where "ok" / "kept" is logged, once per field),
      // yellow / blue from the outlines actually on the page.
      // The employer's page broke under the fill (Workable shows only an error page when an upload of its own fails):
      // nothing is filled in, whatever the count says.
      if (!A.isFormPage() && !A.discoverFields().length) {
        const error = "The employer's form stopped working before it was filled. Open it again to try once more.";
        dbg("the form is gone from the page");
        toast(error, 12000);
        return { error };
      }
      return await finishRun(stats, false);
    } catch (e) {
      if (e instanceof AAF.Cancelled && AAF.stoppedByUser) {
        const at = AAF.step || "the start";
        AAF.cancel.reason = ""; // the cleanup below may wait
        dbg(`fill stopped by user at ${at}`);
        try {
          if (began) await Promise.race([Promise.resolve(A.closePopups?.()), new Promise((r) => setTimeout(r, 1500))]);
        } catch {}
        AAF.noLearnUntil = Date.now() + 3000;
        const stats = await finishRun(runStats || { filled: 0, kept: 0, review: 0, needs: 0 }, true);
        return { ...stats, stopped: true };
      }
      if (e instanceof AAF.Cancelled) {
        dbg(`fill stopped: ${e.message}`);
        AAF.hideToast?.();
        return { error: `stopped: ${e.message}` };
      }
      dbg(`fill failed: ${e.message}`);
      toast("Autofill stopped. What’s filled so far stays. Reload the page to try again.", 12000);
      return { error: e.message };
    } finally {
      progress.end();
      u.btn.style.display = "";
      if (AAF.stoppedByUser) AAF.noLearnUntil = Date.now() + 3000;
      clearInterval(stepWatch);
      AAF.cancel.reason = "";
      AAF.fillClock.end();
      running = false;
      AAF.filling = false;
      u.btn.disabled = false;
    }
  }
  AAF.fillPage = fillPage;

  chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
    if (msg?.type === "FILL") {
      // A frame with no form of its own (iCIMS's top page around its form iframe) stays quiet, so the
      // popup / shortcut gets the form frame's result.
      if (A.passiveFrame?.()) return;
      // A child frame without an application form stays quiet too: the first frame to answer is the one
      // the popup / badge report, and an empty frame's "Filled 0" used to win.
      if (window.top !== window && !A.isFormPage()) return;
      fillPage().then(sendResponse);
      return true;
    }
    // The result of a fill in a child frame (iCIMS, embedded forms), shown by this top frame (the iCIMS job page
    // runs our scripts; elsewhere the background injects the same toast).
    if (msg?.type === "SHOW_RESULT" && window.top === window && msg.data) {
      AAF.hideToast?.();
      sendResponse(!!globalThis.AAF_DONE_TOAST?.(msg.data, {}));
      return;
    }
    // "need you" clicked in the top page's toast: scroll this frame to its first yellow field.
    if (msg?.type === "SCROLL_NEEDS") {
      sendResponse({ left: AAF.showNeeds() });
      return;
    }
    if (msg?.type === "PING") sendResponse({ ok: true });
    // From the Jobzeta page this form was opened on (shared/mirror.js). While a fill runs, only a look.
    if (msg?.type === "FORM_ACT") {
      if (running) { sendResponse({ ok: false, busy: true, error: "Still filling in. One moment." }); return; }
      AAF.mirrorAct(A, msg).then(sendResponse);
      return true;
    }
  });
})();
