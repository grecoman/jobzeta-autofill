// Job addresses (no page access, no network; tests/hosts.test.js): what makes two pages the same posting, which address
// opens its form, and whether a page is the site's own "thank you" page.
(() => {
  const parse = (raw) => { try { const u = new URL(raw); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; } };
  // The part of a posting's address that names it, and the address of its form. Sites not listed open as they are.
  const SITES = [
    [/^jobs(\.eu)?\.lever\.co$/, /^\/[^/]+\/([0-9a-f-]{30,})/i, (m) => m[0] + "/apply"],
    [/^apply\.workable\.com$/, /^\/(?:[^/]+\/)?j\/([0-9A-Z]+)/i, (m) => m[0] + "/apply/"],
    [/^recruiting\.paylocity\.com$/, /^\/Recruiting\/Jobs\/(?:Details|Apply)\/(\d+)/i, (m) => `/Recruiting/Jobs/Apply/${m[1]}`],
    [/^jobs\.ashbyhq\.com$/, /^\/[^/]+\/([0-9a-f-]{30,})/i, (m) => m[0] + "/application"],
    [/^(jobs|careers)\.jobvite\.com$/, /^\/(?:[^/]+\/)+job\/([^/]+)/i, (m) => m[0] + "/apply"],
    [/\.recruitee\.com$/, /^\/(?:[a-z]{2}\/)?o\/([^/]+)/i, (m) => m[0] + "/c/new"],
    [/\.breezy\.hr$/, /^\/p\/([^/]+)/i, (m) => m[0] + "/apply"],
    [/\.pinpointhq\.com$/, /^\/[a-z-]+\/postings\/([0-9a-f-]{30,})/i, (m) => m[0] + "/applications/new"],
    [/\.applytojob\.com$/, /^\/apply\/(?:jobs\/details\/)?(?!jobs\b)([0-9A-Za-z]{6,})(?=\/|$)/, (m) => m.input],
    [/^ats\.rippling\.com$/, /^\/(?:[a-z]{2}-[a-z]{2}\/)?[^/]+\/jobs\/([0-9a-f-]{30,})/i, (m) => m[0] + "/apply"],
  ];
  const find = (u) => { for (const [host, path, form] of SITES) { const m = host.test(u.hostname) && u.pathname.match(path); if (m) return { id: m[1].toLowerCase(), form: form(m) }; } return null; };
  // `system`: the hiring system behind an employer's own address (jobs.acme.com), where the host says nothing.
  function formUrl(raw, system) {
    const u = parse(raw), s = u && (find(u) || (system === "recruitee" && /^\/(?:[a-z]{2}\/)?o\/[^/]+\/?$/i.test(u.pathname) && { form: u.pathname.replace(/\/$/, "") + "/c/new" })
      || (system === "pinpoint" && /^\/[a-z-]+\/postings\/[0-9a-f-]{30,}\/?$/i.test(u.pathname) && { form: u.pathname.replace(/\/$/, "") + "/applications/new" })
      || (system === "workstream" && /^\/j\/[^/]+\/[^/]+\/[^/]+\/[^/]+\/?$/i.test(u.pathname) && { form: u.pathname.replace(/\/$/, "") + "/apply" }));
    if (!s) return raw;
    u.pathname = s.form;
    return u.href;
  }
  // The posting a page belongs to: the site's own job id, else the address without its apply step.
  function jobKey(raw) {
    const u = parse(raw);
    if (!u) return "";
    const greenhouse = /(^|\.)greenhouse\.io$/.test(u.hostname) ? u.pathname.match(/\/jobs\/(\d+)/)?.[1] || u.searchParams.get("token") : u.searchParams.get("gh_jid");
    if (greenhouse) return `greenhouse/${greenhouse}`;
    const s = find(u);
    if (s) return `${u.hostname}/${s.id}`;
    if (/(^|\.)jobvite\.com$/.test(u.hostname) && u.searchParams.get("j")) return `jobs.jobvite.com/${u.searchParams.get("j").toLowerCase()}`;
    // Oracle and Eightfold move the same job between addresses (/sites/Acme/ -> /sites/AcmeInc/, ?pid=).
    const moved = /\.oraclecloud\.com$/.test(u.hostname) ? u.pathname.match(/\/job\/(\w+)/i)?.[1] : /\.eightfold\.ai$/.test(u.hostname) ? u.pathname.match(/\/job\/(\d+)/)?.[1] || u.searchParams.get("pid") : "";
    if (moved) return `${u.hostname}/${moved.toLowerCase()}`;
    // Workday adds a language and the apply steps around the same posting (/Careers/job/... -> /en-US/Careers/job/.../apply/applyManually).
    const workday = /\.myworkday(jobs|site)?\.com$/.test(u.hostname) && u.pathname.match(/\/(?:job|details)\/(?:[^/]+\/)*?([^/]*_[^/]+)/)?.[1];
    if (workday) return `${u.hostname}/${workday.toLowerCase()}`;
    const icims = /\.icims\.com$/.test(u.hostname) && u.pathname.match(/\/jobs\/(\d+)/)?.[1];
    if (icims) return `${u.hostname}/${icims}`;
    // Eightfold and SuccessFactors on an employer's own address.
    const own = u.pathname.match(/^\/careers\/job\/(\d+)/)?.[1] || (/^\/careers\/apply\b/.test(u.pathname) && u.searchParams.get("pid")) || u.pathname.match(/^\/talentcommunity\/apply\/(\d+)/)?.[1] || u.pathname.match(/^\/job\/[^/]+\/(\d{6,})\/?$/)?.[1] || u.pathname.match(/^\/[a-z-]+\/postings\/([0-9a-f-]{30,})/i)?.[1]?.toLowerCase();
    if (own) return `${u.hostname}/${own}`;
    return u.hostname + u.pathname.replace(/\/(apply|application|confirmation|thanks|thank-you|c\/new)(\/.*)?$/i, "").replace(/\/+$/, "").toLowerCase();
  }
  // Two postings of one site, for sure: both addresses name one, and not the same.
  const otherJob = (a, b) => { const id = /^([^/]+)\/([^/]*\d[^/]*)$/, x = String(a).match(id), y = String(b).match(id); return !!x && !!y && x[1] === y[1] && x[2] !== y[2]; };
  const thanksPage = (raw) => { const u = parse(raw); return !!u && ((/lever\.co$/.test(u.hostname) && /\/thanks\/?$/.test(u.pathname)) || (/greenhouse\.io$/.test(u.hostname) && /\/confirmation\/?$/.test(u.pathname))); };

  // A sentence saying the application went through. STRONG: a full statement anywhere on the page. SHORT: a status word
  // that candidate home pages also show beside other jobs, so only in a heading or a message box. Never a condition or a
  // failure ("Once your application is submitted ...", "could not be submitted").
  const STRONG = /^(many )?(thanks|thank you)( so much| very much)? for (applying|submitting (your|an|the) application|your application|completing (your|the) application)\b|\b(your|the) (job )?application (has been|was|is|has now been|is now)? ?(successfully )?(submitted|received|sent|complete)\b|\byou( have| ve)? (just )?(successfully )?(submitted|completed|sent) (your|an|the) application\b|\bwe( have| ve)? (successfully )?(received|got) your (job )?application\b|\byou( have| ve)? successfully applied\b/;
  const SHORT = /^(success )?(job )?application (has been |was |is )?(successfully )?(submitted|received|sent|complete)( successfully)?$/;
  const NOT_YET = /\b(once|after|when|whenever|if|until|before|unless|not|cannot|can t|cant|couldn t|couldnt|wasn t|wasnt|hasn t|hasnt|error|failed|failure|already|as soon as)\b|\b(will|to|must|can|should|may) be (successfully )?(submitted|received|sent|complete)/;
  const plain = (s) => String(s || "").toLowerCase().replace(/[’']/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  function confirmText(text, { short = false } = {}) {
    for (const raw of String(text || "").split(/[.!?\n]+/)) {
      const s = plain(raw);
      if (!s || s.length > 300) continue;
      const m = STRONG.exec(s);
      // "Thank you for applying to Acme, we'll be in touch if ..." is a confirmation whatever follows it.
      if (m && ((m.index === 0 && /^(many )?(thanks|thank you)/.test(s)) || !NOT_YET.test(s))) return raw.trim();
      if (short && SHORT.test(s) && !NOT_YET.test(s)) return raw.trim();
    }
    return "";
  }
  // A posting that was taken down, as its own site says it. Only ever asked of a page that shows no form.
  const GONE = /\b(job|position|posting|role|opening|vacancy|requisition|page)\b[^.!?\n]{0,60}\b(is|has been|was|are)? ?(no longer (available|open|active|accepting applications|exists?)|(been )?(closed|filled|removed|taken down)|not found|can ?no?t be found|couldn t be found)\b|\b(couldn t|could not|can t|cannot) find (this|that|the|anything|your)\b[^.!?\n]{0,30}\b(job|position|posting|page|here)\b|\bno longer accepting applications\b|^not found\b|\b404 error\b/;
  // "Applications are reviewed until the position is filled", "If this job is closed, ...": an open posting talking about later.
  const LATER = /\b(until|if|when|whenever|once|after|before|unless|as soon as|in case|will be|may be)\b/;
  const closedText = (text) => String(text || "").slice(0, 4000).split(/[.!?\n]+/).some((s) => GONE.test(plain(s)) && !LATER.test(plain(s)));
  const closedUrl = (raw) => { const u = parse(raw); return !!u && /(^|\.)workable\.com$/.test(u.hostname) && u.searchParams.has("not_found"); };
  // Opened one posting, and the site shows something else: "other" is another posting (never to be applied to), "list" the
  // employer's own list of jobs, which is where these systems send a posting that's gone.
  const LIST = /^\/?$|^\/(careers?|jobs?|openings|apply(\/jobs)?|careers?\/(list|jobs|search)|search|postings|vacancies|[a-z]{2}(-[a-z]{2})?(\/(postings|jobs|careers|search))?)\/?$|\/JobNotFound\b/i;
  const JOBVITE_LIST = /^\/(careers\/)?[^/]+(\/(jobs|search|positions))?\/?$/i;
  function sentAway(opened, now) {
    const a = parse(opened), b = parse(now);
    if (!a || !b || a.hostname.replace(/^(jobs|careers|www|app)\./, "") !== b.hostname.replace(/^(jobs|careers|www|app)\./, "")) return "";
    const x = jobKey(opened), y = jobKey(now);
    if (x === y) return "";
    if (otherJob(x, y)) return "other";
    const list = (u) => LIST.test(u.pathname) || (/(^|\.)jobvite\.com$/.test(u.hostname) && JOBVITE_LIST.test(u.pathname));
    const id = x.split("/").pop();
    return list(b) && !list(a) && !(id.length > 3 && now.toLowerCase().includes(id)) ? "list" : "";
  }
  globalThis.JZ_HOSTS = { sentAway, formUrl, jobKey, otherJob, thanksPage, confirmText, closedText, closedUrl };
})();
