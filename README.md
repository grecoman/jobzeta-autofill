# Jobzeta Autofill (beta)

A Chrome extension that fills in job application forms with your [Jobzeta](https://jobzeta.com) details and the resume for
that job. **You check the answers, and nothing is submitted until you press Submit.** It never creates accounts, types
passwords or solves CAPTCHAs, and it's built to leave anything that asks you to agree, consent or certify for you to answer. Questions it can't answer from your saved details get a dashed amber outline for you.

It's a beta: it can miss a question or pick a wrong option, so read the form before you send it. Found a problem? Open an
issue, or write to help@jobzeta.com. Please leave personal details out of issues.

## How it works
1. Choose **Autofill** on a job at Jobzeta, or open an application form and press the button on the page (Alt+Shift+F).
   If the posting hides its form behind its own Apply button, that button is pressed for you.
   From a job at Jobzeta, the form opens in a background tab and you answer, check and submit it on the Jobzeta page: each
   answer goes into the real form, and your Next or Submit there presses the form's own button, once per press. It never
   presses either one unless you do. Anything that has to be done on the employer's page (a CAPTCHA, a sign-in, an extra
   file) brings that page forward.
2. The extension asks jobzeta.com for your details, using the sign-in already in your browser, and fills the form.
   From Jobzeta you can also fill several saved roles at once: each opens in a background tab, one after another, and a
   notification tells you when a form needs you.
3. You answer what's left, check it and submit. On a form with several steps you press Next, and the new step fills too.
   When the site confirms it, the job is marked as applied on Jobzeta.

If a site wants a sign-in or a new account first, you do that on its page. The fill then carries on by itself (for up to an
hour), and Jobzeta comes back to the front.

**Works on, tested most:** Greenhouse, Lever, Workable, Paylocity, JazzHR, Jobvite and BambooHR.
**Works on, newer:** Workday, iCIMS, Ashby, Rippling, Gem, Oracle, SuccessFactors, UKG, Recruitee, Breezy, Eightfold,
SmartRecruiters, Teamtailor, Pinpoint, Dayforce and ADP. These have had little or no testing on real forms past sign-up, so
expect more left to do, and please report what goes wrong.

Some employers keep a SuccessFactors, Eightfold, Recruitee or Pinpoint form on their own address (careers.example.com). When you
apply to one from Jobzeta, Chrome asks whether Autofill may work on that one site. It runs there only in tabs opened from
Jobzeta, and you can take the permission back in Chrome's extension settings.

## Your data
Your details come from jobzeta.com when a fill starts and stay in the browser's memory until you close it; they're never
written to disk. The extension talks to jobzeta.com only: no analytics, no ads. It sends the address of the page
you're filling, the id of the Jobzeta role, and the wording and choices of questions your details don't answer directly (not
what you typed at that point). Jobzeta uses an AI model to match those questions to your details; each such answer is outlined for you to check. When you press Submit or Next, answers
you gave yourself to questions it had left open are saved in your Jobzeta account for the next form that asks the same. You can
delete them on your profile. More: [jobzeta.com/privacy](https://jobzeta.com/privacy#autofill).

## Develop
No build step and no dependencies. In `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick this
folder.

| | |
|---|---|
| `background.js` | starts fills, remembers which job a tab was opened for |
| `jobzeta.js` | everything exchanged with jobzeta.com |
| `shared/site.js` | the messages a jobzeta.com page can exchange with the extension |
| `shared/mirror.js` | showing a form on the Jobzeta page, and putting the applicant's answers and presses into it |
| `shared/form.js`, `profile.js`, `main.js` | reading a form, choosing answers, running the fill |
| `shared/submitted.js` | noticing that you submitted |
| `adapters/` | what's particular to each application system |

    node --test tests/*.test.js                          # no browser needed
    node tests/golden.js                                 # 148 made-up forms, compared with tests/golden.json
    node tests/e2e.js                                    # the real extension, from Jobzeta to "applied"
    node tests/frame.js                                  # messages in a form embedded in a company's page
    node tests/start.js                                  # a page that starts over when it finds our button too early
    node tests/history.js                                # a form that already lists your jobs and schools
    node tools/pictures.js --states=<folder>             # the store pictures, and every message to look over
    node tools/build.js                                  # the zip for the Chrome Web Store
    node tools/build.js --origin=http://localhost:3000   # dist/dev, for a local Jobzeta

The browser tests need `playwright-core` (set `PLAYWRIGHT_CORE` to its folder if it isn't installed here). They use made-up
people and never contact a real employer. After changing what a form gets, look at each difference `golden.js` prints, then
record it with `--write`.

## License
GPL-3.0 (`LICENSE`). Built from [Application Autofill](https://github.com/nusyislam/application-autofill) by Nusaybah Islam
(MIT, `LICENSES/`) and the site readers of [Autograph](https://github.com/tonybolivar/autograph) by tonybolivar (GPL-3.0,
`vendor/autograph/`). Neither project, nor any application system named here, is affiliated with Jobzeta.
