/* Route hops from metadata, and flag checks. Read-only. Facts only. */
(function (global) {
  "use strict";

  const C = global.TracerCurrency;

  function nodeOf(entry) {
    const n = entry.CreatedNode || entry.ModifiedNode || entry.DeletedNode;
    if (!n) return null;
    return {
      type: n.LedgerEntryType,
      action: entry.CreatedNode ? "create" : entry.DeletedNode ? "delete" : "modify",
      fields: n.FinalFields || n.NewFields || {},
      prev: n.PreviousFields || {},
    };
  }

  function issuerOfAmount(amt) {
    if (!amt || typeof amt === "string") return null;
    return amt.issuer || null;
  }

  function currencyOfAmount(amt) {
    if (amt == null) return null;
    if (typeof amt === "string") return "XRP";
    return C.decodeCurrency(amt.currency);
  }

  function offerWasConsumed(n) {
    if (!n || n.type !== "Offer") return false;
    if (n.action !== "modify" && n.action !== "delete") return false;
    return !!(n.prev && (n.prev.TakerGets != null || n.prev.TakerPays != null));
  }

  function extractHops(tx) {
    const hops = [];
    const seen = new Set();

    function push(hop) {
      if (!hop) return;
      const key = [hop.kind, hop.account || "", hop.issuer || "", hop.currency || ""].join(":");
      if (seen.has(key)) return;
      seen.add(key);
      hops.push(hop);
    }

    // Only claim DEX / AMM involvement when metadata shows modified or deleted
    // Offer or AMM nodes. Paths is a list of candidate paths, not the path taken.
    // Rippling over trust lines (RippleState) is not listed as a hop.
    const affected = tx.affected || [];
    for (let i = 0; i < affected.length; i++) {
      const n = nodeOf(affected[i]);
      if (!n) continue;
      if (offerWasConsumed(n)) {
        const acct = n.fields.Account;
        if (!acct || acct === tx.account || acct === tx.destination) continue;
        const gets = currencyOfAmount(n.fields.TakerGets);
        const pays = currencyOfAmount(n.fields.TakerPays);
        const iss = issuerOfAmount(n.fields.TakerGets) || issuerOfAmount(n.fields.TakerPays);
        const known = iss ? (C.KNOWN_ISSUERS[iss] || null) : null;
        const tokenIssued = !!(iss && ((gets && gets !== "XRP") || (pays && pays !== "XRP")));
        push({
          kind: "offer",
          account: acct,
          issuer: iss,
          currency: gets || pays,
          label: "DEX offer" + (gets && pays ? " " + pays + "→" + gets : "") + " · " + C.shortAddr(acct),
          unexpected: !!(tokenIssued && !known),
        });
      }
      if (n.type === "AMM" && (n.action === "modify" || n.action === "delete")) {
        const acct = n.fields.Account || n.fields.AMMAccount;
        if (!acct || acct === tx.account || acct === tx.destination) continue;
        push({
          kind: "amm",
          account: acct,
          issuer: null,
          currency: null,
          label: "AMM pool · " + C.shortAddr(acct),
          unexpected: false,
        });
      }
    }

    return hops;
  }

  function waypointsFor(tx) {
    const hops = tx.hops || [];
    const pts = [];
    function add(addr) {
      if (addr && pts.indexOf(addr) === -1) pts.push(addr);
    }
    add(tx.account);
    for (let i = 0; i < hops.length; i++) add(hops[i].account);
    add(tx.destination);
    return pts;
  }

  const TF_PARTIAL_PAYMENT = 0x00020000;
  // Official token maximum: 9999999999999999e80. Official XRP maximum: 1e11 XRP = 1e17 drops.
  const MAX_IOU_VALUE = "9999999999999999e80";
  const MAX_XRP_DROPS = 100000000000000000n;

  function hasPartialPaymentFlag(txOrFlags) {
    const flags = (txOrFlags && typeof txOrFlags === "object")
      ? (txOrFlags.flags || 0)
      : (txOrFlags || 0);
    const type = (txOrFlags && typeof txOrFlags === "object") ? txOrFlags.type : null;
    if (type && type !== "Payment") return false;
    return (Number(flags || 0) & TF_PARTIAL_PAYMENT) === TF_PARTIAL_PAYMENT;
  }

  function isMaxAmount(amount) {
    if (amount == null || amount === "unavailable") return false;
    if (typeof amount === "string") {
      try { return BigInt(String(amount).trim()) >= MAX_XRP_DROPS; } catch (e) { return false; }
    }
    if (typeof amount === "object") {
      const v = amount.value;
      if (v == null || v === "") return false;
      const cmpMax = C.cmpDecimal(v, MAX_IOU_VALUE);
      if (cmpMax != null && cmpMax >= 0) return true;
      // Values at or above 1e70 are past any realistic payment and match the max-Amount DEX pattern.
      const cmpHuge = C.cmpDecimal(v, "1e70");
      return cmpHuge != null && cmpHuge >= 0;
    }
    return false;
  }

  function isDeliveredShort(amount, delivered) {
    if (amount == null || delivered == null || delivered === "unavailable") return false;
    if (typeof amount === "string" && typeof delivered === "string") {
      try { return BigInt(String(delivered).trim()) < BigInt(String(amount).trim()); } catch (e) {
        return false;
      }
    }
    if (typeof amount === "object" && typeof delivered === "object") {
      if (String(amount.currency || "") !== String(delivered.currency || "")) return false;
      if (String(amount.issuer || "") !== String(delivered.issuer || "")) return false;
      const cmp = C.cmpDecimal(delivered.value, amount.value);
      return cmp != null && cmp < 0;
    }
    return false;
  }

  function isPartialPayment(tx) {
    if (!tx || tx.type && tx.type !== "Payment") return false;
    if (!hasPartialPaymentFlag(tx)) return false;
    return isDeliveredShort(tx.amount, tx.delivered);
  }

  function parseExpectedAmount(raw) {
    const s = String(raw || "").trim();
    if (!s) return null;
    const m = s.match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?)(?:\s+([A-Za-z0-9.?!\-_]{1,20}))?$/);
    if (!m) return null;
    return { value: m[1], currency: (m[2] || "XRP").toUpperCase() };
  }

  function amountMatchesExpected(actual, expected) {
    if (!expected) return true;
    if (actual == null || actual === "unavailable") return false;
    const d = C.describeAmount(actual);
    const expCur = expected.currency.toUpperCase();
    if (expCur === "XRP") {
      if (!d.isXrp) return false;
      const expDrops = C.xrpToDropsString(expected.value);
      if (expDrops == null) return false;
      try { return BigInt(String(d.drops).trim()) === BigInt(expDrops); } catch (e) { return false; }
    }
    if (String(d.currency).toUpperCase() !== expCur) return false;
    const cmp = C.cmpDecimal(d.value, expected.value);
    return cmp === 0;
  }


  var RESULT_PLAIN = {
    tesSUCCESS: "The transaction succeeded and is final.",
    tecPATH_DRY: "No path had enough liquidity, so nothing was sent.",
    tecPATH_PARTIAL: "There wasn't enough liquidity to deliver the full amount, and partial payment wasn't allowed, so nothing was sent.",
    tecUNFUNDED_PAYMENT: "The sender didn't have enough funds (including the fee and reserve) to make this payment.",
    tecUNFUNDED: "The sender didn't have enough XRP to cover this transaction.",
    tecNO_DST: "The destination account does not exist on the ledger.",
    tecNO_DST_INSUF_XRP: "The destination account does not exist, and this payment wasn't enough XRP to create it.",
    tecDST_TAG_NEEDED: "This destination requires a destination tag, and none was provided.",
    tecNO_PERMISSION: "The sender isn't allowed to do this on the destination account.",
    tecFROZEN: "This token is frozen, so the transfer could not go through.",
    tecINSUFFICIENT_RESERVE: "This would leave the account below the required XRP reserve.",
    tecINSUF_RESERVE_OFFER: "This would leave the account below the reserve needed for a new offer.",
    tecINSUF_RESERVE_LINE: "This would leave the account below the reserve needed for a new trust line.",
    tecKILLED: "The offer was cancelled because it could not be fully filled (fill-or-kill).",
    tecEXPIRED: "This transaction expired before it could be applied.",
    tecNO_ENTRY: "The ledger object this transaction pointed at was not found.",
    tecNO_TARGET: "The target account or object was not found.",
    tecNO_LINE: "No trust line exists for this token.",
    tecNO_AUTH: "The issuer has restricted this token, and the destination is not authorised to hold it.",
    tecNO_ISSUER: "The issuer account in this transaction does not exist.",
    tecDIR_FULL: "The account's owner directory is full, so this could not be added.",
    tecFAILED_PROCESSING: "The ledger could not process this transaction.",
    tecNEED_MASTER_KEY: "This action needs the account's master key.",
    tecOVERSIZE: "This transaction was too large to process.",
    tefPAST_SEQ: "This sequence number was already used.",
    tefMAX_LEDGER: "The last allowed ledger passed before this could be included.",
    tefBAD_AUTH: "The signature does not have authority to use this account.",
    tefBAD_AUTH_MASTER: "The master key is disabled or is not allowed for this transaction.",
    tefALREADY: "This transaction was already applied.",
    tefNOT_MULTI_SIGNING: "This account is not set up for multi-signing.",
    tefMASTER_DISABLED: "The master key is disabled on this account.",
    temMALFORMED: "This transaction was not well-formed, so the ledger rejected it.",
    temREDUNDANT: "This transaction would not change anything.",
    temBAD_FEE: "The fee field was not valid.",
    temBAD_AMOUNT: "An amount in this transaction was not valid.",
    temBAD_OFFER: "The offer amounts were not valid.",
    temBAD_EXPIRATION: "The expiration was not valid.",
    temBAD_SEQUENCE: "The sequence number was not valid.",
    temDST_IS_SRC: "The sender and destination cannot be the same for this transaction.",
    temINVALID: "This transaction was not valid.",
    telINSUF_FEE_P: "The fee was too low for the current ledger load. This may not be a final ledger result.",
    telCAN_NOT_QUEUE: "The transaction could not be queued. This may not be a final ledger result.",
    terQUEUED: "The transaction was queued to be tried later. This is not a final result.",
    terRETRY: "The ledger asked for this to be retried. This is not a final result."
  };

  function explainResult(code) {
    if (!code || code === "—") return "The result code is not available.";
    const known = RESULT_PLAIN[code];
    if (known) return known;
    const prefix = String(code).slice(0, 3);
    if (prefix === "tec") return "The intended operation did not succeed. This result is final. The transaction fee was still charged.";
    if (prefix === "tef") return "The ledger rejected this transaction. This result is final.";
    if (prefix === "tem") return "This transaction was not well-formed, so the ledger rejected it.";
    if (prefix === "tel" || prefix === "ter") return "This was a temporary or local result and may not be final.";
    return "The intended operation did not succeed.";
  }

  function isFailedResult(tx) {
    if (!tx || !tx.result || tx.result === "tesSUCCESS" || tx.result === "—") return false;
    const p = String(tx.result).slice(0, 3);
    return p === "tec" || p === "tef" || p === "tem" || p === "tel" || p === "ter";
  }

  function failedResultReason(tx) {
    if (!tx || !tx.validated) return null;
    if (!isFailedResult(tx)) return null;
    const code = String(tx.result);
    let msg = "Result " + code + " — " + explainResult(code);
    if (code.indexOf("tec") === 0 && msg.indexOf("fee") === -1) {
      msg += " The transaction fee was still charged.";
    }
    return msg;
  }

  function assess(tx, expected) {
    expected = expected || {};
    const reasons = [];
    if (tx && tx.validated === false) {
      reasons.push("Not final: this transaction is not in a validated ledger yet.");
      return { flagged: true, reasons: reasons, failed: false, partial: false };
    }
    const failed = failedResultReason(tx);
    if (failed) reasons.push(failed);
    const partial = isPartialPayment(tx);
    if (partial) {
      const want = C.describeAmount(tx.amount).text;
      const got = C.describeAmount(tx.delivered).text;
      const fact = "Partial payment (tfPartialPayment is set): delivered " + got + " of up to " + want + ".";
      // Ledger-max Amount is the documented way to express "deliver as much as possible".
      // Still a partial payment (shown in the HUD) but not treated as an alarm.
      if (!isMaxAmount(tx.amount)) reasons.push(fact);
    }
    if (expected.destination && tx.destination && expected.destination !== tx.destination) {
      reasons.push("Destination does not match expected " + C.shortAddr(expected.destination));
    }
    if (expected.destination && !tx.destination) {
      reasons.push("No destination to match expected " + C.shortAddr(expected.destination));
    }
    if (expected.amount) {
      const actual = tx.delivered != null && tx.delivered !== "unavailable" ? tx.delivered : null;
      if (!amountMatchesExpected(actual, expected.amount)) {
        reasons.push("Delivered amount does not match expected " + expected.amount.value + " " + expected.amount.currency);
      }
    }
    const hops = tx.hops || [];
    for (let i = 0; i < hops.length; i++) {
      if (hops[i].unexpected && hops[i].issuer && !C.KNOWN_ISSUERS[hops[i].issuer]) {
        reasons.push(C.unverifiedIssuerReason(hops[i].currency || "token", hops[i].issuer));
      }
    }
    return { flagged: reasons.length > 0, reasons: reasons, failed: !!failed, partial: partial };
  }

  function enrich(tx) {
    if (!tx) return tx;
    tx.hasPath = !!(tx.paths && tx.paths.length);
    tx.hops = extractHops(tx);
    tx.hasDex = tx.hops.some(function (h) { return h.kind === "offer"; });
    tx.hasAmm = tx.hops.some(function (h) { return h.kind === "amm"; });
    tx.waypoints = waypointsFor(tx);
    const verdict = assess(tx, null);
    tx.flagReasons = verdict.reasons;
    tx.flagged = verdict.flagged;
    tx.isPartial = verdict.partial;
    return tx;
  }

  global.TracerRoute = {
    TF_PARTIAL_PAYMENT: TF_PARTIAL_PAYMENT,
    extractHops: extractHops,
    waypointsFor: waypointsFor,
    isDeliveredShort: isDeliveredShort,
    hasPartialPaymentFlag: hasPartialPaymentFlag,
    isMaxAmount: isMaxAmount,
    isPartialPayment: isPartialPayment,
    parseExpectedAmount: parseExpectedAmount,
    amountMatchesExpected: amountMatchesExpected,
    failedResultReason: failedResultReason,
    explainResult: explainResult,
    isFailedResult: isFailedResult,
    assess: assess,
    enrich: enrich,
  };
})(window);
