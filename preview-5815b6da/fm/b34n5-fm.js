/* B34N5 FM — drop-in radio overlay (preview only) · © B34N5 2026
   Usage: <script src=".../fm/b34n5-fm.js" defer></script>   (add data-fm-page on the script tag of the FM page itself)
   - YouTube CC BY tracks: official IFrame Player API via youtube-nocookie.com (never downloaded; never hidden/obscured/smaller than 200x200 while playing)
   - Hosted audio: 4MHZ "XRP" (CC BY-NC-ND 3.0) + Piper p326 filler voices. Education: official Buzzsprout embeds (embed-only)
   - State (on/off, clock position, window mode) is saved in localStorage so the overlay follows the listener across pages */
(function () {
  'use strict';
  if (window.__b34nfm) return; window.__b34nfm = true;
  var SELF = document.currentScript || document.querySelector('script[src*="b34n5-fm.js"]');
  var BASE = SELF ? SELF.src.replace(/[^\/]*$/, '') : './';
  var IS_FM_PAGE = !!(SELF && SELF.hasAttribute('data-fm-page')) || !!document.querySelector('[data-fm-page]');
  var KEY = 'b34n5fm.v2';
  try { localStorage.removeItem('b34n5fm.v1'); } catch (e) {}   // old state could pin a stale position

  var D = null, idx = 0, pos = 0, ovr = null;
  var on = true, want = false, playing = false, tuned = false, needTap = false, gen = 0, tapTimer = 0, errRun = 0;
  var ui = { mode: 'float', collapsed: false, videoOpen: true, infoOpen: false, pv: true, pn: true, pu: false, max: false, corner: 'br', pinned: false };
  var yt = null, ytReady = false, ytJob = null, ytId = null, pendingYT = null;
  var audio = new Audio(); audio.preload = 'metadata'; var audioId = null;

  var CSS = `
  #b34fm{position:fixed;right:14px;bottom:14px;z-index:99990;width:min(372px,calc(100vw - 20px));font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#d7e4df;background:linear-gradient(180deg,#0f1a1c,#0b1114);border:1px solid #1c3a36;border-radius:16px;box-shadow:0 16px 50px #000b,0 0 30px #2ee6d01f;display:flex;flex-direction:column}
  #b34fm[hidden],#b34fm-launch[hidden],#b34fm [hidden]{display:none!important}
  #b34fm *{box-sizing:border-box}
  #b34fm button{font:inherit;cursor:pointer}
  #b34fm .hd{display:flex;align-items:center;gap:6px;padding:9px 12px;border-bottom:1px solid #1c3a36}
  #b34fm .brand{white-space:nowrap;font-family:ui-monospace,Menlo,monospace;font-weight:700;letter-spacing:.12em;color:#2ee6d0}
  #b34fm .brand span{color:#d7e4df}
  #b34fm .badge{font-family:ui-monospace,Menlo,monospace;font-size:10px;border:1px solid #2ee6d0;color:#2ee6d0;border-radius:999px;padding:1px 7px;letter-spacing:.1em}
  #b34fm .live{margin-left:auto;font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#3df58f;opacity:.35;white-space:nowrap}
  #b34fm .live.on{opacity:1}
  #b34fm .hbtn{width:28px;height:28px;flex:none;border-radius:8px;border:1px solid #1c3a36;background:#0b1a1b;color:#9fb3ad;font-size:13px;display:grid;place-items:center;padding:0}
  #b34fm .hbtn[aria-pressed="true"]{color:#2ee6d0;border-color:#2ee6d0}
  #b34fm .hbtn[disabled]{opacity:.45;cursor:not-allowed}
  #b34fm .hbtn.x:hover{color:#ff8a8a;border-color:#ff8a8a}
  #b34fm .media{padding:10px 12px 0}
  #b34fm .ytwrap{width:100%;aspect-ratio:16/9;min-width:200px;min-height:200px;background:#000;border-radius:10px;overflow:hidden}
  #b34fm .ytwrap iframe{width:100%;height:100%;border:0;display:block}
  #b34fm .podwrap iframe{width:100%;height:152px;border:0;border-radius:10px;background:#000;display:block}
  #b34fm .media.closed .ytwrap,#b34fm .media.closed .podwrap{display:none}
  #b34fm .ytwrap[hidden],#b34fm .podwrap[hidden]{display:none}
  #b34fm .np{padding:10px 12px 4px}
  #b34fm .kicker{font-family:ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:.18em;color:#9fb3ad;text-transform:uppercase}
  #b34fm .title{font-size:16px;font-weight:700;color:#2ee6d0;margin:3px 0;line-height:1.25}
  #b34fm .credit{font-family:ui-monospace,Menlo,monospace;font-size:11px;word-break:break-word}
  #b34fm .credit a{color:#5ff0c8}
  #b34fm .tag{display:inline-block;margin-top:6px;font-family:ui-monospace,Menlo,monospace;font-size:10px;padding:2px 7px;border-radius:6px;border:1px solid #1c3a36;color:#9fb3ad}
  #b34fm .tag.script{color:#2ee6d0;border-color:#1f5a53}
  #b34fm .tag.edu{color:#c9b6ff;border-color:#4b3f7a}
  #b34fm .ctl{display:flex;align-items:center;gap:8px;padding:8px 12px}
  #b34fm .ctl button{width:38px;height:38px;border-radius:50%;border:1px solid #2ee6d0;background:#0b1a1b;color:#2ee6d0;font-size:15px}
  #b34fm .ctl .pp{width:46px;height:46px;background:#2ee6d0;color:#04100f;font-size:17px}
  #b34fm .ctl .tune{flex:1;width:auto;height:44px;border-radius:999px;border:0;background:#2ee6d0;color:#04100f;font-weight:700;letter-spacing:.06em;font-size:14px}
  #b34fm .ctl .tune.pulse{animation:b34pulse 1.4s ease-in-out infinite;box-shadow:0 0 0 0 #2ee6d099}
  @keyframes b34pulse{0%{box-shadow:0 0 0 0 #2ee6d0aa}70%{box-shadow:0 0 0 12px #2ee6d000}100%{box-shadow:0 0 0 0 #2ee6d000}}
  @media (prefers-reduced-motion:reduce){#b34fm .ctl .tune.pulse{animation:none;outline:3px solid #3df58f}}
  #b34fm .ctl [hidden]{display:none}
  #b34fm .time{margin-left:auto;font-family:ui-monospace,Menlo,monospace;font-size:11px;color:#9fb3ad}
  #b34fm .prog{height:4px;margin:0 12px 8px;background:#0a1516;border-radius:3px;overflow:hidden}
  #b34fm .prog i{display:block;height:100%;width:0;background:linear-gradient(90deg,#2ee6d0,#3df58f)}
  #b34fm .info{display:none;border-top:1px solid #1c3a36;max-height:46vh;overflow:auto;padding:8px 12px}
  #b34fm.info-open .info{display:block}
  #b34fm .info h3{font-family:ui-monospace,Menlo,monospace;font-size:10.5px;letter-spacing:.16em;color:#9fb3ad;margin:8px 0 6px;text-transform:uppercase}
  #b34fm .script{font-size:13px;line-height:1.45;border:1px dashed #1c3a36;border-radius:8px;padding:8px}
  #b34fm ol{list-style:none;margin:0;padding:0}
  #b34fm li{display:grid;grid-template-columns:22px 1fr auto;gap:8px;align-items:center;padding:6px 4px;border-bottom:1px solid #122624;font-size:12.5px;cursor:pointer}
  #b34fm li.cur{background:#0f2322;border-left:3px solid #2ee6d0}
  #b34fm li small{display:block;color:#9fb3ad;font-size:11px}
  #b34fm li .k{font-family:ui-monospace,Menlo,monospace;font-size:9.5px;padding:1px 6px;border-radius:5px;border:1px solid #1c3a36;color:#9fb3ad;white-space:nowrap}
  #b34fm .ft{padding:6px 12px 8px;font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#9fb3ad;display:flex;justify-content:space-between;gap:8px;border-top:1px solid #1c3a36}
  #b34fm button:focus-visible,#b34fm li:focus-visible,#b34fm a:focus-visible,#b34fm-launch:focus-visible{outline:2px solid #3df58f;outline-offset:2px}
  /* panels: wrappers vanish in floating / maximised modes, become collapsible sections in sidebar mode */
  #b34fm .panel,#b34fm .pb{display:contents}
  #b34fm .ph{display:none}
  /* floating order */
  #b34fm.float .hd{order:0}#b34fm.float .media{order:1}#b34fm.float .np{order:2}#b34fm.float .ctl{order:3}#b34fm.float .prog{order:4}#b34fm.float .info{order:5}#b34fm.float .ft{order:6}
  /* floating, collapsed: slim bar; YouTube keeps a >=200x200 visible mini-player */
  #b34fm.float.collapsed{width:min(340px,calc(100vw - 20px))}
  #b34fm.float.collapsed .info,#b34fm.float.collapsed .ft,#b34fm.float.collapsed .credit,#b34fm.float.collapsed .tag,#b34fm.float.collapsed .kicker,#b34fm.float.collapsed [data-h="video"],#b34fm.float.collapsed [data-h="info"]{display:none}
  #b34fm.float.collapsed .ytwrap{width:100%;min-width:200px;min-height:200px}
  #b34fm.float.collapsed .podwrap{display:none}
  #b34fm.float.collapsed .np{padding:6px 12px 0}
  #b34fm.float.collapsed .title{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  /* minimised YouTube: 200x200 corner video (YouTube minimum viewport) with the control bar ABOVE it, never on top of it */
  #b34fm.float.collapsed.yt-mini{width:200px}
  #b34fm.float.collapsed.yt-mini .media{padding:0;order:9}
  #b34fm.float.collapsed.yt-mini .ytwrap{width:200px;height:200px;min-width:200px;min-height:200px;aspect-ratio:auto;border-radius:0 0 15px 15px}
  #b34fm.float.collapsed.yt-mini .np,#b34fm.float.collapsed.yt-mini .prog{display:none}
  #b34fm.float.collapsed.yt-mini .hd{padding:6px 8px;cursor:grab;touch-action:none}
  #b34fm.float.collapsed.yt-mini .hd .brand,#b34fm.float.collapsed.yt-mini .hd .live,#b34fm.float.collapsed.yt-mini .hd .mh{display:none}
  #b34fm.float.collapsed.yt-mini .ctl{padding:5px 8px}
  #b34fm.float.collapsed.yt-mini .ctl button{width:30px;height:30px;font-size:12px}
  #b34fm.float.collapsed.yt-mini .ctl .pp{width:34px;height:34px}
  #b34fm.float.collapsed.yt-mini .ctl .tune{height:34px;font-size:12px;width:auto}
  #b34fm.float.collapsed.yt-mini .time{display:none}
  #b34fm.dock-bl{left:14px;right:auto}
  #b34fm .grip{display:none;font-size:12px;color:#9fb3ad;margin-right:auto}
  #b34fm.float.collapsed.yt-mini .grip{display:inline}
  /* sidebar (right, desktop) / bottom sheet (mobile) */
  #b34fm.sidebar{top:0;right:0;bottom:0;left:auto;width:var(--b34w,340px);max-width:100vw;height:100vh;height:100dvh;border-radius:0;border-width:0 0 0 1px;overflow-y:auto;overflow-x:hidden;box-shadow:-10px 0 40px #0009}
  #b34fm.sidebar .hd{position:sticky;top:0;z-index:2;background:#0d1618;flex-wrap:wrap}
  #b34fm.sidebar .live{margin-left:auto}
  #b34fm.sidebar .ctl{position:sticky;top:47px;z-index:2;background:#0d1618;border-bottom:1px solid #122624}
  #b34fm.sidebar .prog{margin:0;border-radius:0}
  #b34fm.sidebar .panel{display:block;border-bottom:1px solid #1c3a36}
  #b34fm.sidebar .ph{display:flex;align-items:center;gap:8px;width:100%;padding:9px 12px;border:0;background:#0d1618;color:#9fb3ad;text-align:left;font-family:ui-monospace,Menlo,monospace;font-size:11px;letter-spacing:.1em;text-transform:uppercase}
  #b34fm.sidebar .ph b{color:#2ee6d0;font-weight:700;letter-spacing:.02em;text-transform:none;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1}
  #b34fm.sidebar .ph .chev{margin-left:auto;transition:transform .15s}
  #b34fm.sidebar .panel.closed .ph .chev{transform:rotate(-90deg)}
  #b34fm.sidebar .ph[aria-disabled="true"]{cursor:not-allowed}
  #b34fm.sidebar .pb{display:block}
  #b34fm.sidebar .panel.closed .pb{display:none}
  #b34fm.sidebar .media{padding:8px 12px 10px}
  #b34fm.sidebar .ytwrap{aspect-ratio:auto;height:max(200px,calc((var(--b34w,340px) - 24px) * .5625));min-width:200px}
  #b34fm.sidebar .info{display:block;max-height:none;border-top:0}
  #b34fm.sidebar .ft{margin-top:auto}
  #b34fm.sidebar [data-h="video"],#b34fm.sidebar [data-h="info"],#b34fm.sidebar [data-h="collapse"]{display:none}
  html.b34fm-dock body{margin-right:var(--b34pr,0);margin-bottom:var(--b34pb,0)}
  @media (max-width:720px){
    #b34fm.sidebar{top:auto;left:0;right:0;bottom:0;width:100%;height:auto;max-height:78vh;border-radius:16px 16px 0 0;border-width:1px 0 0}
    #b34fm.sidebar .ctl{top:47px}
    #b34fm.sidebar .ytwrap{width:100%;height:max(200px,56.25vw)}
  }
  /* maximised (FM page only): full-size view */
  #b34fm.max{inset:0;width:auto;max-width:none;height:100vh;height:100dvh;border-radius:0;border:0;overflow:auto;display:grid;grid-template-columns:minmax(0,1.7fr) minmax(280px,1fr);grid-auto-rows:min-content;align-content:start}
  #b34fm.max .hd{grid-column:1/-1}
  #b34fm.max .media{grid-column:1;grid-row:2;padding:16px 18px 0}
  #b34fm.max .np{grid-column:1;grid-row:3;padding:12px 18px 4px}
  #b34fm.max .title{font-size:22px}
  #b34fm.max .ctl{grid-column:1;grid-row:4;padding:8px 18px}
  #b34fm.max .prog{grid-column:1;grid-row:5;margin:0 18px 12px}
  #b34fm.max .info{grid-column:2;grid-row:2 / span 4;display:block;max-height:none;border-top:0;border-left:1px solid #1c3a36;padding:12px 16px}
  #b34fm.max .ft{grid-column:1/-1;grid-row:6;align-self:end}
  #b34fm.max .ytwrap{max-width:1100px;margin:0 auto;aspect-ratio:16/9;height:auto;min-height:200px}
  #b34fm.max .media.closed .ytwrap{display:block}
  @media (max-width:820px){#b34fm.max{display:flex}#b34fm.max .hd{order:0}#b34fm.max .media{order:1}#b34fm.max .np{order:2}#b34fm.max .ctl{order:3}#b34fm.max .prog{order:4}#b34fm.max .info{order:5}#b34fm.max .ft{order:6}#b34fm.max .info{border-left:0;border-top:1px solid #1c3a36}}
  /* launcher shown while FM is off */
  #b34fm-launch{position:fixed;right:14px;bottom:14px;z-index:99990;display:flex;align-items:center;gap:8px;padding:9px 14px;border-radius:999px;border:1px solid #2ee6d0;background:#0b1a1b;color:#2ee6d0;font:700 12px ui-monospace,Menlo,monospace;letter-spacing:.1em;cursor:pointer;box-shadow:0 8px 24px #000a}
  #b34fm-launch small{font-weight:400;color:#9fb3ad;letter-spacing:.04em}
  #b34fm-launch.bl{right:auto;left:14px}
  @media (max-width:420px){#b34fm,#b34fm-launch{right:8px;bottom:8px}}
  `;

  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(s) { s = Math.max(0, Math.floor(s || 0)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  function $(s) { return root.querySelector(s); }

  var root, launch;
  function build() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    root = el(`<section id="b34fm" role="region" aria-label="B34N5 FM radio player">
      <div class="hd">
        <span class="grip" aria-hidden="true">⠿</span><span class="brand">B34N5 <span>FM</span></span>        <span class="live" id="fmLive">● ON AIR</span>
        <button class="hbtn mh" data-h="video" aria-pressed="true" aria-label="Show or hide video window" title="Video window">▣</button>
        <button class="hbtn mh" data-h="info" aria-pressed="false" aria-label="Show or hide info and Up Next" title="Info / Up Next">ℹ</button>
        <button class="hbtn mh" data-h="layout" aria-pressed="false" aria-label="Dock as sidebar" title="Dock as sidebar">⇥</button>
        <button class="hbtn" data-h="collapse" aria-pressed="false" aria-label="Collapse to slim bar" title="Collapse">▁</button>
        <button class="hbtn mh" data-h="power" aria-label="Turn B34N5 FM off" title="Turn off" hidden>⏻</button>
        <button class="hbtn x" data-h="close" aria-label="Close and turn B34N5 FM off" title="Close (turns FM off)">✕</button>
      </div>
      <div class="ctl" id="fmCtl">
        <button class="tune" id="fmTune">▶ TUNE IN</button>
        <button id="fmPrev" aria-label="Previous" hidden>⏮</button>
        <button class="pp" id="fmPP" aria-label="Play" hidden>▶</button>
        <button id="fmNext" aria-label="Skip to next" hidden>⏭</button>
        <span class="time" id="fmTime"></span>
      </div>
      <div class="prog"><i id="fmProg"></i></div>
      <div class="panel" data-p="pv">
        <button class="ph" data-ph="pv" aria-expanded="true"><span>Video</span><b id="fmPVnote"></b><span class="chev">▾</span></button>
        <div class="pb"><div class="media" id="fmMedia">
          <div class="ytwrap" id="fmYT" hidden><div id="fmYTPlayer"></div></div>
          <div class="podwrap" id="fmPod" hidden></div>
        </div></div>
      </div>
      <div class="panel" data-p="pn">
        <button class="ph" data-ph="pn" aria-expanded="true"><span>Now</span><b id="fmPNtitle"></b><span class="chev">▾</span></button>
        <div class="pb"><div class="np" aria-live="polite">
          <div class="kicker" id="fmKicker">Now Playing</div>
          <div class="title" id="fmTitle">Loading…</div>
          <div class="credit" id="fmCredit"></div>
          <span class="tag" id="fmTag"></span>
        </div></div>
      </div>
      <div class="panel" data-p="pu">
        <button class="ph" data-ph="pu" aria-expanded="true"><span>Next</span><b id="fmPUtitle"></b><span class="chev">▾</span></button>
        <div class="pb"><div class="info" id="fmInfo">
          <div id="fmScriptWrap" hidden><h3>Scripted filler</h3><div class="script" id="fmScript"></div></div>
          <div id="fmEduWrap" hidden><h3>Education picks · XRPL (embed-only)</h3><ol id="fmEdu"></ol></div>
          <h3>Up Next · one-hour clock</h3><ol id="fmList"></ol>
          <h3>About this preview</h3>
          <div class="script" style="font-size:12px">On/off, your place in the clock and the window layout are saved in this browser (localStorage), so the player follows you to other pages. Browsers block sound after a page load until you tap, so if it was playing you'll see a green RESUME button. YouTube videos use the official embedded player (min 200×200, never hidden while playing). Podcasts are embed-only: press play inside the podcast player, then Skip when it ends.</div>
        </div></div>
      </div>
      <div class="ft"><span>Unlisted preview · AI voice: Piper p326</span><span>© B34N5 2026</span></div>
    </section>`);
    document.body.appendChild(root);
    launch = el('<button id="fmLaunch" class="" hidden></button>'); launch.id = 'b34fm-launch';
    launch.innerHTML = '📻 B34N5 FM <small>Turn on</small>'; launch.setAttribute('aria-label', 'Turn B34N5 FM on');
    document.body.appendChild(launch);
    launch.onclick = turnOn;

    var H = function (n) { return $('[data-h="' + n + '"]'); };
    H('video').onclick = function () { ui.videoOpen = !ui.videoOpen; applyUI(); save(); };
    H('info').onclick = function () { ui.infoOpen = !ui.infoOpen; if (ui.infoOpen) ui.collapsed = false; applyUI(); save(); };
    H('layout').onclick = function () { ui.mode = ui.mode === 'sidebar' ? 'float' : 'sidebar'; ui.collapsed = false; ui.max = false; ui.pinned = false; applyUI(); save(); };
    H('collapse').onclick = function () { ui.collapsed = !ui.collapsed; ui.pinned = false; applyUI(); save(); };
    H('power').onclick = function () { turnOff(); };
    // X: closes (turns off) on normal pages; on the FM page the same slot becomes "maximise / restore"
    H('close').onclick = function () { if (IS_FM_PAGE) { ui.max = !ui.max; applyUI(); save(); } else turnOff(); };
    root.querySelectorAll('.ph').forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-ph');
        if (b.getAttribute('aria-disabled') === 'true') return;   // video panel stays open while YouTube plays
        ui[k] = !ui[k]; applyUI(); save();
      };
    });
    $('#fmTune').onclick = tuneIn;
    $('#fmPP').onclick = function () { playing ? pause() : play(); };
    $('#fmNext').onclick = function () { load(idx + 1, want || tuned); };
    $('#fmPrev').onclick = function () { load(idx - 1, want || tuned); };
    bindDrag();
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !on) return;
      if (ui.max) { ui.max = false; applyUI(); save(); }
      else if (root.contains(document.activeElement) && ui.mode === 'float' && !ui.collapsed) { ui.collapsed = true; applyUI(); save(); }
    });
    // hosted audio: playing flag follows real events; 'ended' advances the clock
    audio.addEventListener('playing', function () { if (!curKindIs('track', true) && !curKindIs('filler')) return; playing = true; needTap = false; clearTimeout(tapTimer); errRun = 0; render(); });
    audio.addEventListener('timeupdate', function () { tick(); });
    audio.addEventListener('ended', function () { if (want && !isYT(item(idx)) && item(idx).kind !== 'education') advance(); });
    audio.addEventListener('error', function () { var it = item(idx); if (it && it.audio && audioId === it.id) { playing = false; if (want && ++errRun < 4) setTimeout(advance, 800); else { needTap = true; render(); } } });
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });
    window.addEventListener('resize', fitPage);
    if (window.ResizeObserver) new ResizeObserver(fitPage).observe(root);
    window.addEventListener('storage', function (e) {   // another tab changed on/off
      if (e.key !== KEY || !e.newValue || !D) return;
      try { var s = JSON.parse(e.newValue); if (s.on === false && on) turnOff(true); } catch (x) {}
    });
  }

  function item(i) {
    var c = (ovr && i === idx) ? ovr : D.clock[i];
    var src = c.kind === 'track' ? D.tracks : c.kind === 'education' ? D.education : D.fillers;
    return Object.assign({ kind: c.kind, id: c.id }, src[c.id]);
  }
  function isYT(it) { return !!it && it.kind === 'track' && !!it.youtube; }
  function curKindIs(k, hostedOnly) { var it = D && item(idx); return !!it && it.kind === k && (!hostedOnly || !it.youtube); }

  function ytCurrent() { return !!D && isYT(item(idx)); }

  function applyUI() {
    if (!D) return;
    var it = item(idx), isY = isYT(it);
    root.hidden = !on; launch.hidden = on;
    launch.classList.toggle('bl', ui.corner === 'bl');
    var max = on && ui.max && IS_FM_PAGE;
    var side = on && ui.mode === 'sidebar' && !max;
    root.classList.toggle('max', max);
    root.classList.toggle('sidebar', side);
    root.classList.toggle('float', !max && !side);
    root.classList.toggle('collapsed', ui.collapsed && !max && !side);
    root.classList.toggle('info-open', ui.infoOpen && !ui.collapsed && !side);
    // floating video window: YouTube may never be hidden (>=200x200 rule)
    $('#fmMedia').classList.toggle('closed', !ui.videoOpen && !isY && !max);
    var H = function (n) { return $('[data-h="' + n + '"]'); };
    var vb = H('video'); vb.setAttribute('aria-pressed', String(ui.videoOpen || isY)); vb.disabled = isY;
    vb.title = isY ? 'YouTube player stays visible (min 200×200)' : 'Video window';
    H('info').setAttribute('aria-pressed', String(ui.infoOpen));
    var lb = H('layout'); lb.setAttribute('aria-pressed', String(ui.mode === 'sidebar'));
    lb.textContent = ui.mode === 'sidebar' ? '⇤' : '⇥';
    lb.title = ui.mode === 'sidebar' ? 'Float as overlay' : 'Dock as sidebar';
    lb.setAttribute('aria-label', lb.title);
    lb.hidden = max;
    var cb = H('collapse'); cb.setAttribute('aria-pressed', String(ui.collapsed));
    cb.textContent = ui.collapsed ? '▢' : '▁';
    cb.setAttribute('aria-label', ui.collapsed ? 'Expand player' : 'Collapse to slim bar');
    var xb = H('close');
    if (IS_FM_PAGE) {
      xb.textContent = ui.max ? '⤡' : '⤢'; xb.title = ui.max ? 'Restore to overlay' : 'Maximise player';
      xb.setAttribute('aria-label', xb.title); xb.classList.remove('x'); xb.setAttribute('aria-pressed', String(!!ui.max));
      H('power').hidden = false;
    } else {
      xb.textContent = '✕'; xb.title = 'Close (turns FM off)'; xb.setAttribute('aria-label', 'Close and turn B34N5 FM off'); xb.classList.add('x'); xb.removeAttribute('aria-pressed');
      H('power').hidden = true;
    }
    // sidebar panels: always a header row; the video panel cannot close while YouTube plays
    [['pv', ui.pv || isY], ['pn', ui.pn], ['pu', ui.pu]].forEach(function (p) {
      var panel = root.querySelector('[data-p="' + p[0] + '"]'), btn = panel.querySelector('.ph');
      panel.classList.toggle('closed', !p[1]);
      btn.setAttribute('aria-expanded', String(!!p[1]));
      btn.setAttribute('aria-disabled', String(p[0] === 'pv' && isY));
    });
    $('#fmPVnote').textContent = isY ? 'stays open while YouTube plays' : (it.kind === 'education' ? 'Podcast player' : 'Video / podcast window');
    $('#fmPNtitle').textContent = it.title;
    var nx = D.clock.length ? item0((idx + 1) % D.clock.length) : null;
    $('#fmPUtitle').textContent = nx ? nx.title : '';
    var mini = ui.collapsed && !side && !max && isY;
    root.classList.toggle('yt-mini', mini);
    if (mini) { if (!ui.pinned) autoDock(); else setCorner(ui.corner); }
    else { root.classList.remove('dock-bl'); root.style.left = ''; root.style.right = ''; }
    fitPage();
  }
  function item0(i) { var c = D.clock[i], src = c.kind === 'track' ? D.tracks : c.kind === 'education' ? D.education : D.fillers; return Object.assign({ kind: c.kind, id: c.id }, src[c.id]); }

  // push the page content aside so the sidebar / bottom sheet never covers it
  function fitPage() {
    var de = document.documentElement, side = on && root.classList.contains('sidebar');
    de.classList.toggle('b34fm-dock', side);
    if (!side) { de.style.removeProperty('--b34pr'); de.style.removeProperty('--b34pb'); return; }
    if (window.innerWidth <= 720) { de.style.setProperty('--b34pr', '0px'); de.style.setProperty('--b34pb', root.offsetHeight + 'px'); }
    else { de.style.setProperty('--b34pr', root.offsetWidth + 'px'); de.style.setProperty('--b34pb', '0px'); }
  }

  // ---- corner docking for the minimised YouTube video ----
  function setCorner(c) {
    ui.corner = c;
    root.classList.toggle('dock-bl', c === 'bl');
    if (c === 'bl') { root.style.left = '14px'; root.style.right = 'auto'; }
    else { root.style.right = '14px'; root.style.left = 'auto'; }
  }
  var IMPORTANT = 'a[href],button,input,select,textarea,form,nav,header,[role="button"],[role="navigation"],[role="link"],video,iframe,summary';
  function cornerScore(c) {
    var w = root.offsetWidth || 200, h = root.offsetHeight || 280, m = 14;
    var left = c === 'bl' ? m : window.innerWidth - w - m;
    var box = { l: left, t: window.innerHeight - h - m, r: left + w, b: window.innerHeight - m };
    var score = 0;
    document.querySelectorAll(IMPORTANT).forEach(function (e) {
      if (root.contains(e) || launch.contains(e)) return;
      var r = e.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var ow = Math.min(box.r, r.right) - Math.max(box.l, r.left);
      var oh = Math.min(box.b, r.bottom) - Math.max(box.t, r.top);
      if (ow <= 0 || oh <= 0) return;
      var wgt = e.matches('nav,header,[role="navigation"]') ? 3 : e.matches('button,input,select,textarea,form,[role="button"]') ? 4 : 2;
      score += ow * oh * wgt;
    });
    return score;
  }
  var dockTimer = null;
  function autoDock() {
    clearTimeout(dockTimer);
    dockTimer = setTimeout(function () {
      if (!root.classList.contains('yt-mini') || ui.pinned || dragging) return;
      var bl = cornerScore('bl'), br = cornerScore('br');
      if (ui.corner === 'br' && bl < br * 0.8) setCorner('bl');
      else if (ui.corner === 'bl' && br < bl * 0.8) setCorner('br');
      else setCorner(ui.corner);
      save();
    }, 150);
  }
  var dragging = false, dragMoved = false, startX = 0, startLeft = 0;
  function bindDrag() {
    var hd = root.querySelector('.hd');
    hd.addEventListener('pointerdown', function (e) {
      if (!root.classList.contains('yt-mini') || e.target.closest('button')) return;
      dragging = true; dragMoved = false; startX = e.clientX; startLeft = root.getBoundingClientRect().left;
      hd.setPointerCapture(e.pointerId);
    });
    hd.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - startX; if (Math.abs(dx) > 4) dragMoved = true;
      var nl = Math.max(0, Math.min(window.innerWidth - root.offsetWidth, startLeft + dx));
      root.style.left = nl + 'px'; root.style.right = 'auto';
    });
    function end() {
      if (!dragging) return; dragging = false;
      if (dragMoved) {
        var r = root.getBoundingClientRect();
        ui.pinned = true;
        setCorner(r.left + r.width / 2 < window.innerWidth / 2 ? 'bl' : 'br');
        save();
      }
    }
    hd.addEventListener('pointerup', end); hd.addEventListener('pointercancel', end);
    root.addEventListener('keydown', function (e) {
      if (!root.classList.contains('yt-mini')) return;
      if (e.key === 'ArrowLeft') { ui.pinned = true; setCorner('bl'); save(); }
      if (e.key === 'ArrowRight') { ui.pinned = true; setCorner('br'); save(); }
    });
    var re = function () { if (!ui.pinned && on) autoDock(); };
    window.addEventListener('scroll', re, { passive: true });
    window.addEventListener('resize', re);
    new MutationObserver(function (muts) { if (muts.some(function (m) { return !root.contains(m.target) && !launch.contains(m.target); })) re(); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
  }

  function tasl(t) {
    var src = t.source && /^https?:/.test(t.source) ? '<a href="' + esc(t.source) + '" target="_blank" rel="noopener nofollow">' + esc(t.source.replace(/^https?:\/\/(www\.)?/, '')) + '</a>' : esc(t.source || '');
    return '&ldquo;' + esc(t.title) + '&rdquo; by ' + esc(t.artist) + ' &mdash; ' + src + ' &mdash; ' + esc(t.licence);
  }

  function render() {
    var it = item(idx);
    var k = $('#fmKicker');
    $('#fmTitle').textContent = it.title;
    var tag = $('#fmTag'); tag.className = 'tag';
    if (it.kind === 'track') {
      k.textContent = 'Now Playing';
      $('#fmCredit').innerHTML = tasl(it);
      tag.textContent = isYT(it) ? 'Official YouTube player · CC BY' : 'Hosted audio · played unaltered · no voiceover over music';
    } else if (it.kind === 'education') {
      k.textContent = 'Education · XRPL';
      $('#fmCredit').innerHTML = esc(it.show) + ' &mdash; <a href="' + esc(it.page) + '" target="_blank" rel="noopener nofollow">official episode page</a> &mdash; embed-only';
      tag.textContent = 'Education slot · press play in the podcast, then Skip'; tag.classList.add('edu');
    } else {
      k.textContent = 'Filler · ' + (it.type || 'scripted');
      $('#fmCredit').textContent = 'Scripted segment, read by the B34N5 FM AI voice (Piper p326)';
      tag.textContent = 'Scripted filler · between tracks only'; tag.classList.add('script');
    }
    $('#fmLive').classList.toggle('on', playing);
    // one clear button: TUNE IN first time, big pulsing RESUME when the browser blocked sound
    var showTune = !tuned || needTap, tune = $('#fmTune');
    tune.hidden = !showTune; tune.textContent = tuned ? '▶ TAP TO RESUME' : '▶ TUNE IN';
    tune.classList.toggle('pulse', needTap);
    ['#fmPrev', '#fmPP', '#fmNext'].forEach(function (s) { $(s).hidden = showTune; });
    var pp = $('#fmPP'); pp.textContent = playing ? '❚❚' : '▶'; pp.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    var sw = $('#fmScriptWrap');
    if (it.kind === 'filler') { sw.hidden = false; $('#fmScript').textContent = it.script; } else sw.hidden = true;
    var ew = $('#fmEduWrap'), eo = $('#fmEdu'); ew.hidden = false; eo.innerHTML = '';
    Object.keys(D.education).forEach(function (id) {
      var e = D.education[id], li = document.createElement('li'); li.tabIndex = 0;
      li.innerHTML = '<span>🎓</span><span>' + esc(e.title) + '<small>' + esc(e.show) + ' · ' + esc(e.duration) + ' · embed-only</small></span><span class="k">EMBED</span>';
      li.onclick = function () { jumpTo('education', id); };
      li.onkeydown = function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); li.onclick(); } };
      eo.appendChild(li);
    });
    var ol = $('#fmList'); ol.innerHTML = '';
    D.clock.forEach(function (c, i) {
      var x = item0(i), li = document.createElement('li'); li.tabIndex = 0; if (i === idx) li.className = 'cur';
      var sub = x.kind === 'track' ? esc(x.artist) + ' · ' + esc(x.licence) : x.kind === 'education' ? 'Education · embed-only' : 'Scripted filler';
      var kk = x.kind === 'track' ? (isYT(x) ? 'YOUTUBE' : 'TRACK') : x.kind === 'education' ? 'EDU' : 'FILLER';
      li.innerHTML = '<span>' + String(i + 1).padStart(2, '0') + '</span><span>' + esc(x.title) + '<small>' + sub + '</small></span><span class="k">' + kk + '</span>';
      li.onclick = function () { load(i, want || tuned); };
      li.onkeydown = function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); li.onclick(); } };
      ol.appendChild(li);
    });
    applyUI();
  }
  function jumpTo(kind, id) {
    for (var i = 0; i < D.clock.length; i++) if (D.clock[i].kind === kind && D.clock[i].id === id) return load(i, want || tuned);
    load(idx, want || tuned, 0, { kind: kind, id: id });   // not in the clock: play it in this slot only (clock itself is never edited)
  }

  // ---- YouTube IFrame API (nocookie) ----
  function ensureYT(cb) {
    if (window.YT && window.YT.Player) return cb();
    pendingYT = cb;
    if (window.__b34nYTwait) return;
    window.__b34nYTwait = true;
    var prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function () { if (typeof prev === 'function') prev(); var f = pendingYT; pendingYT = null; if (f) f(); };
    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      var s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
    }
  }
  function ytVid() { try { return yt && yt.getVideoData ? (yt.getVideoData() || {}).video_id : null; } catch (e) { return null; } }
  // is this event from the video the clock is on right now? (ignores late events from the previous video)
  function ytFresh() { var it = D && item(idx); return !!it && isYT(it) && ytId === it.youtube && ytVid() === it.youtube; }
  function ytRun() {
    if (!yt || !ytReady || !ytJob) return;
    var j = ytJob; ytId = j.id;
    if (j.autoplay) yt.loadVideoById({ videoId: j.id, startSeconds: j.start }); else yt.cueVideoById({ videoId: j.id, startSeconds: j.start });
  }
  function ytLoad(id, start, autoplay) {
    ytJob = { id: id, start: start || 0, autoplay: !!autoplay };
    $('#fmYT').hidden = false;
    ensureYT(function () {
      if (!yt) {
        yt = new YT.Player('fmYTPlayer', {
          host: 'https://www.youtube-nocookie.com',
          playerVars: { playsinline: 1, rel: 0, origin: location.origin },
          events: {
            onReady: function () { ytReady = true; ytRun(); },
            onStateChange: function (e) {
              if (!ytFresh()) return;
              var S = YT.PlayerState;
              if (e.data === S.PLAYING || e.data === S.CUED) {
                if (ytJob && ytJob.start > 2) { try { var d = yt.getDuration(); if (d > 0 && ytJob.start >= d - 3) { ytJob.start = 0; yt.seekTo(0, true); pos = 0; } } catch (x) {} }
              }
              if (e.data === S.PLAYING) { playing = true; want = true; needTap = false; clearTimeout(tapTimer); errRun = 0; render(); save(); }
              else if (e.data === S.PAUSED) { playing = false; render(); save(); }
              else if (e.data === S.ENDED) { playing = false; if (want) advance(); }
            },
            onError: function () { if (!ytFresh()) return; playing = false; if (want && ++errRun < 4) setTimeout(function () { if (ytFresh()) advance(); }, 800); else { needTap = true; render(); } }
          }
        });
      } else ytRun();
    });
  }
  function ytStop(keepForYT) {
    $('#fmYT').hidden = !keepForYT;
    if (!keepForYT && yt && ytReady) { try { yt.pauseVideo(); } catch (e) {} }
    if (!keepForYT) { ytId = null; ytJob = null; }
  }
  function ytDestroy() {
    if (yt) { try { yt.destroy(); } catch (e) {} }
    yt = null; ytReady = false; ytId = null; ytJob = null;
    var w = $('#fmYT'); w.hidden = true; w.innerHTML = '<div id="fmYTPlayer"></div>';
  }

  // ---- podcast embed (Buzzsprout official iframe) ----
  function podLoad(it) {
    var p = $('#fmPod'); p.hidden = false;
    p.innerHTML = '<iframe title="' + esc(it.title) + ' (official Buzzsprout player)" src="' + esc(it.iframe) + '" loading="lazy" allow="autoplay" referrerpolicy="strict-origin-when-cross-origin"></iframe>';
  }
  function podStop() { var p = $('#fmPod'); p.hidden = true; p.innerHTML = ''; }

  // ---- the clock ----
  function advance() { load(idx + 1, true); }
  function load(i, autoplay, startAt, override) {
    gen++; var g = gen; clearTimeout(tapTimer);
    audio.pause(); podStop();
    idx = ((i % D.clock.length) + D.clock.length) % D.clock.length; ovr = override || null;
    pos = startAt || 0; want = !!autoplay; playing = false; needTap = false;
    var it = item(idx);
    ytStop(isYT(it));
    if (isYT(it)) ytLoad(it.youtube, pos, want);
    else if (it.kind === 'education') { podLoad(it); audioId = null; }
    else if (it.audio) {
      audioId = it.id; audio.src = BASE + it.audio;
      if (pos) audio.addEventListener('loadedmetadata', function h() { audio.removeEventListener('loadedmetadata', h); if (pos > 0 && pos < (audio.duration || 0) - 2) audio.currentTime = pos; });
      if (want) audio.play().catch(function () { if (gen === g) { needTap = true; render(); } });
    }
    // if the browser blocked sound, show the one-tap Resume instead of looking like it's playing
    if (want && it.kind !== 'education') tapTimer = setTimeout(function () { if (gen === g && want && !playing) { needTap = true; render(); } }, 2500);
    render(); tick(); save();
  }
  function play() {
    var it = item(idx); tuned = true; want = true;
    if (isYT(it)) { if (ytJob) ytJob.autoplay = true; if (yt && ytReady && ytId === it.youtube) yt.playVideo(); else if (!yt || !ytReady) ytLoad(it.youtube, pos, true); else ytRun(); }
    else if (it.kind === 'education') { /* official embed has its own play button */ }
    else { if (!audio.src || audioId !== it.id) return load(idx, true, pos); var g = gen; audio.play().catch(function () { if (gen === g) { needTap = true; render(); } }); }
    needTap = false; render(); save();
  }
  function pause() {
    var it = item(idx); want = false; playing = false; clearTimeout(tapTimer);
    if (isYT(it)) { if (yt && ytReady) try { yt.pauseVideo(); } catch (e) {} } else audio.pause();
    render(); save();
  }
  function tuneIn() { tuned = true; play(); }

  // ---- on / off ----
  function turnOff(fromOtherTab) {
    gen++; clearTimeout(tapTimer); audio.pause(); audio.removeAttribute('src'); audio.load(); audioId = null;
    podStop(); ytDestroy();
    want = false; playing = false; needTap = false; on = false; ui.max = false;
    if (!fromOtherTab) save();
    applyUI();
  }
  function turnOn() {
    on = true; tuned = true; applyUI();
    load(idx, true, pos);       // the click is a user gesture, so sound can start straight away
  }

  function curTime() {
    var it = item(idx);
    if (isYT(it)) { try { if (yt && ytReady && ytFresh()) { var t = yt.getCurrentTime(); if (typeof t === 'number' && isFinite(t)) return t; } } catch (e) {} return pos; }
    if (it.kind === 'education') return 0;
    return audioId === it.id && audio.currentTime ? audio.currentTime : pos;
  }
  function curDur() {
    var it = item(idx);
    if (isYT(it)) { try { return yt && ytReady && ytFresh() && yt.getDuration ? yt.getDuration() : 0; } catch (e) { return 0; } }
    return audioId === it.id ? (audio.duration || 0) : 0;
  }
  function tick() {
    if (!D || !on) return;
    var t = curTime(), d = curDur();
    if (t > 0) pos = t;
    $('#fmTime').textContent = d ? fmt(t) + ' / ' + fmt(d) : '';
    $('#fmProg').style.width = (d ? (t / d * 100) : 0) + '%';
  }
  setInterval(function () { if (D && on) { tick(); if (playing) save(); } }, 1000);

  function save() {
    if (!D) return;
    try { localStorage.setItem(KEY, JSON.stringify({ on: on, idx: idx, t: ovr ? 0 : (curTime() || 0), want: want, playing: playing, tuned: tuned, ui: ui, ts: Date.now() })); } catch (e) {}
  }
  function restore() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }

  build();
  fetch(BASE + 'data.json').then(function (r) { return r.json(); }).then(function (d) {
    D = d;
    var s = restore(), qp = new URLSearchParams(location.search);
    if (s && s.ui) ui = Object.assign(ui, s.ui);
    if (s && s.on === false) on = false;
    if (qp.get('fm') === 'on') on = true;
    var q = parseInt(qp.get('fm'), 10);
    var okIdx = s && Number.isInteger(s.idx) && s.idx >= 0 && s.idx < D.clock.length;
    var i = Number.isInteger(q) && q >= 1 && q <= D.clock.length ? q - 1 : (okIdx ? s.idx : 0);
    if (qp.get('min') === '1') ui.collapsed = true;
    if (qp.get('side') === '1') ui.mode = 'sidebar';
    tuned = !!(s && s.tuned);
    var t = (okIdx && i === s.idx && typeof s.t === 'number' && isFinite(s.t)) ? s.t : 0;
    var resumeWant = !!(s && s.want && on);
    if (!on) {                       // switched off: stays off on every page until turned on again
      idx = i; pos = t; applyUI(); render();
      return;
    }
    // on: queue the saved clock position; if it was playing, try to resume and show a clear one-tap RESUME
    load(i, resumeWant, t);
    if (resumeWant) { needTap = true; tuned = true; render(); }
  });
})();
