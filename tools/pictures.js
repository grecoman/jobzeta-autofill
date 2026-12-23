// node tools/pictures.js [--states=dir] : the Chrome Web Store pictures (store/*.png), drawn with the extension's own panels on a
// made-up form. --states also saves every message it can show, to look over after a design change. Nothing leaves this computer.
const fs = require("fs"), path = require("path"); const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const root = path.join(__dirname, ".."), read = (f) => fs.readFileSync(path.join(root, f), "utf8"), states = (process.argv.find((a) => a.startsWith("--states=")) || "").slice(9), out = path.join(root, "store");
const FONT = 'Geist,system-ui,"Segoe UI",sans-serif', icon = `data:image/svg+xml;base64,${fs.readFileSync(path.join(root, "icons/icon.svg")).toString("base64")}`;
const hills = (css) => `<svg aria-hidden="true" viewBox="0 0 300 179" preserveAspectRatio="none" style="position:absolute;left:0;bottom:0;width:100%;${css}">${["M0 62C50 20 112 24 168 56S262 78 300 44V180H0Z;.945 .05 100", "M0 92C52 62 104 70 164 92S254 106 300 78V180H0Z;.925 .05 126", "M0 120C44 102 112 102 172 126S262 134 300 116V180H0Z;.905 .05 152", "M0 152C58 130 122 138 182 154S262 160 300 146V180H0Z;.885 .05 178"].map((x) => x.split(";")).map(([d, c]) => `<path d="${d}" fill="oklch(${c})"/>`).join("")}</svg>`;
const field = (id, label, value) => `<div id="${id}"><label>${label}</label><div class="in">${value}</div></div>`;
const form = `<!doctype html><meta charset="utf-8"><title>Example Company</title><style>*{box-sizing:border-box}body{margin:0;font:16px/1.4 system-ui,"Segoe UI",sans-serif;color:#222;background:#fff}main{width:min(620px,100% - 32px);margin:0 0 0 max(16px,calc(50vw - 480px));padding:44px 0}h1{font-size:28px;margin:0}h1+p{margin:4px 0 26px;color:#666}main>div{margin:0 0 20px}label{display:block;margin-bottom:6px;font-weight:600;font-size:15px}.in{border:1px solid #c8c8c8;border-radius:6px;min-height:44px;padding:10px 12px}#why .in{min-height:92px}.send{display:inline-block;background:#333;color:#fff;border-radius:6px;padding:12px 22px;font-weight:600}</style>
<main><h1>Data Analyst</h1><p>Example Company</p>${field("name", "Full name", "Sam Example")}${field("email", "Email", "sam@example.com")}${field("resume", "Resume", "Sam-Example-Resume-Data-Analyst.pdf")}${field("notice", "When could you start?", "In two weeks")}${field("why", "Why do you want to work here?", "")}<span class="send">Submit application</span></main>`;

(async () => {
  const b = await chromium.launch({ channel: "chromium", headless: true });
  const open = async (html, width, height, opts = {}) => { const p = await b.newPage({ viewport: { width, height }, reducedMotion: "reduce", ...opts }); await p.setContent(html); return p; };
  const panels = async (p) => { await p.evaluate(() => { window.AAF = { once: () => true, handled() {}, fillPage() {} }; }); for (const f of ["shared/highlights.js", "shared/ui.js", "shared/donetoast.js"]) await p.addScriptTag({ content: read(f) }); };
  const save = async (p, file) => { await p.screenshot({ path: file }); await p.close(); };
  const popup = (html = read("popup.html")) => html.replace("icons/icon48.png", icon).replace(/<script.*<\/script>/, "");
  const marks = (p) => p.evaluate(() => { const at = (id) => ({ c: document.getElementById(id) }); AAF.mark(at("why"), "needs"); AAF.mark(at("notice"), "review"); });

  let p = await open(form, 1280, 800); await panels(p); await marks(p);
  await p.evaluate(() => AAF_DONE_TOAST({ filled: 11, needs: 1, blue: 1 }, { onShow: AAF.showNeeds })); await save(p, path.join(out, "1-filled.png"));
  p = await open(form.replace("Sam Example<", "<").replace("sam@example.com", "").replace("Sam-Example-Resume-Data-Analyst.pdf", "").replace("In two weeks", ""), 1280, 800); await panels(p); await p.evaluate(() => AAF.showButton(true)); await save(p, path.join(out, "2-button.png"));
  const words = `<h2 style="margin:0;font-weight:600;letter-spacing:-.045em;line-height:1.02;color:#4b8b6b">Stop retyping your<b style="display:block;font-weight:700;color:#0b7442">resume into forms.</b></h2>`;
  p = await open(`<!doctype html><meta charset="utf-8"><body style="margin:0;height:280px;position:relative;overflow:hidden;background:#fff;font-family:${FONT.replaceAll('"', "'")}">${hills("height:150px")}<div style="position:relative;padding:34px 30px;font-size:26px"><img src="${icon}" width="52" height="52" alt="" style="display:block;margin-bottom:18px"><div style="font-size:25px">${words}</div></div>`, 440, 280); await save(p, path.join(out, "tile-440x280.png"));

  if (states) {
    fs.mkdirSync(states, { recursive: true });
    const show = async (name, fn, width = 760, height = 460) => { const p = await open(form, width, height); await panels(p); await p.evaluate(fn); await save(p, path.join(states, name + ".png")); };
    await show("progress", () => AAF_PROGRESS_PANEL({ step: "Looking for follow-up questions" }));
    await show("progress-note", () => AAF_PROGRESS_PANEL({ step: "Questions 4/12", note: "Paused. Come back to this tab to go on." }));
    await show("everything", () => AAF_DONE_TOAST({ filled: 14, kept: 2, needs: 3, blue: 2, optional: 4, honesty: 1, traps: 1, note: "Used your standard resume: this job isn't in your saved jobs on Jobzeta.", action: "Add to my profile" }, { onShow: AAF.showNeeds, onAction() {} }));
    await show("clean", () => AAF_DONE_TOAST({ filled: 16 }, { onShow: AAF.showNeeds }));
    await show("stopped", () => AAF_DONE_TOAST({ filled: 1, stopped: true }, { onShow: AAF.showNeeds }));
    await show("nothing", () => AAF_DONE_TOAST({ filled: 0 }, { onShow: AAF.showNeeds }));
    await show("narrow", () => AAF_DONE_TOAST({ filled: 9, needs: 2, action: "Add to my profile" }, { onShow: AAF.showNeeds, onAction() {} }), 320, 520);
    await show("message", () => { AAF.showButton(true); AAF.toast("Press <b>Apply</b> on this page. Autofill starts when the form opens."); });
    for (const colorScheme of ["light", "dark"]) for (const [name, edit] of [["", (h) => h], ["-done", (h) => h.replace('role="status"></div>', 'role="status">12 filled. 2 need your answer.</div>').replace('id="key" hidden', 'id="key"')], ["-signin", (h) => h.replace('id="status" role="status"></div>', 'id="status" class="warn" role="status">Sign in to Jobzeta first, then try again.</div>').replace('target="_blank" hidden></a>', 'target="_blank" href="#">Sign in to Jobzeta</a>')], ["-running", (h) => h.replace('<button id="fill">Fill this form', '<button id="fill" class="stop">Stop').replace('role="status"></div>', 'role="status">Filling…</div>')]]) {
      const p = await open(popup(edit(read("popup.html"))), 340, 300, { colorScheme }); await p.screenshot({ path: path.join(states, `popup-${colorScheme}${name}.png`), fullPage: true }); await p.close(); }
  }
  await b.close(); console.log("store/: 1-filled.png, 2-button.png, tile-440x280.png" + (states ? `; states in ${states}` : ""));
})();
