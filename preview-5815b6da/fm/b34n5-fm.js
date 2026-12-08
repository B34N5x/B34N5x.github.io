/* B34N5 FM — drop-in floating radio overlay (preview only) · © B34N5 2026
   Usage: <script src=".../fm/b34n5-fm.js" defer></script>
   - YouTube CC BY tracks: official YouTube IFrame Player API via youtube-nocookie.com (never downloaded, never hidden/shrunk below 200x200)
   - Hosted audio: 4MHZ "XRP" (CC BY-NC-ND 3.0) + Piper p326 filler voices
   - Education: official Buzzsprout embed (embed-only)
   - Clock position saved in localStorage so it carries across page loads (see note in info window) */
(function () {
  'use strict';
  if (window.__b34n5fm) return; window.__b34n5fm = true;
  var SELF = document.currentScript || document.querySelector('script[src*="b34n5-fm.js"]');
  var BASE = SELF ? SELF.src.replace(/[^\/]*$/, '') : './';
  var KEY = 'b34n5fm.v1';
  var D = null, idx = 0, pos = 0, playing = false, tuned = false;
  var ui = { collapsed: false, videoOpen: true, infoOpen: false, corner: 'br', pinned: false };
  var yt = null, ytReady = false, pendingYT = null, curKind = null, saveTick = 0;
  var audio = new Audio(); audio.preload = 'metadata';

  var CSS = `
  #b34fm{position:fixed;right:14px;bottom:14px;z-index:99990;width:min(372px,calc(100vw - 20px));font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#d7e4df;background:linear-gradient(180deg,#0f1a1c,#0b1114);border:1px solid #1c3a36;border-radius:16px;box-shadow:0 16px 50px #000b,0 0 30px #2ee6d01f;display:flex;flex-direction:column}
  #b34fm.collapsed.yt-mini .media{order:9}
  #b34fm *{box-sizing:border-box}
  #b34fm button{font:inherit;cursor:pointer}
  #b34fm .hd{display:flex;align-items:center;gap:8px;padding:9px 12px;border-bottom:1px solid #1c3a36}
  #b34fm .brand{font-family:ui-monospace,Menlo,monospace;font-weight:700;letter-spacing:.12em;color:#2ee6d0}
  #b34fm .brand span{color:#d7e4df}
  #b34fm .badge{font-family:ui-monospace,Menlo,monospace;font-size:10px;border:1px solid #2ee6d0;color:#2ee6d0;border-radius:999px;padding:1px 7px;letter-spacing:.1em}
  #b34fm .live{margin-left:auto;font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#3df58f;opacity:.35}
  #b34fm .live.on{opacity:1}
  #b34fm .hbtn{width:30px;height:30px;border-radius:8px;border:1px solid #1c3a36;background:#0b1a1b;color:#9fb3ad;font-size:13px;display:grid;place-items:center}
  #b34fm .hbtn[aria-pressed="true"]{color:#2ee6d0;border-color:#2ee6d0}
  #b34fm .media{padding:10px 12px 0}
  #b34fm .ytwrap{width:100%;aspect-ratio:16/9;min-width:200px;min-height:200px;background:#000;border-radius:10px;overflow:hidden}
  #b34fm .ytwrap iframe{width:100%;height:100%;border:0;display:block}
  #b34fm .podwrap iframe{width:100%;height:152px;border:0;border-radius:10px;background:#000;display:block}
  #b34fm .media.closed .ytwrap,#b34fm .media.closed .podwrap{display:none}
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
  #b34fm .ctl .tune{flex:1;height:40px;border-radius:999px;border:0;background:#2ee6d0;color:#04100f;font-weight:700;letter-spacing:.06em}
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
  #b34fm .ft{padding:6px 12px 8px;font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#9fb3ad;display:flex;justify-content:space-between;border-top:1px solid #1c3a36}
  #b34fm button:focus-visible,#b34fm li:focus-visible,#b34fm a:focus-visible{outline:2px solid #3df58f;outline-offset:2px}
  /* collapsed: slim bar; YouTube keeps a >=200x200 visible mini-player */
  #b34fm.collapsed{width:min(340px,calc(100vw - 20px))}
  #b34fm.collapsed .info,#b34fm.collapsed .ft,#b34fm.collapsed .credit,#b34fm.collapsed .tag,#b34fm.collapsed .kicker,#b34fm.collapsed [data-h="video"],#b34fm.collapsed [data-h="info"]{display:none}
  #b34fm.collapsed .ytwrap{width:100%;min-width:200px;min-height:200px}
  #b34fm.collapsed .podwrap{display:none}
  #b34fm.collapsed .np{padding:6px 12px 0}
  #b34fm.collapsed .title{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  /* minimised YouTube: 200x200 corner video (YouTube minimum viewport) with the control bar ABOVE it, never on top of it */
  #b34fm.collapsed.yt-mini{width:200px}
  #b34fm.collapsed.yt-mini .media{padding:0}
  #b34fm.collapsed.yt-mini .ytwrap{width:200px;height:200px;min-width:200px;min-height:200px;aspect-ratio:auto;border-radius:0 0 15px 15px}
  #b34fm.collapsed.yt-mini .np{display:none}
  #b34fm.collapsed.yt-mini .prog{display:none}
  #b34fm.collapsed.yt-mini .hd{padding:6px 8px;cursor:grab;touch-action:none}
  #b34fm.collapsed.yt-mini .hd .brand,#b34fm.collapsed.yt-mini .hd .badge,#b34fm.collapsed.yt-mini .hd .live{display:none}
  #b34fm.collapsed.yt-mini .ctl{padding:5px 8px}
  #b34fm.collapsed.yt-mini .ctl button{width:30px;height:30px;font-size:12px}
  #b34fm.collapsed.yt-mini .ctl .pp{width:34px;height:34px}
  #b34fm.dock-bl{left:14px;right:auto}
  #b34fm .grip{display:none;font-size:12px;color:#9fb3ad;margin-right:auto}
  #b34fm.collapsed.yt-mini .grip{display:inline}
  @media (max-width:420px){#b34fm{right:8px;bottom:8px}}
  `;

  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(s) { s = Math.max(0, Math.floor(s || 0)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }

  var root;
  function build() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    root = el(`<section id="b34fm" role="region" aria-label="B34N5 FM radio player">
      <div class="hd">
        <span class="grip" aria-hidden="true">⠿</span><span class="brand">B34N5 <span>FM</span></span><span class="badge">PREVIEW</span>
        <span class="live" id="fmLive">● ON AIR</span>
        <button class="hbtn" data-h="video" aria-pressed="true" aria-label="Show or hide video window" title="Video window">▣</button>
        <button class="hbtn" data-h="info" aria-pressed="false" aria-label="Show or hide info and Up Next" title="Info / Up Next">ℹ</button>
        <button class="hbtn" data-h="collapse" aria-pressed="false" aria-label="Collapse to slim bar" title="Collapse">▁</button>
      </div>
      <div class="media" id="fmMedia">
        <div class="ytwrap" id="fmYT" hidden><div id="fmYTPlayer"></div></div>
        <div class="podwrap" id="fmPod" hidden></div>
      </div>
      <div class="np" aria-live="polite">
        <div class="kicker" id="fmKicker">Now Playing</div>
        <div class="title" id="fmTitle">Loading…</div>
        <div class="credit" id="fmCredit"></div>
        <span class="tag" id="fmTag"></span>
      </div>
      <div class="ctl" id="fmCtl">
        <button class="tune" id="fmTune">▶ TUNE IN</button>
        <button id="fmPrev" aria-label="Previous" hidden>⏮</button>
        <button class="pp" id="fmPP" aria-label="Play" hidden>▶</button>
        <button id="fmNext" aria-label="Skip to next" hidden>⏭</button>
        <span class="time" id="fmTime"></span>
      </div>
      <div class="prog"><i id="fmProg"></i></div>
      <div class="info" id="fmInfo">
        <div id="fmScriptWrap" hidden><h3>Scripted filler</h3><div class="script" id="fmScript"></div></div>
        <div id="fmEduWrap" hidden><h3>Education picks · XRPL (embed-only)</h3><ol id="fmEdu"></ol></div>
        <h3>Up Next · one-hour clock</h3><ol id="fmList"></ol>
        <h3>About this preview</h3>
        <div class="script" style="font-size:12px">Playback carries across pages by saving the clock position in this browser (localStorage). Trade-off: a full page load stops the audio for a moment, and browsers block auto-resume until you click, so after moving pages press play (or Tune in) to continue from the saved spot. YouTube videos play in the official embedded player (min 200×200, never hidden).</div>
      </div>
      <div class="ft"><span>Unlisted preview · AI voice: Piper p326</span><span>© B34N5 2026</span></div>
    </section>`);
    document.body.appendChild(root);
    root.querySelector('[data-h="video"]').onclick = function () { ui.videoOpen = !ui.videoOpen; applyUI(); save(); };
    root.querySelector('[data-h="info"]').onclick = function () { ui.infoOpen = !ui.infoOpen; if (ui.infoOpen) ui.collapsed = false; applyUI(); save(); };
    root.querySelector('[data-h="collapse"]').onclick = function () { ui.collapsed = !ui.collapsed; ui.pinned = false; applyUI(); save(); };
    root.querySelector('#fmTune').onclick = tuneIn;
    root.querySelector('#fmPP').onclick = function () { playing ? pause() : play(); };
    root.querySelector('#fmNext').onclick = function () { load(idx + 1, playing); };
    root.querySelector('#fmPrev').onclick = function () { load(idx - 1, playing); };
    bindDrag();
    document.addEventListener('keydown', function (e) {
      if (!root.contains(document.activeElement)) return;
      if (e.key === 'Escape' && !ui.collapsed) { ui.collapsed = true; applyUI(); save(); }
    });
    audio.addEventListener('timeupdate', function () { tick(); maybeSave(); });
    audio.addEventListener('ended', function () { if (playing) load(idx + 1, true); });
    window.addEventListener('pagehide', save);
  }

  function item(i) {
    var c = D.clock[i];
    var src = c.kind === 'track' ? D.tracks : c.kind === 'education' ? D.education : D.fillers;
    return Object.assign({ kind: c.kind, id: c.id }, src[c.id]);
  }
  function isYT(it) { return it.kind === 'track' && !!it.youtube; }

  function applyUI() {
    var it = D ? item(idx) : null;
    root.classList.toggle('collapsed', ui.collapsed);
    root.classList.toggle('info-open', ui.infoOpen && !ui.collapsed);
    var m = root.querySelector('#fmMedia');
    // YouTube: never fully hidden while it is the current item (YouTube API policy: min 200x200 viewport)
    var hideVideo = !ui.videoOpen && !(it && isYT(it));
    m.classList.toggle('closed', hideVideo);
    var vb = root.querySelector('[data-h="video"]');
    vb.setAttribute('aria-pressed', String(ui.videoOpen || (it && isYT(it))));
    vb.disabled = !!(it && isYT(it));
    vb.title = (it && isYT(it)) ? 'YouTube player stays visible (min 200×200)' : 'Video window';
    root.querySelector('[data-h="info"]').setAttribute('aria-pressed', String(ui.infoOpen));
    var cb = root.querySelector('[data-h="collapse"]');
    cb.setAttribute('aria-pressed', String(ui.collapsed));
    cb.textContent = ui.collapsed ? '▢' : '▁';
    cb.setAttribute('aria-label', ui.collapsed ? 'Expand player' : 'Collapse to slim bar');
    var mini = ui.collapsed && !!(it && isYT(it));
    root.classList.toggle('yt-mini', mini);
    if (mini) { if (!ui.pinned) autoDock(); else setCorner(ui.corner); }
    else { root.classList.remove('dock-bl'); root.style.left = ''; root.style.right = ''; }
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
      if (root.contains(e)) return;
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
      // hysteresis: only move if the other corner is clearly better
      if (ui.corner === 'br' && bl < br * 0.8) setCorner('bl');
      else if (ui.corner === 'bl' && br < bl * 0.8) setCorner('br');
      else setCorner(ui.corner);
      save();
    }, 150);
  }
  // ---- drag the mini video between bottom corners (drag handle = header, never the video) ----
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
        ui.pinned = true; // respect the user's choice until they expand/collapse again
        setCorner(r.left + r.width / 2 < window.innerWidth / 2 ? 'bl' : 'br');
        save();
      }
    }
    hd.addEventListener('pointerup', end); hd.addEventListener('pointercancel', end);
    // keyboard: arrow keys move the mini player between corners when the header collapse button is focused
    root.addEventListener('keydown', function (e) {
      if (!root.classList.contains('yt-mini')) return;
      if (e.key === 'ArrowLeft') { ui.pinned = true; setCorner('bl'); save(); }
      if (e.key === 'ArrowRight') { ui.pinned = true; setCorner('br'); save(); }
    });
    var re = function () { if (!ui.pinned) autoDock(); };
    window.addEventListener('scroll', re, { passive: true });
    window.addEventListener('resize', re);
    new MutationObserver(function (muts) { if (muts.some(function (m) { return !root.contains(m.target); })) re(); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
  }

  function tasl(t) {
    var src = t.source && /^https?:/.test(t.source) ? '<a href="' + esc(t.source) + '" target="_blank" rel="noopener nofollow">' + esc(t.source.replace(/^https?:\/\/(www\.)?/, '')) + '</a>' : esc(t.source || '');
    return '&ldquo;' + esc(t.title) + '&rdquo; by ' + esc(t.artist) + ' &mdash; ' + src + ' &mdash; ' + esc(t.licence);
  }

  function render() {
    var it = item(idx);
    var k = root.querySelector('#fmKicker');
    root.querySelector('#fmTitle').textContent = it.title;
    var tag = root.querySelector('#fmTag'); tag.className = 'tag';
    if (it.kind === 'track') {
      k.textContent = 'Now Playing';
      root.querySelector('#fmCredit').innerHTML = tasl(it);
      tag.textContent = isYT(it) ? 'Official YouTube player · CC BY' : 'Hosted audio · played unaltered · no voiceover over music';
    } else if (it.kind === 'education') {
      k.textContent = 'Education · XRPL';
      root.querySelector('#fmCredit').innerHTML = esc(it.show) + ' &mdash; <a href="' + esc(it.page) + '" target="_blank" rel="noopener nofollow">official episode page</a> &mdash; embed-only';
      tag.textContent = 'Education slot · official embedded player'; tag.classList.add('edu');
    } else {
      k.textContent = 'Filler · ' + (it.type || 'scripted');
      root.querySelector('#fmCredit').textContent = 'Scripted segment, read by the B34N5 FM AI voice (Piper p326)';
      tag.textContent = 'Scripted filler · between tracks only'; tag.classList.add('script');
    }
    root.querySelector('#fmLive').classList.toggle('on', playing);
    var pp = root.querySelector('#fmPP'); pp.textContent = playing ? '❚❚' : '▶'; pp.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    // script
    var sw = root.querySelector('#fmScriptWrap');
    if (it.kind === 'filler') { sw.hidden = false; root.querySelector('#fmScript').textContent = it.script; } else sw.hidden = true;
    // education list
    var ew = root.querySelector('#fmEduWrap'), eo = root.querySelector('#fmEdu'); ew.hidden = false; eo.innerHTML = '';
    Object.keys(D.education).forEach(function (id) {
      var e = D.education[id], li = document.createElement('li'); li.tabIndex = 0;
      li.innerHTML = '<span>🎓</span><span>' + esc(e.title) + '<small>' + esc(e.show) + ' · ' + esc(e.duration) + ' · embed-only</small></span><span class="k">EMBED</span>';
      li.onclick = function () { jumpTo('education', id); };
      li.onkeydown = function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); li.onclick(); } };
      eo.appendChild(li);
    });
    // clock list
    var ol = root.querySelector('#fmList'); ol.innerHTML = '';
    D.clock.forEach(function (c, i) {
      var x = item(i), li = document.createElement('li'); li.tabIndex = 0; if (i === idx) li.className = 'cur';
      var sub = x.kind === 'track' ? esc(x.artist) + ' · ' + esc(x.licence) : x.kind === 'education' ? 'Education · embed-only' : 'Scripted filler';
      var kk = x.kind === 'track' ? (isYT(x) ? 'YOUTUBE' : 'TRACK') : x.kind === 'education' ? 'EDU' : 'FILLER';
      li.innerHTML = '<span>' + String(i + 1).padStart(2, '0') + '</span><span>' + esc(x.title) + '<small>' + sub + '</small></span><span class="k">' + kk + '</span>';
      li.onclick = function () { load(i, playing || tuned); };
      li.onkeydown = function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); li.onclick(); } };
      ol.appendChild(li);
    });
    applyUI();
  }
  function jumpTo(kind, id) {
    for (var i = 0; i < D.clock.length; i++) if (D.clock[i].kind === kind && D.clock[i].id === id) return load(i, playing || tuned);
    // not in clock: temporarily play via replacing? keep simple: play edu in place by swapping current slot reference
    D.clock[idx] = { kind: kind, id: id }; load(idx, playing || tuned);
  }

  // ---- YouTube IFrame API (nocookie) ----
  function ensureYT(cb) {
    if (ytReady) return cb();
    pendingYT = cb;
    if (window.YT && window.YT.Player) { ytReady = true; return cb(); }
    var prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function () { if (prev) prev(); ytReady = true; if (pendingYT) { var f = pendingYT; pendingYT = null; f(); } };
    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      var s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
    }
  }
  function ytLoad(id, start, autoplay) {
    root.querySelector('#fmYT').hidden = false;
    ensureYT(function () {
      if (!yt) {
        yt = new YT.Player('fmYTPlayer', {
          host: 'https://www.youtube-nocookie.com', videoId: id,
          playerVars: { playsinline: 1, rel: 0, start: Math.floor(start || 0), origin: location.origin },
          events: {
            onReady: function () { if (start) yt.seekTo(start, true); if (autoplay) yt.playVideo(); },
            onStateChange: function (e) {
              if (e.data === YT.PlayerState.ENDED && playing) load(idx + 1, true);
              if (e.data === YT.PlayerState.PLAYING) { playing = true; render(); }
              if (e.data === YT.PlayerState.PAUSED) { playing = false; render(); save(); }
            }
          }
        });
      } else {
        if (autoplay) yt.loadVideoById({ videoId: id, startSeconds: start || 0 });
        else yt.cueVideoById({ videoId: id, startSeconds: start || 0 });
      }
    });
  }
  function ytStop() { root.querySelector('#fmYT').hidden = true; if (yt && yt.pauseVideo) try { yt.pauseVideo(); } catch (e) {} }

  // ---- podcast embed (Buzzsprout official iframe) ----
  function podLoad(it) {
    var p = root.querySelector('#fmPod'); p.hidden = false;
    p.innerHTML = '<iframe title="' + esc(it.title) + ' (official Buzzsprout player)" src="' + esc(it.iframe) + '" loading="lazy" allow="autoplay" referrerpolicy="strict-origin-when-cross-origin"></iframe>';
  }
  function podStop() { var p = root.querySelector('#fmPod'); p.hidden = true; p.innerHTML = ''; }

  function load(i, autoplay, startAt) {
    audio.pause(); ytStop(); podStop();
    idx = (i + D.clock.length) % D.clock.length; pos = startAt || 0;
    var it = item(idx); curKind = it.kind; playing = !!autoplay;
    if (isYT(it)) { ytLoad(it.youtube, pos, playing); }
    else if (it.kind === 'education') { podLoad(it); playing = false; /* listener presses play inside the official embed */ }
    else if (it.audio) {
      audio.src = BASE + it.audio;
      if (pos) audio.addEventListener('loadedmetadata', function h() { audio.currentTime = pos; audio.removeEventListener('loadedmetadata', h); });
      if (playing) audio.play().catch(function () { playing = false; render(); });
    }
    render(); tick(); save();
  }
  function play() {
    var it = item(idx); tuned = true; showTuned();
    if (isYT(it)) { playing = true; if (yt && yt.playVideo) yt.playVideo(); }
    else if (it.kind === 'education') { /* official embed has its own play button */ }
    else { playing = true; audio.play().catch(function () { playing = false; }); }
    render();
  }
  function pause() {
    var it = item(idx); playing = false;
    if (isYT(it)) { if (yt && yt.pauseVideo) yt.pauseVideo(); } else audio.pause();
    render(); save();
  }
  function tuneIn() { tuned = true; showTuned(); play(); }
  function showTuned() {
    root.querySelector('#fmTune').hidden = true;
    ['#fmPrev', '#fmPP', '#fmNext'].forEach(function (s) { root.querySelector(s).hidden = false; });
  }

  function curTime() {
    var it = item(idx);
    if (isYT(it)) { try { return yt && yt.getCurrentTime ? yt.getCurrentTime() : pos; } catch (e) { return pos; } }
    if (it.kind === 'education') return 0;
    return audio.currentTime || pos;
  }
  function curDur() {
    var it = item(idx);
    if (isYT(it)) { try { return yt && yt.getDuration ? yt.getDuration() : 0; } catch (e) { return 0; } }
    return audio.duration || 0;
  }
  function tick() {
    var t = curTime(), d = curDur();
    root.querySelector('#fmTime').textContent = d ? fmt(t) + ' / ' + fmt(d) : '';
    root.querySelector('#fmProg').style.width = (d ? (t / d * 100) : 0) + '%';
  }
  setInterval(function () { if (D) { tick(); if (playing) save(); } }, 2000);

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ idx: idx, t: curTime(), playing: playing, tuned: tuned, ui: ui, ts: Date.now() })); } catch (e) {}
  }
  function restore() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }

  build();
  fetch(BASE + 'data.json').then(function (r) { return r.json(); }).then(function (d) {
    D = d;
    var s = restore();
    if (s && s.ui) ui = Object.assign(ui, s.ui);
    var q = parseInt(new URLSearchParams(location.search).get('fm'), 10);
    var i = Number.isInteger(q) && q >= 1 && q <= D.clock.length ? q - 1 : (s && Number.isInteger(s.idx) && s.idx < D.clock.length ? s.idx : 0);
    if (new URLSearchParams(location.search).get('min') === '1') ui.collapsed = true;
    load(i, false, s ? s.t || 0 : 0);
    if (s && s.tuned) {
      // Returning visitor: keep Tune in available; browsers block auto-resume without a click.
      root.querySelector('#fmTune').textContent = '▶ RESUME';
    }
  });
})();
