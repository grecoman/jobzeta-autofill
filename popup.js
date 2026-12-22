const $ = (id) => document.getElementById(id);
const status = (t) => ($("status").textContent = t);
const ACTIONS = { signed_out: ["Sign in to Jobzeta", "https://jobzeta.com/login"], setup: ["Finish my details", "https://jobzeta.com/app/profile#application-details"] };
let running = false;
const setRunning = (r) => { running = r; $("fill").textContent = r ? "Stop" : "Fill this page"; };
const tabId = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
const send = (msg) => chrome.runtime.sendMessage(msg).catch(() => null);

(async () => setRunning(!!(await send({ type: "FILL_STATUS", tabId: await tabId() }))?.running))();

$("fill").addEventListener("click", async () => {
  const id = await tabId();
  $("action").hidden = true;
  if (running) { await send({ type: "STOP_TAB", tabId: id }); setRunning(false); return status("Stopped. What's filled so far stays."); }
  setRunning(true);
  status("Filling…");
  const res = await send({ type: "FILL_TAB", tabId: id });
  setRunning(false);
  if (res?.error) {
    const a = ACTIONS[res.code];
    if (a) { $("action").textContent = a[0]; $("action").href = a[1]; $("action").hidden = false; }
    return status(res.error);
  }
  status(res && "filled" in res ? `${res.filled + (res.kept || 0)} filled. ${res.needs ? `${res.needs} need${res.needs === 1 ? "s" : ""} your answer.` : "Check it, then submit."}` : "Filling the form on the page…");
});
