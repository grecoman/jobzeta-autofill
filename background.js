// The service worker: starts and stops fills, talks to jobzeta.com, and passes messages between a Jobzeta page
// (shared/site.js) and the employer's form (shared/main.js). It never submits anything.
importScripts("shared/donetoast.js", "shared/answers.js", "shared/scope.js", "shared/hosts.js", "jobzeta.js");

// The applicant's details live in memory only: gone when the browser closes, never written to disk.
chrome.storage.session.setAccessLevel?.({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" }).catch(() => {});

// ---- One record per tab a form is being filled in: { jobId, company, page, start, at, seen, auto, behind, filled, last }.
// `start` = opened from Jobzeta, so the form fills itself once, as soon as it appears. `list` = the roles still to open, one
// at a time. Both in session storage: this worker can be stopped at any time.
const WAIT_MS = 15 * 60e3;
// Making an account and confirming an email takes longer.
const waitMs = (r) => (r.signin ? 60 * 60e3 : WAIT_MS);
// How long after the applicant's Next (or Sign in) the page that follows still counts as that form's next step.
const STEP_MS = 90e3;
let chain = Promise.resolve();
const withTabs = (fn) => (chain = chain.catch(() => {}).then(async () => {
  const { tabs = {}, list = null } = await chrome.storage.session.get(["tabs", "list"]);
  const box = { list };
  try {
    return await fn(tabs, box);
  } finally {
    await chrome.storage.session.set({ tabs, list: box.list });
  }
}));
const tabRecord = (id) => withTabs((t) => (t[id] ? { ...t[id] } : null));
chrome.tabs.onRemoved.addListener(async (id) => {
  chrome.notifications.clear(`tab:${id}`);
  await withTabs((t) => void delete t[id]);
  listMoveOn(id);
});

// ---- To every open Jobzeta page: how this job's form is going.
async function tellSite(jobId, state, extra = {}) {
  if (!jobId) return;
  await withTabs((t) => { for (const r of Object.values(t)) if (r.jobId === jobId) r.last = { state, ...extra }; });
  for (const t of await chrome.tabs.query({ url: `${JOBZETA.ORIGIN}/*` })) chrome.tabs.sendMessage(t.id, { type: "SITE_STATUS", jobId, state, ...extra }).catch(() => {});
}
const validJob = ({ jobId, url }) => /^\d{1,18}$/.test(jobId) && URL.canParse(url) && new URL(url).protocol === "https:";
// ---- Employers that keep the form on their own address (jobs.acme.com). Chrome asks the applicant for that one site, from
// their own press on Jobzeta; until then Autofill can't see it. Our scripts go only into tabs opened from Jobzeta.
const OWN_SYSTEMS = new Set(["successfactors", "eightfold", "recruitee", "pinpoint", "workstream"]);
const matchesPattern = (pattern, url) => new RegExp("^" + pattern.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$").test(url || "");
function ownSite({ url, system }) {
  const u = OWN_SYSTEMS.has(system) && URL.canParse(url) ? new URL(url) : null;
  return u?.protocol === "https:" && !u.port && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(u.hostname) && !chrome.runtime.getManifest().host_permissions.some((p) => matchesPattern(p, u.href)) ? u.hostname : "";
}
const access = (host) => ({ origins: [`https://${host}/*`] });
// The site still to ask about for this job, or "".
const toAllow = async (job) => { const host = ownSite(job); return host && !(await chrome.permissions.contains(access(host))) ? host : ""; };
async function addScripts(tabId) {
  const system = (await tabRecord(tabId))?.system, tab = system && (await chrome.tabs.get(tabId).catch(() => null));
  // Its address shows only where the applicant allowed it.
  if (!tab?.url || !ownSite({ url: tab.url, system }) || (await toAllow({ url: tab.url, system }))) return;
  if (await chrome.tabs.sendMessage(tabId, { type: "PING" }).catch(() => null)) return;
  const target = { tabId }, { js } = chrome.runtime.getManifest().content_scripts.find((c) => c.js.includes("adapters/bridge.js"));
  if (system === "eightfold") await chrome.scripting.executeScript({ target, world: "MAIN", files: ["shared/opens-here.js"] });
  await chrome.scripting.executeScript({ target, func: (s) => { globalThis.JZ_SYSTEM = s; }, args: [system] });
  await chrome.scripting.executeScript({ target, files: js });
}
// How long a page gets to show its form, then how long the fill gets.
const FORM_MIN = 0.5, FILL_MIN = 2;
async function openForm(t, job, tab, more = {}) {
  const system = ownSite(job) ? job.system : undefined, url = JZ_HOSTS.formUrl(job.url, system);
  const made = await chrome.tabs.create({ url, ...tab }).catch(() => chrome.tabs.create({ url, active: !!tab.active }));
  t[made.id] = { jobId: job.jobId, company: job.company, ...(system && { system }), start: true, at: Date.now(), page: JZ_HOSTS.jobKey(job.url), url, ...more };
  await chrome.alarms.create(`form:${made.id}`, { delayInMinutes: FORM_MIN });
  return made;
}
// "Apply with Autofill" on a job page: the form opens beside it and fills once. `review`: it opens behind the page,
// which shows the form's questions itself (shared/mirror.js) and never loses the applicant to another tab.
async function openFromSite(job, sender) {
  if (!validJob(job)) return { ok: false, error: "This job has no application link we can open." };
  const allow = await toAllow(job);
  if (allow) { await tellSite(job.jobId, "unsupported", { allow }); return { ok: true, ...(job.review && { review: true }) }; }
  if (job.review) {
    // Started afresh: the tab from an earlier try would be a second form for the same job.
    const old = await withTabs((t) => { const ids = Object.keys(t).filter((id) => t[id].jobId === job.jobId && t[id].review); for (const id of ids) delete t[id]; return ids; });
    for (const id of old) await chrome.tabs.remove(+id).catch(() => {});
    await withTabs((t) => openForm(t, job, { active: false, index: sender.tab.index + 1, windowId: sender.tab.windowId }, { behind: true, review: true, site: sender.tab.id }));
    return { ok: true, review: true };
  }
  await withTabs((t) => openForm(t, job, { active: true, index: sender.tab.index + 1, openerTabId: sender.tab.id }));
  return { ok: true };
}
// Several saved roles: one background tab after another, never taking the applicant away from their page.
async function openAll(jobs, sender) {
  const ask = new Map(await Promise.all(jobs.filter(validJob).map(async (j) => [j.jobId, await toAllow(j)])));
  const good = jobs.filter((j) => validJob(j) && !ask.get(j.jobId));
  if (!good.length && ![...ask.values()].some(Boolean)) return { ok: false, error: "These jobs have no application links we can open." };
  const open = await withTabs((t, box) => {
    const known = Object.values(t).filter((r) => r.jobId && !r.start && r.last);
    box.list ??= { jobs: [], tabId: null, done: [], needs: 0, windowId: sender.tab.windowId, index: sender.tab.index };
    const queued = new Set([...box.list.jobs.map((j) => j.jobId), t[box.list.tabId]?.jobId]);
    // A form that's already open and filled stays as it is.
    box.list.jobs.push(...good.filter((j) => !queued.has(j.jobId) && !known.some((r) => r.jobId === j.jobId)));
    return known.filter((r) => good.some((j) => j.jobId === r.jobId));
  });
  (async () => {
    for (const j of jobs) if (!validJob(j)) await tellSite(j.jobId, "unsupported");
    for (const [jobId, allow] of ask) if (allow) await tellSite(jobId, "unsupported", { allow });
    for (const { jobId, last: { state, ...extra } } of open) await tellSite(jobId, state, extra);
    await listNext();
  })();
  return { ok: true };
}
async function listNext() {
  const r = await withTabs(async (t, box) => {
    const l = box.list;
    if (!l || l.tabId != null) return null;
    const job = l.jobs.shift();
    if (!job) { box.list = null; return { over: l }; }
    l.tabId = (await openForm(t, job, { active: false, windowId: l.windowId, index: ++l.index }, { behind: true })).id;
    return { job };
  });
  if (r?.job) await tellSite(r.job.jobId, "filling");
  const n = r?.over?.done.length;
  if (n) notify("list", n === 1 ? "Your form is ready" : `${n} forms are ready`, r.over.needs ? `${r.over.needs === n ? (n === 1 ? "It needs" : "They need") : `${r.over.needs} of them need${r.over.needs === 1 ? "s" : ""}`} an answer from you. Check, then submit.` : `Check ${n === 1 ? "it" : "each one"}, then submit.`, r.over.done);
}
// This tab's form is as far as it gets by itself: on to the next role.
async function listMoveOn(tabId, { ready = false, needs = false } = {}) {
  const mine = await withTabs((t, { list }) => {
    if (list?.tabId !== tabId) return false;
    list.tabId = null;
    if (ready) { list.done.push(tabId); if (needs) list.needs++; }
    return true;
  });
  if (mine) await listNext();
}
// Every way a form can fail to fill: the page is told, the applicant too if they're looking elsewhere, and a list goes on.
async function formStuck(tabId, state, title, message, more = {}) {
  const r = await tabRecord(tabId);
  if (!r) return;
  await tellSite(r.jobId, state, more);
  await notifyTab(tabId, `${r.company || "An application form"}${title}`, message);
  await listMoveOn(tabId);
}
const formClosed = (tabId) => formStuck(tabId, "unsupported", ": this posting looks closed", "Their site no longer shows its application form.", { closed: true });
// No page of a system Autofill knows. Greenhouse sends a closed posting to the employer's own job list.
const notOurs = (tabId, r) => (r.page.startsWith("greenhouse/") ? formClosed(tabId) : formStuck(tabId, "unsupported", ": this one is yours to fill in", "Autofill can't fill this site yet. Your resume and answers are on Jobzeta."));
// Known a few seconds after the page has loaded, rather than when the time is up.
chrome.tabs.onUpdated.addListener((tabId, { status }) => {
  if (status !== "complete") return;
  addScripts(tabId).catch(() => {});
  setTimeout(async () => {
    const r = await tabRecord(tabId);
    if (!r?.start || r.seen || Date.now() - r.at < 6000 || (await chrome.tabs.get(tabId).catch(() => null))?.status !== "complete") return;
    if (await chrome.alarms.clear(`form:${tabId}`)) await notOurs(tabId, r);
  }, 6000);
});
chrome.alarms.onAlarm.addListener(async ({ name }) => {
  const tabId = +name.match(/^form:(\d+)$/)?.[1];
  const r = tabId && (await tabRecord(tabId));
  if (!r) return;
  if (r.start && !r.seen) return notOurs(tabId, r);
  // A posting whose form is behind its own Apply button or a sign-in: the fill still starts once it opens.
  if (r.start) return formStuck(tabId, "needs_you", " needs you to open the form", "Press Apply or sign in on their page. Autofill starts when the form opens.");
  if (r.auto) return formStuck(tabId, "unsupported", ": have a look at this form", "Filling it is taking longer than usual.");
});

// ---- Desktop notifications, only for a form the applicant isn't looking at. A click brings its tab to the front.
async function showTab(tabId) {
  const tab = await chrome.tabs.update(tabId, { active: true }).catch(() => null);
  if (tab) await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
  return !!tab;
}
const notify = (id, title, message, tabs) => {
  if (tabs) chrome.storage.session.set({ readyTabs: tabs });
  chrome.notifications.create(id, { type: "basic", iconUrl: "icons/icon128.png", title, message });
};
async function notifyTab(tabId, title, message) {
  if ((await tabRecord(tabId))?.review) return; // the Jobzeta page they're on says it
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  const win = tab && (await chrome.windows.get(tab.windowId).catch(() => null));
  if (tab && !(tab.active && win?.focused)) notify(`tab:${tabId}`, title, message);
}
chrome.notifications.onClicked.addListener(async (id) => {
  chrome.notifications.clear(id);
  const { readyTabs = [] } = id === "list" ? await chrome.storage.session.get("readyTabs") : { readyTabs: [+id.slice(4)] };
  for (const t of readyTabs) if (await showTab(t)) return;
});
chrome.tabs.onActivated.addListener(({ tabId }) => chrome.notifications.clear(`tab:${tabId}`));

const reply = (p, sendResponse, failed) => (Promise.resolve(p).then(sendResponse, () => sendResponse(failed)), true);
const fromSite = (s, send, fn) => (s.url?.startsWith(JOBZETA.ORIGIN + "/") && s.frameId === 0 ? reply(fn(), send, { ok: false, error: "The form couldn't be opened." }) : void send({ ok: false }));
const syncing = new Map(); // tabId -> AbortController of the details on their way
const stepping = (r) => !!r?.filled && !r.sent && Date.now() - (r.stepped || 0) < STEP_MS;
const HANDLERS = {
  // An unthrottled timer for content scripts in hidden tabs (shared/core.js delay()).
  WAKE: (msg, s, send) => (setTimeout(() => send(true), Math.min(Math.max(msg.ms || 0, 4), 60000)), true),
  PAUSED: (msg, s) => { if (s.tab) pausedBadge(s.tab.id, msg.paused, msg.done); },
  FILL_STATUS: (msg, s, send) => send({ running: runningFills.has(msg.tabId) }),
  STOP_TAB: (msg, s, send) => reply(stopTab(msg.tabId), send),
  STOP_FILL: (msg, s, send) => reply(stopTab(s.tab?.id), send),
  FILL_TAB: (msg, s, send) => reply(fillTab(msg.tabId), send, { error: "Couldn't start the fill. Reload the page and try again." }),
  FILL_PROGRESS: (msg, s, send) => reply(fillProgress(msg.data || {}, s), send, { shown: false }),
  FILL_DONE: (msg, s, send) => reply(fillDone(msg.data || {}, s), send, { shown: false }),
  // Answers { left }: false when nothing is left, so the message in the top page can close.
  SCROLL_NEEDS: (msg, s, send) => reply(chrome.tabs.sendMessage(s.tab.id, { type: "SCROLL_NEEDS" }, { frameId: lastFillFrame.get(s.tab.id) ?? 0 }), send, {}),
  // A supported page loaded: is this the tab "Apply with Autofill" opened, still waiting for its form?
  WAITING: (msg, s, send) => reply(withTabs((t) => {
    // "Confirm your email" opens the same posting in a tab of its own: the wait goes along.
    if (!t[s.tab.id] && s.tab.url) {
      const page = JZ_HOSTS.jobKey(s.tab.url), from = Object.keys(t).find((id) => t[id].signin && t[id].start && t[id].page === page && Date.now() - t[id].at <= waitMs(t[id]));
      if (from) { t[s.tab.id] = t[from]; delete t[from]; }
    }
    const r = t[s.tab.id];
    if (!r?.start || Date.now() - r.at > waitMs(r)) return { waiting: false, review: !!r?.review && !r.sent, behind: !!r?.behind, ...(stepping(r) && { next: true, from: r.from }) };
    r.seen = true;
    return { waiting: true, url: r.url, led: !!r.led, signin: !!r.signin };
  }), send, { waiting: false }),
  // Its form is on screen. The first frame to say so fills it, once.
  FORM_READY: (msg, s, send) => reply((async () => {
    const r = await withTabs((t) => {
      const x = t[s.tab.id], start = !!x?.start && Date.now() - x.at <= waitMs(x), was = { ...x, start };
      if (x) Object.assign(x, { start: false, auto: start, signin: false });
      return was;
    });
    if (r.start) {
      chrome.alarms.create(`form:${s.tab.id}`, { delayInMinutes: FILL_MIN });
      if (r.signin) {
        // The page said the site needed them. That's done: back to Jobzeta, where the rest shows.
        await tellSite(r.jobId, "filling");
        if (r.review && (await chrome.tabs.get(s.tab.id).catch(() => null))?.active) await showTab(r.site);
      }
    }
    return { start: r.start, behind: !!r.behind, review: !!r.review };
  })(), send, { start: false }),
  // The applicant pressed Next, or signed in halfway: if that loads a new page, it's the form's next step.
  STEPPING: (msg, s) => void withTabs((t) => { const r = t[s.tab.id]; if (r?.filled) Object.assign(r, { stepped: Date.now(), from: String(msg.from || "").slice(0, 20000) }); }),
  NEXT_READY: (msg, s, send) => reply((async () => {
    const r = await withTabs((t) => { const x = t[s.tab.id]; if (!stepping(x)) return null; Object.assign(x, { stepped: 0, auto: true, led: true }); return { ...x }; });
    if (r) { chrome.alarms.create(`form:${s.tab.id}`, { delayInMinutes: FILL_MIN }); await tellSite(r.jobId, "filling"); }
    return { go: !!r };
  })(), send, { go: false }),
  // The next step turned out to be a sign-in: wait for the form again.
  REARM: (msg, s, send) => reply((async () => {
    const r = await withTabs((t) => { const x = t[s.tab.id]; if (!x?.filled || x.sent) return null; Object.assign(x, { start: true, seen: true, signin: true, led: true, stepped: 0, at: Date.now() }); return { ...x }; });
    if (r) await formStuck(s.tab.id, "needs_you", " needs you first", "Sign in on their page. Autofill carries on when the form opens.");
    return { ok: !!r };
  })(), send, { ok: false }),
  // Signed in, but Workday went to its own home page: back to the posting, once.
  AT_HOME: (msg, s) => void (async () => {
    const r = await withTabs((t) => { const x = t[s.tab.id]; if (!x?.start || !x.signin || x.back) return null; x.back = true; return { ...x }; });
    if (r?.url) await chrome.tabs.update(s.tab.id, { url: r.url });
  })(),
  // The fill it started couldn't: signed out, offline, too many at once. The rest of a list would fail the same way.
  FILL_FAILED: (msg, s) => void (async () => {
    chrome.alarms.clear(`form:${s.tab.id}`);
    const rest = await withTabs((t, { list }) => (list?.tabId === s.tab.id && msg.code ? list.jobs.splice(0) : []));
    await formStuck(s.tab.id, "unsupported", " isn't filled in yet", String(msg.error), { error: String(msg.error) });
    for (const j of rest) await tellSite(j.jobId, "unsupported", { error: String(msg.error) });
  })(),
  // Autofill pressed the posting's own Apply: only from that posting does what follows belong to it.
  LED: (msg, s) => void withTabs((t) => { const r = t[s.tab.id]; if (r?.start && (r.led || r.page === JZ_HOSTS.jobKey(s.tab.url))) r.led = true; }),
  FORM_SIGNIN: (msg, s) => void (async () => {
    const r = await withTabs((t) => { const x = t[s.tab.id]; if (x?.start) Object.assign(x, { signin: true, led: true, at: Date.now() }); return x && { ...x }; });
    if (r?.start && (await chrome.alarms.clear(`form:${s.tab.id}`))) await formStuck(s.tab.id, "needs_you", " needs you first", "Sign in, or do the check on their page. Autofill starts when the form opens.");
  })(),
  FORM_CLOSED: (msg, s) => void (async () => {
    chrome.alarms.clear(`form:${s.tab.id}`);
    await withTabs((t) => { if (t[s.tab.id]) t[s.tab.id].start = false; });
    await formClosed(s.tab.id);
  })(),
  // Stopped while they were still on their way: they're dropped when they come, so they can't replace a newer fill's.
  JOBZETA_DROP: (msg, s) => void syncing.get(s.tab.id)?.abort(),
  // The start of every fill: this applicant's details, and the resume for this job.
  JOBZETA_SYNC: (msg, s, send) => reply((async () => {
    syncing.get(s.tab.id)?.abort();
    const stop = new AbortController();
    syncing.set(s.tab.id, stop);
    const r = await tabRecord(s.tab.id);
    const page = JZ_HOSTS.jobKey(s.url || s.tab.url);
    // The job this tab was opened for: on its own page, or (a careers page that leads to the form elsewhere) for the fill
    // that opening started. Never on another posting of the same site: that would attach the wrong tailored resume.
    const site = (k) => k.split("/")[0];
    const jobId = r?.jobId && (r.page === page || (r.auto && !JZ_HOSTS.otherJob(r.page, page) && (r.led || site(r.page) !== site(page)))) ? r.jobId : undefined;
    const res = await JOBZETA.sync([s.tab.url, s.url], jobId, stop.signal);
    if (syncing.get(s.tab.id) === stop) syncing.delete(s.tab.id);
    if (stop.signal.aborted) return { code: "stopped", error: "Stopped." };
    await withTabs((t) => {
      // The role it was opened for stays (the same posting can be listed twice); any other posting starts afresh.
      if (res.job) t[s.tab.id] = { ...(jobId && t[s.tab.id]), jobId: jobId ?? res.job.id, company: res.job.company, page, led: false, at: Date.now() };
      else if (res.ok && !jobId) delete t[s.tab.id];
    });
    // It turned out to be a form for something else: the Jobzeta page mustn't wait for it.
    if (r?.review && res.ok && !res.job && !jobId) {
      await tellSite(r.jobId, "unsupported", { closed: true });
      return { code: "stopped", error: "This isn't the job you opened." };
    }
    return res;
  })(), send, { code: "unavailable", error: "Jobzeta couldn't load your details. Try again in a moment." }),
  JOBZETA_ANSWERS: (msg, s, send) => reply((async () => JOBZETA.answers((await tabRecord(s.tab.id))?.jobId, msg.questions))(), send, null),
  JOBZETA_REMEMBER: (msg, s) => void (async () => JOBZETA.remember((await tabRecord(s.tab.id))?.jobId, msg.answers))(),
  // The site itself confirmed the application after the applicant's own submit click (shared/submitted.js).
  SUBMITTED: (msg, s, send) => reply((async () => {
    const r = await tabRecord(s.tab.id);
    if (!r?.jobId || !r.filled || r.sent) return { marked: false };
    const marked = await JOBZETA.applied(r.jobId);
    tellSite(r.jobId, "submitted");
    await withTabs((t) => { if (t[s.tab.id]?.review) t[s.tab.id].sent = true; else delete t[s.tab.id]; });
    return { marked };
  })(), send, { marked: false }),
  SITE_OPEN: (msg, s, send) => fromSite(s, send, () => openFromSite(msg, s)),
  // Asked right here, with nothing awaited first: Chrome shows its question only while the press is fresh.
  SITE_ALLOW: (msg, s, send) => fromSite(s, send, () => {
    const host = validJob(msg) && ownSite(msg);
    if (!host) return openFromSite(msg, s);
    return chrome.permissions.request(access(host)).then(async (yes) => {
      if (!yes) return { ok: false, error: "Chrome wasn't given your OK." };
      const r = await openFromSite(msg, s);
      if (r.ok) await tellSite(msg.jobId, "filling");
      return r;
    });
  }),
  SITE_OPEN_ALL: (msg, s, send) => fromSite(s, send, () => openAll(msg.jobs, s)),
  // The form as it stands, to the Jobzeta page it was opened from and no other.
  FORM_STATE: (msg, s) => void (async () => {
    const r = await withTabs((t) => { const x = t[s.tab.id]; if (x?.review) x.frame = s.frameId; return x && { ...x }; });
    if (r?.review) chrome.tabs.sendMessage(r.site, { type: "SITE_FORM", jobId: r.jobId, form: msg.form }).catch(() => {});
  })(),
  FORM_FILL: (msg, s) => void (async () => {
    const r = await tabRecord(s.tab.id);
    if (r?.review) chrome.tabs.sendMessage(r.site, { type: "SITE_FILL", jobId: r.jobId, fill: msg.fill }).catch(() => {});
  })(),
  // From that page: an answer, a menu's choices, or the applicant's own Submit. A page loaded again takes its form over.
  SITE_ACT: (msg, s, send) => fromSite(s, send, async () => {
    const id = await withTabs((t) => { const k = Object.keys(t).filter((x) => t[x].jobId === msg.jobId && t[x].review && !t[x].start && !t[x].sent).sort((a, b) => t[b].at - t[a].at)[0]; if (k) t[k].site = s.tab.id; return k; });
    const r = id && (await tabRecord(+id));
    if (!r) return { ok: false, gone: true, error: "The form’s tab was closed. Start again to reopen it." };
    const res = await chrome.tabs.sendMessage(+id, { type: "FORM_ACT", act: msg.act, key: msg.key, values: msg.values, term: msg.term }, { frameId: r.frame ?? 0 }).catch(() => null);
    // A submit that takes the form to another page takes the answer with it: that page says what became of it.
    return res || (msg.act === "submit" ? { ok: true, moved: true } : { ok: false, error: "The form didn’t answer. Try again, or open their page." });
  }),
  SITE_SHOW: (msg, s, send) => fromSite(s, send, async () => {
    const ids = await withTabs((t) => Object.keys(t).filter((id) => t[id].jobId === msg.jobId).sort((a, b) => t[b].at - t[a].at));
    for (const id of ids) if (await showTab(+id)) return { ok: true };
    return { ok: false, error: "That form's tab is closed." };
  }),
};
chrome.runtime.onMessage.addListener((msg, sender, send) => {
  const h = Object.hasOwn(HANDLERS, msg?.type) && HANDLERS[msg.type];
  return h ? h(msg, sender, send) === true : false;
});

// ---- Toolbar badge: "…" while filling, then how many questions need the applicant, or a check mark.
function badge(tabId, res) {
  const text = !res ? "…" : res.error ? "!" : res.needs ? String(res.needs) : "✓";
  chrome.action.setBadgeText({ tabId, text }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId, color: !res ? "#4d5b53" : res.error || res.needs ? "#9a5b06" : "#0b7442" }).catch(() => {});
}
const filling = new Set(); // tabs with a fill started by the popup / shortcut
function pausedBadge(tabId, paused, done) {
  chrome.action.setTitle({ tabId, title: paused ? "Jobzeta Autofill: paused, go back to the tab to continue" : "Jobzeta Autofill" }).catch(() => {});
  if (paused) chrome.action.setBadgeText({ tabId, text: "||" }).catch(() => {});
  else if (!filling.has(tabId)) chrome.action.setBadgeText({ tabId, text: "" }).catch(() => {});
  else if (!done) badge(tabId, null);
}

// ---- Fill / stop. Messages go to every frame, so a form embedded on a company's careers page answers too.
const runningFills = new Map(); // tabId -> the frame that's filling
const lastFillFrame = new Map(); // tabId -> the frame that filled ("need you" scrolls it)
async function stopTab(tabId) {
  if (tabId == null) return { stopped: false };
  return { stopped: !!(await chrome.tabs.sendMessage(tabId, { type: "STOP" }).catch(() => false)) };
}
async function fillTab(tabId) {
  tabId ??= (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
  if (tabId == null) return { error: "No active tab." };
  badge(tabId, null);
  filling.add(tabId);
  const res = await fillTabInner(tabId).catch((e) => ({ error: e.message }));
  filling.delete(tabId);
  badge(tabId, res);
  return res;
}
async function fillTabInner(tabId) {
  if (!(await chrome.tabs.sendMessage(tabId, { type: "PING" }).catch(() => null))) {
    // The tab was open before the extension: load its scripts now.
    const tab = await chrome.tabs.get(tabId);
    const entry = chrome.runtime.getManifest().content_scripts.find((c) => c.js.includes("shared/main.js") && c.matches.some((m) => matchesPattern(m, tab.url)));
    if (!entry) return { code: "unsupported", error: "We can't fill this page yet. Open the employer's application form and try again." };
    await chrome.scripting.executeScript({ target: { tabId, allFrames: !!entry.all_frames }, files: entry.js });
  }
  return (await chrome.tabs.sendMessage(tabId, { type: "FILL" })) || { done: true };
}

// ---- The progress panel and the "Done" message of a form in an iframe show in the page around it: by our script there
// when it runs, else by injecting just that function (the popup / shortcut grants it).
async function showOnTop(tabId, type, data, func) {
  if (await chrome.tabs.sendMessage(tabId, { type, data }, { frameId: 0 }).catch(() => false)) return true;
  return chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, func, args: [data, {}] }).then(() => true, () => false);
}
async function fillProgress(data, { tab, frameId = 0 }) {
  if (data.done) runningFills.delete(tab.id);
  else runningFills.set(tab.id, frameId);
  return { shown: !frameId || (await showOnTop(tab.id, "SHOW_PROGRESS", data, globalThis.AAF_PROGRESS_PANEL)) };
}
async function fillDone(data, { tab, frameId = 0 }) {
  runningFills.delete(tab.id);
  lastFillFrame.set(tab.id, frameId);
  chrome.alarms.clear(`form:${tab.id}`);
  const r = await withTabs((t) => { const x = t[tab.id]; if (x) { x.filled ||= data.filled + data.kept > 0; x.auto = false; } return x && { ...x }; });
  if (data.stopped) await tellSite(r?.jobId, "needs_you", { filled: data.filled + data.kept });
  else {
    const n = Number(data.needs) || 0;
    if (r?.jobId) await tellSite(r.jobId, n ? "needs_you" : "filled", { filled: data.filled + data.kept, needs: n });
    if (n) await notifyTab(tab.id, `${r?.company || "Your application"}: ${n} question${n === 1 ? " needs" : "s need"} you`, `${data.files?.some((f) => f.what === "resume") ? "Your resume may not have attached. " : ""}The rest is filled in. Answer, check the form and submit.`);
  }
  void listMoveOn(tab.id, { ready: !data.stopped, needs: data.needs > 0 });
  return { shown: !frameId || (await showOnTop(tab.id, "SHOW_RESULT", data, globalThis.AAF_DONE_TOAST)) };
}

// Alt+Shift+F: fill, or stop the fill running in this tab.
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "fill-page") return;
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (active && runningFills.has(active.id)) stopTab(active.id);
  else fillTab(active?.id);
});
