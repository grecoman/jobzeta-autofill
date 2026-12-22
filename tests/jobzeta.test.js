// node --test tests/jobzeta.test.js : the Jobzeta connection, with chrome and fetch stubbed (no network).
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), vm = require("vm");
const src = fs.readFileSync(path.join(__dirname, "..", "jobzeta.js"), "utf8");
const answers = fs.readFileSync(path.join(__dirname, "..", "shared", "answers.js"), "utf8");
const ctx = { setupDone: true, job: { id: "7", title: "Analyst", company: "Acme" }, resume: { filename: "Sam-Doe-Resume.pdf", base64: "JVBERg==", tailored: true }, skills: ["Excel", "SQL"],
  profile: { firstName: "Sam", lastName: "Doe", email: "sam@example.test", phone: "(202) 555-0143", phoneCountryCode: "1", address: { city: "Boston", state: "MA", postalCode: "02108", country: "United States" }, links: {}, work: { authorized: "yes", needsSponsorship: "no" }, eeo: { gender: "Decline to self-identify", race: "Asian" }, education: {} },
  experience: [{ company: "Acme", title: "Analyst", start: "Feb 2022", end: "Present", bullets: [{ text: "A" }, { text: "B" }] }, { company: "Old", title: "Clerk", start: "06/2019", end: "2021", bullets: [] }], education: [{ school: "State U", degree: "BS", field: "Math", start: "2017", end: "May 2021" }] };
function load(reply, stored = {}) {
  const store = { ...stored }, calls = [];
  const chrome = { storage: { local: { get: async (k) => Object.fromEntries([].concat(k).filter((x) => x in store).map((x) => [x, store[x]])), set: async (o) => void Object.assign(store, o), remove: async (ks) => void [].concat(ks).forEach((k) => delete store[k]) } } };
  const fetch = async (url, o) => { calls.push([url, JSON.parse(o.body), o.credentials]); if (reply instanceof Error) throw reply; return { status: reply.status ?? 200, ok: (reply.status ?? 200) < 400, json: async () => reply.body }; };
  const g = vm.createContext({ chrome, fetch, AbortSignal, console }); vm.runInContext(answers, g); vm.runInContext(src, g); return { J: g.JOBZETA, store, calls };
}
const plain = (x) => JSON.parse(JSON.stringify(x));

test("maps the saved details without inventing answers", () => {
  const { profile, resumeFile } = plain(load({}).J.toStored(ctx));
  assert.equal(profile.state, "Massachusetts"); assert.equal(profile.country, "United States of America"); assert.equal(profile.phone, "(202) 555-0143");
  assert.deepEqual([profile.answers.workAuth, profile.answers.sponsorship, profile.answers.over18, profile.answers.citizen, profile.answers.clearance], ["Yes", "No", "", "", ""]);
  assert.match(profile.eeo.gender, /^Decline to self-identify \| /); assert.equal(profile.eeo.race, "Asian"); assert.match(profile.eeo.veteran, /^Decline/);
  assert.deepEqual(profile.experiences.map((x) => [x.startMonth, x.startYear, x.endMonth, x.endYear, x.current]), [["2", "2022", "", "", true], ["6", "2019", "", "2021", false]]);
  assert.equal(profile.education[0].endYear, "2021"); assert.equal(profile.applicationLocation.matches, "Boston, MA, USA | Boston, Massachusetts, United States | Boston, MA"); assert.equal(profile.api.key, "");
  assert.deepEqual(resumeFile, { name: "Sam-Doe-Resume.pdf", type: "application/pdf", dataUrl: "data:application/pdf;base64,JVBERg==" });
});
test("keeps a foreign number's country code and an unknown country", () => {
  const { profile } = load({}).J.toStored({ profile: { phone: "20 7946 0000", phoneCountryCode: "44", address: { city: "London", country: "United Kingdom" } } });
  assert.equal(profile.phone, "+44 20 7946 0000"); assert.equal(profile.country, "United Kingdom"); assert.equal(profile.applicationLocation.matches, "London, United Kingdom | London");
});
test("stores this job's details and asks with the user's own sign-in", async () => {
  const t = load({ body: ctx }); const r = await t.J.sync(["https://a.test/1", "https://a.test/1"]);
  assert.deepEqual(plain(r), { ok: true, job: ctx.job, tailored: true, resume: true, gaps: ["street address", "LinkedIn", "pay", "start date"] });
  assert.deepEqual(plain(t.calls), [["https://jobzeta.com/api/extension/context", { pages: ["https://a.test/1"] }, "include"]]);
  assert.equal(t.store.settings.useAI, false); assert.equal(t.store.resumeFile.name, "Sam-Doe-Resume.pdf");
});
for (const [name, reply, code] of [["signed out", { status: 401 }, "signed_out"], ["server error", { status: 500 }, "unavailable"], ["offline", new Error("x"), "offline"], ["setup not done", { body: { ...ctx, setupDone: false } }, "setup"]])
  test(`${name}: an earlier account's or job's details are never left to fill with`, async () => {
    const t = load(reply, { profile: { firstName: "Old" }, resumeFile: { name: "old.pdf" } }); const r = await t.J.sync(["https://a.test"]);
    assert.equal(r.code, code); assert.ok(r.error); assert.equal("profile" in t.store, false); assert.equal("resumeFile" in t.store, false);
  });
test("pay, start date and choices come only from what was saved", () => {
  const J = load({}).J, now = new Date(2026, 11, 31);
  const full = J.toStored({ ...ctx, profile: { ...ctx.profile, salary: { amount: 80000, max: 95000, currency: "USD", period: "year" }, work: { ...ctx.profile.work, startAvailability: "2 weeks", textConsent: "no", nonCompete: "no", usCitizen: "yes" } } }, now).profile;
  assert.deepEqual(plain(full.answers.pay), { min: 80000, max: 95000, period: "year", currency: "USD" });
  assert.deepEqual([full.answers.earliestStart, full.answers.sms, full.answers.restrictions, full.answers.citizen, full.answers.previousEmployers, full.jobCompany], ["2027-01-14", "No", "None", "Yes", "Acme,Old", "Acme"]);
  const bare = J.toStored(ctx).profile; assert.deepEqual([bare.answers.pay, bare.answers.earliestStart, bare.answers.sms, bare.answers.restrictions], [null, "", "", ""]);
  assert.deepEqual(plain(J.gaps(bare)), ["street address", "LinkedIn", "pay", "start date"]);
  assert.deepEqual(["Immediately", "1 month", "whenever", "2027-03-01"].map((s) => J.startDate(s, now)), ["2026-12-31", "2027-01-31", "", "2027-03-01"]);
});
test("a degree in progress is dated from its note and not counted as finished", () => {
  const p = load({}).J.toStored({ ...ctx, coverLetter: { filename: "c.pdf", base64: "JVBERg==", text: "Dear team" }, education: [{ school: "U", degree: "Bachelors of Business Administration: General Business", details: ["In-Progress, Estimated Completion: 12/2026"] }, { school: "W", degree: "Associates in Business Management", end: "5/2025", details: [] }] }, new Date(2026, 11, 22)).profile;
  assert.deepEqual([p.education[0].inProgress, p.education[0].endYear, p.education[0].field, p.education[1].inProgress, p.coverText], [true, "2026", "General Business", false, "Dear team"]); assert.equal(p.answers.highestCompleted, "Associates in Business Management");
});
