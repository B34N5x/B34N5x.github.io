// Read-only XRPL balance checker for Testnet and Mainnet.
// The network comes ONLY from <body data-network="..."> in the page itself (never the URL or query),
// and each page's CSP connect-src only allows that network's servers.
// Never asks for, accepts or stores a seed or secret key. No innerHTML.
(function () {
  "use strict";
  const NETWORKS = Object.freeze({
    testnet: Object.freeze({ name: "Testnet", other: "mainnet", otherName: "Mainnet",
      servers: Object.freeze(["wss://s.altnet.rippletest.net:51233", "wss://testnet.xrpl-labs.com"]) }),
    mainnet: Object.freeze({ name: "Mainnet", other: "testnet", otherName: "Testnet",
      servers: Object.freeze(["wss://mesh.lukejudges.com", "wss://xrplcluster.com", "wss://s1.ripple.com"]),
      beta: "wss://mesh.lukejudges.com" })
  });
  const key = document.body.getAttribute("data-network");
  if (!Object.prototype.hasOwnProperty.call(NETWORKS, key)) return;
  const NET = NETWORKS[key];
  // Challenger mesh: a free public beta run by an independent developer. On Mainnet it is tried first, for this one read
  // (account_info) only. It is read with a plain WebSocket, not the library, because its error replies lack the standard
  // "type" field and the library would wait for its timeout. Anything odd (no connect, slow, stale ledger, bad reply, or
  // "not found") moves on to the normal servers, and "not found" is only reported once a normal server agrees.
  const BETA = NET.beta || "";
  function hostOf(u) { try { return new URL(u.replace(/^wss:/, "https:")).hostname; } catch (_) { return u; } }
  function label(u) { return u === BETA ? "Challenger mesh (beta) \u2013 " + hostOf(u) : hostOf(u); }
  function betaLookup(addr) {
    return new Promise(function (resolve, reject) {
      let done = false, ws = null, step = 0, timer = null;
      function end(err, val) { if (done) return; done = true; clearTimeout(timer); try { if (ws) ws.close(); } catch (_) {} err ? reject(err) : resolve(val); }
      timer = setTimeout(function () { end(new Error("beta timeout")); }, 4000);
      try { ws = new WebSocket(BETA); } catch (e) { return end(e); }
      ws.onerror = function () { end(new Error("beta socket error")); };
      ws.onclose = function () { end(new Error("beta closed")); };
      ws.onopen = function () { ws.send(JSON.stringify({ id: 1, command: "server_info" })); };
      ws.onmessage = function (ev) {
        let m; try { m = JSON.parse(ev.data); } catch (_) { return end(new Error("beta bad json")); }
        if (m.id === 1 && step === 0) {
          const info = m.status === "success" && m.result && m.result.info, vl = info && info.validated_ledger;
          if (!info || info.server_state !== "full" || !vl || !Number.isFinite(vl.age) || vl.age > 60) return end(new Error("beta server not current"));
          step = 1; ws.send(JSON.stringify({ id: 2, command: "account_info", account: addr, ledger_index: "validated" }));
        } else if (m.id === 2 && step === 1) {
          if (m.status !== "success") return end(Object.assign(new Error("beta says " + (m.error || "error")), { data: { error: m.error || "error" } }));
          const r = m.result, d = r && r.account_data;
          if (!d || typeof d.Balance !== "string" || !/^[0-9]+$/.test(d.Balance) || !Number.isFinite(Number(r.ledger_index)) || r.validated !== true) return end(new Error("beta unexpected reply"));
          end(null, { result: r });
        }
      };
    });
  }
  async function lookup(addr) {
    let confirmedMissing = null, lastErr = null;
    for (const url of NET.servers) {
      if (url === BETA) {
        try { return { res: await betaLookup(addr), url }; } catch (e) { lastErr = e; continue; }
      }
      const c = new xrpl.Client(url, { connectionTimeout: 6000 });
      try {
        await c.connect();
        const res = await c.request({ command: "account_info", account: addr, ledger_index: "validated" });
        const d = res && res.result && res.result.account_data;
        if (!d || typeof d.Balance !== "string" || !/^[0-9]+$/.test(d.Balance)) throw new Error("unexpected reply");
        return { res, url };
      } catch (e) {
        lastErr = e;
        if (e && e.data && e.data.error === "actNotFound") { confirmedMissing = e; break; }
      } finally { try { await c.disconnect(); } catch (_) {} }
    }
    throw confirmedMissing || lastErr || new Error("no server");
  }
  const out = document.getElementById("out"), btn = document.getElementById("btn");
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = String(text); return n; }
  function show(cls, nodes) { out.className = "result " + cls; out.replaceChildren(...nodes); }
  function msg(cls, text) { show(cls, [document.createTextNode(text)]); }
  function looksLikeSecret(s) { return /^s[1-9A-HJ-NP-Za-km-z]{20,}$/.test(s) || /\s/.test(s.trim()) && s.trim().split(/\s+/).length >= 12; }
  document.getElementById("f").addEventListener("submit", async e => {
    e.preventDefault();
    const raw = document.getElementById("addr").value;
    const addr = raw.trim();
    if (looksLikeSecret(raw)) {
      document.getElementById("addr").value = "";
      return msg("err", "That looks like a seed or secret key. Never paste it anywhere, including here. Only a public address (starting with \"r\") is needed.");
    }
    if (!window.xrpl) return msg("err", "Couldn't load the XRPL library. Check your internet connection and refresh.");
    if (!/^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(addr) || !xrpl.isValidClassicAddress(addr)) {
      return msg("err", "That doesn't look like a valid XRP address. It should start with \"r\". (Never paste a seed or secret here.)");
    }
    btn.disabled = true; msg("ok", "Checking ledger\u2026");
    try {
      const got = await lookup(addr);
      const r = got.res;
      const xrp = xrpl.dropsToXrp(String(r.result.account_data.Balance));
      const ledger = Number(r.result.ledger_index);
      const term = el("pre", "term"), row = (k, v) => { term.append(el("span", "k", k + ": "), el("span", "v", v), "\n"); };
      term.append(el("span", "cmd", "> account_info"), "\n");
      row("network", NET.name); row("server", label(got.url)); row("account", addr); row("validated_ledger", Number.isFinite(ledger) ? ledger : "?"); row("balance", xrp + " XRP");
      show("ok", [term]);
    } catch (err) {
      const code = err && err.data && err.data.error;
      if (code === "actNotFound") {
        const a = el("a", null, "Try the " + NET.otherName + " checker.");
        a.href = "../" + NET.other + "/";
        show("err", [document.createTextNode("Not found on " + NET.name + ". This address hasn't been funded on " + NET.name + ", so it doesn't exist there yet. "), a]);
      } else msg("err", "Couldn't reach " + NET.name + " right now. Please check your connection and try again in a moment.");
    } finally {
      btn.disabled = false;
    }
  });
})();
