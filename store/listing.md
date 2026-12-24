# Chrome Web Store listing

**Name:** Jobzeta Autofill (Beta)  ·  **Category:** Workflow & Planning  ·  **Language:** English

**Summary (max 132 characters):** the manifest's `description`.

**Description**

Fill in job applications with the details and tailored resume you saved on Jobzeta. You check every answer and submit it
yourself.

- Fills your contact details, work history, education, links and common questions
- Attaches the resume and cover letter you made for that job on Jobzeta
- Outlines the questions that need you, so you can see what's left
- Fills several saved roles one after another, and notifies you when a form needs an answer
- Marks the job as applied on Jobzeta after you submit

Works on application forms from Greenhouse, Lever, Workable, Paylocity, JazzHR, Jobvite, BambooHR, Workday, iCIMS, Ashby, Rippling,
Oracle, SuccessFactors, SmartRecruiters, UKG, ADP, Dayforce, Eightfold, Pinpoint, Recruitee, Breezy, Teamtailor and Gem. Newer
ones, such as Workday, have had little testing on real forms, so expect to do more yourself.

It never submits an application, creates an account or types a password for you. It is designed to leave signatures and "I agree" or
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
- Host access, application sites: read the form's questions and fill them in.
- Host access, jobzeta.com: get the applicant's details with their sign-in, and mark a submitted job as applied.
- Remote code: none.

**Data use form:** personally identifiable information, authentication information (uses the Jobzeta sign-in cookie; never
reads it), website content (form questions, processed on the device only). Not sold, not used for anything unrelated, not used
for creditworthiness.

**Privacy policy:** https://jobzeta.com/privacy#autofill  ·  **Support:** help@jobzeta.com

**Pictures** (made-up person and company; redraw with `node tools/pictures.js`): `1-filled.png` and `2-button.png` at 1280x800, and the
`tile-440x280.png` tile. A third, of the job page's Apply with Autofill, can be added once the new site is live.
