// node tests/signin.js : a site that wants a sign-in first. The applicant is told, signs in on their page, and the fill carries on by
// itself. Made-up pages on the real addresses' patterns; nothing leaves this computer.
const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), assert = require("assert/strict"), { execFileSync } = require("child_process");
const root = path.join(__dirname, ".."), nap = (ms) => new Promise((r) => setTimeout(r, ms));
const ME = { setupDone: true, job: null, skills: [], experience: [], education: [], resume: { filename: "Sam-Doe-Resume.pdf", base64: Buffer.from("%PDF-1.4 test").toString("base64"), tailored: true }, profile: { firstName: "Sam", lastName: "Doe", email: "sam@example.test", phone: "(202) 555-0143", phoneCountryCode: "1", address: { city: "Boston", state: "MA", postalCode: "02108", country: "United States" }, links: { linkedin: "https://linkedin.com/in/samdoe" }, work: { over18: "yes" }, eeo: {} } };
const jobs = []; // the role each fill asked for
const server = http.createServer(async (q, r) => {
  let raw = ""; for await (const c of q) raw += c;
  if (q.url.startsWith("/api/")) { const m = JSON.parse(raw || "{}"); if (q.url.endsWith("/context")) jobs.push(m.jobId); r.writeHead(200, { "content-type": "application/json" }); return r.end(JSON.stringify(q.url.endsWith("/context") ? { ...ME, job: m.jobId ? { id: m.jobId, company: "Acme", title: "Analyst" } : null } : { answers: [] })); }
  r.writeHead(200, { "content-type": "text/html" });
  r.end(`<title>Jobzeta</title><button id=go>Apply</button><script>window.log=[];addEventListener("message",(e)=>{if(e.data?.source==="jobzeta-autofill")log.push(e.data)});go.onclick=()=>postMessage({source:"jobzeta-site",v:1,type:"OPEN",id:"x",jobId:"7",company:"Acme",url:decodeURIComponent(location.hash.slice(1)),review:true})</script>`);
});
const PAGES = require("./signin-pages.js"), { box } = PAGES;
let failed = 0;
async function run(name, url, fn, origin, ext) {
  const user = fs.mkdtempSync(path.join(os.tmpdir(), "jz-in-")), c = await chromium.launchPersistentContext(user, { channel: "chromium", headless: true, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost"] });
  try {
    await c.route(/^https?:\/\/(?!localhost)/, (r) => { const u = new URL(r.request().url()); return r.request().resourceType() !== "document" ? r.abort() : r.fulfill({ contentType: "text/html", body: (Object.values(PAGES.sites).find((x) => x.host.test(u.hostname))?.html)(u) }); });
    if (!c.serviceWorkers()[0]) await c.waitForEvent("serviceworker"); c.setDefaultTimeout(8000);
    const site = await c.newPage(); await site.goto(`${origin}/#${encodeURIComponent(url)}`); await nap(500);
    const [p] = await Promise.all([c.waitForEvent("page"), site.click("#go")]); await nap(400); await p.goto(url);
    const said = () => site.evaluate(() => log.filter((m) => m.type === "STATUS").map((m) => m.state + (m.state === "needs_you" && m.needs == null && m.filled == null ? ":gate" : "")));
    const until = async (what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await nap(150)) if (await f().catch(() => false)) return; throw new Error(`waited for: ${what}; said ${JSON.stringify(await said())}; at ${p.url()}`); };
    const has = (id, v, q = p) => until(`${id} = ${v}`, async () => (await q.inputValue("#" + id, { timeout: 300 })) === v);
    const front = (q) => until("in front", () => q.evaluate(() => document.visibilityState === "visible"));
    await fn({ c, p, site, said, until, has, front }); console.log("ok  ", name);
  } catch (e) { failed++; console.log("FAIL", name, "\n    ", e.message.slice(0, 500)); } finally { await c.close().catch(() => {}); fs.rmSync(user, { recursive: true, force: true, maxRetries: 5 }); }
}
(async () => {
  await new Promise((r) => server.listen(0, "localhost", r)); const origin = `http://localhost:${server.address().port}`, ext = fs.mkdtempSync(path.join(os.tmpdir(), "jz-ext-"));
  execFileSync(process.execPath, [path.join(root, "tools/build.js"), `--origin=${origin}`, `--out=${ext}`]);
  const W = "https://acme.wd1.myworkdayjobs.com/Careers/job/Boston/Analyst_R-100", go = (n, u, f) => run(n, u, f, origin, ext), gate = (t) => t.until("told to sign in", async () => (await t.said()).at(-1) === "needs_you:gate");
  await Promise.all([
    go("Workday: Apply, then the sign-in; the fill carries on after it, back on Jobzeta, and into the next step", W, async (t) => {
      await gate(t); assert.equal(await t.p.inputValue("#email"), "", "nothing typed into the account step"); await t.p.bringToFront();
      await t.p.click("#forgot"); await nap(4500); assert.equal(await t.p.inputValue("#email"), "", "nor into the forgotten password page"); await t.p.click("#back"); await nap(600);
      await t.p.click("#in"); await t.has("firstName", "Sam"); await t.has("lastName", "Doe"); await t.front(t.site); const s = await t.said(); assert.ok(s.lastIndexOf("filling") > s.lastIndexOf("needs_you:gate"), "Jobzeta says it's filling: " + s);
      await t.until("filled", async () => (await t.said()).at(-1) === "filled"); await t.p.click("#next"); await t.has("mail2", "sam@example.test"); }),
    go("Workday: signing in lands on its home page; the posting comes back and the form fills", W, async (t) => { await gate(t); await t.p.evaluate(() => { localStorage.home = 1; }); await t.p.click("#in"); await t.has("firstName", "Sam"); await t.has("lastName", "Doe"); }),
    go("the email's confirm link opens the posting in another tab: the fill goes on there", W, async (t) => { await gate(t); const q = await t.c.newPage(); await q.goto(W); await q.evaluate(() => { sessionStorage.in = 1; }); await q.click("#manual"); await t.has("firstName", "Sam", q); }),
    go("steps that load as pages of their own: each is filled, with a new account halfway", "https://acme.bamboohr.com/careers/1/apply?s=1", async (t) => {
      await t.has("first", "Sam"); await t.until("done", async () => (await t.said()).at(-1) === "filled"); await t.p.click("button"); await t.has("last", "Doe"); await nap(2500);
      await t.p.click("button"); await gate(t); assert.equal(await t.p.inputValue("#pw"), ""); await t.p.click("button"); await t.has("mail4", "sam@example.test"); await nap(2500);
      // One yes / no question and nothing else.
      await t.p.click("button"); await t.until("over 18 answered", () => t.p.evaluate(() => document.querySelector("[name=age]:checked")?.value === "Yes")); }),
  ]);
  assert.ok(jobs.length && jobs.every((j) => j === "7"), "every fill was for the role it was opened for: " + jobs);
  console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
})();
