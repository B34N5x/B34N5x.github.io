// QREADY UI. Read-only: takes a public address, never a seed. No innerHTML anywhere.
(function () {
  "use strict";
  var NETS = {
    mainnet: { name: "Mainnet", other: "Testnet", fullFrom: 32570, servers: ["wss://xrplcluster.com", "wss://s2.ripple.com", "wss://s1.ripple.com"],
               banner: "Mainnet: real XRP, read-only, never enter a seed." },
    testnet: { name: "Testnet", other: "Mainnet", fullFrom: 100, servers: ["wss://s.altnet.rippletest.net:51233", "wss://testnet.xrpl-labs.com"],
               banner: "Testnet: test XRP with no real value, read-only." }
  };
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var M = window.Motion || {};
  var animate = M.animate, inView = M.inView, stagger = M.stagger, scrollFn = M.scroll;
  var canMove = !reduce && typeof animate === "function";

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = String(text); return n; }
  function short(a) { return a && a.length > 14 ? a.slice(0, 6) + "\u2026" + a.slice(-5) : a; }
  function selNet() { var r = document.querySelector('input[name="net"]:checked'); return r && NETS[r.value] ? r.value : "mainnet"; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  var form = $("qr-form"), addrIn = $("qr-addr"), goBtn = $("qr-go"), errP = $("qr-err");
  var s1 = $("qr-s1"), s2 = $("qr-s2"), s3 = $("qr-s3");
  var running = false;

  /* ---------- progress bar on scroll (small, cheap) ---------- */
  if (canMove && typeof scrollFn === "function") {
    try { scrollFn(animate($("qr-progress"), { scaleX: [0, 1] }, { ease: "linear" })); } catch (_) {}
  }

  /* ---------- hero background: a slow lattice of keys, light and pausable ---------- */
  (function hero() {
    var host = document.querySelector(".qr-hero");
    if (!host || !host.getContext && !document.createElement("canvas").getContext) return;
    var c = el("canvas", "qr-herobg"); c.setAttribute("aria-hidden", "true"); host.insertBefore(c, host.firstChild);
    var ctx = c.getContext("2d"), w = 0, h = 0, nodes = [], raf = 0, last = 0, visible = true;
    function size() {
      var r = host.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 1.5);
      w = Math.max(1, r.width); h = Math.max(1, r.height);
      c.width = Math.floor(w * d); c.height = Math.floor(h * d); ctx.setTransform(d, 0, 0, d, 0, 0);
      var n = w < 600 ? 14 : 26; nodes = [];
      for (var i = 0; i < n; i++) nodes.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * .18, vy: (Math.random() - .5) * .18, p: Math.random() * 6.28 });
    }
    function draw(t) {
      ctx.clearRect(0, 0, w, h);
      var i, j, a, b, dx, dy, d, lim = w < 600 ? 110 : 150;
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i];
        if (!reduce) { a.x += a.vx; a.y += a.vy; if (a.x < 0 || a.x > w) a.vx *= -1; if (a.y < 0 || a.y > h) a.vy *= -1; }
        for (j = i + 1; j < nodes.length; j++) {
          b = nodes[j]; dx = a.x - b.x; dy = a.y - b.y; d = Math.sqrt(dx * dx + dy * dy);
          if (d < lim) { ctx.strokeStyle = "rgba(46,230,208," + (0.16 * (1 - d / lim)) + ")"; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
        }
      }
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i]; var pulse = 0.5 + 0.5 * Math.sin((t || 0) / 1400 + a.p);
        ctx.fillStyle = "rgba(61,245,143," + (0.25 + 0.3 * pulse) + ")"; ctx.beginPath(); ctx.arc(a.x, a.y, 1.6, 0, 6.283); ctx.fill();
        if (i % 6 === 0) { ctx.strokeStyle = "rgba(61,245,143," + (0.2 + 0.25 * pulse) + ")"; ctx.beginPath(); ctx.arc(a.x, a.y, 5 + pulse * 2, 0, 6.283); ctx.stroke(); }
      }
    }
    function loop(t) { raf = 0; if (!visible || document.hidden) return; if (t - last > 33) { last = t; draw(t); } raf = requestAnimationFrame(loop); }
    function start() { if (reduce) { draw(0); return; } if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop); }
    size(); start();
    window.addEventListener("resize", function () { size(); if (reduce) draw(0); }, { passive: true });
    document.addEventListener("visibilitychange", function () { if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else start(); });
    if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) start(); }).observe(host);
  })();

  /* ---------- network switch ---------- */
  function applyNet() {
    var k = selNet();
    document.body.setAttribute("data-network", k);
    var b = $("netbanner"); b.className = "netbanner " + k; $("netbanner-text").textContent = NETS[k].banner;
  }
  Array.prototype.forEach.call(document.querySelectorAll('input[name="net"]'), function (r) { r.addEventListener("change", applyNet); });
  applyNet();

  /* ---------- steps ---------- */
  function setStep(n) {
    Array.prototype.forEach.call(document.querySelectorAll("#qr-steps li"), function (li) {
      var i = Number(li.getAttribute("data-step"));
      li.classList.toggle("is-active", i === n); li.classList.toggle("is-done", i < n);
      if (i === n) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    s1.hidden = n !== 1; s2.hidden = n !== 2; s3.hidden = n !== 3;
  }
  function showErr(msg, link) {
    errP.hidden = false; errP.textContent = msg;
    if (link) { errP.append(" "); errP.append(link); }
  }
  function clearErr() { errP.hidden = true; errP.textContent = ""; }

  /* ---------- guide the eye to the call to action ---------- */
  function looksValid(v) { return /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(v.trim()); }
  addrIn.addEventListener("input", function () { clearErr(); goBtn.classList.toggle("is-ready", looksValid(addrIn.value)); });
  function looksLikeSecret(s) { var t = s.trim(); return /^s[1-9A-HJ-NP-Za-km-z]{20,}$/.test(t) || (/\s/.test(t) && t.split(/\s+/).length >= 12); }

  /* ---------- connection with server rotation ---------- */
  function makeRequester(netKey) {
    var net = NETS[netKey], idx = 0, client = null, rotations = 0;
    async function connectFrom(start) {
      for (var k = 0; k < net.servers.length; k++) {
        var i = (start + k) % net.servers.length, c = new xrpl.Client(net.servers[i], { connectionTimeout: 7000 });
        try { await c.connect(); client = c; idx = i; return; } catch (_) { try { await c.disconnect(); } catch (__) {} }
      }
      throw new Error("no server");
    }
    async function rotate() {
      try { if (client) await client.disconnect(); } catch (_) {}
      client = null; rotations++;
      await connectFrom(idx + 1);
    }
    var api = {
      open: function () { return connectFrom(0); },
      request: async function (cmd) {
        var lastErr;
        for (var n = 0; n <= net.servers.length; n++) {
          try { return await client.request(cmd); }
          catch (e) {
            var code = e && e.data && e.data.error;
            if (code === "actNotFound" || code === "actMalformed" || code === "invalidParams") throw e;
            lastErr = e;
            if (n < net.servers.length) await rotate();
          }
        }
        throw lastErr || new Error("failed");
      },
      close: async function () { try { if (client) await client.disconnect(); } catch (_) {} }
    };
    return api;
  }

  /* ---------- scan screen ---------- */
  var STAGE_TEXT = {
    account: "Looking up the account\u2026",
    signers: "Checking for a signer list\u2026",
    history: "Reading the signing history\u2026",
    regular: "Checking the regular key\u2026",
    quorum: "Checking the signer list keys\u2026",
    done: "Done."
  };
  var STAGE_CHIP = { account: "account", signers: "signers", history: "history", regular: "paths", quorum: "paths" };
  function chipSet(name, cls) {
    var li = document.querySelector('#qr-chips li[data-st="' + name + '"]'); if (!li) return;
    li.classList.remove("is-run", "is-done"); if (cls) li.classList.add(cls);
  }
  var seenChips = {};
  function onStage(st) {
    var scanText = $("qr-scan-text");
    if (st === "done") {
      ["account", "signers", "history", "paths"].forEach(function (n) { chipSet(n, "is-done"); });
      $("qr-bar-fill").parentNode.classList.add("is-done"); scanText.textContent = STAGE_TEXT.done; return Promise.resolve();
    }
    var chip = STAGE_CHIP[st];
    Object.keys(seenChips).forEach(function (k) { if (k !== chip) chipSet(k, "is-done"); });
    seenChips[chip] = true; chipSet(chip, "is-run"); scanText.textContent = STAGE_TEXT[st];
    return wait(reduce ? 0 : 260);
  }
  function onProgress(n) { $("qr-scan-text").textContent = "Reading the signing history\u2026 " + n + " transactions so far"; }

  /* ---------- plain-English content ---------- */
  var BUCKET = {
    EXPOSED_MASTER_ACTIVE: "Exposed: the master key is public on the ledger and still works.",
    EXPOSED_QUORUM_REACHED: "Exposed: enough multi-sign keys are public to reach the quorum.",
    EXPOSED_REGULAR_KEY: "Exposed: the regular key is public on the ledger.",
    SAFE_NEVER_SIGNED: "Not exposed yet: this account has never signed a transaction.",
    SAFE_ROTATED_AND_DISABLED: "Not exposed: the master key is switched off and every key that can still sign is hidden.",
    SAFE_ACTIVE_UNEXPOSED: "Not exposed: none of the keys that can sign for this account is public yet."
  };
  var TYPE_NOTE = { Ed25519: "Ed25519 (the key starts with ED)", secp256k1: "secp256k1 (the key starts with 02 or 03)" };

  function verdictFor(r) {
    var hasRK = !!r.regularKey, b = r.bucket;
    if (r.uncertain) return { cls: "info", tag: "Couldn\u2019t confirm", title: "We couldn\u2019t look through all of this account\u2019s history.",
      text: "No exposed key turned up in the part we read, but that does not prove it is safe. Very busy accounts have long histories and public servers limit how much one visit can read." };
    if (r.locked) return { cls: "bad", tag: "Warning", title: "No key can sign for this account.", text: "The master key is switched off and there is no regular key or signer list. Nobody, including the owner, can send from it." };
    if (b === "EXPOSED_MASTER_ACTIVE") return hasRK
      ? { cls: "warn", tag: "Ready to rotate", title: "Your main key is public, and you already have a regular key.", text: "That is the right set-up for swapping keys later, only if you know how; otherwise do nothing. If you do go ahead, test the regular key, back it up, then decide whether to switch the master key off." }
      : { cls: "warn", tag: "Consider a backup key", title: "Your main key is public and there is no regular key yet.", text: "A regular key lets you swap signing keys later without changing your address, only if you know how; otherwise do nothing." };
    if (b === "EXPOSED_REGULAR_KEY") return { cls: "warn", tag: "Ready to rotate", title: "Your regular key is public.", text: "You can swap it for a new regular key without changing your address, only if you know how; otherwise do nothing. The new one stays hidden until it signs." };
    if (b === "EXPOSED_QUORUM_REACHED") return { cls: "warn", tag: "Review your signers", title: "Enough of your multi-sign keys are public to approve transactions.", text: "Consider replacing the exposed signers in your signer list, only if you know how; otherwise do nothing." };
    if (b === "SAFE_NEVER_SIGNED") return { cls: "good", tag: "Good", title: "Nothing is exposed yet.", text: "This account has never signed a transaction, so its public key is not on the ledger. Its first outgoing transaction will reveal the key it signs with." };
    return { cls: "good", tag: "Good", title: "No key that can sign is public right now.", text: "That can change the moment a transaction is signed, because signing puts the key on the ledger." };
  }

  function tilesFor(r) {
    var t = [], sl = r.signerList, scannedAll = r.scanned.complete;
    // master key
    var m = { icon: "M", title: "Master key" };
    if (r.masterExposed && !r.disabled) { m.state = "Public and active"; m.cls = "warn"; }
    else if (r.masterExposed && r.disabled) { m.state = "Public, but switched off"; m.cls = "good"; }
    else if (r.disabled) { m.state = "Switched off"; m.cls = "good"; }
    else if (!r.signedAny && scannedAll) { m.state = "Hidden: never signed"; m.cls = "good"; }
    else if (!scannedAll) { m.state = "Not seen (partly checked)"; m.cls = ""; }
    else { m.state = "Not public so far"; m.cls = "good"; }
    m.what = "The master key is the key your address was made from. Unless it is switched off, whoever holds it controls the account.";
    var mm = [];
    if (r.masterExposed && !r.disabled) mm.push("It appeared in a signed transaction, so it is public and it still works. That is the main thing a future quantum attacker would aim at.");
    else if (r.masterExposed) mm.push("It was public in the past, but it is switched off, so it can no longer sign for this account.");
    else if (r.disabled) mm.push("It is switched off, so it cannot sign for this account.");
    else mm.push("It has not signed anything we could find, so only a fingerprint of it is on the ledger.");
    if (r.masterExposed && r.masterKeyType) mm.push("Key type: " + TYPE_NOTE[r.masterKeyType] + ".");
    else if (r.recent && r.recent.type) mm.push("A transaction we read was signed with a " + TYPE_NOTE[r.recent.type] + " key" + (r.recent.isMaster ? "." : " (a different key from the master)."));
    else mm.push("A key\u2019s type can only be read from a transaction it signed, so it isn\u2019t shown here.");
    m.means = mm.join(" ");
    t.push(m);

    // regular key
    var g = { icon: "R", title: "Regular key" };
    if (!r.regularKey) { g.state = "Not set"; g.cls = ""; }
    else if (r.rkExposed) { g.state = "Set, and its key is public"; g.cls = "warn"; }
    else if (!scannedAll) { g.state = "Set, not seen public (partly checked)"; g.cls = ""; }
    else { g.state = "Set, and its key is hidden"; g.cls = "good"; }
    g.what = "A regular key is a second key that can sign for your account. You can swap it for a new one at any time and your address stays the same. That is how key rotation works on the XRP Ledger today.";
    g.means = r.regularKey
      ? "A regular key becomes public as soon as it signs a transaction. Test it with a small transaction and keep a backup of it before you rely on it."
      : "You can\u2019t rotate keys yet. Setting a regular key, in your own wallet such as Xaman, is the first step.";
    g.code = r.regularKey || null;
    if (r.rkExposed && r.rkKeyType) g.means += " Its key type: " + TYPE_NOTE[r.rkKeyType] + ".";
    t.push(g);

    // signer list
    var s = { icon: "S", title: "Signer list (multi-sign)" };
    if (!sl) { s.state = "None"; s.cls = ""; }
    else {
      var reached = sl.quorum > 0 && (sl.exposedWeight || 0) >= sl.quorum;
      s.state = "Needs " + sl.quorum + " of " + sl.signers.reduce(function (a, x) { return a + x.weight; }, 0) + " signer weight";
      s.cls = reached ? "warn" : "good";
    }
    s.what = "Multi-signing means several keys have to agree before a transaction is approved. The quorum is the total signer weight that is needed.";
    s.means = !sl ? "This account has no signer list, so only the keys above can sign for it."
      : ((sl.exposedWeight || 0) >= sl.quorum && sl.quorum > 0
        ? "The signers whose keys are public add up to " + sl.exposedWeight + ", which meets the quorum of " + sl.quorum + "."
        : "Signers whose keys are public add up to " + (sl.exposedWeight || 0) + ", which is below the quorum of " + sl.quorum + ".");
    s.list = sl ? sl.signers : null;
    t.push(s);

    // exposure
    var e = { icon: "!", title: "Exposure" };
    if (r.uncertain) { e.state = "Couldn\u2019t confirm"; e.cls = ""; }
    else if (r.bucket.indexOf("EXPOSED") === 0) { e.state = "Exposed"; e.cls = "warn"; }
    else { e.state = "Not exposed"; e.cls = "good"; }
    e.what = "An account counts as exposed if any way of signing that works today has its public key on the ledger.";
    e.means = (r.uncertain ? "We could not read the whole history, so we can\u2019t say. " : BUCKET[r.bucket] + " ") +
      "Not exposed today is not the same as quantum-proof: the next transaction signed puts that key on the ledger. " +
      "We read " + r.scanned.txCount + " transaction" + (r.scanned.txCount === 1 ? "" : "s") + " for this account" + (r.scanned.complete ? " (its whole history)." : " (the newest part of its history).");
    t.push(e);
    return t;
  }

  function slowWarning(id) {
    var aside = el("aside", "qr-slow");
    aside.setAttribute("role", "note");
    aside.setAttribute("aria-labelledby", id);
    var h = el("h3", null, "Stop. Don\u2019t touch your wallet settings unless you know how.");
    h.id = id;
    aside.append(h);
    aside.append(el("p", null, "There is nothing to do on Mainnet today, because quantum-safe keys aren\u2019t live yet. Changing keys or switching off your master key the wrong way can lock you out of your funds forever."));
    aside.append(el("p", null, "If you\u2019re unsure, leave your wallet as it is and keep your seed safe offline. Never follow \u201Cquantum migration\u201D links or DMs, and never share your seed."));
    var d = el("details", "qr-slow-why"), sum = el("summary", null, "Why can I get locked out?");
    d.append(sum, el("p", null, "If you switch off your master key without a working, backed-up regular key or signer list, nobody can sign for your account, and no one can recover it."));
    aside.append(d);
    return aside;
  }

  function nextSteps(r) {
    var wrap = el("div");
    wrap.append(slowWarning("qr-slow-result-h"));
    var box = el("div"), h = el("h3", null, "What you can do"), ol = el("ol");
    function li(txt) { ol.append(el("li", null, txt)); }
    if (!r.regularKey && !r.locked) li("A regular key lets you swap signing keys later without changing your address. Set one in your own wallet, such as Xaman, only if you know how; otherwise do nothing.");
    if (r.regularKey) li("If you know how, test your regular key with a small transaction and keep a safe backup of it. Only then think about switching the master key off. If you\u2019re unsure, do nothing.");
    if (r.bucket === "EXPOSED_QUORUM_REACHED") li("If you know how, replace the exposed signers in your signer list using your own wallet; otherwise do nothing.");
    if (r.bucket === "SAFE_NEVER_SIGNED") li("Plan ahead only if you know how: your first outgoing transaction reveals the key that signs it. A regular key lets you swap that key afterwards. If you\u2019re unsure, leave the account as it is.");
    li("Never share your seed or secret key with anyone. This page never asks for one.");
    li("Ignore anyone offering a \u201Cquantum migration\u201D that asks for your seed or for XRP. It is a scam.");
    box.append(h, ol);
    var n1 = el("p", "qr-note", "Rotating keys today only moves you to another classical key (Ed25519 or secp256k1). It hides the old key, but any key is public once it signs. Real quantum protection needs a post-quantum amendment, and none is live on Mainnet yet.");
    var n2 = el("p", "qr-note", "Before you switch the master key off, test a working regular key and back it up. If the master is off and the regular key is lost, nobody can sign for the account again.");
    wrap.append(box, n1, n2);
    return wrap;
  }

  /* ---------- tiles ---------- */
  function buildTile(spec, i) {
    var tile = el("div", "qr-tile"), bid = "qr-tb-" + i;
    var btn = el("button"); btn.type = "button"; btn.className = "qr-tilebtn"; btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", bid);
    var ic = el("span", "qr-icon", spec.icon); ic.setAttribute("aria-hidden", "true");
    var tx = el("span"), tt = el("span", "qr-ttitle", spec.title), st = el("span", "qr-tstate " + (spec.cls || ""), spec.state);
    tx.append(tt, st);
    var ch = el("span", "qr-chev"); ch.setAttribute("aria-hidden", "true");
    btn.append(ic, tx, ch);
    var body = el("div", "qr-tbody"); body.id = bid; body.setAttribute("role", "region"); body.setAttribute("aria-label", spec.title + " details");
    var wrap = el("div"), inn = el("div", "qr-tbody-in");
    inn.append(el("h4", null, "What it is"), el("p", null, spec.what), el("h4", null, "What it means here"), el("p", null, spec.means));
    if (spec.code) { var c = el("code", null, spec.code); var p = el("p"); p.append(c); inn.append(el("h4", null, "Regular key address"), p); }
    if (spec.list && spec.list.length) {
      inn.append(el("h4", null, "Signers"));
      var ul = el("ul");
      spec.list.slice(0, 32).forEach(function (sg) {
        ul.append(el("li", null, short(sg.account) + " \u00b7 weight " + sg.weight + " \u00b7 " + (sg.exposed ? "key is public" : (sg.known ? "key is hidden" : "not checked"))));
      });
      inn.append(ul);
    }
    wrap.append(inn); body.append(wrap);
    tile.append(btn, body);
    btn.addEventListener("click", function () {
      var open = !tile.classList.contains("is-open");
      tile.classList.toggle("is-open", open); btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    tile.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse" || reduce) return;
      var b = tile.getBoundingClientRect(); tile.style.setProperty("--mx", (e.clientX - b.left) + "px"); tile.style.setProperty("--my", (e.clientY - b.top) + "px");
    });
    return tile;
  }

  function render(r, net) {
    $("qr-r-addr").textContent = r.addr + " \u00b7 " + NETS[net].name + (r.ledger ? " \u00b7 validated ledger " + r.ledger : "");
    var v = verdictFor(r), vb = $("qr-verdict");
    vb.className = "qr-verdict " + v.cls; vb.replaceChildren(el("span", "qr-vtag", v.tag), el("strong", null, v.title), el("p", null, v.text));
    var grid = $("qr-tiles"); grid.replaceChildren();
    tilesFor(r).forEach(function (spec, i) { grid.append(buildTile(spec, i)); });
    var nx = $("qr-next"); nx.replaceChildren(nextSteps(r)); nx.className = "qr-next";
    setStep(3);
    var heading = $("qr-s3-title");
    if (canMove) {
      var tiles = Array.prototype.slice.call(grid.children);
      Array.prototype.forEach.call(tiles, function (x) { x.style.opacity = "0"; });
      nx.style.opacity = "0";
      animate(vb, { opacity: [0, 1], y: [14, 0] }, { duration: 0.4 });
      animate(tiles, { opacity: [0, 1], y: [18, 0] }, { duration: 0.45, delay: stagger ? stagger(0.14, { startDelay: 0.25 }) : 0.3 });
      animate(nx, { opacity: [0, 1] }, { duration: 0.4, delay: 0.25 + 0.14 * tiles.length });
      setTimeout(function () { // safety net: never leave results hidden
        tiles.concat([nx, vb]).forEach(function (x) { if (parseFloat(getComputedStyle(x).opacity) < 1) { x.style.opacity = "1"; x.style.transform = "none"; } });
      }, 2600);
    }
    heading.focus({ preventScroll: true });
    s3.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  /* ---------- submit ---------- */
  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    if (running) return;
    clearErr();
    var raw = addrIn.value, addr = raw.trim(), netKey = selNet(), net = NETS[netKey];
    if (looksLikeSecret(raw)) { addrIn.value = ""; goBtn.classList.remove("is-ready"); return showErr("That looks like a seed or secret key. Never paste it anywhere, including here. Only a public address (starting with \u201Cr\u201D) is needed."); }
    if (!window.xrpl || !window.QReady) return showErr("Couldn\u2019t load the XRPL library. Check your internet connection and refresh.");
    if (/^[XT][1-9A-HJ-NP-Za-km-z]{30,}$/.test(addr)) return showErr("That looks like an X-address. Please use the classic address that starts with \u201Cr\u201D.");
    if (!/^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(addr) || !xrpl.isValidClassicAddress(addr)) return showErr("That doesn\u2019t look like a valid XRP address. It should start with \u201Cr\u201D and be 25 to 35 characters. Never paste a seed or secret here.");

    running = true; goBtn.disabled = true;
    seenChips = {}; ["account", "signers", "history", "paths"].forEach(function (n) { chipSet(n, null); });
    $("qr-bar-fill").parentNode.classList.remove("is-done"); $("qr-scan-text").textContent = "Connecting to a public " + net.name + " server\u2026";
    setStep(2);
    var q = makeRequester(netKey);
    try {
      await q.open();
      var res = await QReady.analyse(q.request, xrpl, addr, { onStage: onStage, onProgress: onProgress, fullFrom: net.fullFrom });
      if (!reduce) await wait(250);
      render(res, netKey);
    } catch (err) {
      setStep(1);
      var code = err && err.data && err.data.error;
      if (code === "actNotFound") {
        var a = el("a", null, "Try the " + net.other + " network."); a.href = "#"; a.addEventListener("click", function (ev) {
          ev.preventDefault(); var o = document.querySelector('input[name="net"][value="' + (netKey === "mainnet" ? "testnet" : "mainnet") + '"]'); if (o) { o.checked = true; applyNet(); } clearErr(); addrIn.focus();
        });
        showErr("Not found on " + net.name + ". This address hasn\u2019t been funded there, so it doesn\u2019t exist on that network yet.", a);
      } else if (code === "actMalformed") showErr("That address couldn\u2019t be read. Please check it and try again.");
      else showErr("Couldn\u2019t reach " + net.name + " right now, or the server was too busy. Please try again in a moment.");
    } finally { await q.close(); running = false; goBtn.disabled = false; }
  });

  $("qr-again").addEventListener("click", function () {
    setStep(1); addrIn.value = ""; goBtn.classList.remove("is-ready"); clearErr();
    s1.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); addrIn.focus({ preventScroll: true });
  });

  /* ---------- exposed vs safe stories ---------- */
  var SCENES = {
    receive: "You have only received. The ledger holds a fingerprint of your key (your address), not the key. Nothing is exposed yet.",
    signed: "You send a payment. To prove it is you, the transaction carries your public key, and now it sits on the ledger for good. That key is exposed.",
    rotated: "You swap to a new key (Key B) and switch the old one off. Key A is still public, but it can no longer sign. Key B stays hidden until it signs."
  };
  var sceneEl = $("qr-scene"), sceneTxt = $("qr-scene-text"), tabs = document.querySelectorAll(".qr-tabs [role=tab]");
  var slot = $("qr-slot").firstChild;
  var SLOT_TXT = { receive: "public key shown here", signed: "Key A (public)", rotated: "Key A (public, switched off)" };
  function setScene(k) {
    sceneEl.setAttribute("data-scene", k); sceneTxt.textContent = SCENES[k]; slot.textContent = SLOT_TXT[k];
    Array.prototype.forEach.call(tabs, function (b) { var on = b.getAttribute("data-scene") === k; b.setAttribute("aria-selected", on ? "true" : "false"); b.tabIndex = on ? 0 : -1; if (on) sceneEl.setAttribute("aria-labelledby", b.id); });
  }
  Array.prototype.forEach.call(tabs, function (b, i) {
    b.addEventListener("click", function () { setScene(b.getAttribute("data-scene")); });
    b.addEventListener("keydown", function (e) {
      var j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : -1; if (j < 0) return;
      j = (j + tabs.length) % tabs.length; tabs[j].focus(); setScene(tabs[j].getAttribute("data-scene")); e.preventDefault();
    });
  });
  setScene("receive");
  if (canMove && inView) { // play the three stories once as the section comes into view, then leave control to the reader
    var played = false;
    inView($("qr-viz"), function () {
      if (played) return; played = true;
      var order = ["signed", "rotated", "receive"], n = 0;
      (function nxt() { if (n >= order.length || userTouched) return; setScene(order[n++]); setTimeout(nxt, 1900); })();
    }, { amount: 0.5 });
  }
  var userTouched = false;
  Array.prototype.forEach.call(tabs, function (b) { b.addEventListener("pointerdown", function () { userTouched = true; }); b.addEventListener("keydown", function () { userTouched = true; }); });

  /* ---------- post-quantum: beat-by-beat story as you scroll ---------- */
  (function story() {
    var beats = Array.prototype.slice.call(document.querySelectorAll(".qr-rv"));
    var sizes = Array.prototype.slice.call(document.querySelectorAll(".qr-sizebar"));
    function setBars(full) {
      sizes.forEach(function (b) {
        var px = Number(b.getAttribute("data-b")) / 2420, u = b.firstChild; u.style.width = Math.max(1.5, px * 100) + "%";
        if (full) u.style.transform = "none";
      });
    }
    setBars(true);
    if (!canMove || !inView) { beats.forEach(function (b) { b.classList.add("is-in"); }); return; }
    document.documentElement.classList.add("qr-js");
    beats.forEach(function (b) {
      inView(b, function () {
        b.classList.add("is-in");
        animate(b, { opacity: [0, 1], y: [24, 0] }, { duration: 0.5 });
        if (b.querySelector(".qr-sizebar")) {
          sizes.forEach(function (bar, i) { animate(bar.firstChild, { scaleX: [0, 1] }, { duration: 0.8, delay: 0.15 + i * 0.18, ease: [0.2, 0.8, 0.2, 1] }); });
        }
      }, { amount: 0.35 });
    });
    // timeline rail fills as the section scrolls past
    var rail = document.querySelector(".qr-pq");
    if (rail && typeof scrollFn === "function") {
      var fill = el("span", "qr-railfill"); fill.setAttribute("aria-hidden", "true"); rail.append(fill);
      try { scrollFn(animate(fill, { scaleY: [0, 1] }, { ease: "linear" }), { target: rail, offset: ["start 70%", "end 60%"] }); } catch (_) {}
    }
    // safety net: never leave content hidden
    setTimeout(function () { beats.forEach(function (b) { if (parseFloat(getComputedStyle(b).opacity) < 0.3 && b.getBoundingClientRect().top < innerHeight) { b.style.opacity = "1"; b.style.transform = "none"; } }); }, 2500);
  })();
})();
