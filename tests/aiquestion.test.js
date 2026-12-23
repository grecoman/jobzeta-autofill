// node --test tests/aiquestion.test.js : asking whether the applicant used AI is told apart from the employer telling about its own use.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), vm = require("vm");
const g = vm.createContext({ console }); g.window = g; g.AAF = { once: () => true, norm: (s) => String(s || "").toLowerCase().replace(/[\u2019']/g, "").replace(/[^a-z0-9+#]+/g, " ").trim() };
vm.runInContext(fs.readFileSync(path.join(__dirname, "../shared/questionrules.js"), "utf8"), g);
const asks = (q) => g.AAF_QUESTION_RULES.aiUsageQuestion(q);
test("questions about the applicant's own use", () => {
  for (const q of ["Did you use AI to write your answers?", "Was this application completed with an automated tool?", "Application Verification: If LLM assistance or automated tool generation is being used to complete this application, select Yes", "I certify that I did not use AI to complete this application", "We use AI to review applications. Did you use AI to write your answers?", "Applicants may use AI on this application. Did you?", "You may use AI to draft your answers. Did you?", "Candidates who use ChatGPT for their answers must say so. Was AI used to write your responses?", "Did anyone help you, or was AI used to write this application?"]) assert.equal(asks(q), true, q);
});
test("the employer's own use", () => {
  for (const q of ["I acknowledge and agree to the processing of my personal data in accordance with Acme's privacy policy (see below). Acme may use AI with this application. If you prefer to opt-out, please do not apply here; instead submit an Opt Out form here.", "We use AI to help review your application. I agree", "We may also use automated tools to process your application", "AI tools may be used by our team to screen your application. Do you consent?", "Acme will use artificial intelligence to assess your answers"]) assert.equal(asks(q), false, q);
});
