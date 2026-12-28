// node --test tests/answers.test.js : schools, degrees and saved answers against real option lists.
const test = require("node:test"), assert = require("node:assert/strict");
require("../shared/answers.js"); const A = globalThis.AAF;
const UM = ["University of Michigan - Ann Arbor", "University of Michigan - Dearborn"];

test("a school matches however its campus is punctuated", () => {
  for (const mine of ["University of Michigan, Flint", "University of Michigan-Flint", "The University of Michigan at Flint", "University of Michigan (Flint)", "University of Michigan, Flint, MI"].filter((x) => !x.includes("(")))
    assert.equal(A.pickSchool([...UM, "University of Michigan - Flint"], [mine])?.text, "University of Michigan - Flint", mine);
  assert.equal(A.pickSchool(["University of California - Berkeley"], ["University of California, Berkeley"]).text, "University of California - Berkeley");
  assert.equal(A.pickSchool(["Massachusetts Institute of Technology"], ["Massachusetts Institute of Technology (MIT)"]).sure, true);
});
test("never another campus or another school", () => {
  assert.equal(A.pickSchool(UM, ["University of Michigan, Flint"]), null);
  assert.equal(A.pickSchool(["Miami University"], ["University of Miami"]), null);
  assert.equal(A.pickSchool(["Central Michigan University"], ["University of Michigan"]), null);
  assert.deepEqual(A.pickSchool(UM, ["University of Michigan"]), { ambiguous: true });
  assert.deepEqual(A.pickSchool(["Boston University - Boston, MA"], ["Boston University"]), { text: "Boston University - Boston, MA", sure: false });
  assert.deepEqual(A.pickSchool(["Harvard University"], ["Harvard University, Cambridge, MA"]), { text: "Harvard University", sure: false });
});
test("searches the part before the campus first", () => {
  assert.deepEqual(A.schoolSearches("University of Michigan, Flint"), ["University of Michigan", "University of Michigan, Flint"]);
  assert.deepEqual(A.schoolSearches("University of Michigan-Flint")[0], "University of Michigan");
  assert.deepEqual(A.schoolSearches("University of Michigan Flint"), ["University of Michigan Flint", "University of Michigan"]);
  assert.deepEqual(A.schoolSearches("Boston University"), ["Boston University"]);
});
test("degrees and majors in the words lists use, at the same level", () => {
  for (const [d, want] of [["BBA", "Bachelor's Degree"], ["B.S.", "Bachelor's Degree"], ["Bachelor of Business Administration", "Bachelor's Degree"], ["MS", "Master's Degree"], ["M.B.A.", "Master of Business Administration (M.B.A.)"], ["Associate of Arts", "Associate's Degree"], ["BS in Mechanical Engineering", "Bachelor's Degree"], ["B.A., Political Science", "Bachelor of Arts"], ["M.S. in Finance", "Master of Science"], ["PhD", "Doctor of Philosophy (Ph.D.)"]])
    assert.ok(A.degreeSteps(d).split(/\n| \| /).includes(want), d);
  assert.ok(!/Master/.test(A.degreeSteps("BS"))); assert.match(A.degreeSteps("Certificate in Welding"), /^Certificate in Welding\nCertificate \| Trade/); assert.equal(A.degreeSteps(""), "");
  assert.deepEqual([A.majorOf("Bachelor of Business Administration in Marketing", ""), A.majorOf("BBA", ""), A.majorOf("BS", "Math"), A.majorOf("Bachelor of Science", ""), A.majorOf("BS, Finance", "")], ["Marketing", "Business Administration", "Math", "", "Finance"]);
  assert.equal(A.majorFallbacks("Finance and Marketing"), "Finance and Marketing | Finance | Marketing");
});
const CIT = ["(a) U.S. citizen or national of the United States", "(b) U.S. lawful permanent resident", "(c) Refugee under 8 U.S.C. 1157", "(d) Asylee under 8 U.S.C. 1158", "(e) Authorized to work in the United States under the Deferred Action for Childhood Arrivals (DACA) program", "(f) Other (please explain)"];
const CLR = ["Top Secret SCI with Polygraph", "Top Secret SCI/SAP", "Top Secret", "DOE Level Q", "Secret", "Expired Clearance", "Never held a clearance", "Do not wish to disclose"];
const SH = ["1st Shift", "2nd Shift", "3rd Shift", "Weekend Day", "Weekend Night", "All Shifts"];
test("citizenship and clearance pick the one true option", () => {
  assert.deepEqual(["citizen", "permanent_resident", "refugee", "asylee", "daca", "other"].map((s) => CIT.indexOf(A.chooseCitizenship(CIT, s))), [0, 1, 2, 3, 4, 5]);
  assert.equal(A.chooseCitizenship(["I am not a U.S. citizen", "Permanent resident"], "citizen"), null);
  assert.deepEqual(["ts_sci_poly", "ts_sci", "top_secret", "doe_q", "secret", "expired", "never", "decline"].map((s) => CLR.indexOf(A.chooseClearance(CLR, s))), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(A.chooseClearance(["Yes", "No"], "secret"), null);
});
test("questions use only what was saved, and say what's missing", () => {
  const none = {};
  assert.deepEqual(A.savedAnswer("citizenship status", "dropdown", none), { missing: "citizenship status" });
  assert.deepEqual(A.savedAnswer("active security clearance s", "dropdown", none), { missing: "security clearance", orElse: true });
  assert.deepEqual(A.savedAnswer("what shift s are you willing to work", "checkgroup", none, SH), { missing: "shifts" });
  const ef = "can you perform all of the essential functions of this role with or without reasonable accommodations";
  assert.deepEqual(A.savedAnswer(ef, "dropdown", none), { missing: "essential job functions" });
  assert.equal(A.savedAnswer(ef, "dropdown", { essentialFunctions: "Yes" }).value.choose(["Yes", "No"]), "Yes");
  assert.equal(A.savedAnswer(ef, "dropdown", { essentialFunctions: "Yes" }).value.choose(["Yes, with accommodation", "Yes, without accommodation", "No"]), null);
  for (const L of ["are you a u s citizen", "are you eligible to obtain a security clearance", "do you have experience managing shifts", "is there any reason you cannot perform the essential functions", "first name"]) assert.equal(A.savedAnswer(L, "radio", { citizenshipStatus: "citizen", clearanceLevel: "never", shifts: ["first"], essentialFunctions: "Yes" }), null, L);
});
test("where you live, from the saved address", () => {
  const mi = { homeState: "Michigan", homeUS: true }, say = (L, a = mi) => A.savedAnswer(L, "dropdown", a)?.value.choose(["Yes", "No"]) ?? null;
  assert.equal(say("do you live in the state of michigan"), "Yes"); assert.equal(say("do you currently reside in ohio"), "No"); assert.equal(say("do you live in west virginia", { homeState: "Virginia", homeUS: true }), "No");
  assert.equal(say("do you currently live inside of the united states yes usa no other country"), "Yes"); assert.equal(say("are you located in the us", { homeUS: false }), "No");
  for (const L of ["do you live in new york", "do you live in michigan or ohio", "do you live in the united states or canada", "are you based in detroit"]) assert.equal(say(L), null, L);
  assert.equal(say("do you live in michigan", {}), null);
  assert.ok(A.WHICH_SCHOOL.test("which university are you currently attending or did you last attend please select")); assert.ok(!A.WHICH_SCHOOL.test("are you currently attending a university"));
});
test("shifts: only the ones chosen", () => {
  const pick = (shifts) => { const v = A.savedAnswer("what shift s are you willing to work", "checkgroup", { shifts }, SH).value; return SH.filter(v.match); };
  assert.deepEqual(pick(["first", "weekend_day"]), ["1st Shift", "Weekend Day"]);
  assert.deepEqual(pick(["first", "second", "third", "weekend_day", "weekend_night"]), ["All Shifts"]);
  const yn = (L, shifts) => A.savedAnswer(L, "radio", { shifts }).value.choose(["Yes", "No"]);
  assert.equal(yn("are you willing to work 2nd shift", ["second"]), "Yes"); assert.equal(yn("are you willing to work 2nd shift", ["first"]), null); assert.equal(yn("are you willing to work rotating shifts", ["first"]), null);
});
test("highest education completed, never one still in progress or unknown", () => {
  const bba = "Bachelors of Business Administration: General Business", aa = "Associates in Business Management (Pre-BBA)";
  assert.equal(A.highestCompleted([{ degree: bba, done: false }, { degree: aa, done: true }]), aa); assert.equal(A.highestCompleted([{ degree: bba, done: null }, { degree: aa, done: true }]), "");
  const list = ["High School", "Some College", "College - Associates", "College - Bachelor of Arts", "College - Bachelor of Science"];
  assert.equal(A.chooseLevel(list, aa), "College - Associates"); assert.equal(A.chooseLevel(list, "Bachelor of Science"), "College - Bachelor of Science"); assert.equal(A.chooseLevel(list, "BBA"), null);
  assert.equal(A.savedAnswer("whats your highest level of education completed", "dropdown", { highestCompleted: aa }).value.choose(list), "College - Associates");
  assert.equal(A.savedAnswer("whats your citizenship employment eligibility", "dropdown", { citizenshipStatus: "citizen" }).value.choose(["No answer", "I am a U.S. Citizen/Permanent Resident", "Other"]), "I am a U.S. Citizen/Permanent Resident");
  assert.equal(A.majorFallbacks("General Business", bba), "General Business | Business Administration");
});
