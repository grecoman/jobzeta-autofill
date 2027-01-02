// The form as Jobzeta shows it. For a form opened from a Jobzeta page in a background tab: its questions and what's in them
// go to that page (and nowhere else), the applicant answers and edits there, and each change goes into the real form here.
// Their Submit or Next on Jobzeta presses this form's own button, once. Nothing here acts by itself, and a CAPTCHA, a
// sign-in, a password, an ID number or a file they have to add is theirs to do on this page.
(() => {
  const AAF = globalThis.AAF;
  if (!AAF.once("mirror")) return;
  const { norm, visible, dbg, delay, unmark } = AAF;
  const text = (el) => (el?.innerText || el?.value || "").replace(/\s+/g, " ").trim();
  const LEAVE = /\bleave (this )?(field |box )?(blank|empty)\b/i; // a trap for scripts, never a question
  const CHOICE = ["radio", "dropdown", "checkgroup"];
  const SHOWN = new Set(["text", "textarea", "date", "checkbox", ...CHOICE]);
  const optionsOf = new Map(); // field key -> option texts, once read (reading a styled menu opens it)
  let on = false, chain = Promise.resolve(), refused = "";
  // A question by its words and its place among the same words: some sites give their controls new ids after every answer.
  const nameOf = (f) => `${f.type}|${f.nl || f.id}`;
  AAF.keepOptions = (f, options) => { if (options?.length) optionsOf.set(nameOf(f), options); };

  // A control keeps the key it was first given, so an answer for one "County" never lands in another that came in above it.
  const keyOf = new WeakMap();
  const fieldsNow = (A) => {
    const list = A.discoverFields().filter((f) => f.type && f.c?.isConnected), used = new Set();
    const el = (f) => f.ctrl || f.c;
    for (const f of list) { const k = keyOf.get(el(f)); f.mkey = k && k.startsWith(nameOf(f) + "#") && !used.has(k) ? k : ""; if (f.mkey) used.add(k); }
    for (const f of list) if (!f.mkey) {
      let n = 0;
      while (used.has(`${nameOf(f)}#${n}`)) n++;
      used.add((f.mkey = `${nameOf(f)}#${n}`));
      keyOf.set(el(f), f.mkey);
    }
    return list;
  };
  const NOT_VALID = /\b(must (be|have|contain|match)|invalid|not (a )?valid|valid \w+|too (long|short))\b/i;
  // A box that turns what's typed into tags and empties itself (Paylocity's Skills): shown as one line, split by commas.
  const tagBox = (f) => (f.type === "text" && f.ctrl?.closest?.(".react-tagsinput")) || null;
  const tagsIn = (box) => [...box.querySelectorAll(".react-tagsinput-tag")].map(text);
  const valuesOf = (A, f) => {
    if (tagBox(f)) { const t = tagsIn(tagBox(f)).filter(Boolean).join(", "); return t ? [t] : []; }
    if (f.type === "checkbox") return f.ctrl.checked ? ["Yes"] : [];
    if (f.type === "checkgroup") return A.choices ? A.choices(f).filter((o) => o.el.checked).map((o) => o.text) : [];
    const v = A.isFilled(f) || f.type === "date" ? String(A.currentValue?.(f) || "").trim() : "";
    return v ? [v] : [];
  };
  // What the site says is wrong, in its own words: short text in red, whatever it's built of ("Must be a valid zip code").
  const isRed = (c) => { const m = c.match(/\d+(\.\d+)?/g)?.map(Number); return !!m && m[0] > 140 && m[0] - m[1] > 70 && m[0] - m[2] > 60; };
  const redLines = (root) => [...(root?.querySelectorAll("*") || [])].filter((el) => !el.matches("input, select, textarea, option, svg, svg *, script, style") && !AAF.isOwnUI?.(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim().length > 5) && visible(el) && isRed(getComputedStyle(el).color)).map(text).filter((t) => t.length > 5 && t.length < 200);
  const said = new Map(); // question -> its complaint, until it's answered again
  // Around the field, as far as no other question comes in.
  function around(f, fields) {
    let c = f.c;
    for (let i = 0; i < 3 && c.parentElement && !c.parentElement.matches("form, body, main"); i++) {
      if (fields.some((o) => o.c !== f.c && !f.c.contains(o.c) && c.parentElement.contains(o.c))) break;
      c = c.parentElement;
    }
    return c;
  }
  const complaint = (f) => {
    if (said.has(f.mkey)) return said.get(f.mkey);
    if (!refused) return "";
    const bad = f.c.querySelector('[aria-invalid="true"]') || f.ctrl?.getAttribute?.("aria-invalid") === "true" || f.ctrl?.validity?.valid === false;
    const near = [...f.c.querySelectorAll('[class*="error" i], [role="alert"]')].filter(visible).map(text).find((t) => t && t.length < 200);
    return near || (bad ? "Their form wants this one looked at." : "");
  };

  // ---- What the applicant has to do on this page itself.
  const SUBMIT = /^(submit|submit (your |my |this )?application|submit (profile|resume|form)|apply|apply now|apply for (this )?(job|position)|send|send (my |your )?application|finish|complete (my |your )?application)$/;
  const NEXT = /^(next|next (step|page|section)|continue|save (and |& )?continue|proceed|review( application)?)$/;
  function sendButton(A, fields) {
    const last = fields.filter((f) => visible(f.c)).at(-1)?.c;
    const form = last?.closest("form");
    const all = [...document.querySelectorAll('button, input[type="submit"], input[type="button"], a[role="button"], [role="button"], a[id*="submit" i]')].filter((b) => visible(b) && !AAF.isOwnUI?.(b) && !b.closest("nav, header, footer, [role=search]"));
    const named = (rx) => all.filter((b) => rx.test(norm(text(b) || b.getAttribute("aria-label") || "")) && (!form || form.contains(b) || !b.closest("form") || b.getAttribute("form") === form.id));
    // The one below the questions: a posting's own Apply button sits above them.
    const below = (list) => list.filter((b) => !last || !!(last.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)).at(0);
    const next = below(named(NEXT)), submit = below(named(SUBMIT)) || (form && [...form.querySelectorAll('button[type="submit"], input[type="submit"]')].filter(visible).at(-1));
    const b = next && !submit ? next : submit || next;
    return b ? { b, final: b !== next, off: !!b.disabled || b.getAttribute("aria-disabled") === "true" } : null;
  }
  const CAPTCHA = 'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="challenges.cloudflare"], iframe[src*="arkoselabs"]';
  function captcha() {
    for (const i of document.querySelectorAll(CAPTCHA)) {
      const r = i.getBoundingClientRect(), s = getComputedStyle(i);
      if (s.visibility === "hidden" || s.display === "none" || r.width < 60 || r.height < 40 || r.bottom < 0 || +getComputedStyle(i.parentElement).opacity === 0) continue;
      if (i.closest('.grecaptcha-badge, [style*="visibility: hidden"]')) continue; // the badge of one that runs by itself
      if (/size=invisible/.test(i.src) && r.height < 100) continue;
      const answer = i.closest("form, body").querySelector('[name="g-recaptcha-response"], [name="h-captcha-response"], [name="cf-turnstile-response"]');
      if (r.height > 200 || !answer?.value) return r.height > 200 ? "challenge" : "box";
    }
    return "";
  }

  // A control with no label: the words just before it ("From", "To"), after the last control.
  function before(f) {
    for (let el = f.c, i = 0; el && i < 4; el = el.parentElement, i++) {
      for (let p = el.previousSibling; p; p = p.previousSibling) {
        const t = p.nodeType === 3 ? p.data.trim() : p.nodeType === 1 ? text(p) : "";
        if (t && t.length < 120) return t;
        if (t || (p.nodeType === 1 && p.querySelector?.("input, select, textarea"))) return "";
      }
    }
    return "";
  }
  // The site's own explanation under a question, as written there (the engine's copy is squeezed for matching).
  function helpFor(f, label) {
    const ids = [f.ctrl, f.c].flatMap((el) => (el?.getAttribute?.("aria-describedby") || "").split(/\s+/)).filter(Boolean);
    const els = [...ids.map((id) => document.getElementById(id)), ...f.c.querySelectorAll('[class*="description" i], [class*="help" i], [class*="hint" i], [class*="footnote" i], [data-automation-id$="-footnote"]')].filter(Boolean);
    const lines = [];
    for (const el of els) {
      if (!visible(el) || el.closest("label, button, [role=listbox]") || el.querySelector("input, select, textarea, button, label") || /error|placeholder/i.test(`${el.className} ${el.id}`) || el.getAttribute("role") === "alert") continue;
      const t = (el.innerText || "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
      if (t.length > 3 && norm(t) !== norm(label) && !/^\d+ ?\/ ?\d+$/.test(t) && !lines.some((x) => x.includes(t))) lines.push(t);
    }
    return lines.join("\n").slice(0, 600);
  }
  // Which job, school or part of their form a question is about, for one whose own words don't say ("Address line 1", again and again).
  const HEAD = 'h2, h3, h4, h5, h6, legend, [role="heading"]';
  function headingOver(f) {
    for (let el = f.c, i = 0; el && el !== document.body && i < 10; el = el.parentElement, i++) {
      const own = el.matches("form") ? null : el.querySelector(HEAD);
      const over = [...(el.parentElement?.querySelectorAll(HEAD) || [])].filter((h) => visible(h) && !h.contains(f.c) && h.compareDocumentPosition(f.c) & Node.DOCUMENT_POSITION_FOLLOWING).at(-1) || own;
      const t = over && visible(over) && over.compareDocumentPosition(f.c) & Node.DOCUMENT_POSITION_FOLLOWING ? text(over).replace(/\s*[*✱]\s*$/, "") : "";
      if (t && t.length <= 100 && norm(t) !== f.nl) return t;
    }
    return "";
  }
  function partOf(A, f, fields) {
    const kind = f.eduBlock ? "education" : f.workBlock ? "work" : f.history?.kind;
    if (!kind) return headingOver(f);
    const n = f.history?.n ?? (kind === "work" ? f.workIdx : f.eduIdx) ?? 0;
    const same = (x) => (f.history ? x.history?.el === f.history.el : kind === "work" ? x.workBlock && (x.workIdx || 0) === n : x.eduBlock && (x.eduIdx || 0) === n);
    const called = { work: /\b(company|employer)( name)?\b/, education: /\b(school|university|college|institution)( name)?\b/, reference: /\bname\b/ }[kind];
    const named = fields.find((x) => same(x) && ["text", "dropdown"].includes(x.type) && called.test(x.nl) && !/\b(address|phone|website|city|state)\b/.test(x.nl) && A.isFilled(x));
    const name = named ? String(A.currentValue?.(named) || "").trim().slice(0, 80) : "";
    return `${{ work: "Job", education: "School", reference: "Reference" }[kind]} ${n + 1}${name ? `: ${name}` : ""}`;
  }
  function sayWhich(A, rows, fields) {
    const alike = new Map();
    for (const r of rows) { const k = norm(r.row.label); alike.set(k, [...(alike.get(k) || []), r]); }
    for (const list of alike.values()) {
      if (list.length < 2 && !list[0].f.history && !list[0].f.workBlock && !list[0].f.eduBlock) continue;
      const parts = list.map(({ f }) => partOf(A, f, fields));
      list.forEach(({ row }, i) => {
        // Alike under one heading, or under none: at least which of them it is.
        const shared = list.length > 1 && parts.filter((p) => p === parts[i]).length > 1;
        const line = [parts[i] && `For: ${parts[i]}`, shared && `${i + 1} of ${list.length} on their form`].filter(Boolean).join(", ");
        if (line) row.help = [line, row.help].filter(Boolean).join("\n").slice(0, 600);
      });
    }
  }
  function read(A) {
    const fields = fieldsNow(A), there = [], out = [], rows = [];
    for (const f of fields) {
      const mark = f.c.dataset.wdaf, label = String(f.label || "").replace(/\s*[*✱]\s*$/, "").trim();
      if (mark === "trap" || LEAVE.test(`${label} ${f.desc || ""}`) || /^hp_|honeypot/i.test(`${f.ctrl?.name || ""} ${f.ctrl?.id || ""}`) || !visible(f.c) || A.isDisabled?.(f)) continue;
      if (f.type === "file") { if (f.required && !A.isFilled(f) && !/resume|\bcv\b|cover/i.test(label) && ![...(AAF.run?.missing?.values() || [])].some((m) => m.box === f.c || m.box?.contains(f.c) || f.c.contains(m.box))) { const what = /^file.?input$/i.test(label) ? "" : label; there.push(what ? `Add a file: ${what}` : "Add a file"); } continue; }
      // Chosen by the employer's page, not by anyone: shown unanswered until they answer it.
      const preset = (f.c.dataset.wdafPreset && mark === "needs") || AAF.presetCountry?.(f), values = SHOWN.has(f.type) && !preset ? valuesOf(A, f) : [];
      const blank = !values.length;
      if (AAF.isSensitive(f) || !SHOWN.has(f.type)) { if (f.required && !A.isFilled(f)) there.push(label || "A question"); continue; }
      if (!label && !blank) continue;
      const native = ["date", "month", "number", "email", "tel", "url"].includes(f.ctrl?.type) ? f.ctrl.type : "";
      const error = complaint(f);
      const row = { key: f.mkey, label: (label || f.ctrl?.getAttribute?.("aria-label") || text(f.c).slice(0, 160) || before(f) || (native === "date" ? "Date" : "Question")).slice(0, 1200), type: f.type, required: !!f.required, values: values.map((v) => v.slice(0, 5000)),
        state: error || (blank && (f.required || preset || mark === "needs" || mark === "honesty")) ? "needs" : blank ? "optional" : mark === "review" ? "check" : "done" };
      const help = tagBox(f) ? "Put a comma between them." : helpFor(f, label);
      if (help) row.help = help;
      if (error) row.error = error.slice(0, 200);
      if (A.isSectionField?.(f) || f.workBlock || f.eduBlock) row.section = f.eduBlock ? "Education" : "Work and education";
      if (f.type === "radio" || f.type === "checkgroup" || (f.type === "dropdown" && f.kind === "native")) row.options = A.choices ? A.choices(f).map((o) => o.text) : [];
      else if (f.type === "dropdown") row.options = optionsOf.get(nameOf(f)) || (A.afterTyping?.(f) ? [] : undefined); // none: a box to type in
      if (row.options) row.options = row.options.filter((o) => o && !/^(select|choose|please select)\b.{0,20}$|^-+$/i.test(o)).slice(0, 300).map((o) => o.slice(0, 300));
      if (native) row.native = native;
      if (f.ctrl?.placeholder && f.type !== "dropdown" && !tagBox(f)) row.hint = String(f.ctrl.placeholder).slice(0, 80);
      if (f.ctrl?.maxLength > 0) row.max = f.ctrl.maxLength;
      out.push(row);
      rows.push({ f, row });
    }
    try { sayWhich(A, rows, fields); } catch (e) { dbg(`which part a question is about: ${e.message}`); }
    // Something required that isn't one of these questions (an unusual control, a missing file).
    for (const c of document.querySelectorAll(AAF.OPEN)) {
      if (fields.some((f) => f.type !== "file" && (f.c === c || f.c.contains(c) || c.contains(f.c)))) continue;
      const missing = [...(AAF.run?.missing?.values() || [])].find((m) => m.box === c || m.box?.contains(c) || c.contains(m.box));
      const what = missing ? `Attach your ${missing.what}` : text(c).slice(0, 120) || "One more question";
      if (!there.includes(what)) there.push(what);
    }
    if (captcha() === "box") there.push("Confirm you’re not a robot");
    const files = (AAF.run?.files || []).filter((r) => !AAF.run.missing?.has(r.what)).map((r) => ({ what: r.what, name: r.file.name }));
    const send = sendButton(A, fields);
    return { fields: out.slice(0, 250), files, there: there.slice(0, 20), send: send ? (send.final ? "submit" : "next") : "none", ...(refused && { refused }) };
  }
  const tell = (A) => { if (on && AAF.alive() && A.isFormPage()) chrome.runtime.sendMessage({ type: "FORM_STATE", form: read(A) }).catch(() => {}); };
  // The fill has ended, here or on a later step: the page gets what's on the form now.
  AAF.mirrorNow = async (A) => {
    if (!on) return;
    // The menus of questions still open, read once so their choices show at once on Jobzeta. A slow one doesn't hold up the
    // rest: the form shows, and what they change meanwhile waits its turn behind this.
    const soon = setTimeout(() => tell(A), 700);
    await (chain = chain.catch(() => {}).then(() => readMenus(A)));
    clearTimeout(soon);
    tell(A);
  };
  async function readMenus(A) {
    for (const f of fieldsNow(A).filter((f) => f.type === "dropdown" && f.kind !== "native" && f.c.dataset.wdaf === "needs" && !optionsOf.has(nameOf(f)) && !A.afterTyping?.(f)).slice(0, 25)) AAF.keepOptions(f, await A.readOptions(f).catch(() => null));
  }
  // While it fills: each question as it's reached and each answer as it lands, so the wait on Jobzeta shows what's happening.
  // It only reports; a problem here never touches the fill.
  const ids = new WeakMap();
  let nth = 0, total = 0;
  const report = (m) => { if (on && AAF.alive()) chrome.runtime.sendMessage({ type: "FORM_FILL", fill: { run: AAF.run?.startedAt || 0, total, ...m } }).catch(() => {}); };
  const plain = (f) => String(f.label || "").replace(/\s*[*✱]\s*$|\s*\((required|optional)\)\s*$/gi, "").trim().slice(0, 160);
  const showable = (f) => SHOWN.has(f.type) && f.c?.dataset.wdaf !== "trap" && !LEAVE.test(`${f.label} ${f.desc || ""}`) && !AAF.isSensitive(f) && visible(f.c) && !!plain(f);
  AAF.reached = (f, queue) => {
    if (!on) return;
    try {
      total = queue.filter((x) => x.type && SHOWN.has(x.type)).length + (AAF.run?.files?.length || 0);
      if (showable(f)) report({ now: plain(f) });
    } catch {}
  };
  AAF.landed = (f) => {
    if (!on) return;
    try {
      if (typeof f === "string") {
        const file = (AAF.run?.files || []).find((r) => r.what === f);
        if (file) report({ id: f, label: f === "resume" ? "Resume" : "Cover letter", value: file.file.name.slice(0, 160), file: true });
        return;
      }
      const A = AAF.adapter;
      if (!f?.type || !A || !showable(f)) return;
      // The choice as it read in the menu: a phone's Country box shows "+1" once "United States +1" is picked.
      const has = String(A.currentValue?.(f) || ""), said = f.picked && String(f.picked).includes(has) ? f.picked : has;
      const value = (f.type === "checkbox" ? "Yes" : f.type === "checkgroup" ? valuesOf(A, f).join(", ") : String(said)).replace(/\s+/g, " ").trim().slice(0, 160);
      if (!ids.has(f.c)) ids.set(f.c, "q" + nth++);
      if (value) report({ id: ids.get(f.c), label: plain(f), value });
    } catch {}
  };
  AAF.mirrorOn = () => { on = true; AAF.fillBehind(true); };

  function plainSet(el, v) {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    el.focus();
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    for (const t of ["input", "change"]) el.dispatchEvent(new Event(t, { bubbles: true }));
    el.dispatchEvent(new FocusEvent("blur"));
    el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  }
  async function set(A, key, values) {
    const f = fieldsNow(A).find((x) => x.mkey === key);
    if (!f) return { ok: false, error: "That question isn’t on the form any more." };
    values = values.map((v) => String(v)).filter((v) => v.trim());
    let ok = false;
    said.delete(key);
    const red = new Set(redLines(around(f, fieldsNow(A))));
    AAF.filling = true;
    try {
      if (f.type === "checkbox") ok = f.ctrl.checked === !!values.length || (await AAF.setField(f, !!values.length)) || f.ctrl.checked === !!values.length;
      else if (f.type === "checkgroup") {
        for (const o of A.choices(f)) if (o.el.checked !== values.includes(o.text)) { o.el.click(); await delay(60); }
        ok = A.choices(fieldsNow(A).find((x) => x.mkey === key) || f).every((o) => o.el.checked === values.includes(o.text));
      } else if (f.type === "radio" && values.length && A.choices) {
        // A plain press, as a person's; the engine's own ways of pressing a stubborn one come after.
        const pick = (g) => A.choices(g).find((o) => o.text === values[0]), hit = pick(f);
        if (hit) {
          (hit.el.labels?.[0] || hit.el).click();
          for (let i = 0; i < 6 && !ok; i++) {
            await delay(80);
            const g = fieldsNow(A).find((x) => x.mkey === key) || f;
            ok = A.currentValue(g) === values[0] && A.registered?.(g) !== false;
          }
        }
        ok ||= await AAF.setField(fieldsNow(A).find((x) => x.mkey === key) || f, values);
      } else if (tagBox(f)) {
        const box = () => tagBox(fieldsNow(A).find((x) => x.mkey === key) || f) || tagBox(f), want = [...new Set((values[0] || "").split(/[,;\n]/).map((t) => t.trim()).filter(Boolean))].slice(0, 40);
        for (let i = 0, a; i < 80 && (a = box().querySelector(".react-tagsinput-remove")); i++) { a.click(); await delay(40); }
        for (const t of want) { plainSet(box().querySelector("input"), t); await delay(80); }
        ok = tagsIn(box()).filter(Boolean).join("|") === want.join("|");
      } else if (["text", "textarea"].includes(f.type)) {
        // Exactly what they typed, line breaks and all.
        plainSet(f.ctrl, values[0] || "");
        await delay(120);
        const digits = (s) => s.replace(/\D/g, ""), now = f.ctrl.isConnected ? f.ctrl.value : A.currentValue(fieldsNow(A).find((x) => x.mkey === key) || f);
        ok = now.trim() === (values[0] || "").trim() || (/\d{4}/.test(now) && digits(now).endsWith(digits(values[0] || "x"))) || (!!values[0] && (await AAF.setField(f, values[0])));
      } else if (!values.length) ok = !A.isFilled(f);
      else ok = await AAF.setField(f, f.type === "date" ? values[0] : [values[0]]);
      if (!ok) return { ok: false, error: values.length ? "Their form didn’t take that answer. Try another, or answer it on their page." : "Their form doesn’t let you clear this one." };
      const live = fieldsNow(A).find((x) => x.mkey === key) || f;
      AAF.dropOurs?.(live); // theirs now: kept on a refill, and worth remembering
      AAF.markUserEdited?.(live.ctrl || live.c);
      unmark(live.c);
      dbg(`set from Jobzeta: ${f.label.slice(0, 80)}`);
      await delay(250); // a follow-up question may appear, or what the site thinks of the answer
      const list = fieldsNow(A), again = list.find((x) => x.mkey === key);
      const wrong = again && values.length && redLines(around(again, list)).find((t) => !red.has(t) && t !== values[0]);
      if (wrong) said.set(key, wrong);
      return { ok: true };
    } finally { AAF.filling = false; }
  }
  async function options(A, key, term) {
    const f = fieldsNow(A).find((x) => x.mkey === key);
    if (!f) return { ok: false, error: "That question isn’t on the form any more." };
    const list = (await (term && A.searchOptions ? A.searchOptions(f, term) : A.readOptions(f))) || [];
    if (!term) AAF.keepOptions(f, list);
    return { ok: true, options: list.slice(0, 300).map((o) => String(o).slice(0, 300)) };
  }
  // Their Submit or Next, pressed on Jobzeta: this form's own button, once. Then what the site made of it.
  async function press(A) {
    refused = "";
    // A button that's off may be a moment behind the last answer.
    for (let i = 0; i < 10 && sendButton(A, fieldsNow(A))?.off; i++) await delay(300);
    const fields = fieldsNow(A), send = sendButton(A, fields);
    if (!send) return { ok: false, show: true, error: "We couldn’t find their Submit button. Finish it on their page." };
    if (send.off) {
      const open = fields.filter((f) => f.required && SHOWN.has(f.type) && visible(f.c) && !valuesOf(A, f).length).map((f) => f.label.slice(0, 90)).filter(Boolean);
      dbg(`their button is off; required and blank: ${open.join(" | ") || "nothing we can see"}`);
      return { ok: false, show: true, error: open.length ? `Still missing: ${open.slice(0, 3).join("; ")}.` : "Their form wants something more that we can’t see from here. Open their page to finish it. Your answers are already in." };
    }
    if (captcha() === "box") return { ok: false, show: true, error: "Their site asks you to confirm you’re not a robot. Do that on their page, then submit there." };
    const wrong = () => fieldsNow(A).filter((f) => f.c.querySelector('[aria-invalid="true"]') || f.ctrl?.getAttribute?.("aria-invalid") === "true").length, wrongBefore = wrong();
    const before = fields.map((f) => f.nl).sort().join("|"), had = document.body.innerText, redBefore = new Set(redLines(document.body));
    if (send.final) AAF.armSubmission?.(send.b); else AAF.nextPressed?.(send.b);
    dbg(`${send.final ? "submit" : "next"} pressed for the applicant, who pressed it on Jobzeta`);
    // The browser holds back a form with a required blank, and says so only on their page: it names each one as it does.
    // Some sites send the form themselves whatever it says, so it counts only when nothing else happens.
    const stops = new Set(), heard = (e) => stops.add(e.target);
    document.addEventListener("invalid", heard, true);
    send.b.click();
    await delay(50);
    document.removeEventListener("invalid", heard, true);
    for (const until = Date.now() + 25000; Date.now() < until;) {
      await delay(500);
      if (send.final && (await AAF.checkSubmission?.())) return { ok: true, sent: true };
      if (captcha() === "challenge") return { ok: false, show: true, error: "Their site wants to check that you’re a person. Finish that on their page." };
      if (!A.isFormPage()) continue;
      const now = fieldsNow(A);
      if (now.map((f) => f.nl).sort().join("|") !== before) { if (!send.final) return { ok: true, next: true }; }
      const bad = wrong() > wrongBefore, late = Date.now() > until - (send.final ? 1000 : 19000);
      // Something that was already marked wrong counts once the form has clearly not moved on.
      const red = redLines(document.body).filter((t) => !redBefore.has(t) || (late && NOT_VALID.test(t)));
      const alert = [...document.querySelectorAll('[role="alert"], [class*="error" i]')].filter(visible).map(text).find((t) => t && t.length < 240 && !had.includes(t));
      if ((bad || alert || red.length || stops.size) && Date.now() > until - 22000) {
        const names = [...new Set([...stops].map((el) => fields.find((f) => f.c.contains(el))?.label || text(el.labels?.[0])).filter(Boolean))];
        // Each complaint beside its question, where it can be told.
        for (const f of now) { const t = redLines(around(f, now)).find((x) => red.includes(x)); if (t) said.set(f.mkey, t); }
        refused = alert || red[0] || (names.length ? `Still missing or not right: ${names.slice(0, 3).map((n) => n.replace(/\s*[*✱]\s*$/, "").slice(0, 90)).join("; ")}.` : "Their form found something to fix.");
        return { ok: false, error: refused };
      }
    }
    return { ok: false, show: true, error: "Their site hasn’t confirmed it yet. Look at their page before you send it again." };
  }

  // One at a time, in the order they were made: an answer typed just before Submit is in before it's pressed.
  AAF.mirrorAct = (A, msg) => { const asked = Date.now(); return (chain = chain.catch(() => {}).then(async () => {
    if (!on) AAF.mirrorOn();
    if (!A.isFormPage() && msg.act !== "read") return { ok: false, error: "The form isn’t open any more." };
    let r;
    try {
      r = msg.act === "set" ? await set(A, String(msg.key), Array.isArray(msg.values) ? msg.values : []) : msg.act === "options" ? await options(A, String(msg.key), String(msg.term || "")) : msg.act === "submit" ? await press(A) : { ok: A.isFormPage() };
    } catch (e) {
      dbg(`from Jobzeta, ${msg.act} failed: ${e.message}`);
      r = { ok: false, error: "That didn’t work. Try again, or do it on their page." };
    }
    if (msg.act !== "options" && !r?.next) tell(A);
    dbg(`from Jobzeta: ${msg.act}, ${Date.now() - asked} ms`);
    return r;
  })); };
})();
