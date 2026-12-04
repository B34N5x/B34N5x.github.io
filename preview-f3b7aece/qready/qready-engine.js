// QREADY engine: read-only exposure analysis for an XRPL account.
// Logic follows the published "exposed signing path" idea (an account is exposed when any currently
// active way of signing for it has its public key on the ledger). Written from scratch for this site.
// No keys, no seeds, no signing. All inputs are public ledger data.
(function (root) {
  "use strict";
  var LSF_DISABLE_MASTER = 0x00100000;
  var PAGE = 400;

  function keyType(pk) {
    if (typeof pk !== "string" || pk.length < 4) return null;
    var p = pk.slice(0, 2).toUpperCase();
    if (p === "ED") return "Ed25519";
    if (p === "02" || p === "03") return "secp256k1";
    return null;
  }

  // Run a request, retrying once on the same client after a short pause (public nodes rate-limit).
  async function ask(req, cmd) {
    var tries = 0;
    for (;;) {
      try { return await req(cmd); }
      catch (e) {
        var code = e && e.data && e.data.error;
        if (code === "actNotFound" || code === "invalidParams" || code === "actMalformed" || tries >= 2) throw e;
        tries++;
        await new Promise(function (r) { setTimeout(r, 400 * tries); });
      }
    }
  }

  // Look through an account's own history (newest first) for public keys it has put on the ledger.
  async function scan(req, xrpl, addr, opt) {
    opt = opt || {};
    var maxPages = opt.maxPages || 6;
    var out = { addr: addr, txCount: 0, complete: false, signedAny: false, masterExposed: false,
                masterPubKey: null, recent: null, delegates: Object.create(null), exposedMasters: Object.create(null) };
    var marker, pages = 0, forward = false;
    function derive(pk) { try { return xrpl.deriveAddress(pk); } catch (_) { return null; } }
    function note(acct, pk, viaSigners) {
      if (!acct || !pk) return;
      var d = derive(pk);
      if (!d) return;
      if (d === acct) {
        out.exposedMasters[acct] = pk;
        if (acct === addr && !out.masterExposed) { out.masterExposed = true; out.masterPubKey = pk; }
      } else if (acct === addr && !viaSigners) {
        if (!out.delegates[d]) out.delegates[d] = pk;
      }
      if (acct === addr && !viaSigners && !out.recent) out.recent = { derived: d, pubKey: pk, isMaster: d === acct, type: keyType(pk) };
    }
    async function pass(maxP) {
      marker = undefined; pages = 0;
      for (;;) {
        var cmd = { command: "account_tx", account: addr, limit: PAGE, forward: forward, api_version: 2,
                    ledger_index_min: -1, ledger_index_max: -1 };
        if (marker) cmd.marker = marker;
        var r;
        try { r = await ask(req, cmd); }
        catch (e) {
          if (e && e.data && e.data.error === "actNotFound") { out.complete = true; return out; }
          throw e;
        }
        if (pages === 0 && opt.fullFrom != null && Number(r.result.ledger_index_min) > opt.fullFrom) out.partialHistory = true;
        var txs = (r.result && r.result.transactions) || [];
        for (var i = 0; i < txs.length; i++) {
          var t = txs[i].tx_json || txs[i].tx || {};
          out.txCount++;
          var an = (txs[i].meta && txs[i].meta.AffectedNodes) || [];
          for (var q = 0; q < an.length; q++) { var cn = an[q].CreatedNode; if (cn && cn.LedgerEntryType === "AccountRoot" && cn.NewFields && cn.NewFields.Account === addr) out.sawCreation = true; }
          if (t.Account === addr && (t.SigningPubKey || (t.Signers && t.Signers.length))) out.signedAny = true;
          if (t.SigningPubKey) note(t.Account, t.SigningPubKey, false);
          var sg = t.Signers || [];
          for (var j = 0; j < sg.length; j++) { var s = sg[j].Signer || sg[j]; note(s.Account, s.SigningPubKey, true); }
          var bs = t.BatchSigners || [];
          for (var k = 0; k < bs.length; k++) { var b = bs[k].BatchSigner || bs[k]; note(b.Account, b.SigningPubKey, true); if (b.Account === addr) out.signedAny = true; }
        }
        pages++;
        if (opt.onProgress) opt.onProgress(out.txCount);
        marker = r.result && r.result.marker;
        if (!marker) { out.complete = !out.partialHistory || !!out.sawCreation; break; }
        if (opt.stop && opt.stop(out)) break;
        if (pages >= maxP) break;
      }

    }
    var stopped = false;
    await pass(maxPages);
    if (!out.complete && !(opt.stop && opt.stop(out))) {
      // very busy account: also read the oldest part of its history (keys are often set up early)
      forward = true; var before = out.txCount;
      await pass(2);
      out.complete = false; out.oldestRead = out.txCount > before;
    }
    return out;
  }

  async function analyse(req, xrpl, addr, opt) {
    opt = opt || {};
    var stage = opt.onStage || function () {};  // may return a promise (UI pacing)
    var progress = opt.onProgress || function () {};
    await stage("account");
    var info = await ask(req, { command: "account_info", account: addr, ledger_index: "validated" });
    var ad = info.result.account_data;
    var disabled = ((Number(ad.Flags) || 0) & LSF_DISABLE_MASTER) !== 0;
    var regularKey = ad.RegularKey || null;

    await stage("signers");
    var slist = null;
    var objs = await ask(req, { command: "account_objects", account: addr, type: "signer_list", ledger_index: "validated" });
    var lists = (objs.result && objs.result.account_objects) || [];
    for (var i = 0; i < lists.length; i++) {
      if (lists[i].LedgerEntryType === "SignerList") {
        slist = { quorum: Number(lists[i].SignerQuorum) || 0,
                  signers: (lists[i].SignerEntries || []).map(function (e) { e = e.SignerEntry || e; return { account: e.Account, weight: Number(e.SignerWeight) || 0, exposed: false, known: false }; }) };
        break;
      }
    }

    await stage("history");
    var own = await scan(req, xrpl, addr, {
      fullFrom: opt.fullFrom, maxPages: 6, onProgress: progress,
      stop: function (o) { return o.masterExposed && !disabled; }
    });
    var uncertain = false;

    // Path 2: regular key
    var rkExposed = false, rkKeyType = null, rkScanDone = true;
    if (regularKey) {
      if (own.delegates[regularKey]) { rkExposed = true; rkKeyType = keyType(own.delegates[regularKey]); }
      else {
        await stage("regular");
        var rs = await scan(req, xrpl, regularKey, { fullFrom: opt.fullFrom, maxPages: 3, stop: function (o) { return o.masterExposed; } });
        if (rs.masterExposed) { rkExposed = true; rkKeyType = keyType(rs.masterPubKey); }
        else if (!rs.complete) rkScanDone = false;
      }
    }

    // Path 3: signer list
    var exposedWeight = 0, signersDone = true;
    if (slist) {
      await stage("quorum");
      var list = slist.signers.slice(0, 32);
      for (var s = 0; s < list.length; s++) {
        var sg = list[s];
        if (own.exposedMasters[sg.account]) { sg.exposed = true; sg.known = true; }
        else if (sg.account === addr) { sg.exposed = own.masterExposed && !disabled; sg.known = own.complete || sg.exposed; }
        else {
          var ss = await scan(req, xrpl, sg.account, { fullFrom: opt.fullFrom, maxPages: 2, stop: function (o) { return o.masterExposed; } });
          sg.exposed = ss.masterExposed; sg.known = ss.masterExposed || ss.complete;
        }
        if (sg.exposed) exposedWeight += sg.weight;
        if (!sg.known) signersDone = false;
        if (slist.quorum > 0 && exposedWeight >= slist.quorum) break;
      }
      slist.exposedWeight = exposedWeight;
    }

    var masterActiveExposed = own.masterExposed && !disabled;
    var quorumReached = !!(slist && slist.quorum > 0 && exposedWeight >= slist.quorum);
    var bucket;
    if (masterActiveExposed) bucket = "EXPOSED_MASTER_ACTIVE";
    else if (quorumReached) bucket = "EXPOSED_QUORUM_REACHED";
    else if (regularKey && rkExposed) bucket = "EXPOSED_REGULAR_KEY";
    else {
      // safe side: only trustworthy if we looked at everything that matters
      if (!own.complete) uncertain = true;
      if (regularKey && !rkScanDone) uncertain = true;
      if (slist && !signersDone) uncertain = true;
      if (!own.signedAny && own.complete) bucket = "SAFE_NEVER_SIGNED";
      else if (disabled) bucket = "SAFE_ROTATED_AND_DISABLED";
      else bucket = "SAFE_ACTIVE_UNEXPOSED";
    }

    await stage("done");
    return {
      addr: addr, ledger: Number(info.result.ledger_index) || null,
      balanceDrops: String(ad.Balance), disabled: disabled, regularKey: regularKey,
      rkExposed: rkExposed, rkKeyType: rkKeyType,
      masterExposed: own.masterExposed, masterKeyType: keyType(own.masterPubKey),
      recent: own.recent, signedAny: own.signedAny, signerList: slist,
      bucket: bucket, uncertain: uncertain,
      locked: disabled && !regularKey && !slist,
      scanned: { txCount: own.txCount, complete: own.complete }
    };
  }

  root.QReady = { analyse: analyse, scan: scan, keyType: keyType, LSF_DISABLE_MASTER: LSF_DISABLE_MASTER };
  if (typeof module !== "undefined" && module.exports) module.exports = root.QReady;
})(typeof window !== "undefined" ? window : globalThis);
