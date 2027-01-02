// node tests/choices.js [extension dir] : what Jobzeta shows and sends for choices drawn without an <input> (Rippling's
// Strong No / No / Yes / Strong Yes), their Apply button that stays off, and questions repeated for every past job
// (Paylocity's Address Line 1). Made-up forms in the sites' own markup; nothing leaves this computer.
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert/strict"); const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const ext = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const text = (name, label) => `<div data-testid="field"><div><span id="l-${name}">${label}</span><span>*</span></div><input data-input="${name}" data-testid="input-${name}" type="text" aria-required="true" aria-labelledby="l-${name}" placeholder="${label}"></div>`;
const scale = (id, q, star = true) => `<div><div><div><p>${q}${star ? '<div class="star"></div>' : ""}</p></div></div><div><div data-testid="field"><div><div id="${id}" data-testid="customQuestions.${id}" role="radiogroup">${["Strong No", "No", "Yes", "Strong Yes"].map((t, i) => `<div data-value="${i + 1}" role="radio" tabindex="${i ? -1 : 0}" aria-label="${t}" aria-checked="false"><span aria-hidden="true"></span><p>${t}</p></div>`).join("")}</div></div></div></div></div>`;
const sms = `<div><p>Check <strong>Yes</strong> or <strong>No</strong> to indicate your agreement to receive text message updates from Acme.</p><div data-testid="field"><div data-testid="sms_opt_in" role="radiogroup">${[["true", "Yes - I consent to receiving text messages"], ["false", "No - I do not consent to receiving text messages"]].map(([v, t]) => `<div data-value="${v}" role="radio" tabindex="0" aria-labelledby="sms-${v}" aria-checked="false"><div><div><input aria-hidden="true" tabindex="-1" type="radio" value="${v}" name="sms_opt_in"></div></div><div id="sms-${v}"><p>${t}</p></div></div>`).join("")}</div></div></div>`;
// `hidden`: one more thing it wants that no one could read, so Apply stays off.
const RIPPLING = (hidden) => `<!doctype html><title>Apply</title><style>.star{display:inline}.star::after{content:"*"}</style><h1>Application: Analyst</h1><form>${text("first_name", "First name")}${text("last_name", "Last name")}${text("email", "Email")}${scale("q1", "This position is a contract position. Confirm you are ok with working as a 1099 contractor.")}${scale("q3", "Are you authorized to work lawfully in the country where this position is posted without employment sponsorship?")}${scale("q2", "Do you enjoy gardening?", false)}${sms}<button data-testid="Apply" type="submit" aria-disabled="true"><span>Apply</span></button></form>
<script>window.sent=0;const b=document.querySelector("[data-testid=Apply]"),on=()=>{const ok=${!hidden}&&[...document.querySelectorAll("[data-input]")].every(i=>i.value)&&document.querySelector("#q1 [aria-checked=true]")&&document.querySelector("#q3 [aria-checked=true]");b.setAttribute("aria-disabled",String(!ok))};document.addEventListener("input",on);
for(const r of document.querySelectorAll("[role=radio]"))r.addEventListener("click",()=>{for(const x of r.parentElement.children){x.setAttribute("aria-checked",String(x===r));const i=x.querySelector("input");if(i)i.checked=x===r}on()});
document.querySelector("form").addEventListener("submit",e=>{e.preventDefault();if(b.getAttribute("aria-disabled")==="true")return;window.sent++;document.body.innerHTML="<h1>Application submitted</h1><p>Thank you for applying. Your application has been received.</p>"});</script>`;
const T = (l, id, v = "") => `<div class="form-group"><label for="${id}">${l}</label><input id="${id}" type="text" value="${v}" required></div>`;
const job = (n, co) => `<div class="work-history-group"><div class="section-heading">Work History ${n + 1}</div>${T("Company Name", `co-${n}`, co)}${T("Position", `pos-${n}`, "Designer")}${T("Address Line 1", `a1-${n}`)}${T("City", `city-${n}`)}</div>`;
const PAYLOCITY = `<!doctype html><title>Apply</title><h1>Designer</h1><form>${T("First Name:", "firstName")}${T("Last Name:", "lastName")}${T("Email Address:", "email")}${job(0, "Second Co")}${job(1, "First Co")}<h3>Emergency contact</h3><div>${T("Address Line 1", "em-1")}</div><button type="button">Next Step</button></form>`;
const R = "https://ats.rippling.com/acme/jobs/11111111-2222-3333-4444-555555555555/apply", P = "https://recruiting.paylocity.com/Recruiting/Jobs/Apply/1";
let failed = 0;
async function run(name, url, html, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jz-choice-")), c = await chromium.launchPersistentContext(dir, { channel: "chromium", headless: true, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
  try {
    const sw = c.serviceWorkers()[0] || (await c.waitForEvent("serviceworker"));
    await sw.evaluate(async () => { const ctx = { setupDone: true, job: null, profile: { firstName: "Sam", lastName: "Doe", email: "sam@example.test", phone: "(202) 555-0143", address: { line1: "1 Home St", city: "Boston", state: "MA", postalCode: "02108", country: "United States" }, links: {}, work: { authorized: "yes", needsSponsorship: "no" }, eeo: {} }, skills: [], experience: [], education: [], resume: null, coverLetter: null }; self.fetch = async (u) => (String(u).includes("/api/extension/context") ? new Response(JSON.stringify(ctx), { status: 200, headers: { "content-type": "application/json" } }) : new Response("{}", { status: 503 })); });
    await c.route(/^https?:/, (r) => (r.request().url() === url ? r.fulfill({ contentType: "text/html", body: html }) : r.abort()));
    const p = await c.newPage(); await p.goto(url); await p.waitForTimeout(800);
    const id = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u).id, url);
    // The form as Jobzeta gets it, and what Jobzeta asks of it.
    await sw.evaluate(() => { self.forms = []; chrome.runtime.onMessage.addListener((m) => { if (m?.type === "FORM_STATE") forms.push(m.form); }); });
    const act = (act, more = {}) => sw.evaluate(([id, m]) => chrome.tabs.sendMessage(id, m, { frameId: 0 }), [id, { type: "FORM_ACT", act, ...more }]);
    await fn({ p, act, fillTab: () => Promise.race([sw.evaluate((id) => fillTab(id).then(() => 1), id), new Promise((r) => setTimeout(r, 30000))]), form: async () => { await act("read"); await p.waitForTimeout(300); return sw.evaluate(() => forms.at(-1)); } });
    console.log("ok  ", name);
  } catch (e) { failed++; console.log("FAIL", name, "\n    ", e.message.slice(0, 700).replace(/\n/g, "\n     ")); } finally { await c.close().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); }
}
const of = (form, rx) => form.fields.find((f) => rx.test(f.label));
const fill = async (t) => { for (const [rx, v] of [[/^First name/, "Sam"], [/^Last name/, "Doe"], [/^Email/, "sam@example.test"]]) assert.equal((await t.act("set", { key: of(await t.form(), rx).key, values: [v] })).ok, true); };
(async () => {
  await run("Rippling: choices without an input are asked, required by their drawn asterisk, and Submit goes through", R, RIPPLING(false), async (t) => {
    await t.fillTab(); const q = of(await t.form(), /1099/); assert.ok(q, "the question is missing");
    assert.equal(of(await t.form(), /^First name/).values[0], "Sam");
    assert.deepEqual([q.type, q.required, q.state, q.options], ["radio", true, "needs", ["Strong No", "No", "Yes", "Strong Yes"]]);
    assert.deepEqual(of(await t.form(), /authorized/).values, ["Yes"]); // from the profile, and never "Strong No"
    assert.equal(of(await t.form(), /gardening/).required, false);
    let r = await t.act("submit"); assert.equal(r.ok, false); assert.match(r.error, /^Still missing: This position is a contract/);
    assert.equal((await t.act("set", { key: q.key, values: ["Yes"] })).ok, true); assert.deepEqual(of(await t.form(), /1099/).values, ["Yes"]);
    assert.equal(await t.p.evaluate(() => document.querySelector("#q1 [aria-checked=true]").getAttribute("aria-label")), "Yes");
    r = await t.act("submit"); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(await t.p.evaluate(() => window.sent), 1);
  });
  await run("Rippling: the text message choices read as their words, not true and false", R, RIPPLING(false), async (t) => {
    const q = of(await t.form(), /text message/); assert.deepEqual(q.options, ["Yes - I consent to receiving text messages", "No - I do not consent to receiving text messages"]);
    assert.equal((await t.act("set", { key: q.key, values: [q.options[1]] })).ok, true); assert.equal(await t.p.evaluate(() => document.querySelector("[name=sms_opt_in]:checked").value), "false");
  });
  await run("their button stays off for something we can't read: sent to their page, not back to the answers", R, RIPPLING(true), async (t) => {
    await fill(t); await t.act("set", { key: of(await t.form(), /1099/).key, values: ["Yes"] }); await t.act("set", { key: of(await t.form(), /authorized/).key, values: ["Yes"] });
    const r = await t.act("submit"); assert.equal(r.ok, false); assert.equal(r.show, true); assert.match(r.error, /can’t see from here/); assert.equal(await t.p.evaluate(() => window.sent), 0);
  });
  await run("Paylocity: each Address Line 1 says which job it's for", P, PAYLOCITY, async (t) => {
    const a = (await t.form()).fields.filter((f) => /^Address Line 1/.test(f.label)); console.log("     ", a.map((f) => f.help));
    assert.match(a[0].help, /^For: Job 1: Second Co$/); assert.match(a[1].help, /^For: Job 2: First Co$/); assert.match(a[2].help, /^For: Emergency contact$/);
    assert.equal(of(await t.form(), /^First Name/).help, undefined);
  });
  process.exit(failed ? 1 : 0);
})();
