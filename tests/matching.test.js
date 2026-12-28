// node --test tests/matching.test.js : degrees against the options lists really show.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), vm = require("vm");
const g = vm.createContext({ console }); g.window = g; g.AAF = { once: () => true, norm: (s) => String(s || "").toLowerCase().replace(/[\u2019']/g, "").replace(/[^a-z0-9+#]+/g, " ").trim() };
for (const f of ["matching", "answers"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "../shared", f + ".js"), "utf8"), g);
const A = g.AAF, LIST = ["Associate's Degree", "Bachelor's Degree", "Doctor of Medicine (M.D.)", "Doctor of Philosophy (Ph.D.)", "Engineer's Degree", "High School", "Juris Doctor (J.D.)", "Master of Business Administration (M.B.A.)", "Master's Degree", "Other"];
const pick = (degree, list = LIST) => { for (const step of A.degreeSteps(degree).split("\n")) { const hit = A.matchAlts(list, step.split(" | ")); if (hit) return hit; } return null; };

test("a degree lands on its own level", () => {
  for (const [mine, want] of [["Bachelor of Arts", "Bachelor's Degree"], ["B.A.", "Bachelor's Degree"], ["BA in Economics", "Bachelor's Degree"], ["Bachelor of Science", "Bachelor's Degree"], ["BBA", "Bachelor's Degree"], ["Associate of Arts", "Associate's Degree"], ["Master of Arts", "Master's Degree"], ["MA", "Master's Degree"], ["MBA", "Master of Business Administration (M.B.A.)"], ["PhD", "Doctor of Philosophy (Ph.D.)"]]) assert.equal(pick(mine), want, mine);
});
test("an abbreviation counts only when it stands alone", () => {
  for (const [text, alt, yes] of [["Master of Business Administration (M.B.A.)", "B.A.", false], ["Bachelor of Applied Science (B.A.S.)", "BA", false], ["Bachelor of Arts (B.A.)", "BA", true], ["BA/BS", "BA", true], ["B.A. in History", "BA", true], ["To Be Determined", "BE", false]]) assert.equal(A.abbrevIn(text, alt), yes, text + " / " + alt);
});
test("a plain Other is never one named group", () => {
  assert.equal(A.matchAlts(["Career Fair", "Other Community Association"], ["Job Board", "Other"]) || null, null);
  assert.equal(A.matchAlts(["Career Fair", "Other (please specify)"], ["Job Board", "Other"]), "Other (please specify)");
});
