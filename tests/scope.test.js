// node --test tests/scope.test.js : what a saved answer covers. Every case is a real question from the 2026-12-28 wide test, or its mirror image.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), vm = require("vm");
const g = vm.createContext({ console, Intl }); vm.runInContext(fs.readFileSync(path.join(__dirname, "../shared/scope.js"), "utf8"), g);
const S = g.AAF.scope, scope = (label, jobAt, home, city) => S.workScope({ label, jobAt, home, city }).scope;
const US = "United States of America";
test("work rights count only for the country they live in", () => {
  for (const [label, at, home, city, want] of [
    ["Are you currently authorized to work in the United States?", "Washington DC", "Canada", "Toronto", "other"],
    ["Will you now, or in the future, require sponsorship for employment visa status (e.g. H-1B visa status)?", "Irvine, CA", "Canada", "Toronto", "other"],
    ["All candidates must be currently eligible to work in the U.S.", "New York, NY", "United Kingdom", "Leeds", "other"],
    ["Do you currently have the right to work in the UK?", "Birmingham, England", "Canada", "Toronto", "other"],
    ["Do you have the Right to Work in the UK?", "London, England, United Kingdom", "Germany", "München", "other"],
    ["Do you have right to work?", "Hanley, Stoke-on-Trent,, Staffordshire,", US, "Somerville", "unsure"],
    ["Are you legally authorized to work in the country listed in this job posting?", "Sarajevo, Federacija Bosne i Hercegovine, Bosnia and Herzegovina | Sarajevo, BIH", US, "Chicago", "other"],
    ["Will you now or in the future require sponsorship for employment visa status (e.g., H-1B visa status)?", "Bengaluru, India", "United Kingdom", "Leeds", "other"],
    ["Will you require Acme's sponsorship to continue or extend your work authorization status?", "United States", "Germany", "München", "other"],
    ["Are you legally eligible to work in Canada without sponsorship?", "Toronto, Ontario, Canada", US, "Dallas", "other"],
    ["Are you eligible to work in this country?", "Toronto, Ontario, Canada", US, "Dallas", "other"],
    ["Are you eligible to work in Department of Defense (DoD) Impact Level 4 or above cloud service environments?", "United States", US, "Fairfax", "unsure"],
    ["Do you require a visa sponsorship?", "", "Germany", "München", "unsure"],
    // Theirs: still answered.
    ["Are you legally authorized to work in the U.K.?", "Edinburgh - UK; Manchester - UK", "United Kingdom", "Leeds", "mine"],
    ["Are you eligible to work in this country? YES NO", "Toronto, Ontario, Canada", "Canada", "Toronto", "mine"],
    ["Are you authorized to work lawfully in the country to which you are applying for Acme?", "Remote Germany", "Germany", "München", "mine"],
    ["Do you have the right to work in the EU?", "Amsterdam", "Germany", "München", "mine"],
    ["Are you legally authorized to work in the United States?", "Somewhere Odd, Elsewhere", US, "Dallas", "mine"],
    ["Will you now or in the future require sponsorship to work legally in the United States?", "Bangalore, Karnataka, India", US, "San Jose", "mine"],
    ["Will you now or in the future require visa sponsorship for employment?", "Atlanta, Georgia", US, "Dallas", "mine"],
    ["Will you require sponsorship?", "Lebanon, PA", US, "Dallas", "mine"],
    ["Will you require sponsorship?", "Remote", US, "Dallas", "mine"],
    ["Will you require sponsorship?", "", US, "Dallas", "mine"],
    ["Will you require sponsorship?", "Inkster Preparatory Academy", US, "Dallas", "mine"],
    ["Will you require sponsorship?", "Playa Vista, CA or Irvine, CA, | New York", US, "San Jose", "mine"],
    ["Will you require Visa Sponsorship now, or in the future?", "Albuquerque, New Mexico, United States | Albuquerque, New Mexico", US, "Dallas", "mine"],
  ]) assert.equal(scope(label, at, home, city), want, `${label} @ ${at} from ${home}`);
});
test("signatures, agreements and people they know stay theirs", () => {
  for (const [l, y] of [["Please sign by typing your full legal name", true], ["Electronic Signature", true], ["Type your full name to certify the above", true], ["Full legal name", false], ["Enter Full Legal Name", false], ["What is your signature dish?", false]]) assert.equal(S.signs(l), y, l);
  assert.equal(S.agrees("I have read and understand the selection criteria."), true);
  assert.equal(S.agrees("I am authorized to work in the United States"), false);
  const n = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  assert.ok(S.KNOWS.test(n("Do you know any current or former employee or consultant of Acme or any of its affiliates?")));
  assert.ok(!S.KNOWS.test(n("Do you know SQL and a scripting language?")));
  assert.ok(S.FAMILY.test(n("Were you in the first generation of your family to attend college?")));
  assert.ok(S.OWN_COST.test(n("Yes, I am willing to relocate for this position at my own cost.")));
});
test("the protected group is asked as a whole", () => {
  for (const [l, y] of [["Are you a U.S. citizen, a lawful permanent resident of the United States (“green card holder”), an asylee, a refugee, or temporary resident?", true], ["Are you a US Citizen, lawful permanent resident, or protected individual?", true], ["Are you a U.S. citizen?", false], ["Are you a citizen, national or permanent resident of Iran, Cuba, North Korea or Syria?", false], ["This position is subject to U.S. export control. Are you a citizen, permanent resident or refugee of Iran, Cuba or Syria?", false], ["Which of the following describes your status: citizen, permanent resident", false]]) assert.equal(S.PROTECTED(l), y, l);
});
test("a negated answer never lands on its opposite", () => {
  for (const [o, w, y] of [["Veteran", "I am not a protected veteran", true], ["I am a veteran", "I am not a protected veteran", true], ["Not a Veteran", "I am not a protected veteran", false], ["I am not a veteran", "I identify as one or more of the classifications of protected veteran", true], ["White (Not Hispanic or Latino)", "White", false], ["Nonbinary", "Non-binary", false], ["No", "No", false], ["No, I do not have a disability", "No, I do not have a disability", false], ["Decline to answer", "Decline to self-identify", false]]) assert.equal(S.opposite(o, w), y, o + " / " + w);
});
