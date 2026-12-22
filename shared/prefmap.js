// The applicant's preferences onto a form's option labels ("Which teams interest you?"), through a synonym map
// ("Infrastructure" = Infra = Platform), and a rule's meaning ("Yes", "None") onto the option that says it.
// From Application Autofill.

(() => {
  const norm = (s) =>
    String(s || "")
      .normalize("NFKC")
      .replace(/[​-‍⁠﻿­]/g, "")
      .toLowerCase()
      .replace(/[’']/g, "")
      .replace(/[^a-z0-9+#]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  // Generic words (engineering, engineer, developer, software, team, role) are ignored on both sides, so
  // "Infrastructure Engineering" and "Infra team" are both "infrastructure" / "infra".
  const ROLE_AREAS = ["Frontend", "Backend", "Full-stack", "Mobile", "AI/ML", "Data", "Infrastructure/Platform", "DevOps/SRE", "Security", "Embedded/Hardware", "Product engineering", "Growth", "Forward-deployed/Solutions"];
  const ROLE_SYNONYMS = {
    Frontend: ["frontend", "front end", "ui", "web frontend", "client side", "web ui", "web"],
    Backend: ["backend", "back end", "server", "server side", "api", "apis"],
    "Full-stack": ["full stack", "fullstack"],
    Mobile: ["mobile", "ios", "android", "react native", "mobile apps"],
    "AI/ML": ["ai", "ml", "ai ml", "machine learning", "applied ai", "artificial intelligence", "applied ml", "deep learning", "llm", "llms", "genai", "generative ai"],
    Data: ["data", "data engineering", "data infrastructure", "data platform", "analytics", "analytics engineering"],
    "Infrastructure/Platform": ["infrastructure", "infra", "platform", "cloud infrastructure", "cloud", "distributed systems", "core infrastructure"],
    "DevOps/SRE": ["devops", "sre", "site reliability", "reliability", "production engineering"],
    Security: ["security", "appsec", "application security", "infosec", "product security"],
    "Embedded/Hardware": ["embedded", "hardware", "firmware", "embedded systems", "robotics"],
    "Product engineering": ["product", "product engineering"],
    Growth: ["growth"],
    "Forward-deployed/Solutions": ["forward deployed", "fde", "solutions", "solutions engineering", "customer engineering", "field engineering", "implementation", "deployment strategist"],
  };
  const GENERIC = /\b(engineering|engineer|engineers|developer|developers|development|software|team|teams|role|roles|position|positions|focused|focus|work)\b/g;
  const core = (s) => norm(s).replace(GENERIC, " ").replace(/\s+/g, " ").trim();

  // The areas an option covers (several for "Data / ML" or "Product (Full-stack)"). A synonym counts when it is the
  // option's whole core or a whole phrase inside it.
  function areasOf(option, synonyms) {
    const c = core(option);
    if (!c) return [];
    const out = [];
    for (const [area, words] of Object.entries(synonyms))
      if ([area, ...words].some((w) => {
        const k = core(w);
        return k && (c === k || (" " + c + " ").includes(" " + k + " "));
      }))
        out.push(area);
    return out;
  }
  function mapLocal(options, checked, synonyms = ROLE_SYNONYMS) {
    const order = new Map(checked.map((a, i) => [a, i]));
    const byOption = new Map();
    const unmapped = [];
    for (const o of options) {
      const as = areasOf(o, synonyms);
      byOption.set(o, as);
      if (!as.length) unmapped.push(o);
    }
    const rank = (o) => Math.min(...byOption.get(o).filter((a) => order.has(a)).map((a) => order.get(a)));
    const picks = options.filter((o) => byOption.get(o).some((a) => order.has(a))).sort((a, b) => rank(a) - rank(b));
    return { picks, unmapped, byOption };
  }

  globalThis.AAF_PREFMAP = { norm, ROLE_AREAS, ROLE_SYNONYMS, areasOf, mapLocal };

  const AAF = globalThis.AAF;
  if (!AAF || !AAF.once("prefmap")) return;
  const { dbg, show } = AAF;

  // `what` names it in the log. Returns the option texts to select (best first); [] = none (left for you).
  async function mapPreferences(f, { areas, what = "preference", synonyms = ROLE_SYNONYMS }, options) {
    const checked = (areas || []).filter(Boolean);
    const opts = [...new Set((options || []).map((o) => String(o).trim()).filter(Boolean))];
    if (!checked.length || !opts.length) return [];
    const { picks, unmapped } = mapLocal(opts, checked, synonyms);
    dbg(`${what}: your areas ${show(checked)}; options ${show(opts)} -> ${picks.length ? show(picks) : "none by the synonym map"}${unmapped.length ? `; not in the map: ${show(unmapped)}` : ""}`);
    return picks;
  }

  // ---- Meaning -> option (all portals). A rule's answer is a meaning ("Yes", "No", "None", "N/A"), not an option
  // string. When the form has no option with that literal text, this picks the one that expresses it:
  //   1. exact (case / punctuation ignored);
  //   2. synonyms: yes = "I am / I can / I do / I have / I will / Correct ...", no = "I am not / I do not / I have never
  //      / I cannot / Never ...", none / not applicable = "None", "N/A", "Not applicable", "Does not apply"; never a
  //      negated option for yes, never "Other" / "Prefer not to say" for anything;
  // Returns { text, why } or null (nothing clearly expresses it: left for you).
  const NEGATED = /\b(not|no|never|cannot|can t|cant|don t|dont|do not|won t|wont|unable|unwilling|haven t|havent|isn t|aren t)\b/;
  const EVASIVE = /\b(other|prefer not|decline|rather not|don t wish|dont wish|not sure|unsure|maybe)\b/;
  const MEANINGS = {
    yes: [/^(yes|y|yeah|yep|correct|true|affirmative|absolutely|definitely|of course|sure)\b/, /^(i am|i m|im|i can|i do|i have|i will|i would|i agree|we can|i currently|i understand|understood|i acknowledge|acknowledged)\b/],
    no: [/^(no|n|nope|false|never|negative)\b/, /^(i am not|i m not|i do not|i don t|i dont|i have not|i haven t|i have never|i ve never|i cannot|i can t|i will not|i won t|not (at this time|currently|applicable to me))\b/],
    none: [/^(none|none of (the|these) above|n a|na|not applicable|does not apply|no )\b/],
    na: [/^(n a|na|not applicable|does not apply|none)\b/],
  };
  async function mapMeaning(f, { meaning, what = "", question = "", detail = "" }, options) {
    const m = String(meaning || "").toLowerCase().replace(/^n\/?a$/, "na");
    const opts = [...new Set((options || []).map((o) => String(o).trim()).filter(Boolean))];
    if (!opts.length || !MEANINGS[m]) return null;
    const exact = opts.find((o) => norm(o) === norm(meaning));
    if (exact) return { text: exact, why: "exact" };
    const [strong, weak = null] = MEANINGS[m];
    const fits = (o) => !EVASIVE.test(norm(o)) && (m !== "yes" || !NEGATED.test(norm(o)));
    const syn = opts.find((o) => fits(o) && strong.test(norm(o))) || (weak && opts.find((o) => fits(o) && weak.test(norm(o))));
    if (syn) return { text: syn, why: "same meaning" };
    return null;
  }

  Object.assign(AAF, { mapPreferences, mapMeaning, ROLE_AREAS, ROLE_SYNONYMS });
})();
