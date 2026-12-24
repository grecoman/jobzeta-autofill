const $ = (id) => document.getElementById(id);
const status = (t, warn = false) => { $("status").textContent = t; $("status").className = warn ? "warn" : ""; };
const ACTIONS = { signed_out: ["Sign in to Jobzeta", "https://jobzeta.com/login"], setup: ["Finish my details", "https://jobzeta.com/app/profile#application-details"] };
let running = false;
const setRunning = (r) => { running = r; $("fill").textContent = r ? "Stop" : "Fill this form"; $("fill").className = r ? "stop" : ""; };
const tabId = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
const send = (msg) => chrome.runtime.sendMessage(msg).catch(() => null);

(async () => setRunning(!!(await send({ type: "FILL_STATUS", tabId: await tabId() }))?.running))();

$("fill").addEventListener("click", async () => {
  const id = await tabId();
  $("action").hidden = $("key").hidden = true;
  if (running) { await send({ type: "STOP_TAB", tabId: id }); setRunning(false); return status("Stopped. What's filled so far stays."); }
  setRunning(true);
  status("Filling…");
  const res = await send({ type: "FILL_TAB", tabId: id });
  setRunning(false);
  if (res?.error) {
    const a = ACTIONS[res.code];
    if (a) { $("action").textContent = a[0]; $("action").href = a[1]; $("action").hidden = false; }
    return status(res.error, true);
  }
  if (res?.stopped) {
    const files = res.attached || [], n = Math.max(0, res.filled + (res.kept || 0) - files.length);
    return status(["Stopped.", n ? `${n} filled so far.` : "No answers filled.", files.length && `Your ${files.join(" and ")} ${files.length > 1 ? "are" : "is"} attached.`, res.files?.length && `Your ${res.files.map((f) => f.what).join(" and ")} may not have attached: check the form.`].filter(Boolean).join(" "));
  }
  $("key").hidden = !(res?.filled + (res?.kept || 0) > 0);
  status(res && "filled" in res ? `${res.filled + (res.kept || 0)} filled. ${res.files?.some((f) => f.what === "resume") ? "Check your resume: it may not have attached. " : ""}${res.needs ? `${res.needs} need${res.needs === 1 ? "s" : ""} your answer.` : "Check it, then finish it yourself."}` : "Filling the form on the page.");
});
