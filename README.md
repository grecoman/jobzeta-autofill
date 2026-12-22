# Jobzeta Autofill

A Chrome extension that fills job application forms with your [Jobzeta](https://jobzeta.com) details and the resume for
that job. You review every answer and submit it yourself: it never clicks Submit or Next, creates accounts, types
passwords or solves CAPTCHAs. Questions it can't answer from your saved details are outlined in yellow for you.

- **Where:** Workday, Greenhouse, Ashby, Lever, Gem, iCIMS, Rippling, Workable (`adapters/`), and through
  `adapters/bridge.js` Oracle, SuccessFactors, Paylocity, UKG, BambooHR, Recruitee, Jobvite, Breezy, Eightfold,
  SmartRecruiters, Teamtailor, Pinpoint, JazzHR, Dayforce and ADP.
- **Data:** pressing Fill sends the page's address to jobzeta.com, which replies with your details and resume
  (`jobzeta.js`). They're kept in the extension's storage and replaced at every fill. Nothing is sent before you press Fill.
- **AI answers and answer learning are off.** The engine supports both; neither has a Jobzeta review screen yet.

## Develop
No build step: open `chrome://extensions`, turn on Developer mode, **Load unpacked**, pick this folder.
`node tools/bridge-manifest.js` rewrites the bridge's hosts in `manifest.json`.

    node --test tests/jobzeta.test.js     # the Jobzeta connection
    node tests/fixtures.js                # the form engine's regression pages (needs playwright-core)

## License
GPL-3.0 (`LICENSE`). Built from [Application Autofill](https://github.com/nusyislam/application-autofill) by Nusaybah Islam
(MIT, `LICENSES/`) and site adapters from [Autograph](https://github.com/tonybolivar/autograph) by tonybolivar (GPL-3.0,
`vendor/autograph/`). Not affiliated with those projects or with the application systems named above.
