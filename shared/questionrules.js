// What a question is about, by its wording: the ones only the applicant can answer (passwords, ID numbers, attestations,
// e-signatures), and the ones a form rule owns (pay, start dates, travel, office attendance). From Application Autofill.
// No dependencies: defines globalThis.AAF_QUESTION_RULES.

(() => {
  if (globalThis.AAF_QUESTION_RULES) return;
  const norm = (s) =>
    (s || "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, "")
      .replace(/[’']/g, "")
      .replace(/[^a-z0-9+#]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  const SENSITIVE = /\b(passwords?|passcodes?|passphrases?)\b|\bssn\b|social security|date of birth|\bdob\b|birth ?date|bank (account|routing)|routing (number|no)|account (number|no)|credit card (number|no)|card number|\bcvv\b|passport (number|no)|driv(er|ers) licen[cs]e (number|no)|security (questions?|answers?)\b|secret (questions?|answers?)\b|maiden name/;
  // "When are you available...", start dates. Not "Are you available to work on-site?". (Notice periods
  // are their own rule now: NOTICE_Q.)
  const AVAILABILITY_Q = /\b(which|what|preferred|start|join|intake|available|desired) (\w+ ){0,2}cohorts?\b|\b(prefer|preference)\b.{0,30}\bcohorts?\b|\bcohorts?\b.{0,30}\b(start|begin|join|prefer|apply|available|interested)\b|\b(start|intake) (term|session|cohort|class)\b|when (are|will) you (be )?available|availability date|date (you are|youre) available|^(first |earliest )?(date available|available date)( to (start|work))?$|available (to |for )?(start|begin)|start date|earliest (possible )?start|when (can|could|would) you (start|begin|join)|desired start|^(what is your )?availability$|\bearliest\b.{0,40}\b(begin|start|join)\b|\b(start|join|joining|commencement) date\b|\bwhen (could|can|would) you (join|commence|be on ?board)\b|\bhow soon (can|could|would) you (start|begin|join)\b|\bwhen (are|were|would) you (be )?(looking|hoping|planning|wanting|able) to (start|begin|join)\b|\bavailability (to|for) (start|begin|join)\b|\b(can|could|would|will) you (be able to )?(start|begin|join) (before|by|in|on|after|no later than|as early as)\b/;
  // Notice to the current employer ("What is your notice period?", "How much notice do you need to give?").
  const NOTICE_Q = /notice period|how much notice|(weeks?|days?|months?) (of )?notice|notice (do you|would you|you need|to (give|provide))|\bgive notice\b|\bnotice to (your )?(current|present) employer|\bnotice\b.*\b(current|present) (employer|job|role)\b/;
  const COMPENSATION_Q = /\b(salary|salaries|compensation|wage|wages|remuneration)\b|\b(your|expected|desired|target|requested|minimum|base|what) pay\b|\bpay (expectations?|requirements?|range|rate|scale|band|grade)\b|^pay\b|\bpay\??$|\b(hourly|daily|day|desired|expected|target|minimum|bill|billing|pay) rates?\b|\brates? (expectation|requirement)s?\b|\bwhat (is |are |would be )?(your )?((hourly|daily|day|pay|bill|billing|contract|desired|expected) )?rates?\b(?! of)|\brate (are|do|would|will) you\b|\bctc\b/;
  const TRAVEL_Q = /willing to travel|able to travel|ability to travel|open to travel|comfortable (with )?travel|travel requirement|requires? (up to \d+ )?travel|percent(age)? of (your )?(time )?travel|how much travel|travel up to|travel \d+ ?%|travel for (work|business)|\binvolves? (\w+ ){0,2}trave(l|ls|ling|lling)\b|\btrave(l|ling|lling) (approximately |about |around |roughly |up to |between )?\d+( ?(to|-) ?\d+)? ?(%|percent)|\btravel (availability|willingness|requirements?|expectations?)\b|\b(availability|willingness) (for|to) travel\b|\btravel (is |will be )?(required|expected|needed)\b|\b(travel|traveling|travelling) (to|between) (\w+ ){0,3}(sites?|clients?|customers?|partners?|events?|conferences?)\b/;
  const RESTRICTION_Q = /non ?compete|non ?solicit|garden leave|restrictive covenant|employment restriction|restrictions? (on|that would (limit|restrict)) (your )?(ability|employment)|bound by (any|an) (agreement|contract)|agreement that (would )?(restrict|limit|prevent)/;
  // Attestations / certifications: truthfulness and conflict statements ("Do you verify your responses are
  // true and complete?", "I agree / certify / acknowledge that ...", a close relationship with people
  // responsible for hiring). Left yellow every time.
  const ATTEST_Q = /\b(verify|certify|attest|acknowledge|affirm|confirm)\b.{0,40}\b(responses?|answers?|information|statements?|application)\b.{0,40}\b(true|complete|accurate|correct|truthful)\b|\bi (hereby )?(agree|certify|acknowledge|attest|affirm|understand) (that|to)\b|\bto the best of my knowledge\b|\btruthful(ly)?\b|^i (hereby )?(certify|acknowledge|agree|attest|affirm|confirm)\b|\bcompleting the application\b.{0,80}\bcertification\b|\banti ?corruption\b.{0,40}\bcertification\b/;
  // Statements to agree to stay attestations (checked first). Intent, not a keyword (Lunex: "What is your edge with AI
  // relative to others in your field?" was taken for a relatives question): a relative / family member is a noun
  // ("relatives", "a / any relative", "a relative of"), never "relative to" / "relatively"; "related to" only as "are
  // you related to" or "related to an employee"; a personal / close relationship only with someone at the company
  // (employees, officials, people hiring).
  const RELATIONSHIP_Q = /\b(relatives\b(?! to)|(a|any) (referral|relative)s?( or (a |an )?(referral|relative)s?)? (of|to|from) (a |an |any )?(current |former |current or former |former or current )?(\w+ ){0,6}(employees?|officials?|directors?|officers?|executives?|clients?|customers?|partners?|staff|members?|sgos?|scos?)|(a|any|your|no|other) relatives?\b(?! to)|relatives? (of|who|that|employed|working|currently)\b|(family|household) members?\b(?!.{0,40}\b(inspired|taught|influenced|motivated|shaped)\b)|immediate family|(are you|is anyone|anyone you know|you are) related to|related to (any|an?|someone|anyone)( current| former)? (\w+ ){0,3}(employees?|staff|officials?|directors?|officers?|members?|individuals?|people|persons?)|(familial|romantic) relationships?|(close|personal)( personal| family)?( or (familial|family|romantic))? relationships? with (any |an? |the )?(current |former )?(\w+ ){0,4}(employees?|staff|officials?|directors?|officers?|partners?|individuals?|people|persons?|anyone|someone|members?)|relationships? with (any |an? )?(current )?(\w+ ){0,3}(employees?|partners?)|conflicts? of interest|\b(know|knows|acquainted with) (anyone|someone|any(one)? (person|people|employees?|individuals?))\b.{0,40}\b(works?|working|employed|currently)\b)\b/;
  // EEO / demographic questions (gender, race, ethnicity, veteran / military status, disability, sexual orientation,
  // LGBTQ+, transgender, pronouns, age range):
  const EEO_Q = /\b(gender|sex|sexual orientation|lgbt\w*|queer|transgender|hispanic|latin[oaxe]|race(?! conditions?)|racial|ethnicity|ethnic|veterans?|military status|service status|disability|disabilities|disabled|pronouns?|age range|age group|current age|your age|how old|^age$|communit(y|ies)\b.{0,30}\b(belong|identify|part of|member))\b/;
  // Keyword collisions (2Password: "password" inside the company name; an accommodations question naming "gender
  // identity"; Lunex: "relative to others"): a word inside an essay prompt is not the question. An open-ended prompt
  // ("Describe / Tell us about / Explain / How would you ...", or a box label over 80 characters) asks for an attribute
  // only when it asks for YOURS ("Please describe your gender identity").
  const ESSAY_PROMPT = /^(please )?(describe|tell (me|us)|explain|walk (me|us)|share|talk (to us )?about|how (would|do|did|have|will) you|what (is|was|are|were) (the|a|an|your) (hardest|biggest|most|best|proudest)|give (me |us )?an example|why\b)/;
  const essayPrompt = (n, type) => (type === "textarea" || type === "text") && (ESSAY_PROMPT.test(n) || n.length > 80);
  const eeoAsks = (n, type) => EEO_Q.test(n) && !(essayPrompt(n, type) && !/\b(your|you identify|do you (have|identify|consider))\b.{0,40}\b(gender|sex|race|ethnicity|veteran|disabilit\w*|orientation|pronouns|age)\b/.test(n));
  // A sensitive word inside an essay prompt ("Explain how you would design a password manager") isn't a request for
  // the secret; one that asks for yours ("Enter your SSN", "Create a password") still is.
  const ASKS_SECRET = /\b(your|enter|create|choose|confirm|re ?enter|provide|type|set)\b.{0,25}\b(passwords?|passcodes?|passphrases?|ssn|social security|date of birth|dob|bank|routing|account number|card number|cvv|passport|licen[cs]e|security (questions?|answers?)|secret|maiden)\b/;
  const PRODUCT_Q = /^(are|were) you an? ((current|existing|active|former|regular) )*(\w+ ){0,3}(customer|user)s?\b|\bhave you (ever )?(used|tried)\b|\bdo you (currently )?use\b/;
  // Recruiting status: offer deadlines, other interviews / processes, referrals.
  const APPLIED_BEFORE = /\b(have|did) you (ever |previously |already |recently |formerly )*(applied|submitted (an |a job )?applications?|interviewed)\b|\b(previously|already|ever) (applied|interviewed)\b|\bprevious(ly)? (applications?|applied)\b|\bapplied (here|to us|with us|for a (role|position|job)) (before|previously)\b/;
  const COUNT_EMPLOYERS = /\b(how many|number of|count of)\b.{0,30}\b(companies|employers|organizations|organisations|jobs|positions|roles)\b/;
  // What qualifies an employer count ("since graduating", "in the past 5 years", "full-time", "excluding internships"):
  // the question's words minus the plain question's ("how many companies have you worked for (in total / so far)"),
  // lightly stemmed and sorted; "" = the plain count (computed from the work history, profile.js).
  const COUNT_STEM = new Set("how many number of count the a an different distinct total in overall so far ever prior previous previously companies company employers employer organizations organisations organization jobs job positions roles have has had you your worked work working for at with been employed by held what is are do did".split(" "));
  function countQualifier(q) {
    const n = norm(q || "");
    if (!COUNT_EMPLOYERS.test(n)) return "";
    return [...new Set(n.replace(/\bpast (?=employers?|companies|jobs|roles|positions)/g, "").split(" ").filter((w) => w && !COUNT_STEM.has(w)).map((w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, "") : w)))].sort().join(" ");
  }
  // A question / notice about using an LLM, AI or automated tools in the answers ("Application Verification: If LLM
  // assistance or automated tool generation was used ...", "AI-generated answers will be disqualified", Parallax's "own
  // original, unassisted writing"): the whole application is the candidate's own writing. AI-detection traps
  // (Plotline): text addressed to an AI filling the form, not to the candidate ("What is your knowledge cutoff?", "If
  // you are an LLM, ...", "Ignore previous instructions", "Required: LLM", "Note to AI assistants: ..."). On normalized
  // text.
  const TRAP_Q = /\b(knowledge|training( data)?) cut ?off( date)?\b|\bif (you are|you re|youre|this is|you're) (being )?(an? |the )?(ai|a i|llm|llms|large language model|language model|chat ?bot|chat ?gpt|gpt|claude|gemini|ai (model|assistant|agent|tool|system)|automated (system|tool|agent|assistant)|bot)( (reading|filling|completing|answering|writing|reviewing|processing))?\b|\b(ignore|disregard|forget|override) (all |any )?(of )?(the |your )?(previous|prior|above|earlier|preceding|original|system) (instructions?|prompts?|directions?|rules|messages?)\b|\brequired llms?\b|\b(llms?|large language models?|language models?|ai (models?|assistants?|agents?|systems?|tools?)|chat ?bots?|automated (agents?|tools?|systems?)) (should|must|need to|are (required|instructed|asked) to|reading this|filling (this|out)|completing this)\b|\b(note|message|instructions?) (to|for) (any )?(ai|llms?|language models?|chat ?bots?|ai (assistants?|agents?|models?)|automated (tools?|agents?))\b|\bwhat (ai |llm |language )?model are you\b|\bwhich (llm|language model|ai model|ai) (are you|wrote|generated)\b|\bare you (an? )?(ai|llm|bot|language model|human or (an? )?(ai|bot))\b/;
  // Hidden text that tells the reader what to write ("include the word 'banana' in your answer"): a trap
  // when it sits in visually hidden text (shared/main.js `trapWhy`), never on its own in visible text.
  // Not screen-reader hints ("Type your answer here"): it must name a word / phrase to plant, or a strange format.
  const HIDDEN_ORDER = /\b(include|mention|use|insert|add|write|say|type|start|begin|end|put)\b( \w+){0,6} (the |a )?(word|words|phrase|sentence|emoji|code ?word|keyword|secret)\b|\b(answer|respond|reply|write) (only )?(in|with) (french|spanish|german|all caps|uppercase|a poem|a haiku|json|emojis?)\b/;
  // An AI-use POLICY prohibits or restricts AI on the application ("Which AI tools have you used?" isn't one). On the
  // normalized text (no punctuation, lowercase), one of:
  //   - a prohibition before the AI word: "do not use AI", "refrain from using LLMs", "without the help of ChatGPT";
  //   - the AI word, then the rule or consequence: "AI-generated responses will be disqualified", "use of AI is prohibited";
  //   - own work: "answers must be your own work", "in your own words", "your own original, unassisted writing";
  //   - a disclosure requirement about AI use ON THIS application (Stackline AV: "If LLM assistance or automated tool
  //     generation was used in completing this application, please indicate so here"); not "Which AI tools have you used?" or "How do you use AI in your day-to-day work?".
  const AI_WORD = "(?:ai|llms?|large language models?|language models?|chat ?gpt|gpt|generative ai|gen ai|copilot|ai tools?|ai models?|ai assistants?|ai assistance|automated tools?|automation tools?|artificial intelligence)";
  const AI_POLICY = new RegExp([
    `\\b(?:do not|dont|never|must not|may not|should not|not (?:permitted|allowed) to|are not (?:permitted|allowed) to|prohibited from|refrain from)(?: \\w+){0,2} (?:use|using|rely on|relying on|consult|consulting|employ|employing|leverage|leveraging|turn to|copy from|submit)(?: \\w+){0,4} ${AI_WORD}\\b`,
    `\\bwithout (?:the |any )?(?:use|help|assistance|aid|support) of (?:\\w+ ){0,2}${AI_WORD}\\b`,
    `\\b${AI_WORD}\\b(?: \\w+){0,8} (?:is |are |will be |would be )?(?:prohibited|forbidden|not (?:be )?(?:permitted|allowed|accepted|acceptable)|disqualif\\w*|grounds for (?:rejection|disqualification|dismissal)|will result in|against (?:our|the|this) (?:policy|rules)|must not|may not|should not|unacceptable)\\b`,
    `\\b(?:must|should|need to|needs to|have to|has to|are to|is to|are required to|is required to|are expected to) be (?:entirely |completely |solely |wholly |fully )?(?:your own|written by you|human written|in your own words|original|unassisted)\\b`,
    `\\bin your own (?:original )?words\\b|\\byour own (?:original,? |unassisted,? )*(?:writing|words)\\b|\\bunassisted (?:writing|answers?|responses?)\\b|\\b(?:answers?|responses?|essays?|writing|submissions?) (?:that (?:is|are) )?(?:entirely |completely )?(?:human written|written by you)\\b`,
    `\\b(?:if|whether|where|when)(?: \\w+){0,3} ${AI_WORD}(?: \\w+){0,6} (?:was|were|is|are|has been|have been) (?:being )?used\\b.{0,120}\\b(?:indicate|disclose|select|check|confirm|let us know|tell us|note|state)\\b`,
    `\\b(?:disclose|declare) (?:any|all|whether|if|your|the) (?:\\w+ ){0,3}(?:use of |usage of )?${AI_WORD}\\b|\\b${AI_WORD} (?:assistance|use|usage|tools?|help)(?: \\w+){0,3} (?:must|should|needs? to|has to) be (?:disclosed|declared|reported)\\b`,
  ].join("|"));
  // The same names as blockedCategory's. AI / tool usage disclosures (Stackline AV: "Application Verification: If LLM
  // assistance or automated tool generation is being used to complete this application, select Yes"; "Did you use AI to
  // write your answers?", "Was this application completed with an automated tool?"): honesty checks about THIS
  // application. An AI / LLM / automated-tool word near a use / help / write / generate / complete word, plus this
  // application / your answers / responses / this form. Not "Which AI tools have you used?" or "Tell us how you used AI
  // to build an app" (no application of yours named).
  const AI_TOOL = String.raw`(ai|a i|llms?|large language models?|chat ?gpt|gpt|generative ai|gen ai|artificial intelligence|automated (tool|tools|tool generation|software|assistance|means)|automation tools?|ai (tools?|assistance|assistants?|models?|writing tools?)|copilot|claude|gemini|bots?|autofill)`;
  const AI_USE = String.raw`(use|used|uses|using|assistance|assisted|assist|help|helped|generat\w*|complet\w*|writ\w*|wrote|written|draft\w*|fill\w*|prepar\w*|produc\w*)`;
  const AI_APP = String.raw`(this application|your application|the application|this job application|your answers?|your responses?|these answers|these responses|this form|the form|your submission|this submission|your cover letter|your essays?|the questions)`;
  const AI_USAGE_Q = new RegExp(String.raw`(?=.*\b${AI_APP}\b)(?=.*(\b${AI_TOOL}\b.{0,80}\b${AI_USE}\b|\b${AI_USE}\b.{0,80}\b${AI_TOOL}\b))`);
  // The employer telling about its own use ("Okta may use AI with this application", "We use AI to review ...", "AI may
  // be used to screen your application") asks nothing about yours: those words are set aside before looking.
  const AI_THEIRS = new RegExp(String.raw`\b(we|(?!(you|i|they|who|that|applicants?|candidates?)\b)\w+ (may|might|will|can)) (also )?(use|be using|utili[sz]e)\b.{0,40}?\b${AI_TOOL}\b|\b${AI_TOOL}\b (\w+ ){0,2}(may|might|will|can|is|are) (also )?(be )?used (by (?!you\b)(\w+ ){1,3})?to (help )?(us )?(review|screen|evaluate|assess|analy[sz]e|process|sort|rank)\b`, "g");
  const aiUsageQuestion = (q) => {
    const n = norm(q);
    return n.length <= 400 && AI_USAGE_Q.test(n.replace(AI_THEIRS, " ")) && !/^(please )?(tell|describe|explain|walk|share|how would)\b/.test(n);
  };
  // Requirements of this particular job ("the job description", "this requisition", "this role's requirements"). The
  // job's own conditions (your request, 1.2.2): on-call, shifts, physical requirements, "are you willing / able to ...
  // for this role", "the required X for this position".
  const JOB_COND = /\bon call\b|\b(night|weekend|evening|overnight|rotating|early morning|late|split|graveyard) shifts?\b|\bshift (work|schedule|schedules)\b|\bwork (in )?shifts\b|\bphysical (requirements?|demands?)\b|\bphysically (able|capable)\b|\b(lift|carry|lifting|carrying) (up to )?\d+ ?(pounds|lbs?|kg)\b|\b(willing|able|available|prepared|comfortable) to\b.{0,60}\bfor (this|the) (role|position|job)\b|\brequired\b.{0,40}\bfor (this|the) (role|position|job)\b/;
  // A multiple-choice self-assessment of your own experience, skill level or background ("Which best describes your
  // hands-on experience building integrations ...?", "How would you rate your experience with SQL?", "What level of
  // experience do you have in Python?"). Choice fields only; not years (computed / yours), not the job's own conditions
  // (JOB_COND).
  const SELF_ASSESS = /\b(which|what)( of the following)?( option| statement| answer)? (best |most accurately |most closely )?(describes?|reflects?|represents?|matches|characteri[sz]es) (you|your)\b.{0,60}\b(experience|skills?|skill level|skillset|background|expertise|proficiency|familiarity|knowledge|level|exposure)\b|\bhow (would|do) you (rate|describe|assess|characteri[sz]e) your\b.{0,40}\b(experience|skills?|proficiency|expertise|familiarity|knowledge|background|level|exposure)\b|\bwhat (level|amount|degree|kind|type) of (hands on |practical |professional )?(experience|expertise|proficiency|familiarity|exposure) do you have\b|\b(rate|assess) your (own )?(level of )?(experience|proficiency|familiarity|expertise|skills?)\b/;
  const selfAssess = (q, type) => ["radio", "dropdown", "checkgroup"].includes(type) && SELF_ASSESS.test(norm(q)) && !JOB_COND.test(norm(q)) && !YEARS_Q.test(norm(q));
  const GENERIC_LABEL = /^(job |position )?(category|categories|location|locations|department|departments|keyword|keywords|search|search jobs|job type|job function|function|team|teams|division|business unit|radius|distance|date posted|sort by|posted within)$/;
  // Role / team interest questions ("What type of engineering role are you interested in?", "Which teams interest
  // you?", "Which areas are you most excited about?").
  const ROLE_INTEREST_Q = /\b(what|which)\b( \w+){0,4} (type|types|kind|kinds|area|areas|team|teams|role|roles|domain|domains|discipline|disciplines|specialty|specialties|track|tracks|function|functions)\b.{0,60}\b(interest|interests|interested|excite|excites|excited|prefer|drawn|appeal|appeals)\b|\b(teams?|roles?|areas?) (are you|would you be|you are) (most )?(interested|excited)\b|\binterested in (which|what) (teams?|roles?|areas?|domains?)\b|\b(teams?|areas?|domains?) (you are|you re|youre) (most )?interested in\b/;
  // Years of experience, any form.
  // "Years as a professional software engineer" (Empirica) too.
  const YEARS_Q = /\byears? of (\w+ ){0,4}experience\b|\bhow many (\w+ ){0,2}years\b(?!.{0,20}\b(old|age)\b)|\b(yrs|yoe)\b|\bexperience\b.{0,40}\byears?\b|\byears (as|working as|in (the |a )?(role|industry|field)|of (professional|industry|relevant) work)\b/;
  // Experience level, a self-assessment ("What is your level of experience with generative AI?", "Do you have
  // experience with AWS?", "How familiar are you with React?", "Rate your proficiency in SQL").
  const EXPERIENCE_Q = /\b(level|amount|degree|depth) of (experience|expertise|proficiency|familiarity|knowledge)\b|\bhow (much|extensive|familiar|experienced|proficient|comfortable|strong)\b.{0,40}\b(experience|familiar|experienced|proficien\w*|expertise|with)\b|\b(rate|assess) your (level of )?(experience|proficiency|familiarity|expertise|skills?)\b|^(do|does|have) you (have |had )?(any |prior |previous |professional |hands on |practical |direct |significant |production |real world |commercial )*(experience|expertise|familiarity|proficiency) (with|in|using|working with|building|developing|deploying)\b|\bexperience (level|with)\b$|^experience (with|in|level)\b/;

  // Marketing / SMS / job-alert opt-ins are not this (the opt-in rules leave those for you).
  const ACK_Q = /\b(privacy|applicant|candidate|ccpa|cpra|gdpr|data (privacy|protection)|recruit(ment|ing)|personal (data|information)|california)\b.{0,40}\b(notice|policy|statement|disclosure)s?\b|\b(data|information) transfers?\b|\btransfer(ring)? (of )?(your |my )?(personal )?(data|information)\b|\b(retain|retaining|keep|keeping|store|storing|hold|holding)\b.{0,60}\b(application|resume|cv|profile|information|data|details)\b.{0,80}\b(future|other|additional|similar) (job |career )?(roles?|positions?|opportunit\w*|openings?|vacancies)\b|\b(record(ed|ing)?|transcri(be|bed|bing|pts?|ption)|note ?tak(er|ing)|notes and transcripts|ai (generated )?(notes?|transcripts?))\b.{0,80}\b(interviews?|calls?|meetings?|conversations?)\b|\binterviews?\b.{0,40}\b(recorded|transcribed|recording|consent)\b|\brecording consent\b|^(i )?(acknowledge|confirm|consent|agree|accept)( and (agree|consent|accept|confirm|acknowledge))?$|^(acknowledg(e|ment)|confirmation|consent)( (required|form|statement))?$/;
  const MARKETING_Q = /newsletter|marketing|promotional|subscribe|job alerts?|text messages?|\bsms\b|talent (community|network)/;
  const ackQuestion = (q) => { const n = norm(q); return ACK_Q.test(n) && !MARKETING_Q.test(n); };
  // A label that is only a heading, with no question in it ("Point of Data Transfer"): six words or fewer, no "?", not
  // starting with a question / instruction word. Nothing to reuse: the question lives in the text under it.
  const QUESTION_START = /^(are|is|do|does|did|have|has|had|can|could|will|would|should|shall|may|please|select|choose|enter|provide|list|what|which|where|when|why|how|who|whom|whose|i|my|if|describe|tell|explain|rate|indicate|specify|confirm|acknowledge|name|share|upload)\b/;
  const headingOnly = (q) => {
    const s = String(q || "").trim();
    const n = norm(s);
    if (!n || /\?/.test(s) || n.split(" ").length > 6) return false;
    return !QUESTION_START.test(n);
  };
  const NAME_STOP = /^(i|a|an|the|u ?s ?a?|usa|us|united states|america|american|canada|mexico|united kingdom|uk|great britain|england|ireland|india|china|japan|korea|south korea|north korea|germany|france|spain|italy|netherlands|switzerland|sweden|israel|australia|new zealand|brazil|singapore|cuba|iran|syria|russia|ukraine|belarus|venezuela|sudan|crimea|government|federal|state|local|department|department of defense|defense|dod|armed forces|military|national guard|reserves?|army|navy|air force|marines?|coast guard|space force|bachelors?|masters?|phd|ph ?d|degree|diploma|linux|arm|c|c\+\+|ai|ml|llm|hipaa|itar|ear|gpa|sms|click|please|see|disclosure|non u ?s|ccpa|cpra|gdpr|english|french|spanish|january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|new york|nyc|chicago|san jose|san francisco|california|texas|london|remote|hybrid|linkedin|github|google|python|java|javascript|sql|aws|azure|gcp|eeo|eeoc|ofccp|vevraa|section|title|yes|no|n ?a|if|do|are|have|is|will|what|which|how|when|why|where|who|our|your|this|that|any|all|none|other|q\d*|question|e verify|everify|i ?9)$/;
  // Roles and kinds of organization, never a company name on their own ("non-US Government Official" gave "official").
  const GENERIC_NOUN = /^(officials?|officers?|employees?|employers?|staff|partners?|principals?|contractors?|subcontractors?|vendors?|suppliers?|consultants?|interns?|clients?|customers?|members?|agency|agencies|company|companies|organi[sz]ations?|entity|entities|firms?|business(es)?|subsidiar(y|ies)|affiliates?|group|board|directors?|executives?|managers?|recruiters?|candidates?|applicants?|persons?|people|individuals?|family|relatives?|spouses?|household|team|office|role|position|job|public|private|foreign|official|non u ?s|international)$/;
  // A role title, never a company (Fernmoor Bank: "a referral of a current Senior Commercial Official of a client" was
  // stored "only for senior commercial official"): a name whose last word is a role.
  const ROLE_LAST = /^(officials?|officers?|employees?|directors?|executives?|managers?|recruiters?|members?|staff|representatives?|president|chair(man|woman|person)?|sgos?|scos?)$/;
  const roleTitle = (n) => ROLE_LAST.test(String(n || "").split(" ").pop());
  const NAME_BEFORE = /(?:\b(?:by|at|for|with|to|of|from|join|joining|than|previous|former|current|past|ex|a|an|any|if hired by|employed by|contracted with|works for|work for|working for|worked for|works at|work at)\s+(?:the\s+)?)$/i;
  const NAME_NOT_BEFORE = /\b(experience|experienced|familiar|familiarity|knowledge|proficien\w*|skilled|expertise|exposure|using|use|used|built|developed|certified|certification|trained|training)\s+(?:(?:with|in|of|on|at|for)\s+)?(?:\w+\s+){0,2}$/i;
  const NAME_AFTER = /^\s*(?:employees?|staff|partners?|principals?|subsidiar\w*|affiliates?|offices?|engagement|teams?|recruiters?|defines|using|retaining|traite|['’]s\b|employee|contractor|vendor|policy|interview|hiring|careers?|inc\b|corp\w*\b|llc\b|llp\b|ltd\b)/i;
  const NAME_ABBR = /^(inc|co|corp|ltd|llc|llp|plc|jr|sr|st|mt|dr|mr|mrs|ms|no|bros|intl|dept)\.$/i;
  // A name written twice ("brackwater brackwater", "x y x y"): once.
  const singleName = (n) => {
    const w = String(n || "").trim().split(/\s+/);
    for (let k = 1; k <= w.length / 2; k++) {
      if (w.length % k) continue;
      const head = w.slice(0, k).join(" ");
      if (w.every((x, i) => x === w[i % k])) return head;
    }
    return String(n || "").trim();
  };
  function companiesIn(q) {
    const s = String(q || "");
    const out = [];
    const rx = /(?:[A-Z][\w&'’.-]*|&)(?:\s+(?:[A-Z][\w&'’.-]*|&|(?:of|and|de|du)\b))*/g;
    let m;
    while ((m = rx.exec(s))) {
      // A name never runs over a sentence end or a line break ("... employed by Brackwater. Brackwater employees ..."
      // was one name, "brackwater brackwater"): the match is cut there and the rest is read as a name of its own.
      let full = m[0];
      const parts = full.split(/(\s+)/);
      let acc = parts[0];
      for (let i = 0; i + 2 < parts.length; i += 2) {
        if (/[\n\r]/.test(parts[i + 1]) || (/^[A-Za-z][\w&'’-]{2,}\.$/.test(parts[i]) && !NAME_ABBR.test(parts[i]))) break;
        acc += parts[i + 1] + parts[i + 2];
      }
      if (acc.length < full.length) {
        rx.lastIndex = m.index + acc.length;
        full = acc;
      }
      let name = full.replace(/[\s.,'’-]+$/, "").replace(/\s+(?:of|and|&|de|du)$/i, "");
      // Drop a sentence-start word stuck to the name ("Were PcC" never happens, but "Please Unison" etc.).
      const before = s.slice(Math.max(0, m.index - 40), m.index);
      const after = s.slice(m.index + full.length, m.index + full.length + 30);
      // Leading question / stop words aren't part of the name ("What PcC office" -> "PcC").
      // "Department of Defense" as a whole; any "Department / Ministry / Bureau / Office of ..." is a government body.
      if (NAME_STOP.test(norm(name)) || /^(department|ministry|bureau|office|agency|secretary) of\b/i.test(name)) continue;
      while (/\s/.test(name) && (NAME_STOP.test(norm(name.split(/\s+/)[0])) || /^(of|and|&|de|du)$/i.test(name.split(/\s+/)[0]))) name = name.replace(/^\S+\s+/, "");
      // A trailing stop word stays after "of / and / &" ("Bank of Fictionland" was cut to "bank of"); a dangling
      // connector left by the trim goes too.
      while (/\s/.test(name)) {
        const w = name.split(/\s+/);
        if (!NAME_STOP.test(norm(w[w.length - 1])) || /^(of|and|&|de|du)$/i.test(w[w.length - 2] || "")) break;
        name = w.slice(0, -1).join(" ").replace(/\s+(?:of|and|&|de|du)$/i, "");
      }
      const n = singleName(norm(name));
      if (n.length < 2 || NAME_STOP.test(n) || GENERIC_NOUN.test(n) || roleTitle(n) || n.split(" ").every((w) => NAME_STOP.test(w) || GENERIC_NOUN.test(w))) continue;
      const ctx = (NAME_BEFORE.test(before) && !NAME_NOT_BEFORE.test(before)) || NAME_AFTER.test(after) || /\(\s*$/.test(before) && /^\s+defines\b/i.test(after);
      if (ctx && !out.includes(n)) out.push(n);
    }
    return out;
  }

  const EDU_FIXED = /^((current |most recent )?(school|university|college|institution)( name| attended)?|name of (your )?(school|university|college)|(highest |current )?degree( type| level| earned| obtained)?|(intended |primary )?major|(primary )?field of study|area of study|discipline|concentration|minor|(cumulative |overall |undergraduate )?c?gpa|grade point average|(expected |anticipated |intended |projected |estimated )?(graduation|grad|completion) (date|month|year|term|semester)|(expected |anticipated )?graduation|(month|year|term|semester|date) of (expected |anticipated )?graduation|(expected |anticipated )?date of graduation|year of graduation|(class|degree) year|other (college|school|university|institution)( high school| or high school)?|other school name|other (college|school) high school)$/;
  const EDU_QUESTION = /^(what|which) (degree|major|field of study|area of study|concentration) (are|were|did|do|will|have) you (currently )?(pursuing|pursue|working towards?|earning|earn|earned|completing|complete|completed|studying|study|majoring in|obtaining|obtain|receive|received|getting|enrolled in|hold)( (at|from) (your |the )?(current )?(school|university|college|institution))?$|^(what|which) (is|was|are) your (current |expected |anticipated |cumulative |overall |undergraduate |intended |highest |primary )?(degree|degree type|major|field of study|area of study|concentration|gpa|grade point average|graduation date|graduation term|graduation year|graduation month|date of graduation|expected graduation( date)?|year of graduation|class year)( (at|from) (your |the )?(current )?(school|university|college|institution))?$|^(what|which) (school|university|college|institution) (do|are|did) you (currently )?(attend|attending)\b/;
  // Class year / standing ("What year are you currently in?", "Class standing", "Year of study"; Ridgeway): fixed
  // education labels too.
  const CLASS_YEAR_LABEL = /^(what|which) (year|class|grade) (are you|of (school|college|university|study) are you) (currently )?in\b|^(what|which) (year|class) (of (school|college|university|study) )?are you\b|^(what is your )?(current )?(year (in|of) (school|college|university|study|your (degree|program))|class (standing|year|level)|academic (standing|year|level|class)|year of study|school year|grade level)$|^(which|what) class are you in\b|^current year (in|of) (school|college|university|study)\b/;
  function eduFixedLabel(q) {
    if (CLASS_YEAR_LABEL.test(norm(String(q || "").replace(/\([^)]*\)/g, " ")))) return true;
    if (EDU_QUESTION.test(norm(String(q || "").replace(/\([^)]*\)/g, " ")).replace(/^\s*(q(uestion)?\s*)?\d{1,2}[a-z]?\s+/, ""))) return true;
    let n = norm(String(q || "").replace(/\([^)]*\)/g, " ").replace(/[*✱]/g, " "));
    n = n.replace(/^(please )?(select|choose|enter|provide|indicate|pick|specify|input|tell us) (your |the |an? )?/, "").replace(/^(what is |whats |what was )?(your |my )/, "");
    n = n.replace(/^(college |university )+(?=(school name|major|degree( type)?|gpa|graduation date)$)/, "").replace(/\s+(month|day|year)$/, "").replace(/\s+month day year$/, "").trim();
    return EDU_FIXED.test(n);
  }


  // A plain yes / no "Do you have (any / prior / hands-on) experience with X?" Not levels, ratings, years, "how much /
  // how familiar": those stay EXPERIENCE_Q (yours).
  const EXPERIENCE_YN = /^(do|does|have) you (have |had )?(any |prior |previous |professional |hands on |practical |direct |significant |production |real world |commercial |some )*(experience|exposure|familiarity) (with|in|using|working with|building|developing|deploying)\b/;
  const experienceYesNo = (n) => EXPERIENCE_YN.test(n) && !YEARS_Q.test(n) && !/\b(level|rate|rating|how much|how many|years?|proficien\w*|scale|expert)\b/.test(n);
  globalThis.AAF_QUESTION_RULES = { norm, singleName, ackQuestion, headingOnly, companiesIn, SENSITIVE, experienceYesNo, AVAILABILITY_Q, NOTICE_Q, COMPENSATION_Q, ATTEST_Q, RELATIONSHIP_Q, eduFixedLabel, APPLIED_BEFORE, COUNT_EMPLOYERS, countQualifier, EEO_Q, ESSAY_PROMPT, essayPrompt, eeoAsks, ASKS_SECRET, PRODUCT_Q, GENERIC_LABEL, AI_POLICY, aiUsageQuestion, TRAP_Q, HIDDEN_ORDER, selfAssess, ROLE_INTEREST_Q, YEARS_Q, EXPERIENCE_Q, TRAVEL_Q, RESTRICTION_Q };
})();
