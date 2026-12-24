// Application Autofill: shared floating "Fill this form" button and toast.

(() => {
  const AAF = globalThis.AAF;
  if (!AAF.once("ui")) return;

  // Inside an iframe (a Greenhouse form embedded on a company career page) the frame is as tall as the
  // whole form, so a fixed button would sit off-screen. There the panel is never shown; the popup's
  // "Fill this page" and the keyboard shortcut (Alt+Shift+F) fill the frame instead, and the toolbar
  // badge shows progress.
  const inFrame = window.top !== window;

  // ------------------------------------------------------ floating panel
  let ui;
  function ensureUI() {
    if (ui) return ui;
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;";
    if (inFrame) host.style.display = "none";
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        /* The site's look (jobzeta.com): white, one green button, 12px corners, no pills. The page's own styles stay out. */
        :host{all:initial}
        .wrap{font:16px/1.4 Geist,system-ui,"Segoe UI",sans-serif;letter-spacing:-.01em;display:flex;flex-direction:column;align-items:flex-end;gap:10px;-webkit-font-smoothing:antialiased}
        button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:9px;min-height:46px;background:#0b7442;color:#fff;padding:0 18px 0 12px;border-radius:12px;font-weight:600;white-space:nowrap;box-shadow:0 0 0 1px rgb(255 255 255/.7),0 14px 28px -12px rgb(10 61 38/.6);transition:background-color .18s,transform .12s}
        button:hover{background:#0a6539}
        button:active{transform:translateY(1px)}
        button:focus-visible{outline:2px solid #14231b;outline-offset:3px}
        button[disabled]{opacity:.6;cursor:default}
        .mark{width:24px;height:24px;flex:none}
        .toast{display:none;box-sizing:border-box;max-width:320px;background:#fff;color:#14231b;border:1px solid #dfe9e2;border-radius:18px;padding:14px 18px;font-weight:500;box-shadow:0 24px 48px -20px rgb(10 61 38/.45),0 2px 6px rgb(10 61 38/.08)}
        @media (prefers-reduced-motion:reduce){button{transition:none}}
      </style>
      <div class="wrap"><div class="toast" role="status"></div><button type="button"><svg class="mark" aria-hidden="true" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#111"/><g transform="translate(29.5 22.1)"><path fill="#fff" d="M0 0H11V20.01H0ZM11 20A15.5 14.8 0 0 1 -4.5 34.8H-9.5V25.2H-4.5A4.5 5.2 0 0 0 0 20Z"/><path fill="#18a35a" d="M0 -16H11V-5H0Z"/></g></svg>Fill this form</button></div>`;
    document.documentElement.appendChild(host);
    const btn = root.querySelector("button");
    ui = { host, btn, toast: root.querySelector(".toast") };
    return ui;
  }
  // A press on the button never reaches the page, and is caught here first, at the window. A page that is still starting up
  // (React, on Greenhouse) swallows it on its way down, or draws itself again because of it, taking the button along. And a
  // dialog that closes on any press outside it (YC Work at a Startup's Apply dialog) closed itself.
  let starting = false, held = null, presses = 0, last = null;
  const press = () => {
    presses++;
    if (starting || !ui || ui.btn.disabled) return;
    starting = true;
    Promise.resolve(AAF.fillPage({ fromButton: true })).catch(() => {}).finally(() => (starting = false));
  };
  const ours = (e, el) => !!el && e.composedPath().includes(el);
  for (const type of ["pointerdown", "mousedown", "touchstart", "pointerup", "mouseup", "touchend", "click", "keydown", "keyup"]) window.addEventListener(type, (e) => {
    if (type === "pointerdown") held = e.isTrusted && e.button === 0 && ours(e, ui?.btn) ? { x: e.clientX, y: e.clientY } : null;
    // The button moved, or was drawn again, between down and up: no click comes, and it was pressed all the same.
    if (type === "pointerup" && held && e.isTrusted) {
      const before = presses;
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) <= 10) setTimeout(() => presses === before && press(), 300);
      held = null;
    }
    if (!ours(e, ui?.host)) {
      // The rest of a double click: the button is gone by then, and what is under it on the page was never meant.
      if (last && e.isTrusted && e.timeStamp - last.at < 600 && Math.hypot(e.clientX - last.x, e.clientY - last.y) <= 10) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
      return;
    }
    e.stopImmediatePropagation();
    if (type === "click" && ours(e, ui.btn)) {
      if (e.isTrusted && e.detail) last = { x: e.clientX, y: e.clientY, at: e.timeStamp };
      press();
    }
  }, true);
  window.addEventListener("pointercancel", () => (held = null), true);
  // Where the button sits: floating at the bottom right (the default), or inside an element the adapter names
  // (`buttonSpot()`: { parent, before }), so a click on it counts as inside that element (YC's Apply dialog). It
  // goes back to floating when the spot is gone (the dialog closed and took the button with it).
  const FLOAT = "position:fixed;right:16px;bottom:16px;z-index:2147483647;";
  const INLINE = "position:static;display:inline-flex;align-self:center;margin:0 8px 0 0;z-index:auto;";
  function placeButton(spot) {
    const u = ensureUI();
    if (spot?.parent?.isConnected) {
      const before = spot.before?.parentElement === spot.parent ? spot.before : null;
      if (u.host.parentElement !== spot.parent || (before && u.host.nextSibling !== before)) {
        spot.parent.insertBefore(u.host, before);
        u.host.dataset.aafSpot = "inline";
        AAF.dbg?.("Autofill button placed inside the open dialog (a click there counts as inside it)");
      }
      if (u.host.style.position !== "static") u.host.style.cssText = INLINE + (u.host.style.display === "none" ? "display:none;" : "");
    } else if (u.host.parentElement !== document.documentElement) {
      const hidden = u.host.style.display === "none";
      document.documentElement.appendChild(u.host);
      u.host.style.cssText = FLOAT + (hidden ? "display:none;" : "");
      delete u.host.dataset.aafSpot;
    }
  }
  // Never cover the page's own buttons (Rippling pins its Apply / Submit button at the bottom right, where the floating
  // button sat on top of it). Every portal, the floating spot only: after placing the button, on scroll / resize
  // (throttled) and on main.js's 1.5 s tick, the button's default spot (16 px from the bottom right) is checked against
  // every visible button, link and [role=button] on the page (our own UI excepted). Covering one, the button is raised so
  // its bottom sits 12 px above the highest one it would cover (checked again at the new spot, in case it lands on
  // another); back to 16 px once nothing is covered. Always fully on screen: when raising would push it off the top, it
  // moves left of the element instead, so it never covers what it moved away from. Logged once per element:
  // "Autofill button raised above <text>".
  const GAP = 12, EDGE = 16, TOP_MIN = 8;
  const CLICKABLE = 'button, a[href], [role="button"], input[type="submit"], input[type="button"], input[type="reset"]';
  const raisedLogged = new Set();
  const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const shown = (el, r) => {
    if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0;
  };
  const labelOf = (el) => (el.innerText || el.value || el.getAttribute("aria-label") || el.title || el.tagName.toLowerCase()).replace(/\s+/g, " ").trim().slice(0, 60);
  function avoidOverlap() {
    if (!ui || inFrame || u_inline() || ui.host.style.display === "none") return;
    const btn = ui.btn.getBoundingClientRect();
    const w = btn.width, h = btn.height;
    if (!w || !h) return;
    const at = (bottom, right) => ({ left: innerWidth - right - w, right: innerWidth - right, top: innerHeight - bottom - h, bottom: innerHeight - bottom });
    const els = [...document.querySelectorAll(CLICKABLE)].filter((el) => !ui.host.contains(el)).map((el) => ({ el, r: el.getBoundingClientRect() })).filter((x) => shown(x.el, x.r));
    let bottom = EDGE, right = EDGE, raisedOver = null;
    for (let i = 0; i < 6; i++) {
      const hits = els.filter((x) => overlaps(at(bottom, right), x.r));
      if (!hits.length) break;
      const top = hits.reduce((m, x) => (x.r.top < m.r.top ? x : m));
      const next = Math.round(innerHeight - top.r.top + GAP);
      if (innerHeight - next - h < TOP_MIN) {
        // Raising would leave the screen: sit left of the element at the default height instead.
        bottom = EDGE;
        right = Math.max(EDGE, Math.round(innerWidth - top.r.left + GAP));
        raisedOver = raisedOver || top;
        if (innerWidth - right - w < 0) right = EDGE; // no room either way: the default spot
        break;
      }
      bottom = next;
      raisedOver = raisedOver || top;
    }
    const css = `${bottom}px`, cssR = `${right}px`;
    if (ui.host.style.bottom !== css || ui.host.style.right !== cssR) {
      ui.host.style.bottom = css;
      ui.host.style.right = cssR;
      if (raisedOver) {
        const t = labelOf(raisedOver.el);
        if (!raisedLogged.has(t)) {
          raisedLogged.add(t);
          AAF.dbg?.(`Autofill button raised above ${t} (it would cover it; now ${right === EDGE ? `${bottom}px from the bottom` : `left of it, ${right}px from the right`})`);
        }
      }
    }
  }
  const u_inline = () => ui?.host.dataset.aafSpot === "inline";
  let avoidT = null;
  const avoidSoon = () => {
    if (avoidT) return;
    avoidT = setTimeout(() => {
      avoidT = null;
      avoidOverlap();
    }, 150);
  };
  addEventListener("scroll", avoidSoon, { capture: true, passive: true });
  addEventListener("resize", avoidSoon, { passive: true });
  function toast(html, ms) {
    const u = ensureUI();
    u.toast.innerHTML = html;
    u.toast.style.display = "block";
    clearTimeout(u._t);
    if (ms) u._t = setTimeout(() => (u.toast.style.display = "none"), ms);
  }
  // Show the button only on form pages (the adapter decides what a form page is), never in an iframe.
  function showButton(isForm, spot = null) {
    if (inFrame || (!ui && !AAF.settled())) return;
    if (isForm || ui) placeButton(isForm ? spot : null);
    if (isForm) ensureUI().host.style.display = "";
    else if (ui) ui.host.style.display = "none";
    if (isForm) avoidOverlap();
  }
  // True for elements inside our own floating panel (never typed into or treated as page fields).
  const isOwnUI = (el) => !!ui?.host.contains(el);

  // The progress toast ("Filling…") goes away when the Done toast (shared/donetoast.js) appears.
  const hideToast = () => {
    if (ui) ui.toast.style.display = "none";
  };
  Object.assign(AAF, { ensureUI, toast, hideToast, showButton, isOwnUI });
})();
