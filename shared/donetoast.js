// Application Autofill: the "Done" toast. One self-contained function (globalThis.AAF_DONE_TOAST), used
// three ways:
//   - by the content scripts (shared/main.js) on an ordinary page, and as the fallback inside an iframe;
//   - by background.js, which injects exactly this function into the TOP frame of a tab whose form is an
//     embedded iframe (Greenhouse / Lever / Gem / iCIMS on a company site), with chrome.scripting and the
//     activeTab grant from the popup / Alt+Shift+F. Nothing else is ever injected into the top page.
// It must not use anything outside itself (chrome.scripting serializes the function).
//
// data: { filled, kept, needs, blue, site, note, action, traps, honesty, honestyOpen, stopped, files: [{ what, unsure }], boxes, attached }
//       (needs counts honestyOpen too, and `boxes`, the outlined boxes of the files that didn't attach)
// opts: { onShow } goes to the first field left for the person, false when none is (without it, the background asks the
//                  frame that filled);
//       { frame }  inside an iframe: placed in the part of the iframe that is visible on screen (an embedded
//                  form's iframe is as tall as the form, so a fixed toast would sit far below the fold).
// Stays 15 s (45 s with a question left, a button, a note or a red warning), or until closed.

(() => {
  if (globalThis.AAF_DONE_TOAST) return;
  globalThis.AAF_DONE_TOAST = function showDoneToast(data, opts = {}) {
    const ID = "aaf-done-toast";
    const old = document.getElementById(ID);
    old?.__aafClose?.();
    old?.remove();
    document.getElementById("aaf-progress")?.remove(); // the "Autofilling…" panel gives way to this toast
    const host = document.createElement("div");
    host.id = ID;
    host.style.cssText = `position:fixed;top:${document.querySelector("[data-jobzeta-form]") ? 92 : 16}px;right:16px;z-index:2147483647;`;
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host{all:initial}
        .box{position:relative;font:16px/1.4 Geist,system-ui,"Segoe UI",sans-serif;width:320px;max-width:calc(100vw - 32px);box-sizing:border-box;background:#fff;color:#14231b;border:1px solid #dfe9e2;box-shadow:0 30px 60px -28px rgb(10 61 38/.5),0 2px 6px rgb(10 61 38/.08);letter-spacing:-.01em;-webkit-font-smoothing:antialiased;border-radius:22px;padding:20px 22px 22px;display:grid;gap:8px;animation:in .26s cubic-bezier(.22,.7,.25,1)}
        @keyframes in{from{opacity:0;transform:translateY(-8px)}}
        .head{font-weight:700;font-size:21px;line-height:1.15;letter-spacing:-.03em;color:#0b7442;padding-right:32px}
        .mut{color:#4d5b53}
        .note{color:#4d5b53;font-size:15px}
        .row{display:flex;align-items:center;gap:10px;font-weight:500}
        .row i{flex:none;box-sizing:border-box;width:22px;height:14px;border-radius:5px;border:2px solid}
        .x{all:unset;position:absolute;top:12px;right:12px;width:36px;height:36px;display:grid;place-items:center;border-radius:10px;cursor:pointer;color:#4d5b53}
        .x:hover{background:#f1f6f2;color:#14231b}
        .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
        .act{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex:1 1 auto;min-height:44px;padding:0 16px;border:1px solid #bfd2c6;border-radius:12px;background:#fff;color:#14231b;font-weight:600;white-space:nowrap}
        .act:hover{background:#f1f6f2}
        .act.main{background:#0b7442;border-color:#0b7442;color:#fff}
        .act.main:hover{background:#0a6539}
        .act:focus-visible,.x:focus-visible{outline:2px solid #14231b;outline-offset:2px}
        .small{padding:14px 18px 16px;gap:4px}
        .small .head{font-size:18px}
        .small>:not(.head,.acts,.x),.small .act:not(.main){display:none}
        @media (prefers-reduced-motion:reduce){.box{animation:none}}
      </style>
      <div class="box" role="status"><button type="button" class="x" title="Close" aria-label="Close"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l10 10M13 3L3 13"/></svg></button></div>`;
    const box = root.querySelector(".box");
    // `edge`: the outline those fields have on the page (shared/highlights.js), as [style, color].
    const line = (text, edge, cls) => {
      const d = document.createElement("div");
      d.className = edge ? "row" : cls;
      if (edge) {
        const key = document.createElement("i");
        key.style.borderStyle = edge[0];
        key.style.borderColor = edge[1];
        d.appendChild(key);
      }
      d.appendChild(document.createTextNode(text));
      box.appendChild(d);
    };
    let io = null;
    let marks = null;
    let replace = null; // in a frame: puts the message in its spot again
    let acts = null;
    const button = (text, main, onClick) => {
      if (!acts) { acts = document.createElement("div"); acts.className = "acts"; }
      const b = document.createElement("button");
      b.type = "button";
      b.className = main ? "act main" : "act";
      b.textContent = text;
      b.addEventListener("click", onClick);
      acts.appendChild(b);
    };
    const n = (v) => Number(v) || 0;
    const attached = data.attached || []; // stopped: these files, apart from the answers
    const total = Math.max(0, n(data.filled) + n(data.kept) - attached.length), many = (k, one, more) => `${k} ${k === 1 ? one : more}`;
    const head = document.createElement("div");
    head.className = "head";
    if (!total) head.style.color = "#14231b"; // green is for something done
    head.textContent = data.stopped ? (total ? `Stopped. ${many(total, "answer", "answers")} filled so far` : "Stopped. No answers filled") : total ? `${many(total, "answer", "answers")} filled` : "Nothing to fill on this page";
    box.appendChild(head);
    if (attached.length) line(`Your ${attached.join(" and ")} ${attached.length > 1 ? "are" : "is"} attached.`, null, "mut");
    if (total || attached.length) line("Check the form, then finish it yourself.", null, "mut");
    const files = data.files || [], asks = Math.max(0, n(data.needs) - n(data.boxes));
    for (const f of files) line(f.unsure ? `Your ${f.what} may not have attached: check it` : `Your ${f.what} didn’t attach: add it yourself`, ["dashed", "#b98a2f"]);
    if (asks) line(`${many(asks, "question needs", "questions need")} you`, ["dashed", "#b98a2f"]);
    if (n(data.blue)) line(`${many(n(data.blue), "answer", "answers")} worth a second look`, ["solid", "#6477e0"]);
    if (n(data.optional)) line(`${many(n(data.optional), "optional question", "optional questions")} left blank`, ["dotted", "#7d9487"]);
    if (n(data.honesty) && n(data.honestyOpen) === n(data.honesty)) line(asks === 1 ? "It’s about using AI" : `${n(data.honesty)} of them about using AI`, ["solid", "#b42329"]);
    else if (n(data.honesty)) line(`${many(n(data.honesty), "question", "questions")} about using AI: answer yourself`, ["solid", "#b42329"]);
    if (n(data.traps)) line(`${many(n(data.traps), "hidden test question", "hidden test questions")}: leave blank`, ["solid", "#b42329"]);
    if (data.note) line(data.note, null, "note");
    if (n(data.needs)) {
      button(n(data.needs) === 1 ? (asks ? "Show the question" : "Show me where") : "Show the first one", true, (e) => {
        if (opts.onShow) {
          if (!opts.onShow()) return close(); // all answered
        } else
          try {
            chrome.runtime.sendMessage({ type: "SCROLL_NEEDS" }).then((r) => r?.left === false && close(), () => {});
          } catch {}
        // Out of the way of the question it shows.
        box.classList.add("small");
        replace?.();
        e.currentTarget.textContent = "Show what’s left";
      });
    }
    // A follow-up ("Add to my profile"), only where the content script shows the toast itself.
    if (data.action && typeof opts.onAction === "function") {
      button(data.action, !n(data.needs), () => {
        host.remove();
        opts.onAction();
      });
    }
    if (acts) box.appendChild(acts);
    const close = () => {
      io?.disconnect();
      marks?.remove();
      host.remove();
    };
    host.__aafClose = close;
    root.querySelector(".x").addEventListener("click", close);
    // Counted from when it can be seen: a form filled in a background tab still has its message when they get there.
    // Stays while the pointer or the keyboard is on it.
    const wait = files.length || n(data.needs) || data.action || data.note || n(data.traps) || n(data.honesty) ? 45000 : 15000;
    let timer = 0;
    const closeLater = () => {
      clearTimeout(timer);
      timer = setTimeout(() => (box.matches(":hover, :focus-within") ? closeLater() : close()), wait);
    };
    if (!document.hidden) closeLater();
    else document.addEventListener("visibilitychange", closeLater, { once: true });
    (document.body || document.documentElement).appendChild(host);
    // Inside an iframe: the part of the frame that is on screen. An iframe can't read the page's scroll
    // position, but IntersectionObserver reports its elements against the top-level viewport, so a column
    // of invisible 1px markers (one every 100 px) tells which band of this document is visible; the toast
    // sits near the top of that band and follows it as the page scrolls.
    if (opts.frame && typeof IntersectionObserver === "function") {
      host.style.position = "absolute";
      host.style.top = `${Math.round((document.scrollingElement || document.documentElement).scrollTop + 16)}px`;
      const docH = Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0);
      marks = document.createElement("div");
      marks.setAttribute("aria-hidden", "true");
      marks.style.cssText = "position:absolute;left:0;top:0;width:1px;height:0;pointer-events:none;visibility:hidden;";
      const seen = new Set();
      for (let y = 0; y < docH; y += 100) {
        const m = document.createElement("div");
        m.style.cssText = `position:absolute;left:0;top:${y}px;width:1px;height:1px;`;
        m.dataset.y = String(y);
        marks.appendChild(m);
      }
      (document.body || document.documentElement).appendChild(marks);
      // The company's own page can have a header (or a cookie bar) fixed over the frame, which nothing in here can see. Chrome
      // can tell that something overlaps the frame, not where: then the message sits mid-screen, or lower once it's small.
      let covered = false, wait = 0;
      const place = () => {
        if (!seen.size) return;
        const top = Math.min(...seen), height = Math.max(...seen) + 50 - top, small = !!host.shadowRoot.querySelector(".small");
        host.style.top = `${Math.round(top + (covered ? Math.max(16, height * (small ? 0.65 : 0.5) - host.offsetHeight / 2) : 16))}px`;
      };
      const cover = new IntersectionObserver((entries) => {
        const e = entries[entries.length - 1];
        clearTimeout(wait); // its first answer is always "covered"; the real one follows within 200 ms
        if (e.isIntersecting && e.isVisible === false) wait = setTimeout(() => ((covered = true), cover.disconnect(), place()), 400);
      }, { trackVisibility: true, delay: 100 });
      const bands = new IntersectionObserver((entries) => {
        for (const e of entries) (e.isIntersecting ? seen.add : seen.delete).call(seen, Number(e.target.dataset.y));
        place();
      });
      for (const m of marks.children) bands.observe(m);
      cover.observe(host);
      replace = place;
      io = { disconnect: () => (bands.disconnect(), cover.disconnect()) };
    }
    return true;
  };

  // The "Autofilling… <step>" panel with a Stop button, shown while a fill runs, in the toast's spot (top
  // right). Self-contained like the toast: background.js injects exactly this function into the TOP frame of
  // an embedded form's tab. data: { step } (update) | { done: true } (remove). opts: { onStop } (the content
  // script's own stop; without it, Stop asks the background, which stops the fill in every frame of the
  // tab); { frame } (inside an iframe: in the part of the frame that's on screen, like the toast).
  globalThis.AAF_PROGRESS_PANEL = function progressPanel(data, opts = {}) {
    const ID = "aaf-progress";
    let host = document.getElementById(ID);
    if (data && data.done) {
      if (host) {
        host.__aafIO?.disconnect();
        host.__aafMarks?.remove();
        host.remove();
      }
      return true;
    }
    if (!host) {
      // The last fill's message makes way.
      const old = document.getElementById("aaf-done-toast");
      old?.__aafClose?.();
      old?.remove();
      host = document.createElement("div");
      host.id = ID;
      host.style.cssText = `position:fixed;top:${document.querySelector("[data-jobzeta-form]") ? 92 : 16}px;right:16px;z-index:2147483647;`;
      const root = host.attachShadow({ mode: "open" });
      root.innerHTML = `
        <style>
          :host{all:initial}
          .box{font:16px/1.4 Geist,system-ui,"Segoe UI",sans-serif;display:flex;align-items:center;gap:14px;box-sizing:border-box;width:320px;max-width:calc(100vw - 32px);background:#fff;color:#14231b;border:1px solid #dfe9e2;box-shadow:0 30px 60px -28px rgb(10 61 38/.5),0 2px 6px rgb(10 61 38/.08);letter-spacing:-.01em;-webkit-font-smoothing:antialiased;border-radius:22px;padding:14px 14px 14px 20px;animation:in .26s cubic-bezier(.22,.7,.25,1)}
          @keyframes in{from{opacity:0;transform:translateY(-8px)}}
          .spin{box-sizing:border-box;width:20px;height:20px;border-radius:50%;border:3px solid #cfe9da;border-top-color:#0b7442;animation:r 1.1s linear infinite;flex:none}
          @keyframes r{to{transform:rotate(360deg)}}
          .t{flex:1;min-width:0}
          b{display:block;font-weight:700;letter-spacing:-.02em}
          .step{display:block;color:#4d5b53;font-size:15px;overflow-wrap:anywhere}
          .note{color:#7d4a05;font-size:15px}
          button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border:1px solid #bfd2c6;border-radius:12px;background:#fff;color:#14231b;font-weight:600;flex:none}
          button:hover{background:#f1f6f2}
          button:focus-visible{outline:2px solid #14231b;outline-offset:2px}
          button[disabled]{opacity:.6;cursor:default}
          @media (prefers-reduced-motion:reduce){.box{animation:none}.spin{animation-duration:4s}}
        </style>
        <div class="box"><span class="spin"></span><div class="t"><b>Filling the form…</b><span class="step"></span><div class="note"></div></div><button type="button" class="stop" title="Stop the autofill (fields already filled stay as they are)">Stop</button></div>`;
      const stop = root.querySelector(".stop");
      stop.addEventListener("click", () => {
        stop.disabled = true;
        stop.textContent = "Stopping…";
        if (typeof host.__aafStop === "function") host.__aafStop();
        else
          try {
            chrome.runtime.sendMessage({ type: "STOP_FILL" });
          } catch {}
      });
      (document.body || document.documentElement).appendChild(host);
      if (opts.frame && typeof IntersectionObserver === "function") {
        host.style.position = "absolute";
        host.style.top = `${Math.round((document.scrollingElement || document.documentElement).scrollTop + 16)}px`;
        const docH = Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0);
        const marks = document.createElement("div");
        marks.setAttribute("aria-hidden", "true");
        marks.style.cssText = "position:absolute;left:0;top:0;width:1px;height:0;pointer-events:none;visibility:hidden;";
        const seen = new Set();
        for (let y = 0; y < docH; y += 100) {
          const m = document.createElement("div");
          m.style.cssText = `position:absolute;left:0;top:${y}px;width:1px;height:1px;`;
          m.dataset.y = String(y);
          marks.appendChild(m);
        }
        (document.body || document.documentElement).appendChild(marks);
        // The company's own page can have a header (or a cookie bar) fixed over the frame, which nothing in here can see. Chrome
        // can tell that something overlaps the frame, not where: then the message sits mid-screen, or lower once it's small.
        let covered = false, wait = 0;
        const place = () => {
          if (!seen.size) return;
          const top = Math.min(...seen), height = Math.max(...seen) + 50 - top, small = !!host.shadowRoot.querySelector(".small");
          host.style.top = `${Math.round(top + (covered ? Math.max(16, height * (small ? 0.65 : 0.5) - host.offsetHeight / 2) : 16))}px`;
        };
        const cover = new IntersectionObserver((entries) => {
          const e = entries[entries.length - 1];
          clearTimeout(wait); // its first answer is always "covered"; the real one follows within 200 ms
          if (e.isIntersecting && e.isVisible === false) wait = setTimeout(() => ((covered = true), cover.disconnect(), place()), 400);
        }, { trackVisibility: true, delay: 100 });
        let first = true;
        const whole = new IntersectionObserver(([e]) => {
          whole.disconnect();
          if (e.intersectionRatio < 0.99) host.scrollIntoView({ block: "center" });
        }, { threshold: [0, 0.99, 1] });
        const bands = new IntersectionObserver((entries) => {
          for (const e of entries) (e.isIntersecting ? seen.add : seen.delete).call(seen, Number(e.target.dataset.y));
          place();
          if (!first) return;
          first = false;
          // The form starts below the fold, or only just above it: bring all of this into view, with its Stop button. Once.
          whole.observe(host);
        });
        for (const m of marks.children) bands.observe(m);
        cover.observe(host);
        host.__aafIO = { disconnect: () => (bands.disconnect(), cover.disconnect(), whole.disconnect()) };
        host.__aafMarks = marks;
      }
    }
    if (opts.onStop) host.__aafStop = opts.onStop;
    host.shadowRoot.querySelector(".step").textContent = (data && data.step) || "";
    host.shadowRoot.querySelector(".note").textContent = (data && data.note) || "";
    return true;
  };
})();
