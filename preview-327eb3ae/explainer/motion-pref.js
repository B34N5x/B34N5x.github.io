(() => {
  "use strict";
  const KEY = "b34n5-reduce-motion";
  let saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch (err) {
    saved = null;
  }
  let reduce;
  if (saved === "on") reduce = true;
  else if (saved === "off") reduce = false;
  else reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rootEl = document.documentElement;
  rootEl.classList.toggle("reduce-motion", reduce);
  rootEl.classList.toggle("motion-on", !reduce);
})();
