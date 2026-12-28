// Everything here is pure (tests/answers.test.js).
(() => {
  const AAF = (globalThis.AAF ??= {});
  const norm = (s) => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’']/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();

  // ---- Schools. "University of Michigan, Flint" = "University of Michigan - Flint" = "The University of Michigan-Flint":
  // the same words in the same order ("Miami University" isn't the University of Miami). Another campus is another school.
  const FILLER = new Set(["the", "of", "at", "in", "and", "campus", "main"]);
  const SCHOOL = /\b(universit\w*|college|institute|school|academy|universidad|polytechnic)\b/i;
  const words = (s) => norm(String(s).replace(/\([^)]*\)/g, " ")).split(" ").map((w) => ({ univ: "university", st: "saint", inst: "institute" })[w] || w).filter((w) => w && !FILLER.has(w)).join(" ");
  const starts = (long, short) => long.startsWith(short + " ");
  const STATE_END = /[\s,]+[A-Z]{2}\.?(\s+\d{5})?$/;
  // A department's or a town's name around the school's says nothing about which school it is.
  const ASIDE = /\b(college|school|faculty|department) of\b|[\s,][A-Z]{2}\.?(\s+\d{5})?$/;

  // The option that is this school: { text, sure }, or { ambiguous: true } when the list only splits it by campus.
  function pickSchool(texts, names) {
    const opts = [...new Set(texts)].map((text) => ({ text, w: words(text) })).filter((o) => o.w);
    for (const name of names.filter(Boolean).flatMap((n) => (STATE_END.test(n) ? [n, n.replace(STATE_END, "")] : [n]))) {
      const w = words(name);
      if (!w) continue;
      const same = opts.find((o) => o.w === w);
      if (same) return { text: same.text, sure: true };
      // "Boston University" when the list has only "Boston University - Boston, MA".
      const wider = w.includes(" ") && SCHOOL.test(name) ? opts.filter((o) => starts(o.w, w)) : [];
      if (wider.length === 1) return { text: wider[0].text, sure: false };
      if (wider.length > 1) return { ambiguous: true };
    }
    for (const name of names.filter((n) => ASIDE.test(n || ""))) {
      const w = " " + words(name) + " ";
      const base = opts.filter((o) => o.w.includes(" ") && SCHOOL.test(o.text) && w.includes(" " + o.w + " ")).sort((x, y) => y.w.length - x.w.length)[0];
      if (base && !opts.some((o) => starts(o.w, base.w))) return { text: base.text, sure: false };
    }
    return null;
  }
  // What to type. A list's search usually needs its exact punctuation, so the part before the campus goes first: it lists
  // every campus, whichever way they are written.
  function schoolSearches(name) {
    const full = String(name || "").replace(/\s+/g, " ").trim();
    const parts = full.split(/\s*(?:,|\(|\)|\s[-–—]\s|[–—]|\s+at\s+|(?<=[a-z])-(?=[A-Z]))\s*/).filter(Boolean);
    const named = parts.filter((p) => SCHOOL.test(p) && norm(p).split(" ").length > 1).sort((a, b) => /universit/i.test(b) - /universit/i.test(a));
    const t = full.split(" ");
    const shorter = parts.length === 1 && t.length > 3 && SCHOOL.test(t.slice(0, -1).join(" ")) && !SCHOOL.test(t.at(-1)) ? [t.slice(0, -1).join(" ")] : [];
    return [...new Set([...(parts.length > 1 ? named : []), full, ...shorter])];
  }

  // ---- Degrees and majors, in the words lists use. Steps, best first; a higher or lower level is never offered.
  function degreeSteps(degree) {
    const d = String(degree || "").trim(), n = norm(d);
    // The degree without its major: "BS in Mechanical Engineering", "B.S., Finance".
    const bare = norm(d.split(/\s+in\s+|,|:|\s[-–—]\s|\(/)[0]).replace(/ /g, "");
    if (!d) return "";
    const S = (...xs) => [d, ...xs].join("\n");
    if (/^mba$/.test(bare) || /\bmba\b|^masters? of business admin/.test(n)) return S("Master of Business Administration (M.B.A.) | Master of Business Administration | MBA | M.B.A.", "Master's Degree | Masters Degree | Master's | Masters");
    if (/\bjuris doctor\b/.test(n) || /^jd$/.test(bare)) return S("Juris Doctor (J.D.) | Juris Doctor | JD | J.D.");
    if (/\bdoctor of medicine\b/.test(n) || /^md$/.test(bare)) return S("Doctor of Medicine (M.D.) | Doctor of Medicine | MD | M.D.");
    if (/\bdoctor of philosophy\b/.test(n) || /^phd/.test(bare)) return S("Doctor of Philosophy (Ph.D.) | Doctor of Philosophy | PhD | Ph.D.", "Doctorate | Doctorate Degree | Doctoral Degree | Doctoral");
    if (/^associates?\b/.test(n) || /^(aa|as|aas)$/.test(bare)) return S("Associate's Degree | Associates Degree | Associate Degree | Associate's | Associates | Associate");
    if (/^masters?\b/.test(n) || /^(ma|ms|msc|meng|med|msw|mfa|mpa|mph)$/.test(bare)) return S(...(/\bof science\b/.test(n) || /^msc?$/.test(bare) ? ["Master of Science | MS | M.S. | MSc"] : /\barts\b/.test(n) || bare === "ma" ? ["Master of Arts | MA | M.A."] : []), "Master's Degree | Masters Degree | Master Degree | Master's | Masters | Master");
    if (/^bachelors?\b/.test(n) || /^(ba|bs|bsc|bba|beng|be|bfa|bsn|bas|bsba|bse)$/.test(bare)) return S(...(/\bof science\b/.test(n) || /^bsc?$/.test(bare) ? ["Bachelor of Science | BS | B.S. | BSc"] : /\barts\b/.test(n) || bare === "ba" ? ["Bachelor of Arts | BA | B.A."] : /\bbusiness\b/.test(n) || bare === "bba" ? ["Bachelor of Business Administration | BBA | B.B.A."] : []), "Bachelor's Degree | Bachelors Degree | Bachelor Degree | Bachelor's | Bachelors | Bachelor");
    if (/^certificat|\bcertificate\b/.test(n)) return S("Certificate | Trade Certification | Certification | Vocational | Vocational Certificate | Trade School");
    if (/^high school|^(ged|hs diploma)\b|secondary school/.test(n)) return S("High School | High School Diploma | High School Diploma or GED | High School or Equivalent | GED");
    return d;
  }
  // The major when the resume has it inside the degree: "Bachelor of Business Administration in Marketing", "BS, Finance".
  function majorOf(degree, field) {
    if (String(field || "").trim()) return String(field).trim();
    const d = String(degree || "").trim();
    const named = d.match(/(?:\sin\s+|,\s*|:\s*|\s[-–—]\s)([A-Z][^,;(]{2,60})/)?.[1]?.replace(/\s+(with|and) (a )?minor.*$/i, "").trim();
    if (named && !/degree|honou?rs|cum laude|gpa|minor/i.test(named)) return named;
    return /^(bachelor|master)s? of business admin/i.test(d) || /^b\.?b\.?a\.?$|^m\.?b\.?a\.?$/i.test(d) ? "Business Administration" : "";
  }
  // "Finance and Marketing" -> either one, when the list has no such pair.
  // "General Business" for a Bachelor of Business Administration is also "Business Administration".
  const majorFallbacks = (field, degree = "") => [field, ...(/\bbusiness admin/i.test(degree) && !/business admin/i.test(field) ? ["Business Administration"] : []), ...String(field || "").split(/\s*(?:,|\/|&|;|\band\b)\s*/i).filter((x) => x.length > 3 && x !== field)].filter(Boolean).join(" | ");

  // ---- Highest education completed, from entries { degree, done } (done: true / false / null = the resume doesn't say).
  const LEVELS = [[6, /\bdoctor|\bph ?d\b|^(jd|md)\b/], [5, /^masters?\b|^m ?(s|a|b ?a|eng|sc|fa|ed)\b/], [4, /^bachelors?\b|^b ?(s|a|sc|b ?a|eng|fa|sn|e)\b/], [3, /^associates?\b|^a ?(a ?s?|s)\b/], [2, /^high school|^ged\b/]];
  const levelOf = (degree) => LEVELS.find(([, rx]) => rx.test(norm(degree)))?.[0] || 0;
  // The highest finished one; "" when a higher entry might be finished too: that's theirs to say.
  function highestCompleted(entries) {
    const all = entries.map((x) => ({ ...x, level: levelOf(x.degree) })).filter((x) => x.level).sort((x, y) => y.level - x.level);
    const best = all.find((x) => x.done !== false);
    return best?.done ? best.degree : "";
  }
  const LEVEL_WORDS = { 6: /\bdoctor|\bph ?d\b/, 5: /\bmasters?\b/, 4: /\bbachelors?\b/, 3: /\bassociates?\b/, 2: /\bhigh school\b/ };
  function chooseLevel(texts, degree) {
    const rx = LEVEL_WORDS[levelOf(degree)];
    const hits = (texts || []).filter((t) => rx?.test(norm(t)) && !/\b(some|not|no|incomplete|in progress|pursuing|without|less)\b/.test(norm(t)));
    if (hits.length < 2) return hits[0] || null;
    const of = norm(degree).match(/ of (\w+)/)?.[1];
    return (of && hits.find((t) => norm(t).includes(" of " + of))) || hits.find((t) => !/ of /.test(norm(t))) || null;
  }

  // ---- One option from a list, by what it says. Null when none does.
  const NOT = /\b(not|non|neither|nor|never)\b/;
  const CITIZEN = { citizen: /\b(u s|us|united states|american) (citizen|national)\b|\bcitizens? (or national )?of the (united states|u s|us)\b|^(yes )?(i am )?(a )?citizen$/, permanent_resident: /\bpermanent resident\b|\bgreen card\b/, refugee: /\brefugee\b/, asylee: /\basyl/, daca: /\bdaca\b|\bdeferred action\b/, other: /^([a-z] )?other\b/ };
  const chooseCitizenship = (texts, status) => (texts || []).find((t) => CITIZEN[status]?.test(norm(t)) && !NOT.test(norm(t))) || null;

  const CLEAR = {
    never: /\bnever (held|had)\b|^(none|no|n a)$|\bno (active |current |security )*clearance\b|\b(have not|havent|do not|dont) (held|hold|have)\b/, expired: /\bexpired\b|\binactive\b/, decline: /\bnot wish\b|\bprefer not\b|\bdecline\b/,
    secret: (n) => /\bsecret\b/.test(n) && !/\b(top|ts|sci|interim)\b/.test(n), top_secret: (n) => /\btop secret\b|^ts$/.test(n) && !/\b(sci|poly\w*|interim)\b/.test(n),
    ts_sci: (n) => /\bsci\b/.test(n) && !/\bpoly/.test(n), ts_sci_poly: (n) => /\bpoly/.test(n) && !NOT.test(n), doe_q: /\bq\b/,
  };
  const says = (rule, n) => (typeof rule === "function" ? rule(n) : !!rule?.test(n));
  // A polygraph holder also holds TS/SCI: the plainer option when the list has no polygraph one.
  function chooseClearance(texts, level) {
    const list = texts || [];
    if (!list.some((t) => /\bsecret\b|\bsci\b|\bnever held\b|\bexpired\b/.test(norm(t)))) return null; // a yes / no list: the other rule
    for (const l of level === "ts_sci_poly" ? ["ts_sci_poly", "ts_sci"] : [level]) { const t = list.find((x) => says(CLEAR[l], norm(x))); if (t) return t; }
    return null;
  }

  const DAY = /\b(1st|first|days?|daytime|mornings?|am)\b/, EVE = /\b(2nd|second|afternoons?|evenings?|swing|pm)\b/, NIGHT = /\b(3rd|third|nights?|overnights?|graveyard)\b/;
  // The shifts an option or a question names, or "all".
  function shiftsIn(text) {
    const n = norm(text);
    if (/^(all|any)( (of the )?(above|shifts?))?$|\b(all|any) shifts?\b/.test(n)) return "all";
    if (/\bweekends?\b/.test(n)) return NIGHT.test(n) ? ["weekend_night"] : /\bdays?\b/.test(n) ? ["weekend_day"] : ["weekend_day", "weekend_night"];
    return [DAY.test(n) && "first", EVE.test(n) && "second", NIGHT.test(n) && "third"].filter(Boolean);
  }
  const ALL = 5;
  const worksAll = (named, mine) => (named === "all" ? mine.length === ALL : named.length > 0 && named.every((s) => mine.includes(s)));
  function shiftMatcher(texts, mine) {
    const all = mine.length === ALL && (texts || []).find((t) => shiftsIn(t) === "all");
    return (t) => (all ? t === all : worksAll(shiftsIn(t), mine));
  }

  // "Do you live in Michigan / the United States?": from the saved address. Not New York or Washington, which are cities too,
  // unless the question says state; not a question naming a choice of places.
  const STATE = "alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|west virginia|wisconsin|wyoming";
  const LIVE = "^(do|are) you (currently |presently )?(live|living|reside|residing|located|based) (in|inside|within)( of)? (the )?";
  function livesThere(L, a) {
    const st = L.match(new RegExp(LIVE + "(?:state of (" + STATE + "|new york|washington)|(" + STATE + "))$"));
    if (st) return a.homeState && a.homeUS ? norm(a.homeState) === (st[7] || st[8]) : a.homeUS === false ? false : null;
    if (new RegExp(LIVE + "(united states( of america)?|u s a?|usa?)( yes usa no other country.*)?$").test(L)) return a.homeUS ?? null;
    return null;
  }
  // The question that asks which school, not whether you study now.
  const WHICH_SCHOOL = /^(which|what) (school|university|college)( or (school|university|college))? (are|do|did|have) you\b.*\battend/;

  // A box that names the places it means ("Which location are you interested in? (Kingston/Montego Bay)"), none of them
  // yours: a home city typed there would be wrong.
  const namesOtherPlaces = (label, city) => { const inside = String(label || "").match(/\(([^)]*(?:\/|,|\bor\b)[^)]*)\)/)?.[1] || ""; return /[A-Z][a-z]/.test(inside) && !/\b(city|state|zip|country|e\.?g|optional|required)\b/i.test(inside) && !(city && norm(inside).includes(norm(city))); };

  // A saved answer for this question: { value } for the form, { missing } (what to add in Jobzeta), or null (not ours).
  // L = the question's own words, normalized; the description never decides (an ITAR note under "Citizenship Status").
  function savedAnswer(L, type, a, options = null) {
    if (!["dropdown", "radio", "checkgroup"].includes(type)) return null;
    if (/^(what is |whats |select |please select |please indicate )?(your )?(current )?(u s |us )?(citizenship employment eligibility|citizenship|citizenship (and|or) immigration|immigration|citizenship (and|or) residency)( status)?$/.test(L))
      return a.citizenshipStatus ? { value: { choose: (t) => chooseCitizenship(t, a.citizenshipStatus) || AAF.scope?.chooseCountry(t, a.nationality), text: "", what: "citizenship status" } } : { missing: "citizenship status" };
    const lives = type === "checkgroup" ? null : livesThere(L, a);
    if (lives !== null) return { value: { choose: (t) => (t || []).find((x) => norm(x) === (lives ? "yes" : "no")) || null, text: "", what: "where you live" } };
    if (/\bclearances?\b/.test(L) && !/\b(eligib\w*|obtain|willing|able|sponsor\w*|past|previous\w*)\b|^if\b|^(do|have|are|did) you\b/.test(L) && L.split(" ").length <= 12)
      return a.clearanceLevel ? { value: { choose: (t) => chooseClearance(t, a.clearanceLevel), text: "", what: "clearance level" }, orElse: true } : { missing: "security clearance", orElse: true };
    if (!/\b(vehicles?|driv\w+)\b/.test(L) && (/\bessential (job )?(functions?|duties)\b|\bwith or without (a |any )?(reasonable )?accommodations?\b.*\b(responsibilit\w+|duties|functions?|requirements)\b/.test(L)) && /\b(can|able|perform|capable)\b/.test(L) && !/\b(reasons?|unable|cannot|cant|prevents?|limits?|describe|explain|if|interfer\w*|hinder\w*|impair\w*|affect\w*|restrict\w*|anything|difficult\w*|concerns?)\b/.test(L)) { // never the question turned around: \"anything that will interfere with ...\"
      if (!a.essentialFunctions) return { missing: "essential job functions" };
      const rx = a.essentialFunctions === "Yes" ? /^yes$/ : /^no$/;
      return { value: { choose: (t) => (t || []).find((x) => rx.test(norm(x))) || ((h) => (h.length === 1 ? h[0] : null))((t || []).filter((x) => norm(x).startsWith(a.essentialFunctions.toLowerCase() + " "))), text: "", what: "essential functions" } };
    }
    // The period of the pay just given ("Per Hour or Annually?"): the saved figure is a yearly one.
    if (a.pay?.min && a.pay.period === "year" && /^(is this |paid |pay |salary )?(per hour|hourly|annual(ly)?|salary) or (per year|annual(ly)?|yearly|salar(y|ied)|per hour|hourly)$/.test(L))
      return { value: { choose: (t) => (t || []).find((x) => /^(annual(ly)?|yearly|per year|salar(y|ied))$/.test(norm(x))) || null, text: "", what: "pay period" } };
    if (/\bhighest\b.*\b(education|degree|schooling)\b/.test(L) && !/\b(name|year|date|when|where|school|major|field)\b/.test(L) && type !== "checkgroup" && a.highestCompleted)
      return { value: { choose: (t) => chooseLevel(t, a.highestCompleted), text: "", what: "highest education completed" } };
    if (/\bshifts?\b/.test(L) && /\b(willing|able|available|availability|prefer\w*|which|what|interested|open to|can you|select)\b/.test(L) && !/\b(experience|worked|current|currently|how many|describe)\b/.test(L)) {
      const mine = a.shifts || [];
      if (!mine.length) return { missing: "shifts" };
      if (type === "checkgroup") { const ok = shiftMatcher(options, mine); return { value: { checkAll: [], match: ok, what: "shifts" } }; }
      return { value: { text: "", what: "shifts", choose: (t) => {
        const list = t || [];
        // Yes / no about a named shift: Yes only when it's one they chose. A No is theirs to give.
        if (list.length && list.every((x) => /^(yes|no|n a|maybe)\b/.test(norm(x)))) return worksAll(shiftsIn(L), mine) ? list.find((x) => norm(x) === "yes") || null : null;
        const hits = list.filter(shiftMatcher(list, mine));
        return hits.length === 1 ? hits[0] : null;
      } } };
    }
    return null;
  }

  Object.assign(AAF, { pickSchool, schoolSearches, degreeSteps, majorOf, majorFallbacks, chooseCitizenship, chooseClearance, shiftsIn, savedAnswer, WHICH_SCHOOL, namesOtherPlaces, highestCompleted, chooseLevel, levelOf });
})();
