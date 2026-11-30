(() => {
  "use strict";

  const MapMod = () => window.Qu1puIntentMap || {};

  function normalize(text) {
    const typo = (MapMod().normalizeTypos || function (s) { return String(s || "").toLowerCase(); })(text);
    return String(typo || "")
      .toLowerCase()
      .replace(/\[|\]/g, " ")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function hasTerm(norm, term) {
    const t = String(term || "").toLowerCase().trim();
    if (!t) return false;
    if (t.indexOf(" ") >= 0) return (" " + norm + " ").indexOf(" " + t + " ") >= 0 || norm.indexOf(t) >= 0;
    return new RegExp("\\b" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(norm);
  }

  function hasAny(norm, terms) {
    return (terms || []).some(function (t) { return hasTerm(norm, t); });
  }

  function isTask(raw, norm) {
    const q = raw || "";
    const n = norm || normalize(q);
    return /\b(i want(?: to)?|id like to|i would like to|how (?:do|can|would) i|how to|can you|help me|please|make|create|set up|setup|draft|lock|unlock|pay|send|transfer|write|cash|open|place|trade|mint|finish|cancel|release|claim|split|hold|use)\b/i.test(q)
      || /\b(for my (?:family|kids|kid|partner|children|child)|lock my xrp|allowance|rent|wedding|inheritance|freelancer|freelance)\b/.test(n);
  }

  function isInformational(raw, norm) {
    if (/\b(i want|how (?:do|can) i|make|create|set up|draft|lock my)\b/i.test(raw || "")) return false;
    return /^(what(?:'s| is)|whats|how does|tell me about|explain|define)\b/.test(norm);
  }

  function looksLikeSecret(text) {
    const p = window.EscrowParser;
    if (p && typeof p.looksLikeSecret === "function") return p.looksLikeSecret(text);
    return false;
  }

  function alreadyHasTime(norm) {
    return /\b(until|in \d+|after \d+|next (year|month|week)|tomorrow|turns? \d+|\d{4}|birthday|wedding date|when they (?:turn|are|reach))\b/.test(norm);
  }

  function alreadyHasCondition(norm) {
    return hasAny(norm, ["condition", "conditional", "fulfillment", "preimage", "secret code", "passcode", "crypto condition"]);
  }

  function scoreIntent(norm, intent) {
    if (hasAny(norm, intent.block)) return 0;
    if (intent.need && intent.need.length && !hasAny(norm, intent.need)) return 0;
    let score = 0;
    (intent.phrases || []).forEach(function (p) {
      if (norm.indexOf(p) >= 0) score += 4;
    });
    (intent.words || []).forEach(function (w) {
      if (hasTerm(norm, w)) score += w.indexOf(" ") >= 0 ? 2 : 1;
    });
    if (score <= 0) return 0;
    return score * (intent.weight || 1);
  }

  function rank(norm) {
    const list = MapMod().INTENTS || [];
    return list.map(function (intent) {
      return { intent: intent, score: scoreIntent(norm, intent) };
    }).filter(function (x) { return x.score > 0; })
      .sort(function (a, b) {
        return b.score - a.score || (MapMod().INTENTS.indexOf(a.intent) - MapMod().INTENTS.indexOf(b.intent));
      });
  }

  function specialCase(raw, norm) {
    // Family + vault means time-based escrow, not Single Asset Vaults.
    if (hasAny(norm, ["family", "kids", "kid", "child", "children", "partner"]) && hasTerm(norm, "vault") && !/single\s*asset/.test(norm)) {
      return { id: "escrow-time", reason: "family-vault-phrase" };
    }
    if (/\b(pay (?:\w+ )?(?:someone |them |a person )?later|pay later|send (?:it |xrp |funds )?later)\b/.test(norm)
        && !hasAny(norm, ["escrow", "check", "checks", "channel"])) {
      return {
        ambiguous: true,
        ids: ["escrow-time", "checks"],
        question: "Do you want to lock the funds now until a date, or authorize the recipient to cash later without locking funds now?"
      };
    }
    if (hasAny(norm, ["freelancer", "freelance", "contractor"]) && !alreadyHasCondition(norm) && !alreadyHasTime(norm) && !hasTerm(norm, "check")) {
      return {
        ambiguous: true,
        ids: ["escrow-condition", "escrow-time"],
        question: "Should the funds unlock at a set time, or only when a condition (such as a secret fulfillment) is met?"
      };
    }
    if (/\brent\b/.test(norm) && !hasAny(norm, ["deposit", "escrow", "check", "channel"])) {
      return { id: "recurring", reason: "rent" };
    }
    return null;
  }

  function shortSummary(intent) {
    const s = String((intent && intent.summary) || "").trim();
    if (s) return s;
    const why = String((intent && intent.why) || "").trim();
    if (!why) return "";
    const parts = why.split(/(?<=[.!?])\s+/).filter(Boolean).slice(0, 2);
    const out = parts.join(" ");
    return out.length > 220 ? out.slice(0, 217).replace(/\s+\S*$/, "") + "…" : out;
  }

  function dealTextFrom(raw, extra) {
    let t = String(raw || "").trim();
    if (looksLikeSecret(t)) t = "[details hidden]";
    if (extra) t = (t + " " + extra).trim();
    if (t.length > 280) t = t.slice(0, 280);
    return t;
  }

  function hrefFor(intent, dealText) {
    if (intent.flowHref) return intent.flowHref;
    const docs0 = (intent.docs && intent.docs[0] && intent.docs[0].href) || "https://xrpl.org/docs";
    if (!intent.flowPath) return docs0;
    if (intent.flowPath.charAt(0) === "#") return intent.flowPath;
    let path = intent.flowPath;
    if (intent.supportedFlow === "escrow" && dealText && path.indexOf("deal=") < 0) {
      path += (path.indexOf("?") >= 0 ? "&" : "?") + "deal=" + encodeURIComponent(dealText);
    }
    return path;
  }

  function ctaLabel(intent) {
    return intent.ctaLabel || (intent.supportedFlow ? "Open the escrow assistant" : "Read the official docs");
  }

  function pathView(intent, opts) {
    opts = opts || {};
    const dealText = opts.dealText || "";
    const href = hrefFor(intent, dealText);
    const question = opts.question || null;
    const steps = intent.steps || [];
    const lines = [];
    if (intent.caveat) lines.push(intent.caveat);
    lines.push(intent.why);
    if (intent.txTypes && intent.txTypes.length) {
      lines.push("Transaction types: " + intent.txTypes.join(", ") + ".");
    }
    if (intent.fields && intent.fields.length) {
      lines.push("You'll need: " + intent.fields.join(", ") + ".");
    }
    if (steps.length) {
      lines.push("Next steps:");
      steps.forEach(function (s, i) { lines.push((i + 1) + ". " + s); });
    }
    const unsupportedNote = (!intent.supportedFlow && intent.kind !== "tool")
      ? "QU1PU cannot draft this transaction type yet. Official documentation is the source of truth."
      : null;
    if (question) lines.push(question);
    if (unsupportedNote) lines.push(unsupportedNote);
    if (intent.supportedFlow) lines.push(MapMod().SIGN || "");
    lines.push(MapMod().ADVICE || "General information only — not financial or legal advice.");
    const tools = [{ href: href, label: ctaLabel(intent), cta: true, official: !intent.supportedFlow && intent.kind !== "tool" && href.indexOf("https://xrpl.org/") === 0 }];
    return {
      id: intent.id,
      title: intent.title,
      why: intent.why,
      unsupportedNote: unsupportedNote,
      steps: steps,
      txTypes: intent.txTypes || [],
      fields: intent.fields || [],
      docs: intent.docs || [],
      supported: !!intent.supportedFlow,
      kind: intent.kind,
      question: question,
      cta: { href: href, label: ctaLabel(intent) },
      dealText: dealText,
      caveat: intent.caveat || null,
      summary: shortSummary(intent)
    };
  }

  function pack(intent, opts) {
    opts = opts || {};
    const view = pathView(intent, opts);
    const sources = (intent.docs || []).map(function (d) { return d.href; });
    const alts = (opts.alternatives || []).map(function (it) {
      return pathView(it, { dealText: opts.dealText });
    });
    return {
      a: (function () {
        const parts = [view.title + ".", view.why];
        if (view.unsupportedNote) parts.push(view.unsupportedNote);
        if (view.question) parts.push(view.question);
        parts.push(MapMod().ADVICE);
        return parts.filter(Boolean).join(" ");
      })(),
      bodyLines: null,
      path: view,
      alternatives: alts,
      sources: sources,
      tools: [view.cta],
      href: sources[0] || "",
      id: intent.id,
      intent: intent.id,
      task: true,
      question: view.question || null,
      clarify: !!view.question,
      fallback: !!opts.fallback,
      routeState: {
        id: intent.id,
        awaiting: opts.awaiting || (view.question && (intent.clarify && intent.clarify.id)) || null,
        dealText: view.dealText,
        question: view.question || null
      }
    };
  }

  function packAmbiguous(ids, question, dealText, extras) {
    const intents = ids.map(function (id) { return MapMod().get(id); }).filter(Boolean);
    if (!intents.length) return null;
    const primary = intents[0];
    const alts = intents.slice(1);
    const text = "A few official paths could fit, depending on how the funds should move. " + question + " " + (MapMod().ADVICE || "");
    const views = intents.map(function (it) { return pathView(it, { dealText: dealText }); });
    return {
      a: text,
      path: views[0],
      alternatives: views.slice(1),
      sources: views.reduce(function (acc, v) {
        (v.docs || []).forEach(function (d) { if (acc.indexOf(d.href) < 0) acc.push(d.href); });
        return acc;
      }, []),
      tools: views.map(function (v) { return v.cta; }),
      href: (views[0].docs[0] || {}).href || "",
      id: "ambiguous",
      intent: "ambiguous",
      task: true,
      question: question,
      clarify: true,
      ambiguous: true,
      routeState: {
        id: "ambiguous",
        awaiting: (extras && extras.awaiting) || "lock-or-authorize",
        ids: ids,
        dealText: dealText,
        question: question
      }
    };
  }

  function packFallback(ranked, dealText, raw) {
    const ids = (ranked.length ? ranked.map(function (r) { return r.intent.id; }) : (MapMod().DEFAULT_FALLBACK_IDS || [])).slice(0, 3);
    const unique = [];
    ids.forEach(function (id) { if (unique.indexOf(id) < 0) unique.push(id); });
    while (unique.length < 3) {
      (MapMod().DEFAULT_FALLBACK_IDS || []).forEach(function (id) {
        if (unique.length < 3 && unique.indexOf(id) < 0) unique.push(id);
      });
      break;
    }
    const intents = unique.map(function (id) { return MapMod().get(id); }).filter(Boolean).slice(0, 3);
    const views = intents.map(function (it) { return pathView(it, { dealText: dealText }); });
    const titles = views.map(function (v) { return v.title; });
    const list = titles.length === 2 ? titles[0] + " or " + titles[1] : titles[0] + ", " + titles[1] + ", or " + titles[2];
    return {
      a: "I don't have an exact official match for that, and I won't invent a ledger feature. The most likely paths are " + list + ". " + (MapMod().ADVICE || ""),
      path: null,
      alternatives: views,
      sources: views.reduce(function (acc, v) {
        (v.docs || []).forEach(function (d) { if (acc.indexOf(d.href) < 0) acc.push(d.href); });
        return acc;
      }, []),
      tools: views.map(function (v) { return v.cta; }),
      href: "https://xrpl.org/docs",
      id: "fallback",
      intent: "fallback",
      task: true,
      fallback: true,
      routeState: { id: "fallback", awaiting: null, dealText: dealText }
    };
  }

  function pickClarify(intent, norm) {
    if (!intent.clarify) return { question: null, awaiting: null };
    if (intent.clarify.id === "unlock-when" && alreadyHasTime(norm)) return { question: null, awaiting: null };
    if (intent.clarify.id === "time-or-condition" && (alreadyHasTime(norm) || alreadyHasCondition(norm))) {
      return { question: null, awaiting: null };
    }
    return { question: intent.clarify.question, awaiting: intent.clarify.id };
  }

  function applyFollowup(prior, raw, norm) {
    const awaiting = prior && prior.awaiting;
    if (!awaiting) return null;
    const dealText = dealTextFrom(prior.dealText ? prior.dealText + " " + raw : raw);
    if (awaiting === "unlock-when" || awaiting === "time-or-condition") {
      if (alreadyHasCondition(norm) && !alreadyHasTime(norm)) return { id: "escrow-condition", dealText: dealText };
      if (alreadyHasTime(norm) && alreadyHasCondition(norm)) return { id: "escrow-condition", dealText: dealText, skipClarify: true };
      if (alreadyHasTime(norm) || /\b(date|year|month|week|day|age|birthday|wedding|after|until)\b/.test(norm)) {
        return { id: "escrow-time", dealText: dealText, skipClarify: true };
      }
      if (/\bboth\b/.test(norm)) return { id: "escrow-condition", dealText: dealText };
    }
    if (awaiting === "lock-or-authorize") {
      if (hasAny(norm, ["lock", "locked", "escrow", "set aside", "hold now", "time"])) return { id: "escrow-time", dealText: dealText };
      if (hasAny(norm, ["check", "cheque", "authorize", "cash", "not lock", "without locking", "later without"])) return { id: "checks", dealText: dealText, skipClarify: true };
      if (hasAny(norm, ["channel", "micropayment"])) return { id: "paychan", dealText: dealText, skipClarify: true };
    }
    if (awaiting === "recurring-kind") {
      if (hasAny(norm, ["lock", "escrow", "date", "until"])) return { id: "escrow-time", dealText: dealText };
      if (hasAny(norm, ["check", "cash", "authorize"])) return { id: "checks", dealText: dealText, skipClarify: true };
      if (hasAny(norm, ["channel", "ongoing", "claim"])) return { id: "paychan", dealText: dealText, skipClarify: true };
    }
    if (prior.ids && prior.ids.length) {
      // weak follow-up: keep asking if we cannot tell
      return { keepAmbiguous: true };
    }
    return null;
  }

  function chooseFromRank(ranked, norm, raw) {
    if (!ranked.length) return null;
    const top = ranked[0];
    const second = ranked[1];
    // Prefer family time-lock over generic escrow or Single Asset Vaults.
    const ids = ranked.map(function (r) { return r.intent.id; });
    if (hasAny(norm, ["family", "kids", "kid", "child", "children", "partner", "wedding", "inheritance", "savings", "gift"]) && ids.indexOf("escrow-time") >= 0) {
      if (top.intent.id === "vault-edu" || top.intent.id === "escrow-generic" || top.intent.id === "payment") {
        return MapMod().get("escrow-time");
      }
    }
    if (second && (top.score - second.score) < 1.25) {
      const pair = [top.intent.id, second.intent.id].sort().join("|");
      if (pair === "checks|escrow-time" || pair === "checks|payment" || pair === "escrow-condition|escrow-time") {
        return { ambiguous: true, ids: [top.intent.id, second.intent.id] };
      }
    }
    return top.intent;
  }

  function route(question, opts) {
    opts = opts || {};
    const raw = String(question || "").trim();
    if (!raw) return null;
    if (looksLikeSecret(raw)) return null; // let FAQ safety handle it
    const norm = normalize(raw);
    const prior = opts.prior || opts.routeState || null;

    if (prior && prior.awaiting && !(isTask(raw, norm) && /\b(instead|actually|no i want|forget)\b/.test(norm))) {
      const followed = applyFollowup(prior, raw, norm);
      if (followed && followed.keepAmbiguous) {
        return packAmbiguous(prior.ids || ["escrow-time", "checks"], prior.question || "Which of those paths fits this deal?", dealTextFrom(raw, prior.dealText), { awaiting: prior.awaiting });
      }
      if (followed && followed.id) {
        const intent = MapMod().get(followed.id);
        if (intent) {
          const clar = followed.skipClarify ? { question: null, awaiting: null } : pickClarify(intent, normalize(followed.dealText || raw));
          return pack(intent, { dealText: followed.dealText, question: clar.question, awaiting: clar.awaiting });
        }
      }
    }

    const special = specialCase(raw, norm);
    if (special && special.ambiguous) {
      return packAmbiguous(special.ids, special.question, dealTextFrom(raw), { awaiting: "lock-or-authorize" });
    }

    let chosen = special && special.id ? MapMod().get(special.id) : null;
    const ranked = rank(norm);
    if (!chosen) {
      const pick = chooseFromRank(ranked, norm, raw);
      if (pick && pick.ambiguous) {
        const q = pick.ids.indexOf("checks") >= 0
          ? "Do you want to lock the funds now until a date, or authorize the recipient to cash later without locking funds now?"
          : "Should the funds unlock at a set time, only when a condition is met, or both?";
        return packAmbiguous(pick.ids, q, dealTextFrom(raw), { awaiting: pick.ids.indexOf("checks") >= 0 ? "lock-or-authorize" : "time-or-condition" });
      }
      chosen = pick;
    }
    if (!chosen) {
      if (!isTask(raw, norm) && !hasAny(norm, ["escrow", "xrp", "xrpl", "payment", "ledger", "wallet", "trust", "amm", "nft", "vault", "loan"])) {
        return null;
      }
      return packFallback(ranked, dealTextFrom(raw), raw);
    }

    // Informational "what is escrow" stays a docs/FAQ question unless it is also a task.
    if (isInformational(raw, norm) && !isTask(raw, norm) && chosen.id !== "lending" && chosen.id !== "vault-edu") {
      const view = pathView(chosen, { dealText: dealTextFrom(raw) });
      return {
        a: null,
        path: view,
        alternatives: [],
        sources: (chosen.docs || []).map(function (d) { return d.href; }),
        tools: [view.cta],
        id: chosen.id,
        intent: chosen.id,
        task: false,
        informational: true,
        routeState: { id: chosen.id, awaiting: null, dealText: view.dealText }
      };
    }

    const clar = pickClarify(chosen, norm);
    return pack(chosen, { dealText: dealTextFrom(raw), question: clar.question, awaiting: clar.awaiting });
  }

  window.Qu1puIntent = {
    route: route,
    rank: function (q) { return rank(normalize(q)); },
    normalize: normalize,
    isTask: function (q) { return isTask(q, normalize(q)); },
    pathView: pathView,
    hrefFor: hrefFor,
    shortSummary: shortSummary
  };
})();
