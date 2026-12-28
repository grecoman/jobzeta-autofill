// node --test tests/hosts.test.js : job addresses and confirmation sentences.
const test = require("node:test"), assert = require("node:assert/strict"); require("../shared/hosts.js"); const H = globalThis.JZ_HOSTS;
const ID = "0a1b2c3d-1111-2222-3333-444455556666";

test("a posting opens at its form", () => {
  for (const [from, to] of [[`https://jobs.lever.co/acme/${ID}?utm=x`, `https://jobs.lever.co/acme/${ID}/apply?utm=x`], [`https://jobs.lever.co/acme/${ID}/apply`, `https://jobs.lever.co/acme/${ID}/apply`], ["https://apply.workable.com/acme/j/ABC123/", "https://apply.workable.com/acme/j/ABC123/apply/"], [`https://jobs.ashbyhq.com/acme/${ID}`, `https://jobs.ashbyhq.com/acme/${ID}/application`]]) assert.equal(H.formUrl(from), to);
  for (const same of ["https://job-boards.greenhouse.io/acme/jobs/123", "https://acme.test/careers/1", "nonsense"]) assert.equal(H.formUrl(same), same);
});
test("the same posting on its other addresses, and never another one", () => {
  const k = H.jobKey;
  assert.equal(k("https://boards.greenhouse.io/acme/jobs/123"), k("https://job-boards.greenhouse.io/embed/job_app?for=acme&token=123")); assert.equal(k("https://acme.test/careers?gh_jid=123"), k("https://boards.greenhouse.io/acme/jobs/123"));
  assert.equal(k(`https://jobs.lever.co/acme/${ID}`), k(`https://jobs.lever.co/acme/${ID}/thanks`)); assert.equal(k("https://acme.wd1.myworkdayjobs.com/x/job/Analyst_R1/apply/autofillWithResume"), k("https://acme.wd1.myworkdayjobs.com/x/job/Analyst_R1"));
  assert.notEqual(k("https://acme.wd1.myworkdayjobs.com/x/job/Analyst_R1"), k("https://acme.wd1.myworkdayjobs.com/x/job/Analyst_R2")); assert.notEqual(k("https://careers-acme.icims.com/jobs/1/x"), k("https://careers-acme.icims.com/jobs/2/x"));
});
test("a posting that moves between a site's own addresses", () => {
  const k = H.jobKey, o = "https://acme.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/";
  assert.equal(k(o + "AcmeRetail/job/12345"), k(o + "AcmeInc/job/12345/apply/email")); assert.notEqual(k(o + "AcmeInc/job/12345"), k(o + "AcmeInc/job/12346"));
  assert.equal(k("https://acme.eightfold.ai/careers/job/99"), k("https://acme.eightfold.ai/careers/apply?pid=99")); assert.notEqual(k("https://acme.eightfold.ai/careers/job/99"), k("https://acme.eightfold.ai/careers/job/98"));
});
test("Workday's language and apply steps are the same posting; another posting of the site is known as another", () => {
  const w = "https://acme.wd1.myworkdayjobs.com/", k = H.jobKey(w + "Careers/job/Boston/Analyst_R-100");
  assert.equal(H.jobKey(w + "en-US/Careers/job/Boston/Analyst_R-100/apply/applyManually"), k); assert.equal(H.otherJob(k, H.jobKey(w + "Careers/job/Boston/Analyst_R-101")), true); assert.equal(H.otherJob(k, H.jobKey(w + "en-US/Careers/userHome")), false); assert.equal(H.otherJob(k, "career4.successfactors.com/career"), false);
});
test("a form on the employer's own address", () => {
  const k = H.jobKey;
  assert.equal(H.formUrl("https://jobs.acme.test/o/analyst", "recruitee"), "https://jobs.acme.test/o/analyst/c/new"); assert.equal(H.formUrl("https://jobs.acme.test/o/analyst"), "https://jobs.acme.test/o/analyst"); assert.equal(k("https://jobs.acme.test/o/analyst"), k("https://jobs.acme.test/o/analyst/c/new"));
  assert.equal(k("https://careers.acme.test/careers/job/99"), k("https://careers.acme.test/careers/apply?pid=99")); assert.notEqual(k("https://careers.acme.test/careers/job/99"), k("https://careers.acme.test/careers/apply?pid=98"));
  assert.equal(k("https://careers.acme.test/job/Omaha-Analyst-NE/1459917500/"), k("https://careers.acme.test/talentcommunity/apply/1459917500/?locale=en_US")); assert.notEqual(k("https://careers.acme.test/job/a/1459917500/"), k("https://careers.acme.test/job/a/1459917501/"));
});
test("only a sentence that says it went through", () => {
  for (const yes of ["Thank you for applying!", "Your application has been submitted.", "We've received your application", "You have successfully applied"]) assert.ok(H.confirmText(yes), yes);
  for (const no of ["Submit your application", "Once your application is submitted, we'll email you", "Your application could not be submitted", "You have already applied to this job", "If you have submitted an application before, sign in", "Application submitted"]) assert.equal(H.confirmText(no), "", no);
  assert.ok(H.confirmText("Application submitted", { short: true }));
  assert.ok(H.thanksPage(`https://jobs.lever.co/acme/${ID}/thanks`)); assert.equal(H.thanksPage(`https://jobs.lever.co/acme/${ID}/apply`), false);
});
test("a posting that was taken down, and not one that's open", () => {
  for (const yes of ["Sorry, we couldn't find anything here", "This job is no longer available.", "The position you are looking for has been filled.", "Job not found", "Not found – 404 error", "This posting is no longer accepting applications", "The job posting you're looking for might have closed, or it has been removed."]) assert.ok(H.closedText(yes), yes);
  for (const no of ["Apply for this job", "Applications are reviewed until the position is filled", "This posting will be removed when the role has been filled", "If this job is no longer available, see our other roles", "You will be closing sales and removing blockers", "We review every application for this role"]) assert.equal(H.closedText(no), false, no);
  assert.ok(H.closedUrl("https://apply.workable.com/persado/?not_found=true")); assert.equal(H.closedUrl("https://apply.workable.com/persado/j/1/apply/"), false);
});
