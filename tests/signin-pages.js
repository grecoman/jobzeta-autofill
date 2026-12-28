// Made-up sites that want an account first, one per system: the posting, its Apply, the sign-in or new account, then the form in steps.
// iCIMS rows and Workday ids follow real pages; SuccessFactors, UKG and ADP follow their field names (their sites aren't open to tests).
const opts = (l) => `<option value="">Select</option>` + l.map((x) => `<option>${x}</option>`).join("");
const pw = `type="password"`;
const page = (t, b, s = "") => `<!doctype html><title>${t}</title><style>body{font:16px system-ui;margin:24px}label{display:block}input,select{padding:6px;margin-bottom:12px}</style>${b}<script>const $=(x)=>document.getElementById(x);${s}</script>`;
const THANKS = "<h2>Thank you for applying!</h2><p>Your application has been submitted.</p>";
// A press on the page's own button: goes on only once the required boxes are filled, as real sites do.
const NEXT = `document.addEventListener("click",(e)=>{const to=e.target.dataset?.to;if(!to)return;e.preventDefault();const f=e.target.closest("form,[data-form]");const bad=f&&[...f.querySelectorAll("[required]")].find((x)=>x.type==="radio"?!f.querySelector('[name="'+x.name+'"]:checked'):x.type==="checkbox"?!x.checked:!x.value);if(bad){bad.focus();return}if(e.target.dataset.in)sessionStorage.in=1;location.assign(to)});`;
const row = (id, label, field) => `<div class="iCIMS_TableRow"><div class="iCIMS_InfoField"><label for="${id}">${label}</label><span class="Field_RequiredStar">* </span></div><div class="iCIMS_InfoData">${field}</div></div>`;
const group = (id, label, attrs = "") => `<div class="form-group"><label for="${id}">${label} *</label><input id="${id}" name="${id}" required ${attrs}></div>`;
const yesNo = (name, q) => `<fieldset class="form-group"><legend>${q} *</legend><label><input type="radio" name="${name}" value="Yes" required> Yes</label><label><input type="radio" name="${name}" value="No"> No</label></fieldset>`;

const icims = (u) => {
  const at = u.pathname.split("/").pop(), go = (p) => `/jobs/1001/analyst/${p}?in_iframe=1`;
  if (!u.searchParams.has("in_iframe")) return page("Analyst", `<h1>Acme careers</h1><input type="search" aria-label="Search jobs"><iframe id="icims_content_iframe" name="icims_content_iframe" style="width:900px;height:700px" src="${go("job")}"></iframe>`);
  const b = { job: `<h1 class="iCIMS_Header">Analyst</h1><p>About the job.</p><a class="iCIMS_ApplyOnlineButton" href="${go("login")}">Apply for this job online</a>`,
    login: `<h2>Enter your information</h2><form><label for="email">Email *</label><input type="email" id="email" name="css_loginName" required><button data-to="${go("password")}">Next</button></form>`,
    password: `<h2>Create a login</h2><form><label for="pw1">Password *</label><input id="pw1" ${pw} required><label for="pw2">Password (Re-enter) *</label><input id="pw2" ${pw} required><button data-to="${go("candidate")}" data-in="1">Create account</button></form>`,
    candidate: `<h2>Candidate Profile</h2><form id="profileForm">${row("first", "Legal First Name", `<input id="first" name="PersonProfileFields.FirstName" required>`)}${row("last", "Legal Last Name", `<input id="last" name="PersonProfileFields.LastName" required>`)}${row("mail", "Email", `<input type="email" id="mail" name="PersonProfileFields.Email" required>`)}${row("city", "City", `<input id="city" name="rcf2123" required>`)}<button data-to="${go("questions")}">Next</button></form>`,
    questions: `<h2>Questions</h2><form>${row("auth", "Are you legally authorized to work in the United States?", `<select id="auth" name="rcf3001" required>${opts(["Yes", "No"])}</select>`)}${row("li", "LinkedIn Profile", `<input id="li" name="rcf3002" required>`)}<button data-to="${go("done")}">Submit Application</button></form>`, done: THANKS }[at];
  return page("Analyst", b, NEXT);
};
const successfactors = (u) => {
  const ns = u.searchParams.get("career_ns"), go = (x) => `/career?company=acme&career_ns=${x}`;
  return page("Career Opportunities", { login: `<h1>Career Opportunities: Sign In</h1><form><label for="username">Email Address:*</label><input id="username" name="username" required><label for="password">Password:*</label><input id="password" ${pw} required><button data-to="${go("form")}" data-in="1">Sign In</button><p>Not a registered user yet? <a href="${go("create")}" id="create">Create an account</a></p></form>`,
    create: `<h1>Create an Account</h1><form>${group("fbclc_userName", "Email Address")}${group("fbclc_emailConf", "Retype Email Address")}${group("fbclc_pwd", "Choose Password", pw)}${group("fbclc_pwdConf", "Retype Password", pw)}${group("fbclc_fName", "First Name")}${group("fbclc_lName", "Last Name")}<div class="form-group"><label for="fbclc_country">Country/Region of Residence *</label><select id="fbclc_country" required>${opts(["Canada", "United States"])}</select></div><button data-to="${go("form")}" data-in="1">Create Account</button></form>`,
    form: `<h1>Application</h1><form>${group("sf_first", "First Name")}${group("sf_last", "Last Name")}${group("sf_mail", "Email", `type="email"`)}${group("sf_cell", "Phone", `type="tel"`)}<div class="form-group"><label for="sf_auth">Are you legally authorized to work in the United States? *</label><select id="sf_auth" required>${opts(["Yes", "No"])}</select></div><button data-to="${go("done")}">Submit Application</button></form>`, done: THANKS }[ns] || `<h1>Analyst</h1><p>About the job.</p><button data-to="${go("login")}">Apply</button>`, NEXT);
};
const ukg = (u) => {
  const base = "/ACM1000ACME/JobBoard/0a1b2c3d-1111-2222-3333-444455556666/", at = u.pathname.split("/").pop(), id = "?opportunityId=9f8e7d6c-1111-2222-3333-444455556666";
  return page("Analyst", { OpportunityDetail: `<h1>Analyst</h1><p>About the job.</p><a href="${base}Login${id}">Apply now</a>`,
    Login: `<h1>Sign in to apply</h1><form>${group("Email", "Email")}${group("Password", "Password", pw)}<button data-to="${base}OpportunityApply${id}" data-in="1">Sign in</button></form>`,
    OpportunityApply: `<h1>Apply: contact</h1><form>${group("FirstName", "First Name")}${group("FamilyName", "Last Name")}${group("EmailAddress", "Email", `type="email"`)}${group("PrimaryPhone", "Phone", `type="tel"`)}<button data-to="${base}Questions${id}">Continue</button></form>`,
    Questions: `<h1>Apply: questions</h1><form>${yesNo("Q1", "Are you at least 18 years of age?")}${yesNo("Q2", "Will you now or in the future require sponsorship for employment visa status?")}<button data-to="${base}Done">Submit</button></form>`, Done: THANKS }[at] || "", NEXT);
};
// One page that redraws itself, as Workforce Now does.
const adp = () => page("Recruitment", `<div id="app" data-form></div>`, `const app=$("app"),show=(h)=>{app.innerHTML="Loading";setTimeout(()=>{app.innerHTML=h},500)};
const V={job:'<h1>Analyst</h1><p>About the job.</p><button data-v="sign">Apply</button>',sign:'<h2>Sign in to continue</h2>${group("user", "Email")}${group("pass", "Password", pw)}<button data-v="contact">Sign In</button>',
contact:'<h2>Contact</h2>${group("firstName", "First Name")}${group("lastName", "Last Name")}${group("mailAdp", "Email", `type="email"`)}<button data-v="more">Next</button>',more:'<h2>About you</h2>${group("street", "Street Address")}${group("zip", "ZIP Code")}${yesNo("w", "Are you legally authorized to work in the United States?")}<button data-v="done">Submit Application</button>',done:'${THANKS}'};
app.addEventListener("click",(e)=>{const v=e.target.dataset.v;if(!v)return;const bad=[...app.querySelectorAll("[required]")].find((x)=>x.type==="radio"?!app.querySelector('[name="'+x.name+'"]:checked'):!x.value);if(bad)return bad.focus();show(V[v])});show(V.job)`);

const box = (id, label, type = "text") => `<div data-automation-id="formField-${id}"><label for="${id}">${label}*</label><input id="${id}" type="${type}" required></div>`;
// Workday: one page that redraws itself. The header has its own Sign In; the account step comes first; "Forgot your password?" shows only an email box.
const WORKDAY = `<!doctype html><title>Analyst</title><button>Sign In</button><div id="app"></div><script>
const app=document.getElementById("app"),bar='<ol data-automation-id="progressBar"><li>step</li></ol>',in_=()=>sessionStorage.in||localStorage.in;
const show=(h)=>{app.innerHTML=h};const signin=()=>show(bar+'<div data-automation-id="signInContent"><h3>Create Account</h3>${box("email", "Email Address")}${box("password", "Password", "password")}${box("verify", "Verify New Password", "password")}<button id="forgot">Forgot your password?</button><button id="in">Create Account</button></div>');
const info=()=>{show(bar);setTimeout(()=>show(bar+'<h2>My Information</h2>${box("firstName", "First Name")}${box("lastName", "Last Name")}<button data-automation-id="bottom-navigation-next-button" id="next">Save and Continue</button>'),700)};
const two=()=>show(bar+'<h2>Application Questions</h2>${box("linkedin", "LinkedIn Profile")}${box("mail2", "Email Address")}<button data-automation-id="bottom-navigation-next-button" id="send">Submit</button>');
const apply=()=>{history.pushState({},"",location.pathname.replace(/^\\/Careers/,"/en-US/Careers")+"/apply/applyManually");in_()?info():signin()};
if(/userHome/.test(location.pathname))show("<h2>Candidate Home</h2><input placeholder=Search>");else if(/applyManually/.test(location.pathname))in_()?info():signin();else show('<h1>Analyst</h1><a href="#" role="button" id="apply">Apply</a>');
document.addEventListener("click",(e)=>{const i=e.target.id;if(i==="apply"){e.preventDefault();show('<button id="manual">Apply Manually</button><button>Apply With LinkedIn</button>')}if(i==="manual")apply();if(i==="forgot")show(bar+'<div data-automation-id="signInContent"><h3>Forgot</h3>${box("email", "Email Address")}<button id="back">Back</button></div>');if(i==="back")signin();
if(i==="in"){sessionStorage.in=1;if(location.search.includes("x")||localStorage.home){localStorage.removeItem("home");location.assign("/en-US/Careers/userHome")}else setTimeout(info,900)}if(i==="next"&&firstName.value)two();if(i==="send"&&linkedin.value&&mail2.value)show("<h2>Thank you for applying!</h2><p>Your application has been submitted.</p>")})</script>`;
// Page after page, each loaded anew: a form, a new account with a name and passwords halfway, the rest of the form, one last question.
const late = (u) => { const at = u.searchParams.get("s") || "1", go = (n, t) => `<button type="button" onclick="location.assign('/careers/1/apply?s=${n}')">${t}</button>`;
  return page("Acme", at === "6" ? THANKS : `<h1>Analyst</h1><form onsubmit="return false">` + { 1: box("first", "First name") + box("mail", "Email", "email") + go(2, "Next"), 2: box("last", "Last name") + box("mail2", "Confirm email", "email") + go(3, "Next"), 3: box("last", "Last name") + box("mail3", "Email", "email") + box("pw", "Password", "password") + go(4, "Create account"), 4: box("phone", "Phone", "tel") + box("mail4", "Email", "email") + go(5, "Next"), 5: yesNo("age", "Are you at least 18 years of age?") + go(6, "Submit application") }[at] + "</form>"); };
const sites = {
  bamboohr: { url: "https://acme.bamboohr.com/careers/1/apply?s=1", host: /acme\.bamboohr\.com$/, html: late },
  workday: { url: "https://acme.wd1.myworkdayjobs.com/Careers/job/Boston/Analyst_R-100", host: /acme\.wd1\.myworkdayjobs\.com$/, html: () => WORKDAY },
  icims: { url: "https://careers-acme.icims.com/jobs/1001/analyst/job", host: /careers-acme\.icims\.com$/, html: icims, frame: true },
  successfactors: { url: "https://career4.successfactors.com/career?company=acme&career_job_req_id=77", host: /career4\.successfactors\.com$/, html: successfactors },
  ukg: { url: "https://recruiting.ultipro.com/ACM1000ACME/JobBoard/0a1b2c3d-1111-2222-3333-444455556666/OpportunityDetail?opportunityId=9f8e7d6c-1111-2222-3333-444455556666", host: /recruiting\.ultipro\.com$/, html: ukg },
  adp: { url: "https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?cid=acme&jobId=5501", host: /workforcenow\.adp\.com$/, html: adp },
};
module.exports = { sites, box };
