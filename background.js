// The service worker: starts and stops fills, talks to jobzeta.com, and passes messages between a Jobzeta page
// (shared/site.js) and the employer's form (shared/main.js). It never submits anything.
importScripts("shared/donetoast.js", "shared/answers.js", "shared/hosts.js", "jobzeta.js");

// The applicant's details live in memory only: gone when the browser closes, never written to disk.
chrome.storage.session.setAccessLevel?.({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" }).catch(() => {});

// ---- One record per tab a form is being filled in: { jobId, start, at, filled }. `start` = opened from Jobzeta, so the
// form fills itself once, as soon as it appears. Kept in session storage: this worker can be stopped at any time.
const WAIT_MS = 15 * 60e3;
let chain = Promise.resolve();
const withTabs = (fn) => (chain = chain.catch(() => {}).then(async () => {
  const { tabs = {} } = await chrome.storage.session.get("tabs");
  const out = await fn(tabs);
  await chrome.storage.session.set({ tabs });
  return out;
}));
const tabRecord = (id) => withTabs((t) => (t[id] ? { ...t[id] } : null));
chrome.tabs.onRemoved.addListener((id) => void withTabs((t) => void delete t[id]));

// ---- To every open Jobzeta page: how this job's form is going.
async function tellSite(jobId, state, extra = {}) {
  if (!jobId) return;
  for (const t of await chrome.tabs.query({ url: `${JOBZETA.ORIGIN}/*` })) chrome.tabs.sendMessage(t.id, { type: "SITE_STATUS", jobId, state, ...extra }).catch(() => {});
}
// "Apply with Autofill" on a job page: the form opens beside it and fills once.
async function openFromSite({ jobId, url }, sender) {
  let u;
  try { u = new URL(url); } catch {}
  if (u?.protocol !== "https:" || !/^\d{1,18}$/.test(String(jobId))) return { ok: false, error: "This job has no application link we can open." };
  const tab = await chrome.tabs.create({ url: JZ_HOSTS.formUrl(u.href), index: sender.tab.index + 1, openerTabId: sender.tab.id });
  await withTabs((t) => void (t[tab.id] = { jobId: String(jobId), start: true, at: Date.now(), page: JZ_HOSTS.jobKey(u.href) }));
  // No supported form showed up: the page says so (a company's own form, a site we don't fill yet).
  setTimeout(async () => {
    const r = await tabRecord(tab.id);
    if (r?.start && !r.seen) tellSite(jobId, "unsupported");
  }, 25000);
  return { ok: true };
}

const reply = (p, sendResponse, failed) => (Promise.resolve(p).then(sendResponse, () => sendResponse(failed)), true);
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
  SCROLL_NEEDS: (msg, s) => void chrome.tabs.sendMessage(s.tab.id, { type: "SCROLL_NEEDS" }, { frameId: lastFillFrame.get(s.tab.id) ?? 0 }).catch(() => {}),
  // A supported page loaded: is this the tab "Apply with Autofill" opened, still waiting for its form?
  WAITING: (msg, s, send) => reply(withTabs((t) => {
    const r = t[s.tab.id];
    if (!r?.start || Date.now() - r.at > WAIT_MS) return { waiting: false };
    r.seen = true;
    return { waiting: true };
  }), send, { waiting: false }),
  // Its form is on screen. The first frame to say so fills it, once.
  FORM_READY: (msg, s, send) => reply(withTabs((t) => {
    const r = t[s.tab.id];
    const start = !!r?.start && Date.now() - r.at <= WAIT_MS;
    if (r) Object.assign(r, { start: false, auto: start });
    return { start };
  }), send, { start: false }),
  // The start of every fill: this applicant's details, and the resume for this job.
  JOBZETA_SYNC: (msg, s, send) => reply((async () => {
    const r = await tabRecord(s.tab.id);
    const page = JZ_HOSTS.jobKey(s.url || s.tab.url);
    // The job this tab was opened for: on its own page, or (a careers page that leads to the form elsewhere) for the fill
    // that opening started. Never on another posting of the same site: that would attach the wrong tailored resume.
    const site = (k) => k.split("/")[0];
    const jobId = r?.jobId && (r.page === page || (r.auto && site(r.page) !== site(page))) ? r.jobId : undefined;
    const res = await JOBZETA.sync([s.tab.url, s.url], jobId);
    await withTabs((t) => void (res.job ? (t[s.tab.id] = { jobId: res.job.id, page, at: Date.now() }) : res.ok && delete t[s.tab.id]));
    return res;
  })(), send, { code: "unavailable", error: "Jobzeta couldn't load your details. Try again in a moment." }),
  // The site itself confirmed the application after the applicant's own submit click (shared/submitted.js).
  SUBMITTED: (msg, s, send) => reply((async () => {
    const r = await tabRecord(s.tab.id);
    if (!r?.jobId || !r.filled) return { marked: false };
    const marked = await JOBZETA.applied(r.jobId);
    tellSite(r.jobId, "submitted");
    await withTabs((t) => void delete t[s.tab.id]);
    return { marked };
  })(), send, { marked: false }),
  SITE_OPEN: (msg, s, send) => (s.url?.startsWith(JOBZETA.ORIGIN + "/") && s.frameId === 0 ? reply(openFromSite(msg, s), send, { ok: false, error: "The form couldn't be opened." }) : send({ ok: false })),
};
chrome.runtime.onMessage.addListener((msg, sender, send) => {
  const h = Object.hasOwn(HANDLERS, msg?.type) && HANDLERS[msg.type];
  return h ? h(msg, sender, send) === true : false;
});

// ---- Toolbar badge: "…" while filling, then how many questions need the applicant, or a check mark.
function badge(tabId, res) {
  const text = !res ? "…" : res.error ? "!" : res.needs ? String(res.needs) : "✓";
  chrome.action.setBadgeText({ tabId, text }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId, color: !res ? "#6b7280" : res.error || res.needs ? "#b45309" : "#15803d" }).catch(() => {});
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
const matchesPattern = (pattern, url) => new RegExp("^" + pattern.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$").test(url || "");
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
  const r = await withTabs((t) => { if (t[tab.id] && data.filled + data.kept > 0) t[tab.id].filled = true; return t[tab.id]; });
  if (r?.jobId && !data.stopped) tellSite(r.jobId, data.needs ? "needs_you" : "filled", { filled: data.filled + data.kept, needs: data.needs });
  return { shown: !frameId || (await showOnTop(tab.id, "SHOW_RESULT", data, globalThis.AAF_DONE_TOAST)) };
}

// Alt+Shift+F: fill, or stop the fill running in this tab.
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "fill-page") return;
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (active && runningFills.has(active.id)) stopTab(active.id);
  else fillTab(active?.id);
});
