// Bridge: job sites that shared/form.js has no hand-written adapter for. Each entry in SITES becomes a full adapter.
// Where Autograph (GPL-3.0, vendor/autograph) has one, its label reader, dropdown detection and exclusions are used;
// answers, resume upload, highlights and guards all come from the shared engine, so only one filler touches a page.
(() => {
  const AAF = globalThis.AAF;
  if (!AAF.once("adapter:bridge")) return;
  const { visible, click, key, typeInto, waitFor, sleep, norm } = AAF;
  const text = (el) => (el?.innerText || el?.textContent || "").replace(/\s+/g, " ").trim();
  const STATES = Object.fromEntries("AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming".split("|").map((s) => [s.slice(0, 2), s.slice(3)]));
  // JZ_SYSTEM: an employer's own address the applicant allowed, with this system behind it (background.js addScripts).
  const OWN = globalThis.JZ_SYSTEM;
  const isOn = (site) => (OWN ? site.name === OWN : site.host.test(location.hostname));
  const FIELDS = "input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=search]), select, textarea";
  const PLACEHOLDER = /^[-–—\s]*(please )?(select|choose|search|type)\b.{0,30}$|^((veuillez )?(s[ée]lectionner|choisir)|bitte (aus)?w[äa]hlen|ausw[äa]hlen|selecci[oó]n(ar|e)|elegir|selecteer|kies|selezion(a|are)|selecion(e|ar))(?![\p{L}]).{0,30}$|^[-–. ]*$/iu;
  // Never fields of ours: passwords (accounts are the applicant's to create), honeypots, cookie banners, captchas.
  // Pinpoint's hidden twin of each menu, there only so the browser can say "required".
  const IGNORE = ['input[tabindex="-1"][autocomplete="off"][style*="opacity: 0"]', "#job-page-app-desktop-phone", 'input[type="password"]', '[name^="hp_"]', '[id^="hp_"]', '[name*="honeypot" i]', '[id*="honeypot" i]', '[aria-label*="leave this field blank" i]', '[id^="ot-"]', "#onetrust-consent-sdk *", '[id*="recaptcha"]', '[name*="captcha"]', '[name="cf-turnstile-response"]'].join(", ");
  const OPTIONS = '[role="option"], .oj-listbox-result-label, .sapMSelectList li, .sapMComboBoxList li, .pl-select__option, .fab-MenuOption, .fab-Select__option, .ant-select-item-option, .rw-list-option';

  // name, host, Autograph's adapter (when it has one), and settings for shared/form.js.
  const SITES = [
    { name: "oracle", host: /\.oraclecloud\.com$/, ag: "ORACLE" },
    { name: "successfactors", host: /\.(successfactors|sapsf)\.(com|eu)$/, ag: "SUCCESSFACTORS" },
    { name: "paylocity", host: /^recruiting\.paylocity\.com$/, ag: "PAYLOCITY", skipFile: "#btn-forceResume" } /* the "apply with resume" pop-up's own upload */,
    { name: "ukg", host: /^recruiting2?\.ultipro\.(com|ca)$|\.rec\.pro\.ukg\.net$/, ag: "UKG" },
    { name: "bamboohr", host: /\.bamboohr\.com$/, ag: "BAMBOOHR" },
    { name: "recruitee", host: /\.recruitee\.com$/, ag: "RECRUITEE" },
    { name: "jobvite", host: /^(jobs|careers|hire)\.jobvite\.com$/, ag: "JOBVITE" } /* never app.jobvite.com: its talent-network sign-up widget */,
    { name: "breezy", host: /\.breezy\.hr$/, ag: "BREEZYHR" },
    { name: "eightfold", host: /\.eightfold\.ai$/, ag: "EIGHTFOLD" },
    { name: "smartrecruiters", host: /\.smartrecruiters\.com$/, ag: "SMARTRECRUITERS" },
    { name: "teamtailor", host: /\.teamtailor\.com$/, ag: "TEAMTAILOR" },
    // Not covered by either project.
    { name: "pinpoint", host: /\.pinpointhq\.com$/ },
    // Only where the applicant allowed the site: no fixed address of its own here (background.js OWN_SYSTEMS).
    { name: "workstream", host: /^www\.workstream\.us$/, skipFile: "" },
    { name: "jazzhr", host: /\.applytojob\.com$/ },
    { name: "dayforce", host: /\.dayforcehcm\.com$/ },
    { name: "adp", host: /^(workforcenow|myjobs|recruiting)\.adp\.com$/ },
  ];

  function makeSite(site) {
    const ag = (site.ag && globalThis[`AG_ADAPTER_${site.ag}`]) || {};
    // A trap for bots says so in its label ("Please leave this field blank", BambooHR).
    const isTrap = (el) => /\bleave (this )?(field |box )?(blank|empty)\b/i.test(text(el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || text(el.closest("label")));
    const usable = (el) => !el.matches(IGNORE) && !isTrap(el) && !ag.isExcluded?.(el);

    // The application's root: the <form> with the most visible fields when it holds most of them, else the whole page.
    function formRoot() {
      const all = [...document.querySelectorAll(FIELDS)].filter((el) => visible(el) && usable(el));
      const best = [...document.querySelectorAll("form")].map((f) => [f, all.filter((el) => f.contains(el)).length]).sort((a, b) => b[1] - a[1])[0];
      return best && best[1] >= Math.max(2, all.length * 0.6) ? best[0] : document.querySelector("main") || document.body;
    }
    // An application form, not a job search page: a resume input or an email box, plus another field.
    let formAt = ""; // where this page showed one: its later steps may have neither box (Paylocity's screening questions)
    const hasForm = () => {
      // The posting itself has a job search and a "job alerts" email box, not a form.
      if (OWN === "successfactors" && !/^\/talentcommunity\/apply\//.test(location.pathname)) return false;
      const at = location.host + location.pathname;
      if (firstStep()) return !!(formAt = at);
      // AAF.laterStep: a page the applicant's own Next led to, in a tab with a form of theirs (shared/main.js).
      return (formAt === at || !!AAF.laterStep) && [...document.querySelectorAll(`${FIELDS}, [role="combobox"]`)].some((el) => visible(el) && usable(el) && !el.closest("header, nav, footer, [role=search]"));
    };
    function firstStep() {
      const all = [...document.querySelectorAll(FIELDS)].filter(usable);
      if (window.top !== window && all.filter(visible).length < 4) return false; // a small widget in a frame
      const says = (el) => `${el.type} ${el.name} ${el.id} ${el.autocomplete} ${el.getAttribute("aria-label") || ""}`;
      // On screen, too: JazzHR keeps its whole form in the page, hidden, until its Apply button is pressed.
      const shown = (el) => all.some((x) => (el.form || document).contains(x) && visible(x));
      return all.length >= 2 && all.some((el) => (el.type === "file" || /e-?mail/i.test(says(el))) && shown(el));
    }

    // JazzHR (and Breezy) names every checkbox of a question on its own: the question's wrapper holds them together.
    const checkboxGroup = (el) => { const b = site.name === "breezy" && el.closest("li.question"); if (b) return b.querySelectorAll('input[type="checkbox"]').length > 1 ? b : null; const w = site.name === "jazzhr" && el.closest(".resumator-field-wrapper, .form-group"); return w && w.querySelectorAll('input[type="checkbox"]').length > 1 && w.querySelector(".resumator-label, .control-label") ? w : null; };

    // A phone's own country picker: an unlabelled dropdown right beside the phone box (Dayforce).
    const isDialPicker = (el) => {
      if (!isPick(el) || el.matches("input[type=tel]")) return false;
      for (let a = el.parentElement, i = 0; a && i < 6; i++, a = a.parentElement) {
        const boxes = [...a.querySelectorAll(FIELDS)].filter((x) => x !== el && visible(x));
        if (boxes.length) return boxes.length === 1 && /phone|mobile/i.test(`${boxes[0].type === "tel" ? "phone" : ""} ${boxes[0].id} ${boxes[0].name} ${boxes[0].getAttribute("aria-label") || ""}`);
      }
      return false;
    };
    // Autograph's label, only where the page doesn't name the control itself (label[for], aria-labelledby, a wrapping
    // label): the shared reader handles those, and a radio's own label is its option, not the question.
    function fieldInfo(ctrl) {
      // Breezy's own questions: the heading above the box. Its "*" is on every one, hidden where the question is optional.
      const asks = site.name === "breezy" && ctrl.closest("li.question");
      if (asks) { const q = text(asks.querySelector("h3 > span:not(.required)")); if (q) return { label: q }; }
      if (ctrl.type === "radio") {
        // A radio group that carries no name of its own: the question is the text just before it (Paylocity).
        const group = ctrl.closest('[role="radiogroup"]');
        const q = group && !group.getAttribute("aria-label") && !group.getAttribute("aria-labelledby") ? text(group.previousElementSibling) : text(ctrl.closest(".multi-question")?.querySelector("p"));
        return q ? { label: q } : null;
      }
      if (ctrl.type === "checkbox" && checkboxGroup(ctrl)) return { label: text(checkboxGroup(ctrl).querySelector(".resumator-label, .control-label")) };
      if (["checkbox", "file"].includes(ctrl.type)) return null;
      // Paylocity writes "(required)" beside a screening question's label, not in it.
      const asked = text(ctrl.closest(".text-question")?.querySelector("p"));
      if (asked) return { label: asked };
      // The top of a pay range has no label, only a name (Paylocity: maximumDesiredSalary).
      if (/^max(imum)?(desired)?(salary|pay)/i.test(ctrl.dataset?.for || "")) return { label: "Maximum desired salary" };
      if (boxOf(ctrl)) return { label: text(document.querySelector(`label[for="${CSS.escape(ctrl.id)}"] > span`)) };
      const own = (ctrl.id && text(document.querySelector(`label[for="${CSS.escape(ctrl.id)}"]`))) || text(ctrl.closest("label"))
        || (ctrl.getAttribute("aria-labelledby") || "").split(/\s+/).map((id) => text(document.getElementById(id))).join("").trim();
      if (isDialPicker(ctrl)) return { label: "Phone country code" };
      // Pinpoint's day / month / year menus share one title ("From", "To").
      const part = ctrl.matches(".date-select select") && ctrl.id.match(/^(.*)_([123])i$/);
      if (part) {
        const t = text(document.querySelector(`label[for="${CSS.escape(part[1])}"]`)).replace(/^from$/i, "Start").replace(/^to$/i, "End");
        return { label: `${t} ${{ 1: "year", 2: "month", 3: "day" }[part[2]]}` };
      }
      if (own) return null;
      let label = "";
      try { label = ag.getFieldLabel?.(ctrl) || ""; } catch {}
      return label ? { label } : null;
    }

    // Paylocity's address dropdowns: a plain text input inside a box that opens a list. Text typed without picking is lost.
    const boxOf = (el) => (el?.tagName === "INPUT" && el.closest('.pcty-input-select-full-container[aria-haspopup="listbox"]')) || null;
    const listOf = (el) => { const id = boxOf(el)?.getAttribute("aria-owns"); return id ? document.getElementById(id) : null; };
    // Its State list shows "MA": read as the state's name, which is what the profile holds.
    const stateName = (box, t) => (box && /state/i.test(box.id || "") && STATES[t]) || t;
    // Custom dropdowns: a combobox or a button that opens a listbox. `owner` is the one we opened.
    let owner = null;
    let opener = ""; // what opened this form's last menu
    let home = "";
    const isPick = (el) => {
      if (!el || el.tagName === "SELECT" || el.tagName === "TEXTAREA" || ["radio", "checkbox", "file"].includes(el.type)) return false;
      if (boxOf(el)) return true;
      if (el.matches('[role="combobox"], button[aria-haspopup="listbox"], [role="button"][aria-haspopup="listbox"]')) return !el.closest('[class*="select__control"]');
      try { return !!ag.isDropdown?.(el) && el.tagName !== "INPUT"; } catch { return false; }
    };
    const rows = () => {
      const list = owner && listOf(owner);
      const all = (list ? [...list.querySelectorAll('[role="option"], [role="listitem"]')] : [...document.querySelectorAll(OPTIONS)]).filter((o) => visible(o) && o.getAttribute("aria-disabled") !== "true");
      // Long lists render only a few rows, so a near miss can be the only match on screen ("United States Minor Outlying
      // Islands" for "United States of America"): that row is never offered.
      return all.filter((o) => !all.some((x) => x !== o && o.contains(x))).map((el) => ({ el, text: stateName(list, text(el)) })).filter((o) => o.text && !/minor outlying/i.test(o.text));
    };
    const menu = () => rows()[0]?.el.parentElement || null;
    const closeAny = async () => {
      if (!menu()) return;
      key(owner?.isConnected ? owner : document.activeElement || document.body, "Escape");
      if (await waitFor(() => !menu(), 500)) return;
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      await waitFor(() => !menu(), 400);
    };
    const isAddress = (f) => f.ctrl.tagName === "INPUT" && /^(street )?address( line)?( ?1)?$/.test(f.nl || "");
    // A picker beside a phone box that shows its dialling code (Recruitee) follows the number typed there.
    const followsPhone = (el) => isDialPicker(el) && [...(el.parentElement?.parentElement?.querySelectorAll('input[type="tel"]') || [])].some((x) => /^\+/.test(x.value));
    const customSelect = {
      match: isPick,
      controls: (root) => [...root.querySelectorAll('[role="combobox"]:not(input), [aria-haspopup="listbox"]:not(input)')].filter((el) => visible(el) && isPick(el) && !followsPhone(el) && !el.querySelector("input:not([type=hidden])")),
      searchable: (f) => f.ctrl.tagName === "INPUT" && !f.ctrl.readOnly,
      // Its list comes only once something is typed.
      afterTyping: (f) => isAddress(f) && !f.ctrl.value.trim(),
      menu: (f) => (owner !== f.ctrl ? null : menu() || (isAddress(f) ? f.ctrl : null)),
      // Several countries share +1, so a dialling-code list offers only the applicant's own country.
      // A street-address box with suggestions (Paylocity) also takes plain text: what was typed is its own option.
      options: (f) => (owner !== f.ctrl ? [] : isAddress(f) && f.ctrl.value.trim() && !rows().length ? [{ el: f.ctrl, text: f.ctrl.value.trim() }] : isDialPicker(f.ctrl) ? rows().filter((o) => home && norm(o.text).includes(home)) : rows()),
      async open(f) {
        if (owner === f.ctrl && menu()) return menu();
        await closeAny();
        owner = f.ctrl;
        const { profile } = await chrome.storage.session.get("profile");
        home = norm(profile?.phoneCountry || "").replace(/ of america$/, "");
        f.ctrl.focus?.();
        click(boxOf(f.ctrl) || f.ctrl);
        if (customSelect.afterTyping(f)) return customSelect.menu(f); // nothing to open yet
        if (await waitFor(menu, opener === "key" ? 150 : 1000)) opener = "click";
        else {
          key(f.ctrl, "ArrowDown");
          opener = (await waitFor(menu, 1000)) ? "key" : "";
        }
        return menu();
      },
      async search(f, term) {
        if (f.ctrl.tagName !== "INPUT" || f.ctrl.readOnly || f.ctrl.value === term) return;
        // A long list (countries) draws only the rows in view, and typing closes it: scrolled to the row instead.
        const long = listOf(f.ctrl)?.querySelector('[class*="menu-list"]');
        if (term && long && long.scrollHeight > 4000) {
          for (let y = 0; y < long.scrollHeight && long.isConnected; y += 1500) {
            long.scrollTop = y;
            long.dispatchEvent(new Event("scroll"));
            await sleep(80);
            if (rows().some((o) => norm(o.text) === norm(term))) break;
          }
          return;
        }
        const before = rows().map((o) => o.text).join("|");
        if (listOf(f.ctrl) && /state/i.test(f.ctrl.id)) term = Object.keys(STATES).find((k) => norm(STATES[k]) === norm(term)) || term;
        await typeInto(f.ctrl, term, { blur: false });
        await waitFor(() => rows().map((o) => o.text).join("|") !== before, term ? 1800 : 600);
        await sleep(120);
      },
      value(f) {
        // The choice shows only once the box loses focus.
        if (boxOf(f.ctrl)?.getAttribute("aria-expanded") === "false" && document.activeElement === f.ctrl) {
          f.ctrl.blur();
          f.ctrl.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
        }
        const picked = text(boxOf(f.ctrl)?.querySelector(".input-select-input-single-value"));
        if (boxOf(f.ctrl)) return PLACEHOLDER.test(picked) ? "" : stateName(boxOf(f.ctrl), picked);
        if (f.ctrl.tagName === "INPUT" && f.ctrl.value.trim()) return f.ctrl.value.trim();
        const box = f.ctrl.closest(".ant-select, .pl-select, .fab-Select, oj-select-single, oj-combobox-one") || f.ctrl;
        const shown = text(box.querySelector('[class*="selection-item"], [class*="Select__value"], .rw-input, [class*="single-value"], [class*="singleValue"]')) || (f.ctrl.tagName === "INPUT" ? "" : text(f.ctrl));
        return PLACEHOLDER.test(shown) ? "" : shown;
      },
      async close() {
        await closeAny();
        // A tab in the background gets no focus events: BambooHR's menu went on believing it had the keyboard, and the
        // letters typed into the next boxes picked whatever option starts with them ("Hawaii" for Bayern).
        if (owner?.isConnected && owner.tagName !== "INPUT") {
          owner.blur();
          for (const [t, bubbles] of [["blur", false], ["focusout", true]]) owner.dispatchEvent(new FocusEvent(t, { bubbles }));
        }
        owner = null;
      },
    };

    // A phone box that already shows a dialling code ("+48"): it reads bare digits as another country's number
    // (202-555-0143 became +20, Egypt), so it gets the full international number, or is left for the applicant.
    const phone = {
      match: (f) => f.ctrl.type === "tel" && /^\+\d{0,3}\s*$/.test(f.ctrl.value || ""),
      async prepare(f, value) {
        const { profile } = await chrome.storage.session.get("profile");
        const v = String(value).trim();
        const digits = v.replace(/\D/g, "");
        const us = /united states|canada|^usa?$/i.test(profile?.phoneCountry || "");
        const full = v.startsWith("+") ? "+" + digits : us && digits.length === 10 ? "+1" + digits : us && digits.length === 11 && digits[0] === "1" ? "+" + digits : null;
        if (!full) return null;
        await typeInto(f.ctrl, full);
        return f.ctrl.value.replace(/\D/g, "") === full.slice(1) ? f.ctrl.value : null;
      },
    };

    // A date box that turns into a real date input while focused (Paylocity) refuses "02/01/2027" and clears itself.
    async function setDate(f, v) {
      const iso = String(v?.value ?? v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const m = iso ? [iso[0], iso[2], iso[3], iso[1]] : String(v?.value ?? v).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (!m) return null;
      const [mm, dd] = !iso && /^dd/i.test(f.ctrl.placeholder) ? [m[2], m[1]] : [m[1], m[2]];
      if (/^yyyy/i.test(f.ctrl.placeholder)) m[0] = `${m[3]}-${mm}-${dd}`;
      f.ctrl.focus();
      f.ctrl.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      if (!(await waitFor(() => f.ctrl.type === "date", 400))) {
        // A box that formats as you type (BambooHR) garbles a value set in pieces: entered at once, as typing does.
        f.ctrl.select?.();
        document.execCommand("insertText", false, m[0]);
        await sleep(80);
        f.ctrl.blur();
        await sleep(120);
        return f.ctrl.value === m[0] || null;
      }
      AAF.nativeSet(f.ctrl, `${m[3]}-${mm}-${dd}`);
      for (const e of ["input", "change"]) f.ctrl.dispatchEvent(new Event(e, { bubbles: true }));
      await sleep(150);
      f.ctrl.blur();
      f.ctrl.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      await sleep(250);
      return !!f.ctrl.value;
    }

    const adapter = AAF.makeFormAdapter({
      phone,
      name: site.name,
      detect: () => isOn(site),
      formSel: "form",
      formRoot,
      hasForm,
      fieldInfo,
      customSelect,
      ignoreSel: IGNORE,
      checkboxGroup,
      // Breezy puts its boxes side by side with only a heading before each: every box is its own.
      standsAlone: (el) => site.name === "breezy" && !el.matches("[type=radio], [type=checkbox], [type=file]"),
      isEduField: (f) => f.type !== "file" && (AAF.EDU_LABEL.test(f.nl) || !!globalThis.AAF_QUESTION_RULES?.eduFixedLabel(f.label)),
      isAutocomplete: (el) => el.matches('input[aria-autocomplete="list"]:not([role="combobox"])'),
      // Not Angular's ng-valid-required / ng-invalid-required, which optional boxes carry too (Jobvite).
      requiredSel: '.required, [class*="-required"]:not([class*="ng-"]), [class*="_required"], [class*="asterisk"]',
      fileBoxSel: '[class*="upload"], [class*="attachment"], [class*="resume"], fieldset, .form-group',
      skipFile: (el) => (site.skipFile && el.matches(site.skipFile)) || /cover|photo|avatar|video/i.test(`${el.id} ${el.name}`),
      // JazzHR shows "Attach resume or Paste resume" until one is pressed: opened, so the attached file's name shows.
      beforeUpload: () => { if (site.name === "jazzhr") document.querySelector("#resumator-choose-upload")?.click(); },
      keepPrefilled: true,
      plainLocationFallback: true,
      addWork: site.name === "paylocity" ? '[data-automation-id="btnAddWorkHistory"]' : site.name === "dayforce" ? '[test-id="add-workhistory-record"]' : "",
      jobMeta: () => ({ role: text(document.querySelector("h1")) }),
    });
    const { setField, currentValue } = adapter;
    const isDate = (f) => f.type === "text" && /^((mm\/dd|dd\/mm)\/yyyy|yyyy-mm-dd)$/i.test(f.ctrl?.placeholder || "");
    adapter.setField = async (f, v) => (isDate(f) ? (await setDate(f, v)) ?? setField(f, v) : setField(f, v));
    adapter.currentValue = (f) => { const v = currentValue(f); const m = isDate(f) && !/^yyyy/i.test(f.ctrl.placeholder) && String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? (/^dd/i.test(f.ctrl.placeholder) ? `${m[3]}/${m[2]}/${m[1]}` : `${m[2]}/${m[3]}/${m[1]}`) : v; };
    return adapter;
  }

  for (const site of SITES) if (isOn(site)) AAF.adapters[site.name] = makeSite(site);
})();
