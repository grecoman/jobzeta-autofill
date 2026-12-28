// The Jobzeta connection (loaded by background.js). When the applicant starts a fill, their saved details and the resume
// for this job come from jobzeta.com with their existing sign-in, in the shape the engine reads from storage. Nothing is
// fetched before they ask. JOBZETA.toStored is pure and tested (tests/jobzeta.test.js).
(() => {
  const ORIGIN = "https://jobzeta.com";
  const STATES = Object.fromEntries("AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming".split("|").map((s) => [s.slice(0, 2), s.slice(3)]));
  const PROVINCES = Object.fromEntries("ON Ontario|QC Quebec|BC British Columbia|AB Alberta|MB Manitoba|SK Saskatchewan|NS Nova Scotia|NB New Brunswick|NL Newfoundland and Labrador|PE Prince Edward Island|YT Yukon|NT Northwest Territories|NU Nunavut".split("|").map((s) => [s.slice(0, 2), s.slice(3)]));
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const yes = (v) => (v === "yes" ? "Yes" : v === "no" ? "No" : "");
  const isUS = (c) => /^(united states( of america)?|usa?|u\.s\.a?\.?)$/i.test((c || "").trim());
  // "Jun 2026", "2024", "06/2024", "2024-06" -> { month: "6", year: "2026" }; "" where it doesn't say.
  function when(s) {
    const t = String(s || "").toLowerCase();
    const year = t.match(/\b(19|20)\d{2}\b/)?.[0] || "";
    const named = MONTHS.findIndex((m) => new RegExp(`\\b${m}`).test(t)) + 1;
    const num = +(t.match(/\b(\d{1,2})\/(?:19|20)\d{2}\b/)?.[1] || t.match(/\b(?:19|20)\d{2}-(\d{1,2})\b/)?.[1] || 0);
    const month = named || (num >= 1 && num <= 12 ? num : 0);
    return { month: month ? String(month) : "", year };
  }
  const current = (end) => /present|current|now|ongoing/i.test(end || "");
  // Declining is worded differently on every form: ordered alternatives. Any other answer goes in exactly as saved.
  const DECLINE = "Decline to self-identify | I don't wish to answer | I do not want to answer | I do not wish to answer | Prefer not to say | Prefer not to answer | Prefer not to disclose | Decline to answer";
  const eeo = (v) => (!v || /^(decline|prefer not|i (do not|don't) w)/i.test(v) ? DECLINE : v);

  // "2 weeks" / "Immediately" / "2027-02-01" -> the date it means today, as the engine reads it (YYYY-MM-DD); "" if unclear.
  function startDate(s, now = new Date()) {
    const t = String(s || "").trim().toLowerCase();
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    const m = t.match(/^(\d{1,2}) (day|week|month)s?$/);
    if (!m && !/^(immediately|now|asap|right away)$/.test(t)) return "";
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (m?.[2] === "month") d.setMonth(d.getMonth() + +m[1]);
    else if (m) d.setDate(d.getDate() + +m[1] * (m[2] === "week" ? 7 : 1));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  // What this form might ask that the applicant hasn't told Jobzeta, in the words of the Profile page.
  const gaps = (p) => [!p.address1 && "street address", !p.state && "state", !p.zip && "ZIP code", !p.linkedin && "LinkedIn", !p.answers.pay && "pay", !p.answers.earliestStart && "start date"].filter(Boolean);

  const { degreeSteps, majorOf, majorFallbacks, highestCompleted } = globalThis.AAF;
  // Finished: the end date has passed. Null when the resume doesn't say.
  const finished = (x, now = new Date()) => (x.inProgress ? false : !x.end.year ? null : +x.end.year * 12 + (+x.end.month || 12) <= now.getFullYear() * 12 + now.getMonth() + 1);
  // A "U.S. person" in export rules: citizens, permanent residents, refugees and asylees. "Other" could be either.
  const usPerson = (s) => (["citizen", "permanent_resident", "refugee", "asylee"].includes(s) ? "Yes" : s === "daca" ? "No" : "");
  const CLEARED = { never: "No", expired: "No", secret: "Yes", top_secret: "Yes", ts_sci: "Yes", ts_sci_poly: "Yes", doe_q: "Yes" };
  const pdf = (f) => (f ? { name: f.filename, type: "application/pdf", dataUrl: `data:application/pdf;base64,${f.base64}` } : null);

  function toStored(ctx, now) {
    const p = ctx.profile || {}, a = p.address || {}, w = p.work || {}, l = p.links || {}, e = p.eeo || {}, ed = p.education || {}, pay = p.salary || {};
    const us = isUS(a.country);
    const status = w.citizenshipStatus || (w.usCitizen === "yes" ? "citizen" : "");
    const country = us ? "United States of America" : a.country || "";
    const state = (us && STATES[(a.state || "").toUpperCase()]) || (/^canada$/i.test(country) && PROVINCES[(a.state || "").toUpperCase()]) || a.state || "";
    const abbr = Object.keys(STATES).find((k) => STATES[k] === state) || Object.keys(PROVINCES).find((k) => PROVINCES[k] === state) || state;
    const dial = String(p.phoneCountryCode || "").replace(/\D/g, "");
    // The only dates can be in a note: "In progress, estimated completion 12/2026".
    const education = (ctx.education || []).map((x) => {
      const note = [x.end, ...(x.details || [])].filter(Boolean).join(" ; ");
      const inProgress = /\bin[- ]progress\b|\b(expected|anticipated|estimated)\b|\bpresent\b|\bcurrent(ly)?\b/i.test(note);
      const from = x.end || (x.details || []).find((d) => /complet|graduat|expected|anticipated|estimated/i.test(d));
      return { school: x.school || "", degree: x.degree || "", field: x.field || "", start: when(x.start), end: when(from), inProgress };
    });
    if (!education.length && ed.school) education.push({ school: ed.school, degree: ed.highestDegree || "", field: ed.field || "", start: when(""), end: when(String(ed.graduationYear || "")) });
    const profile = {
      firstName: p.firstName || "", lastName: p.lastName || "", preferredName: p.preferredName || "", email: p.email || "",
      // Outside the US and Canada the number keeps its country code, so no form can read it as a US one.
      phone: dial && dial !== "1" && !String(p.phone || "").startsWith("+") ? `+${dial} ${String(p.phone || "").replace(dial === "39" ? /^\s+/ : /^\s*\(?0\)?(?!0)/, "")}` : p.phone || "",
      phoneType: "Mobile | Cell | Cellular | Cell Phone | Mobile Phone", phoneCountry: country,
      address1: a.line1 || "", address2: a.line2 || "", city: a.city || "", county: us ? a.county || "" : "", state, zip: a.postalCode || "", country,
      source: `${p.referralSource || "Job Board"} | Job Board | Online Job Board | Job Site | Online Job Posting | Internet | Other`, hearText: p.referralSource || "Job board",
      linkedin: l.linkedin || "", github: l.github || "", website: l.portfolio || l.website || "", twitter: l.twitter || "", jobCompany: ctx.job?.company || "", jobLocation: ctx.job?.location || "",
      resumeText: "", extraNotes: "", skills: (ctx.skills || []).join(", "), languages: [],
      experiences: (ctx.experience || []).map((x) => {
        const s = when(x.start), n = when(x.end);
        return { title: x.title || "", company: x.company || "", location: x.location || "", current: current(x.end), startMonth: s.month, startYear: s.year, endMonth: current(x.end) ? "" : n.month, endYear: current(x.end) ? "" : n.year, description: (x.bullets || []).map((b) => b.text).join("\n") };
      }),
      education: education.map((x) => ({ x, major: majorOf(x.degree, x.field) })).map(({ x, major }) => ({ school: x.school, schoolAliases: "", schoolSearch: x.school, degreeOptions: degreeSteps(x.degree), field: major, fieldFallbacks: majorFallbacks(major, x.degree), inProgress: !!x.inProgress, gpa: ed.gpa || "", startMonth: x.start.month, startYear: x.start.year, endMonth: x.end.month, endYear: x.end.year })),
      expectedGraduation: "", coverText: ctx.coverLetter?.text || "",
      applicationLocation: a.city ? { search: a.city, matches: [us && [a.city, abbr, "USA"], [a.city, state, us ? "United States" : country], [a.city, abbr]].filter(Boolean).map((x) => x.filter(Boolean).join(", ")).join(" | ") } : { search: "", matches: "" },
      answers: { highestCompleted: highestCompleted(education.map((x) => ({ degree: x.degree, done: finished(x, now) }))), yearsExperience: w.yearsExperience ?? "", workAuth: yes(w.authorized), sponsorship: yes(w.needsSponsorship), over18: yes(w.over18), relocate: yes(w.willingToRelocate), citizen: status ? (status === "citizen" ? "Yes" : "No") : yes(w.usCitizen), citizenshipStatus: status, nationality: w.citizenship || (status === "citizen" && us ? "United States" : ""), usPerson: usPerson(status), clearance: CLEARED[w.clearance] || "", clearanceLevel: w.clearance || "", shifts: w.shifts || [], essentialFunctions: yes(w.essentialFunctions), homeState: state, homeUS: a.country ? us : undefined, travel: "", restrictions: w.nonCompete === "no" ? "None" : "", sms: yes(w.textConsent), previousEmployers: (ctx.experience || []).map((x) => x.company).filter(Boolean).join(","), earliestStart: startDate(w.startAvailability, now), noticePeriod: w.noticePeriod || (/^\d{1,2} (day|week|month)s?$|^immediately$/i.test(String(w.startAvailability || "").trim()) ? w.startAvailability.trim() : ""), pay: pay.amount ? { min: pay.amount, max: pay.max || null, period: pay.period || "year", currency: pay.currency || "USD" } : null, officeMetro: a.city || "" },
      eeo: { gender: eeo(e.gender), hispanic: e.race === "Hispanic or Latino" && eeo(e.hispanicLatino) === DECLINE ? "Yes" : eeo(e.hispanicLatino), race: eeo(e.race), veteran: /^i am not a protected veteran/i.test(e.veteran || "") ? "I am not a protected veteran | I am not a veteran | Not a veteran" : eeo(e.veteran), disability: eeo(e.disability), pronouns: p.pronouns || "" },
    };
    return { profile, resumeFile: pdf(ctx.resume), coverFile: pdf(ctx.coverLetter) };
  }

  // { ok, job, tailored } or { error, code }. On any failure nothing old is used: a resume tailored for another job, or
  // another account's details, must never reach a form.
  async function sync(pages, jobId, stop) {
    void applied();
    const { standalone } = await chrome.storage.session.get("standalone"); // tests only: a seeded profile, no Jobzeta
    if (standalone) return { ok: true };
    await chrome.storage.session.remove(["profile", "resumeFile", "coverFile"]);
    let r;
    try {
      r = await fetch(`${ORIGIN}/api/extension/context`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ pages: [...new Set(pages.filter(Boolean))].slice(0, 4), ...(jobId && { jobId }) }), signal: AbortSignal.any([AbortSignal.timeout(15000), stop].filter(Boolean)) });
    } catch {
      return { code: "offline", error: "Couldn't reach Jobzeta. Check your connection and try again." };
    }
    if (r.status === 401) return { code: "signed_out", error: "Sign in to Jobzeta first, then try again." };
    if (r.status === 429) return { code: "busy", error: "That's a lot of forms at once. Wait a minute, then try again." };
    if (!r.ok) return { code: "unavailable", error: "Jobzeta couldn't load your details. Try again in a moment." };
    const ctx = await r.json().catch(() => null);
    if (!ctx?.profile) return { code: "unavailable", error: "Jobzeta couldn't load your details. Try again in a moment." };
    if (!ctx.setupDone) return { code: "setup", error: "Finish your application details on Jobzeta first." };
    const stored = toStored(ctx);
    if (stop?.aborted) return { code: "stopped", error: "Stopped." };
    await chrome.storage.session.set({ profile: stored.profile, ...(stored.resumeFile && { resumeFile: stored.resumeFile }), ...(stored.coverFile && { coverFile: stored.coverFile }) });
    return { ok: true, job: ctx.job, tailored: !!ctx.resume?.tailored, resume: !!ctx.resume, gaps: gaps(stored.profile) };
  }

  // The questions still blank, for the ones Jobzeta can work out from the applicant's details. { answers } or null.
  async function answers(jobId, questions, stop) {
    const r = await fetch(`${ORIGIN}/api/extension/answers`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ questions, ...(jobId && { jobId: String(jobId) }) }), signal: AbortSignal.any([AbortSignal.timeout(25000), stop].filter(Boolean)) }).catch(() => null);
    const x = r?.ok ? await r.json().catch(() => null) : null;
    return Array.isArray(x?.answers) ? { answers: x.answers } : null;
  }

  // Answers the applicant gave themselves, for the next form that asks the same. Lost when Jobzeta can't be reached.
  const remember = (jobId, answers) => (jobId ? fetch(`${ORIGIN}/api/extension/remember`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobId: String(jobId), answers }), signal: AbortSignal.timeout(15000) }).then(() => {}, () => {}) : undefined);

  // The applicant submitted this job's form: mark it applied. Only the job's id is sent. Kept and sent later when Jobzeta
  // can't be reached; without an id, just sends what was kept.
  async function applied(jobId) {
    const { unsent = [] } = await chrome.storage.local.get("unsent");
    const ids = [...new Set([...unsent, jobId].filter(Boolean).map(String))].slice(-20);
    if (!ids.length) return false;
    const left = [];
    for (const id of ids) {
      const r = await fetch(`${ORIGIN}/api/extension/applied`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobId: id }), signal: AbortSignal.timeout(15000) }).catch(() => null);
      if (!r || r.status === 401 || r.status === 429 || r.status >= 500) left.push(id);
    }
    await chrome.storage.local.set({ unsent: left });
    return !!jobId && !left.includes(String(jobId));
  }

  globalThis.JOBZETA = { ORIGIN, toStored, sync, answers, remember, applied, startDate, gaps };
})();
