# Chrome Web Store listing

**Name:** Jobzeta Autofill (Beta)  ·  **Category:** Workflow & Planning  ·  **Language:** English

**Summary (max 132 characters):** the manifest's `description`.

**Description** (never list the hiring systems here: the store rejected 0.3.2 for that on review, as keyword spam)

Fill in job applications with the details and tailored resume you saved on Jobzeta. You check the answers, and nothing
is submitted until you press Submit.

- Fills your contact details, work history, education, links and common questions
- Attaches the resume and cover letter you made for that job on Jobzeta
- Shows you the questions that need you, on Jobzeta, while the employer's form fills in a background tab
- Fills several saved roles one after another, and notifies you when a form needs an answer
- Marks the job as applied on Jobzeta after you submit

Works on the application forms of more than 20 hiring systems. The full list is at jobzeta.com/autofill. Some have had little
testing on real forms, so expect to do more yourself there.

It never submits an application unless you press Submit, and never creates an account or types a password for you. It is designed to leave signatures and "I agree" or
"I certify" questions for you to answer. Your details stay in your browser's memory
and are cleared when you close it. No ads, no analytics. The code is open source.

This is a beta. It can miss a question or choose a wrong option, so read each form before you send it. You need a Jobzeta
account.

**Single purpose:** Fills in job application forms with the applicant's own saved Jobzeta details, for them to review and submit.

**Why each permission**
- `storage`: holds the applicant's details in memory during a session, and the ids of submitted jobs not yet recorded.
- `activeTab`, `scripting`: fill the tab the applicant asks for when it was open before the extension was installed, and show
  the progress message around a form embedded in a company's page.
- `alarms`: moves on when a form takes too long, so one page can't hold up the rest.
- `notifications`: tells the applicant when a form in another tab needs their answer or is ready to check.
- Host access, application sites: read the form's questions, fill them in, and press its Next or Submit when the applicant presses it on Jobzeta.
- Optional host access (`https://*/*`, never asked for as a whole): some employers keep their application form on their own address.
  When the applicant applies to one, the extension asks for that single site, from their click, and works there only in tabs
  opened from Jobzeta.
- Host access, jobzeta.com: get the applicant's details with their sign-in, show the open form's questions there
  for the applicant to answer, and mark a submitted job as applied.
- Remote code: none.

**Data use form:** personally identifiable information, authentication information (uses the Jobzeta sign-in cookie; never
reads it), website content (form questions: shown on the applicant's Jobzeta page; the wording of ones left blank, and the answers
the applicant gives them, are sent to jobzeta.com). Not sold, not used for anything unrelated, not used
for creditworthiness.

**Privacy policy:** https://jobzeta.com/privacy#autofill  ·  **Support:** help@jobzeta.com

**Pictures** (made-up person and company; redraw with `node tools/pictures.js`): `1-filled.png` and `2-button.png` at 1280x800, and the
`tile-440x280.png` tile. A third, of the job page's Apply with Autofill, can be added once the new site is live.
