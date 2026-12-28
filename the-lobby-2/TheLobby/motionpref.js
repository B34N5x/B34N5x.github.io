// © B34N5 2026. All rights reserved.
// Site-wide motion preference: localStorage 'b34n5-reduce-motion' (on|off) overrides the OS setting.
(function () {
  const KEY = 'b34n5-reduce-motion';
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  function saved() {
    try { return localStorage.getItem(KEY); } catch { return null; }
  }
  function reduce() {
    const s = saved();
    if (s === 'on') return true;
    if (s === 'off') return false;
    return mq.matches;
  }
  function apply() {
    const on = reduce();
    document.documentElement.classList.toggle('reduce-motion', on);
    document.documentElement.classList.toggle('motion-on', !on);
    document.body && document.body.classList.toggle('reduce-motion', on);
    window.dispatchEvent(new Event('motionpref'));
    return on;
  }
  function set(on) {
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* storage blocked */ }
    return apply();
  }
  window.__reduceMotion = reduce;
  window.__setReduceMotion = set;
  apply();
  mq.addEventListener?.('change', apply);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
})();
