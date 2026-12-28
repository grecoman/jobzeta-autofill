// In the page's own world, on sites whose Apply button opens the form with window.open (Eightfold). Only for the moment
// after Autofill pressed that button (shared/main.js pressApply): the form opens in this tab, not a new one in front.
(() => {
  const open = window.open, d = document.documentElement;
  window.open = function (url, ...rest) {
    if (!d.dataset.jzOpening || !url) return open.call(this, url, ...rest);
    delete d.dataset.jzOpening;
    const to = new URL(url, location.href);
    if (to.protocol !== "https:") return null;
    location.assign(to.href);
    return window;
  };
})();
