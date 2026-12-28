// What a saved answer covers, by the question's wording and the job's place. Pure (tests/scope.test.js).
// Work rights are saved for the country the applicant lives in: they answer a question about that country and no other.
(() => {
  const AAF = (globalThis.AAF ??= {});
  const norm = (s) => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\b(?:[A-Za-z]\.){2,}/g, (m) => m.replace(/\./g, "")).toLowerCase().replace(/[’']/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();

  // ---- Countries, by every name the browser knows, plus the ones forms use.
  const CODE = new Map();
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region" }), AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    for (const a of AZ) for (const b of AZ) { const c = new Intl.Locale(`und-${a}${b}`).region, n = names.of(c); /* old codes (DD) read as today's */ if (n && n !== c && !/^(EU|EZ|UN|QO|XA|XB|ZZ)$/.test(c) && !CODE.has(norm(n))) CODE.set(norm(n), c); }
  } catch {}
  const MORE = { US: "usa|us|u s|u s a|the us|united states of america|the united states|america", GB: "uk|u k|great britain|britain|england|scotland|wales|northern ireland", AE: "uae|united arab emirates", KR: "korea|south korea|republic of korea", KP: "north korea|dprk", CZ: "czech republic|czechia", NL: "the netherlands|holland", TR: "turkey|turkiye", RU: "russian federation", VN: "vietnam", BA: "bosnia|bosnia and herzegovina", IE: "republic of ireland", CN: "china|mainland china", HK: "hong kong", MO: "macau", DE: "deutschland", ES: "espana", CI: "ivory coast", PS: "palestine", MM: "myanmar|burma", CD: "dr congo" };
  for (const [c, list] of Object.entries(MORE)) for (const n of list.split("|")) CODE.set(n, c);
  const STATES = new Set("alabama alaska arizona arkansas california colorado connecticut delaware florida georgia hawaii idaho illinois indiana iowa kansas kentucky louisiana maine maryland massachusetts michigan minnesota mississippi missouri montana nebraska nevada new_hampshire new_jersey new_mexico new_york north_carolina north_dakota ohio oklahoma oregon pennsylvania rhode_island south_carolina south_dakota tennessee texas utah vermont virginia washington west_virginia wisconsin wyoming district_of_columbia washington_dc puerto_rico".split(" ").map((s) => s.replace(/_/g, " ")));
  const ABBR = /^(A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]|PR)$/;
  const PROVINCE = /^(ontario|quebec|british columbia|alberta|manitoba|saskatchewan|nova scotia|new brunswick|newfoundland and labrador|prince edward island|yukon|nunavut|northwest territories|ON|QC|BC|AB|MB|SK|NS|NB|NL|PE)$/;
  // Cities that stand alone in a posting's place.
  const CITY = Object.fromEntries(Object.entries({
    US: "new york city|nyc|new york|san francisco|sf|bay area|san francisco bay area|los angeles|chicago|boston|seattle|austin|denver|atlanta|miami|dallas|houston|philadelphia|phoenix|san diego|san jose|portland|washington d c|detroit|minneapolis|nashville|brooklyn|manhattan|las vegas|salt lake city|pittsburgh|charlotte|raleigh|orlando|tampa",
    GB: "london|manchester|birmingham|leeds|edinburgh|glasgow|bristol|cambridge uk|belfast|cardiff|liverpool", CA: "toronto|vancouver|montreal|calgary|ottawa|edmonton|mississauga", DE: "berlin|munich|munchen|hamburg|frankfurt|cologne|koln|stuttgart|dusseldorf", FR: "paris|lyon|marseille|toulouse", IE: "dublin|cork", NL: "amsterdam|rotterdam|utrecht|eindhoven", ES: "madrid|barcelona|valencia spain", PT: "lisbon|porto", PL: "warsaw|krakow|wroclaw|gdansk", CH: "zurich|geneva", SE: "stockholm", DK: "copenhagen", NO: "oslo", FI: "helsinki", AT: "vienna", BE: "brussels", IT: "milan|rome", CZ: "prague", IN: "bangalore|bengaluru|hyderabad|mumbai|delhi|new delhi|pune|chennai|gurgaon|gurugram|noida", AU: "sydney|melbourne|brisbane|perth", IL: "tel aviv", JP: "tokyo|osaka", KR: "seoul", SG: "singapore", BR: "sao paulo|rio de janeiro", MX: "mexico city|guadalajara|monterrey", AR: "buenos aires", CO: "bogota|medellin", PE: "lima", PH: "manila|cebu", TH: "bangkok", AE: "dubai|abu dhabi", KZ: "almaty", RS: "belgrade", BA: "sarajevo",
  }).flatMap(([c, l]) => l.split("|").map((x) => [x, c])));
  const EU = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "));
  const REGION = /^(europe|emea|eu|european union|latam|latin america|apac|asia|asia pacific|africa|middle east|dach|nordics|international|worldwide|global|anywhere|americas)$/;
  const NOISE = /\b(remote|hybrid|on ?site|in office|office|hq|headquarters|only|based|flexible|multiple locations|various|field|home|metro|metropolitan area|greater|area|full time|part time|telecommute|virtual|or|and)\b/g;

  const codeOf = (name) => CODE.get(norm(name)) || CODE.get(norm(name).replace(/^the /, "")) || "";
  // Where a posting is: { codes: Set, unknown }. `unknown`: it names a place that can't be told apart ("Hanley, Staffordshire").
  function placeOf(at) {
    const raw = String(at || "").trim(), codes = new Set();
    let unknown = false;
    for (const group of raw.split(/[;|/]|\s[–—-]\s|\bor\b/i)) {
      const parts = group.split(/[,()]/).map((x) => x.trim()).filter(Boolean);
      const found = new Set(), n = parts.map((x) => norm(x).replace(NOISE, " ").replace(/\s+/g, " ").trim());
      const last = parts.at(-1) || "";
      parts.forEach((p, i) => {
        // "Lebanon, PA", "Atlanta, Georgia": the state after a comma names the country, the town's name doesn't.
        const bare = p.replace(/\s+\d{5}(-\d{4})?$/, "").trim();
        if (i > 0 && (ABBR.test(bare) || STATES.has(norm(bare)))) found.add("US");
        else if (i > 0 && PROVINCE.test(bare.length === 2 ? bare : norm(bare))) found.add("CA");
        else if (!n[i]) return;
        else if (CODE.has(n[i]) && !(parts.length > 1 && i === 0 && (ABBR.test(last) || STATES.has(norm(last))))) found.add(CODE.get(n[i]));
        else if (i === 0 && parts.length === 1 && STATES.has(n[i])) found.add("US");
        else if (REGION.test(n[i])) found.add("*");
      });
      // A country said at the end decides over a town that shares another country's name.
      if (/^(tbilisi|batumi|kutaisi)$/.test(n[0])) { found.clear(); found.add("GE"); }
      if (!found.size) for (const x of n) if (CITY[x]) found.add(CITY[x]);
      if (!found.size) for (const [name, c] of CODE) if (name.length > 4 && n.some((x) => x.split(" ").length > 1 && ` ${x} `.includes(` ${name} `))) { found.add(c); break; }
      if (!found.size && n.filter(Boolean).length > 1) unknown = true;
      else if (!found.size && n.some(Boolean)) unknown ||= "alone";
      for (const c of found) codes.add(c);
    }
    return { codes, unknown };
  }
  // The countries a question itself names. "US" and "IT" as words count only in capitals.
  function namedIn(label) {
    const raw = String(label || "").replace(/\b(?:[A-Za-z]\.){2,}/g, (m) => m.replace(/\./g, "")), out = new Set();
    let t = ` ${norm(raw).replace(/\bnew mexico\b|\bnew england\b/g, " ")} `;
    for (const [name, c] of [...CODE].sort((a, b) => b[0].length - a[0].length)) {
      if (name.length < 4 && !/^(uk|usa|uae)$/.test(name)) continue;
      if (/^(georgia|jersey|america|chad|jordan|guinea|niger)$/.test(name) && !new RegExp(`\\b(in|of|to) ${name}\\b`).test(t)) continue;
      if (t.includes(` ${name} `)) { out.add(c); t = t.replaceAll(` ${name} `, " | "); }
    }
    if (/\bUS\b|\bU\. ?S\b/.test(raw) || /\bthe us\b/i.test(raw)) out.add("US");
    if (/\b(European Union|EU|EEA|Schengen)\b/.test(raw)) out.add("EU");
    return out;
  }
  const WORK_RIGHT = /\bauthori[sz]ed\b.{0,80}\b(work|employ\w*)\b|\b(work|employment) (authori[sz]ation|permit|visa|eligibility|rights)\b|\bauthori[sz]ation to work\b|\b(legal|legally|lawful|lawfully) (\w+ ){0,3}(work|employ\w*|authori[sz]\w*|eligible|permitted)\b|\beligible (to work|for employment|to be employed)\b|\bright to work\b|\bpermitted to work\b|\bsponsor(ship|ed|s|ing)?\b|\bvisas?\b|\bneed (a )?permit to work\b/;
  // A security environment or a customer's rules, not a country's: never the saved work right.
  const CLEARED_WORK = /\beligible to work (in|on|at|with)\b.{0,60}\b(dod|department of defense|impact level|classified|cleared|cloud|scif|facility|facilities|environments?|schools?|with children|with minors)\b/;
  // "mine" (the saved answer covers it), "other" (it's about another country) or "unsure".
  // `home`: the country they live in. `city`: theirs, for a place that only names it.
  function workScope({ label, jobAt = "", home, city = "" }) {
    const L = norm(label);
    if (CLEARED_WORK.test(L)) return { scope: "unsure", why: "an environment's own rules" };
    const mine = codeOf(home);
    if (!mine) return { scope: "unsure", why: "no country saved" };
    // A list of visa types after "e.g." names none; "(H-1B, TN)" says nothing about where.
    const named = namedIn(label);
    const covers = (c) => c === mine || (c === "EU" && EU.has(mine));
    if (named.size) return [...named].some(covers) ? { scope: "mine", why: "it names the country they live in" } : { scope: "other", why: `it names ${[...named].join(", ")}` };
    if (/\bcountr(y|ies) (where|in which) (you|i) (currently )?(live|reside|are based|am based)\b/.test(L)) return { scope: "mine", why: "it asks about where they live" };
    const at = placeOf(jobAt);
    if ([...at.codes].some(covers)) return { scope: "mine", why: "the job is in the country they live in" };
    if (city && norm(jobAt).split(" ").length && ` ${norm(jobAt)} `.includes(` ${norm(city)} `) && !at.codes.size) return { scope: "mine", why: "the job is in their city" };
    if (at.codes.size) return { scope: "other", why: `the job is in ${[...at.codes].join(", ")}` };
    // Nothing says where: a plain town, "Remote" or nothing reads as the US on the boards these forms are from.
    if (mine === "US" && at.unknown !== true) return { scope: "mine", why: "nothing names another country" };
    return { scope: "unsure", why: at.unknown ? `"${String(jobAt).slice(0, 60)}" doesn't say which country` : "nothing says which country the job is in" };
  }
  // Is the job somewhere other than the country they live in (or can't be told)?
  const abroad = (jobAt, home, city) => workScope({ label: "right to work", jobAt, home, city }).scope !== "mine";

  // ---- A country among a list's own names for it: "Germany", "German", "Federal Republic of Germany".
  const PEOPLE = Object.fromEntries("US american|GB british|CA canadian|DE german|FR french|ES spanish|IT italian|PT portuguese|NL dutch|BE belgian|CH swiss|AT austrian|IE irish|PL polish|SE swedish|NO norwegian|DK danish|FI finnish|GR greek|CZ czech|HU hungarian|RO romanian|BG bulgarian|UA ukrainian|RU russian|TR turkish|IL israeli|EG egyptian|SA saudi|AE emirati|IN indian|PK pakistani|BD bangladeshi|LK sri lankan|NP nepalese|CN chinese|JP japanese|KR south korean|TW taiwanese|VN vietnamese|TH thai|PH filipino|ID indonesian|MY malaysian|SG singaporean|AU australian|NZ new zealander|BR brazilian|MX mexican|AR argentinian|CL chilean|CO colombian|PE peruvian|VE venezuelan|CU cuban|NG nigerian|KE kenyan|ZA south african|GH ghanaian|ET ethiopian|MA moroccan|DZ algerian|TN tunisian|IR iranian|IQ iraqi|SY syrian|LB lebanese|JO jordanian|AF afghan|KZ kazakhstani|RS serbian|HR croatian|BA bosnian".split("|").map((x) => [x.slice(3), x.slice(0, 2)]));
  const nationOf = (t) => codeOf(t) || PEOPLE[norm(t).replace(/ (citizen|national)$/, "")] || "";
  const chooseCountry = (texts, mine) => { const c = nationOf(mine); return (c && (texts || []).find((t) => nationOf(String(t).replace(/\s*\([^)]*\)\s*$/, "")) === c)) || null; };
  const countryNames = (code) => (code === "US" ? ["United States", "United States of America", "USA", "US"] : [...CODE].filter(([, c]) => c === code).map(([n]) => n.replace(/\b\w/g, (x) => x.toUpperCase())));

  // ---- Theirs to sign or to say, whatever the profile holds.
  const SIGN = /\b(e ?sign|electronic(ally)? sign\w*|digital(ly)? sign\w*|signature|sign (here|by|below|your name)|signed by|(typing|type|enter|entering|print) (in )?(your |my )?(full |legal |full legal )?name\b.{0,40}\b(sign|signature|agree|certif\w*|acknowledg\w*|attest\w*|confirm\w*))\b/;
  const signs = (label) => SIGN.test(norm(label)) && !/\b(sign up|sign in|signature (dish|style|project))\b/.test(norm(label));
  // An option that agrees to something is never an answer to a fact.
  const agrees = (option) => /\b(i (have )?(read|reviewed|understand|understood|acknowledge|agree|consent|certify|confirm|accept)|read and understood|i attest)\b/.test(norm(option));
  const KNOWS = /\b(do|did) you (personally )?(know|have a relationship with)\b.{0,60}\b(any(one|body)?|a|an|current|former)\b.{0,60}\b(employees?|consultants?|staff|contractors?|directors?|officers?|works? (here|at|for)|team members?)\b/;
  const FAMILY = /\bfirst (generation|in your family)\b|\b(your|his|her) (parents?|family|guardians?|household)\b/;
  const OWN_COST = /\b(own|personal) (cost|expense)\b|\bwithout (relocation )?(assistance|support|reimbursement)\b|\bself fund/;
  // "Are you a U.S. citizen, a lawful permanent resident, an asylee or a refugee?": the whole group, not citizenship alone.
  const PROTECTED = (label) => { const L = norm(label); if ([...namedIn(label)].some((c) => c !== "US")) return false; return /\b(citizens?|nationals?)\b/.test(L) && /\b(permanent resident|green card|refugees?|asylees?|protected individual|1324b)\b/.test(L) && /^(\d+ )?(are|is|do you (qualify|identify)|please confirm)\b|\bare you\b/.test(L) && !/\b(which|what|select|describe|status)\b.{0,30}\b(best|applies|following|current)\b/.test(L); };

  // ---- "I am not a veteran" is never the option "Veteran", and "Veteran" never "Not a veteran".
  const NOT = /\b(not|never|no|none|dont|do not|didnt|cannot|havent|isnt)\b/, NOT_FIRST = /^(i )?(am |have |do |was |did )?(not|never|no|none|dont|havent)\b/;
  const opposite = (option, wanted) => { const t = norm(option), w = norm(wanted); return t !== w && ((NOT.test(w) && !NOT.test(t)) || (NOT_FIRST.test(t) && !NOT.test(w))); };

  AAF.scope = { nationOf, chooseCountry, countryNames, workScope, placeOf, namedIn, codeOf, abroad, signs, agrees, opposite, KNOWS, FAMILY, OWN_COST, PROTECTED, WORK_RIGHT };
})();
