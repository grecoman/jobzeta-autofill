// Application Autofill: shared field highlights (solid periwinkle = auto-filled, double-check; dashed amber = needs
// you, as on jobzeta.com/autofill; the line style tells them apart without the color; red = possible AI-detection trap, leave it blank).

(() => {
  const AAF = globalThis.AAF;
  if (!AAF.once("highlights")) return;

  // ------------------------------------------------------------ highlights
  const COLORS = { needs: "#b98a2f", optional: "#7d9487", ai: "#6477e0", review: "#6477e0", trap: "#b42329", honesty: "#b42329" };
  const TITLES = {
    needs: "Jobzeta Autofill: answer this one yourself",
    optional: "Jobzeta Autofill: optional, left blank",
    trap: "Jobzeta Autofill: possible AI-detection trap, leave it blank",
    honesty: "Jobzeta Autofill: a question about using AI / tools on this application, answer it yourself",
  };
  // Still the person's to answer: "needs", and a required question about using AI that is blank (AAF.lastLook).
  AAF.OPEN = '[data-wdaf="needs"], [data-wdaf="honesty"][data-wdaf-must]';
  function mark(f, kind) {
    AAF.handled?.(f);
    const c = f.c;
    c.dataset.wdaf = kind;
    c.style.outline = kind === "optional" ? `1px dotted ${COLORS[kind]}` : `2px ${kind === "needs" ? "dashed" : "solid"} ${COLORS[kind]}`;
    c.style.outlineOffset = "4px";
    c.style.borderRadius = "10px";
    c.title = TITLES[kind] || "Jobzeta Autofill: filled automatically, double-check it";
  }
  function unmark(c) {
    delete c.dataset.wdaf;
    delete c.dataset.wdafMust;
    c.style.outline = "";
    c.style.outlineOffset = "";
    c.style.borderRadius = "";
    c.title = "";
  }
  const clearMarks = () => document.querySelectorAll("[data-wdaf]").forEach(unmark);

  // The first question left for the person: on screen, with the keyboard in it. False when none is left.
  const INPUT = 'input:not([type="hidden"]):not([disabled]), textarea, select, [role="combobox"], button, [tabindex="0"]';
  function showNeeds() {
    AAF.settleAnswers?.();
    AAF.settleTouched?.();
    let c = document.querySelector(AAF.OPEN);
    // Before saying that nothing is left: a required question that came up since, or an answer taken out again.
    if (!c) {
      AAF.lookAgain?.();
      c = document.querySelector(AAF.OPEN);
    }
    if (!c) return false;
    c.scrollIntoView({ block: "center" });
    // Its first control that takes the keyboard; with none (a file stuck at its progress bar), the question itself.
    for (const el of [...(c.matches(INPUT) ? [c] : []), ...[...c.querySelectorAll(INPUT)].filter((x) => x.getClientRects().length)]) {
      el.focus({ preventScroll: true });
      if (document.activeElement === el) return true;
    }
    if (!c.hasAttribute("tabindex")) c.tabIndex = -1;
    c.focus({ preventScroll: true });
    return true;
  }

  Object.assign(AAF, { mark, unmark, clearMarks, showNeeds });
})();
