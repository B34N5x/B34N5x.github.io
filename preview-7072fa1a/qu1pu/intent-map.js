(() => {
  "use strict";

  // Official xrpl.org pages only. Transaction type names are from official docs.
  // QU1PU drafts XRP EscrowCreate / helps review Finish and Cancel. Other types are documented, not drafted here.
  const D = {
    escrow: "https://xrpl.org/docs/concepts/payment-types/escrow",
    escrowCreate: "https://xrpl.org/docs/references/protocol/transactions/types/escrowcreate",
    escrowFinish: "https://xrpl.org/docs/references/protocol/transactions/types/escrowfinish",
    escrowCancel: "https://xrpl.org/docs/references/protocol/transactions/types/escrowcancel",
    payment: "https://xrpl.org/docs/concepts/payment-types/direct-xrp-payments",
    paymentTx: "https://xrpl.org/docs/references/protocol/transactions/types/payment",
    checks: "https://xrpl.org/docs/concepts/payment-types/checks",
    checkCreate: "https://xrpl.org/docs/references/protocol/transactions/types/checkcreate",
    checkCash: "https://xrpl.org/docs/references/protocol/transactions/types/checkcash",
    checkCancel: "https://xrpl.org/docs/references/protocol/transactions/types/checkcancel",
    paychan: "https://xrpl.org/docs/concepts/payment-types/payment-channels",
    paychanCreate: "https://xrpl.org/docs/references/protocol/transactions/types/paymentchannelcreate",
    paychanFund: "https://xrpl.org/docs/references/protocol/transactions/types/paymentchannelfund",
    paychanClaim: "https://xrpl.org/docs/references/protocol/transactions/types/paymentchannelclaim",
    trust: "https://xrpl.org/docs/concepts/tokens/fungible-tokens/trust-line-tokens",
    trustSet: "https://xrpl.org/docs/references/protocol/transactions/types/trustset",
    multisign: "https://xrpl.org/docs/concepts/accounts/multi-signing",
    signerList: "https://xrpl.org/docs/references/protocol/transactions/types/signerlistset",
    offers: "https://xrpl.org/docs/concepts/tokens/decentralized-exchange/offers",
    dex: "https://xrpl.org/docs/concepts/tokens/decentralized-exchange",
    offerCreate: "https://xrpl.org/docs/references/protocol/transactions/types/offercreate",
    offerCancel: "https://xrpl.org/docs/references/protocol/transactions/types/offercancel",
    amm: "https://xrpl.org/docs/concepts/tokens/decentralized-exchange/automated-market-makers",
    ammCreate: "https://xrpl.org/docs/references/protocol/transactions/types/ammcreate",
    nfts: "https://xrpl.org/docs/concepts/tokens/nfts",
    tickets: "https://xrpl.org/docs/concepts/accounts/tickets",
    ticketCreate: "https://xrpl.org/docs/references/protocol/transactions/types/ticketcreate",
    lending: "https://xrpl.org/docs/concepts/tokens/lending-protocol",
    vaults: "https://xrpl.org/docs/concepts/tokens/single-asset-vaults",
    batch: "https://xrpl.org/docs/concepts/transactions/batch-transactions",
    batchTx: "https://xrpl.org/docs/references/protocol/transactions/types/batch",
    credentials: "https://xrpl.org/docs/concepts/decentralized-storage/credentials",
    accounts: "https://xrpl.org/docs/concepts/accounts",
    keys: "https://xrpl.org/docs/concepts/accounts/cryptographic-keys",
    amendments: "https://xrpl.org/resources/known-amendments",
    destTags: "https://xrpl.org/docs/concepts/transactions/source-and-destination-tags",
    crossCurrency: "https://xrpl.org/docs/concepts/payment-types/cross-currency-payments",
    freeze: "https://xrpl.org/docs/concepts/tokens/fungible-tokens/freezes",
    clawback: "https://xrpl.org/docs/concepts/tokens/fungible-tokens/clawing-back-tokens",
    mpt: "https://xrpl.org/docs/concepts/tokens/fungible-tokens/multi-purpose-tokens",
  };

  function src() {
    return Array.prototype.slice.call(arguments).map(function (href) {
      const label = String(href).replace(/^https:\/\/xrpl\.org\/docs\//, "");
      return { href: href, label: label };
    });
  }

  const ADVICE = "General information only — not financial or legal advice.";
  const SIGN = "You review the details, then you sign in Xaman yourself. QU1PU never asks for your seed and never signs or holds funds.";

  const INTENTS = [
    {
      id: "escrow-time",
      title: "Time-based escrow",
      kind: "flow",
      supportedFlow: "escrow",
      ctaLabel: "Draft this in the escrow assistant",
      flowPath: "escrow/",
      why: "On the XRP Ledger, an escrow can lock XRP until a FinishAfter time. After that time, EscrowFinish delivers the funds to the destination. This is a standard time-based escrow, not a separate “family” or “gift” ledger type.",
      summary: "Locks XRP until a time you set. After that, the destination can claim it.",
      steps: [
        "Confirm who receives the funds — their classic address starting with r. That destination account must already exist on the ledger.",
        "Choose the amount of XRP to lock and the earliest time it can be claimed (FinishAfter).",
        "Optionally set CancelAfter, so unclaimed funds can be returned to you after that time. An XRP escrow with no CancelAfter cannot be cancelled.",
        "Review a plain-word summary in the escrow assistant, then sign the EscrowCreate in your own wallet.",
        "After FinishAfter, EscrowFinish delivers the funds to the destination."
      ],
      txTypes: ["EscrowCreate", "EscrowFinish", "EscrowCancel"],
      fields: ["Account", "Destination", "Amount", "FinishAfter", "CancelAfter (optional for XRP)"],
      docs: src(D.escrow, D.escrowCreate, D.escrowFinish, D.escrowCancel),
      phrases: [
        "escrow for my family", "escrow for family", "escrow for my kids", "escrow for my partner",
        "lock xrp for family", "lock my xrp", "time lock", "time-lock", "time locked",
        "gift of xrp", "wedding escrow", "savings escrow", "for my family", "for my kids",
        "for my partner", "for my children", "for my child", "inheritance", "unlock after",
        "until they turn", "until a date", "finish after"
      ],
      words: [
        "family", "families", "kids", "kid", "child", "children", "partner", "spouse", "wife", "husband",
        "wedding", "marriage", "gift", "present", "savings", "saving", "birthday", "inheritance",
        "heir", "heirs", "estate", "grandchild", "grandchildren", "parents", "mum", "dad",
        "until", "later date", "time lock", "timelock", "finishafter"
      ],
      need: ["family", "kids", "kid", "child", "children", "partner", "spouse", "wedding", "gift", "savings", "saving", "inheritance", "heir", "heirs", "birthday", "time lock", "timelock", "lock my xrp", "finishafter", "finish after", "until"],
      block: ["payment channel", "trust line", "multi sign", "amm", "nft"],
      weight: 1.15,
      clarify: { id: "unlock-when", question: "When should the recipient be able to claim the funds?" }
    },
    {
      id: "escrow-condition",
      title: "Conditional escrow",
      kind: "flow",
      supportedFlow: "escrow",
      ctaLabel: "Draft this in the escrow assistant",
      flowPath: "escrow/",
      why: "An XRPL escrow can also require a PREIMAGE-SHA-256 crypto-condition. EscrowCreate stores the Condition; EscrowFinish must supply the matching Fulfillment. Official docs only list this condition type. Keep the fulfillment secret — if it is lost and there is no usable expiry, the funds can stay locked.",
      summary: "Locks XRP until a secret condition is fulfilled, using an official PREIMAGE-SHA-256 fulfillment.",
      steps: [
        "Confirm the destination classic address (it must already exist) and the amount to lock.",
        "Decide whether the funds also wait for a FinishAfter time, or only for the condition.",
        "Set CancelAfter unless a FinishAfter time is also set. Official rules do not allow a conditional escrow with no expiration and no finish time. A conditional escrow with no CancelAfter can be unrecoverable if the fulfillment is lost.",
        "In the escrow assistant, add the optional condition on the Condition step, then review and sign EscrowCreate in your own wallet.",
        "When the condition is met, EscrowFinish must include the fulfillment. After CancelAfter, EscrowCancel can return funds to the sender."
      ],
      txTypes: ["EscrowCreate", "EscrowFinish", "EscrowCancel"],
      fields: ["Account", "Destination", "Amount", "Condition", "FinishAfter (optional)", "CancelAfter (required if there is no FinishAfter)"],
      docs: src(D.escrow, D.escrowCreate, D.escrowFinish),
      phrases: [
        "secret code", "crypto condition", "crypto-condition", "conditional escrow",
        "preimage", "fulfillment", "when the work is done", "when work is done",
        "hold until they finish", "password condition"
      ],
      words: ["condition", "conditional", "fulfillment", "preimage", "secret code", "passcode", "crypto-condition"],
      need: ["condition", "conditional", "fulfillment", "preimage", "secret code", "passcode", "crypto-condition", "freelancer", "freelance"],
      weight: 1.2
    },
    {
      id: "escrow-finish",
      title: "Finish an existing escrow",
      kind: "flow",
      supportedFlow: "escrow",
      ctaLabel: "Open the escrow assistant to review Finish",
      flowPath: "escrow/?tab=finish&step=7",
      why: "EscrowFinish delivers escrowed funds to the destination after FinishAfter has passed and any condition is fulfilled. Any account may submit it. Conditional finishes may cost a higher network fee. I don’t suggest when to finish one.",
      summary: "Releases an existing escrow to the destination once its time or condition is met.",
      steps: [
        "Look up the escrow with the sender’s address or the EscrowCreate hash, and note the Owner and OfferSequence.",
        "Confirm FinishAfter has passed and that you have the fulfillment if a condition was set.",
        "Review an EscrowFinish draft (Owner and OfferSequence are required). If a condition was used, include Condition and Fulfillment.",
        "Sign in your own wallet. QU1PU does not submit the transaction."
      ],
      txTypes: ["EscrowFinish"],
      fields: ["Account", "Owner", "OfferSequence", "Condition (if used)", "Fulfillment (if used)"],
      docs: src(D.escrowFinish, D.escrow),
      phrases: ["finish the escrow", "finish an escrow", "finish escrow", "escrowfinish", "release the escrow", "claim the escrow", "complete the escrow", "how do i finish"],
      words: ["escrowfinish", "finish escrow", "finish", "release escrow", "claim escrow", "release", "claim"],
      need: ["finish", "release", "claim", "escrowfinish"],
      block: ["finish after", "finishafter", "create", "make an escrow"],
      weight: 1.25
    },
    {
      id: "escrow-cancel",
      title: "Cancel an expired escrow",
      kind: "flow",
      supportedFlow: "escrow",
      ctaLabel: "Open the escrow assistant to review Cancel",
      flowPath: "escrow/?tab=cancel&step=7",
      why: "EscrowCancel returns funds to the sender after CancelAfter. It cannot succeed before that time, and it fails if the escrow had no CancelAfter. Any account may submit it.",
      summary: "Returns an expired escrow to the sender, if a CancelAfter time was set.",
      steps: [
        "Look up the escrow and confirm it has a CancelAfter time that has already passed.",
        "Note the Owner and OfferSequence from the escrow object.",
        "Review an EscrowCancel draft, then sign in your own wallet.",
        "If there was no CancelAfter, the escrow cannot be cancelled — only finished."
      ],
      txTypes: ["EscrowCancel"],
      fields: ["Account", "Owner", "OfferSequence"],
      docs: src(D.escrowCancel, D.escrow),
      phrases: ["cancel the escrow", "cancel an escrow", "escrowcancel", "return the escrow", "refund the escrow"],
      words: ["escrowcancel", "cancel escrow", "cancel", "return escrow", "refund escrow"],
      need: ["cancel", "return", "refund", "escrowcancel"],
      block: ["cancel after", "cancelafter", "create", "make an escrow", "window"],
      weight: 1.25
    },
    {
      id: "escrow-generic",
      title: "Draft an XRPL escrow",
      kind: "flow",
      supportedFlow: "escrow",
      ctaLabel: "Open the escrow assistant",
      flowPath: "escrow/",
      why: "An XRPL escrow locks funds on the ledger until a time and/or a PREIMAGE-SHA-256 condition is met, then they can be released to the destination or, if CancelAfter was set, returned to the sender. QU1PU can draft an XRP EscrowCreate in plain words.",
      summary: "Locks XRP on the ledger until a time and/or a condition, then releases or returns it.",
      steps: [
        "Decide whether the funds should unlock at a time, with a condition, or both.",
        "Gather the destination address, the XRP amount, and the timing (FinishAfter and optional CancelAfter).",
        "Describe the deal in the escrow assistant. It fills the official EscrowCreate fields for you to check.",
        "Review the plain-word summary, then sign in your own wallet."
      ],
      txTypes: ["EscrowCreate", "EscrowFinish", "EscrowCancel"],
      fields: ["Account", "Destination", "Amount", "FinishAfter and/or Condition", "CancelAfter (optional for time-only XRP)"],
      docs: src(D.escrow, D.escrowCreate),
      phrases: ["make an escrow", "create an escrow", "set up an escrow", "draft an escrow", "use escrow", "how to escrow"],
      words: ["escrow", "escrows"],
      need: ["escrow", "escrows"],
      weight: 0.85,
      clarify: { id: "time-or-condition", question: "Should the funds unlock at a set time, only when a condition is met, or both?" }
    },
    {
      id: "payment",
      title: "Send a direct XRP payment",
      kind: "docs",
      supportedFlow: null,
      ctaLabel: "Read the official payment docs",
      flowPath: null,
      why: "A Payment can send XRP from one account to another in a single transaction when it is accepted. That is different from escrow, which locks funds until a time or condition. QU1PU drafts escrows; it does not draft Payment transactions.",
      summary: "Sends XRP from one account to another in one transaction, with no lock. QU1PU does not draft payments.",
      steps: [
        "Confirm the destination classic address. If that account uses destination tags (many services do), include the correct tag.",
        "Choose the XRP amount. A Payment delivers when it succeeds — funds are not held in escrow.",
        "Create and sign the Payment in your own wallet. Official field rules are in the Payment docs.",
        "If you instead want the funds locked until a later time, use a time-based escrow."
      ],
      txTypes: ["Payment"],
      fields: ["Account", "Destination", "Amount", "DestinationTag (when the destination requires one)"],
      docs: src(D.payment, D.paymentTx, D.destTags),
      phrases: ["send a payment", "send xrp", "pay someone now", "transfer xrp", "direct payment"],
      words: ["payment", "payments", "send", "transfer", "pay"],
      need: ["payment", "pay", "send", "transfer"],
      block: ["escrow", "check", "channel", "later", "until"],
      weight: 1
    },
    {
      id: "checks",
      title: "Use an XRPL Check",
      kind: "docs",
      supportedFlow: null,
      ctaLabel: "Read the official Checks docs",
      flowPath: null,
      why: "Checks are deferred payments similar to paper checks. Unlike an escrow or payment channel, funds are not set aside when a check is created — money only moves when the check is cashed. If the sender does not have the funds at cashing time, it fails and can be retried until expiry. QU1PU cannot draft Checks yet.",
      summary: "Lets the recipient cash later without locking funds now. QU1PU cannot draft Checks yet.",
      steps: [
        "The sender creates a Check (CheckCreate) to a destination, with SendMax and an optional expiration.",
        "The destination cashes it with CheckCash (Amount or DeliverMin) while it is still valid.",
        "Before expiry, only the sender or recipient can cancel it (CheckCancel). After expiry, anyone may cancel it.",
        "If you need the funds locked immediately instead, a time-based or conditional escrow is the official tool for that."
      ],
      txTypes: ["CheckCreate", "CheckCash", "CheckCancel"],
      fields: ["Account", "Destination", "SendMax", "Expiration (optional)", "CheckID (for cash or cancel)"],
      docs: src(D.checks, D.checkCreate, D.checkCash, D.checkCancel),
      phrases: ["write a check", "send a check", "cash a check", "xrpl check", "pay later without locking"],
      words: ["check", "checks", "cheque", "cheques"],
      need: ["check", "checks", "cheque", "cheques"],
      block: ["destination tag", "dest tag", "balance", "look up"],
      weight: 1.2
    },
    {
      id: "paychan",
      title: "Use a payment channel",
      kind: "docs",
      supportedFlow: null,
      ctaLabel: "Read the official payment channel docs",
      flowPath: null,
      why: "Payment channels set XRP aside so the sender can issue off-ledger claims that the recipient can redeem later in one or more PaymentChannelClaim transactions. They are for asynchronous, often small, unidirectional XRP payments. QU1PU cannot draft payment channels yet.",
      summary: "Sets XRP aside for ongoing off-ledger claims the recipient can redeem later. QU1PU cannot draft these yet.",
      steps: [
        "The sender creates a channel (PaymentChannelCreate) with Destination, Amount, SettleDelay, and PublicKey, and an optional CancelAfter.",
        "The sender may add more XRP later with PaymentChannelFund.",
        "The sender issues claims; the recipient verifies them off-ledger, then redeems with PaymentChannelClaim.",
        "Official field rules and claim signing are in the payment channel docs."
      ],
      txTypes: ["PaymentChannelCreate", "PaymentChannelFund", "PaymentChannelClaim"],
      fields: ["Account", "Destination", "Amount", "SettleDelay", "PublicKey", "CancelAfter (optional)"],
      docs: src(D.paychan, D.paychanCreate, D.paychanFund, D.paychanClaim),
      phrases: ["payment channel", "payment channels", "micropayment", "stream payments"],
      words: ["channel", "channels", "paychan", "micropayment", "micropayments"],
      need: ["channel", "channels", "paychan", "micropayment", "micropayments"],
      weight: 1.3
    },
    {
      id: "trustline",
      title: "Set a trust line",
      kind: "docs",
      supportedFlow: null,
      ctaLabel: "Read the official trust line docs",
      flowPath: null,
      why: "Trust line tokens are held on trust lines, which enforce that you cannot cause someone else to hold a token they do not want. You set a limit with TrustSet. QU1PU cannot draft TrustSet transactions.",
      summary: "Sets a limit so you can hold a token from an issuer. QU1PU cannot draft TrustSet yet.",
      steps: [
        "Identify the issuer and currency code of the token you want to hold.",
        "Submit a TrustSet with LimitAmount (currency, issuer, and the maximum you are willing to hold).",
        "The issuer’s settings (authorization, freeze, clawback, transfer fees) still apply — read those official pages if they matter to you.",
        "Sign in your own wallet. This is not an escrow."
      ],
      txTypes: ["TrustSet"],
      fields: ["Account", "LimitAmount (currency, issuer, value)"],
      docs: src(D.trust, D.trustSet),
      phrases: ["trust line", "trustline", "trust set", "hold a token", "trust an issuer"],
      words: ["trust line", "trustline", "trustset", "issuer", "iou"],
      need: ["trust", "trustline", "trustset", "issuer", "iou"],
      weight: 1.15
    },
    {
      id: "multisign",
      title: "Set up multi-signing",
      kind: "docs",
      supportedFlow: null,
      ctaLabel: "Read the official multi-signing docs",
      flowPath: null,
      why: "Multi-signing authorizes transactions with a combination of keys. You configure a signer list with SignerListSet, including a quorum and signer entries. QU1PU cannot draft signer lists.",
      summary: "Requires a group of keys to approve transactions. QU1PU cannot draft signer lists yet.",
      steps: [
        "Decide which accounts or keys should be signers and what quorum you need.",
        "Submit SignerListSet with SignerQuorum and SignerEntries, following official limits.",
        "Later transactions from that account can be signed by enough list members to meet the quorum.",
        "You can still use a master key or regular key as well; at least one authorization method must remain enabled."
      ],
      txTypes: ["SignerListSet"],
      fields: ["Account", "SignerQuorum", "SignerEntries"],
      docs: src(D.multisign, D.signerList),
      phrases: ["multi-sign", "multisign", "multi signing", "signer list", "shared custody", "require multiple keys"],
      words: ["multisign", "multi-sign", "multi signing", "signer", "signers", "quorum", "signerlist"],
      need: ["multisign", "multi-sign", "multi signing", "signer list", "signerlist", "quorum"],
      weight: 1.2
    },
    {
      id: "dex-offer",
      title: "Place or cancel a DEX offer",
      kind: "docs",
      supportedFlow: null,
      ctaLabel: "Read the official offer docs",
      flowPath: null,
      why: "The XRP Ledger has a built-in decentralized exchange. OfferCreate places a bid or ask; OfferCancel removes one. QU1PU cannot draft offers and does not give trading advice.",
      summary: "Places or cancels a trade on the ledger’s built-in exchange. QU1PU cannot draft offers.",
      steps: [
        "Read how official offers work, including taker-pays and taker-gets amounts.",
        "Submit OfferCreate to place an offer, or OfferCancel to remove one you own.",
        "Sign in your own wallet. This is not an escrow or a payment to a person."
      ],
      txTypes: ["OfferCreate", "OfferCancel"],
      fields: ["Account", "TakerPays", "TakerGets", "OfferSequence (for cancel)"],
      docs: src(D.offers, D.dex, D.offerCreate, D.offerCancel),
      phrases: ["place an offer", "dex offer", "trade on the dex", "offercreate", "offer cancel"],
      words: ["dex", "offer", "offers", "offercreate", "offercancel", "orderbook"],
      need: ["dex", "offer", "offers", "offercreate", "offercancel", "orderbook", "trade"],
      block: ["amm", "nft"],
      weight: 1.05
    },
    {
      id: "amm",
      title: "Use an automated market maker",
      kind: "docs",
      supportedFlow: null,
      ctaLabel: "Read the official AMM docs",
      flowPath: null,
      why: "Automated market makers on the XRP Ledger hold pooled assets and are managed with transactions such as AMMCreate, AMMDeposit, AMMWithdraw, AMMBid, AMMVote, and AMMDelete. QU1PU cannot draft AMM transactions and does not suggest whether to use one.",
      summary: "Uses a pooled automated market maker on the ledger. QU1PU cannot draft AMM transactions.",
      steps: [
        "Read the official AMM concept page so the pool, shares, and transaction types are clear.",
        "AMMCreate starts a pool; deposits, withdrawals, bids, and votes have their own transaction types.",
        "Sign any transaction in your own wallet. This is not an escrow."
      ],
      txTypes: ["AMMCreate", "AMMDeposit", "AMMWithdraw", "AMMBid", "AMMVote", "AMMDelete"],
      fields: ["Depends on the AMM transaction — see the official AMM docs"],
      docs: src(D.amm, D.ammCreate),
      phrases: ["automated market maker", "create an amm", "amm pool", "provide amm liquidity"],
      words: ["amm", "amms", "automated market maker"],
      need: ["amm", "amms", "automated market maker"],
      weight: 1.25
    },
    {
      id: "nft",
      title: "Use NFTokens",
      kind: "docs",
      supportedFlow: null,
      ctaLabel: "Read the official NFT docs",
      flowPath: null,
      why: "The XRP Ledger can issue NFTokens with built-in NFT transaction types. QU1PU cannot mint or trade NFTs, and this is not an escrow.",
      summary: "Uses the ledger’s built-in NFToken transactions. QU1PU cannot mint or trade NFTs.",
      steps: [
        "Read the official NFT concept page for minting, offers, and brokered sales.",
        "Use the NFT transaction types described there, and sign in your own wallet."
      ],
      txTypes: ["NFTokenMint and other official NFT types"],
      fields: ["See the official NFT docs for the transaction you need"],
      docs: src(D.nfts),
      phrases: ["mint an nft", "xrpl nft", "nftoken"],
      words: ["nft", "nfts", "nftoken", "nftokens"],
      need: ["nft", "nfts", "nftoken", "nftokens"],
      weight: 1.15
    },
    {
      id: "tickets",
      title: "Create tickets",
      kind: "docs",
      supportedFlow: null,
      ctaLabel: "Read the official Tickets docs",
      flowPath: null,
      why: "A Ticket sets aside a sequence number so a transaction can be sent later, outside normal sequence order. That is useful when collecting multi-signatures. QU1PU cannot draft TicketCreate.",
      summary: "Reserves a sequence number so a transaction can be sent later, out of order.",
      steps: [
        "Submit TicketCreate to set aside one or more sequence numbers.",
        "Later transactions can consume a Ticket instead of the next account sequence.",
        "Official rules are in the Tickets docs."
      ],
      txTypes: ["TicketCreate"],
      fields: ["Account", "TicketCount"],
      docs: src(D.tickets, D.ticketCreate),
      phrases: ["create tickets", "ticketcreate", "reserve a sequence"],
      words: ["ticket", "tickets", "ticketcreate"],
      need: ["ticket", "tickets", "ticketcreate"],
      weight: 1.2
    },
    {
      id: "batch",
      title: "Use a batch transaction",
      kind: "docs",
      supportedFlow: null,
      ctaLabel: "Read the official Batch docs",
      flowPath: null,
      why: "Batch transactions can group several inner transactions so they are processed together under official Batch rules. QU1PU cannot draft Batch transactions.",
      summary: "Groups several transactions so they are processed together. QU1PU cannot draft Batch yet.",
      steps: [
        "Read the official Batch concept and Batch transaction pages for allowed modes and inner fields.",
        "Build and sign the Batch in your own wallet if that feature applies to your case."
      ],
      txTypes: ["Batch"],
      fields: ["See the official Batch transaction page"],
      docs: src(D.batch, D.batchTx),
      phrases: ["batch transaction", "batch transactions", "grouped transactions"],
      words: ["batch"],
      need: ["batch"],
      weight: 1.1
    },
    {
      id: "credentials",
      title: "Use Credentials",
      kind: "docs",
      supportedFlow: null,
      ctaLabel: "Read the official Credentials docs",
      flowPath: null,
      why: "Credentials are official ledger tools for authorization and compliance-style attestations, including use with deposit authorization and permissioned domains. QU1PU cannot draft Credential transactions.",
      summary: "Official attestations for authorization and compliance-style checks. QU1PU cannot draft these yet.",
      steps: [
        "Read the official Credentials page for CredentialCreate, CredentialAccept, and CredentialDelete.",
        "Sign any transaction in your own wallet."
      ],
      txTypes: ["CredentialCreate", "CredentialAccept", "CredentialDelete"],
      fields: ["See the official Credentials docs"],
      docs: src(D.credentials),
      phrases: ["xrpl credential", "credentials on xrpl", "deposit authorization credential"],
      words: ["credential", "credentials"],
      need: ["credential", "credentials"],
      weight: 1.15
    },
    {
      id: "lending",
      title: "Learn the Lending Protocol",
      kind: "edu",
      supportedFlow: null,
      educationOnly: true,
      caveat: "The LendingProtocol and LendingProtocolV1_1 amendments are not enabled on mainnet yet; they are still in validator voting. This is education only.",
      ctaLabel: "Open QU1PU Lending",
      flowPath: "#lending",
      why: "The official Lending Protocol is an on-ledger way to arrange fixed-term, uncollateralized loans funded from a Single Asset Vault, managed by a loan broker. QU1PU explains it from official docs and does not build or sign loan transactions.",
      summary: "Official on-ledger loans funded from a vault. Education only — QU1PU does not draft loans.",
      steps: [
        "Read the official Lending Protocol page and the amendment status.",
        "Open the QU1PU Lending tile for a short walkthrough from those docs.",
        "QU1PU will not draft LoanSet or related transactions."
      ],
      txTypes: ["LoanSet", "LoanManage", "LoanPay", "LoanDelete", "LoanBrokerSet"],
      fields: ["See the official Lending Protocol docs"],
      docs: src(D.lending, D.amendments),
      phrases: ["lending protocol", "xrpl loan", "loan broker"],
      words: ["lending", "loan", "loans", "borrow", "broker"],
      need: ["lending", "loan", "loans", "borrow", "broker"],
      weight: 1.2
    },
    {
      id: "vault-edu",
      title: "Learn Single Asset Vaults",
      kind: "edu",
      supportedFlow: null,
      educationOnly: true,
      caveat: "The SingleAssetVault amendment is not enabled on mainnet yet; it is still in validator voting. This is education only.",
      ctaLabel: "Open QU1PU Vault",
      flowPath: "#vault",
      why: "A Single Asset Vault aggregates one asset from depositors and can fund other protocol features such as lending. It is not the same thing as a time-based escrow for a family member. QU1PU explains vaults from official docs and does not build or sign VaultCreate.",
      summary: "Pools one asset from depositors for other protocol features. Education only, and not a family escrow.",
      steps: [
        "Read the official Single Asset Vaults page and the amendment status.",
        "Open the QU1PU Vault tile for a short walkthrough from those docs.",
        "If you want to lock XRP until a date for a person, use a time-based escrow instead."
      ],
      txTypes: ["VaultCreate", "VaultDeposit", "VaultWithdraw", "VaultSet", "VaultDelete"],
      fields: ["See the official Single Asset Vaults docs"],
      docs: src(D.vaults, D.amendments),
      phrases: ["single asset vault", "single-asset vault", "vaultcreate", "deposit into a vault"],
      words: ["vault", "vaults", "single asset vault"],
      need: ["vault", "vaults"],
      block: ["family vault"],
      weight: 1.1
    },
    {
      id: "recurring",
      title: "No built-in recurring payment",
      kind: "unsupported-related",
      supportedFlow: "escrow",
      ctaLabel: "Draft one time-based escrow",
      flowPath: "escrow/",
      why: "The XRP Ledger does not have a native recurring-payment or allowance transaction type. Related official tools are separate timed escrows, payment channels for ongoing claims, or Checks that can be cashed later. QU1PU can only draft one XRP escrow at a time.",
      summary: "The ledger has no repeating payment type. Related official tools are timed escrows, payment channels, or Checks.",
      steps: [
        "If you want to lock an amount until a date, draft a time-based escrow (EscrowCreate with FinishAfter).",
        "If you want ongoing, incremental XRP payments, read the official payment channel docs — QU1PU cannot draft those yet.",
        "If you want to authorize a later cashing without locking funds now, read the official Checks docs.",
        "There is no official “standing order” or “allowance” transaction to set once and repeat automatically."
      ],
      txTypes: ["EscrowCreate (one escrow per transaction)", "PaymentChannelCreate (related)", "CheckCreate (related)"],
      fields: ["Depends on the official tool you choose"],
      docs: src(D.escrow, D.paychan, D.checks),
      phrases: ["recurring payment", "standing order", "weekly payment", "monthly payment", "allowance", "pay rent every"],
      words: ["recurring", "allowance", "weekly", "monthly", "subscription", "standing"],
      need: ["recurring", "allowance", "weekly", "monthly", "subscription", "standing", "rent", "every week", "every month"],
      weight: 1.2,
      clarify: { id: "recurring-kind", question: "Do you want to lock a set amount until a date, authorize a later cash-out without locking funds now, or read about payment channels for ongoing claims?" }
    },
    {
      id: "split",
      title: "No built-in split payment",
      kind: "unsupported-related",
      supportedFlow: "escrow",
      ctaLabel: "Draft one escrow at a time",
      flowPath: "escrow/",
      why: "The XRP Ledger does not have a single escrow or payment type that splits one amount to several destinations. Officially, each Payment or EscrowCreate has one Destination. You would submit a separate transaction for each recipient.",
      summary: "One payment or escrow has a single destination. Each recipient needs their own transaction.",
      steps: [
        "List each recipient’s classic address and the amount for that person.",
        "Draft and sign a separate Payment or EscrowCreate for each destination.",
        "QU1PU can help you draft one XRP escrow at a time in the escrow assistant."
      ],
      txTypes: ["Payment (one destination each)", "EscrowCreate (one destination each)"],
      fields: ["Account", "Destination", "Amount — repeated once per recipient"],
      docs: src(D.payment, D.escrow, D.paymentTx),
      phrases: ["split between", "split the payment", "share between people", "pay several people", "multiple recipients"],
      words: ["split", "recipients", "several people", "multiple people", "between us"],
      need: ["split", "recipients", "several", "multiple", "between"],
      weight: 1.15
    },
    {
      id: "trace",
      title: "Look up a transaction",
      kind: "tool",
      supportedFlow: null,
      ctaLabel: "Open the Transaction Tracer",
      flowHref: "https://b34n5.xyz/tracer/",
      why: "After a transaction is submitted, you can look it up with a hash or account address and read the result. I don’t submit transactions for you.",
      summary: "Looks up a submitted transaction by hash or address. QU1PU does not submit it for you.",
      steps: [
        "Copy the transaction hash or the account address involved.",
        "Look it up on a public explorer or in the Transaction Tracer.",
        "If you have a signed blob, the escrow assistant can decode it read-only on the Review step without submitting it."
      ],
      txTypes: [],
      fields: ["Transaction hash or account address"],
      docs: src("https://xrpl.org/docs/concepts/transactions"),
      phrases: ["look up a transaction", "check a transaction", "transaction hash", "on an explorer"],
      words: ["explorer", "tracer", "tx hash", "transaction hash"],
      need: ["explorer", "tracer", "hash", "look up", "lookup"],
      weight: 1
    },
    {
      id: "balance",
      title: "Check an account balance",
      kind: "tool",
      supportedFlow: null,
      ctaLabel: "Open the Balance Checker",
      flowHref: "https://b34n5.xyz/checker/",
      why: "Anyone can look up the XRP balance of a public classic address. You do not need to share a seed.",
      summary: "Looks up the public XRP balance of a classic address. No seed is needed.",
      steps: [
        "Have the classic address starting with r — never a seed.",
        "Look it up in the Balance Checker or on a public explorer."
      ],
      txTypes: [],
      fields: ["Classic address"],
      docs: src(D.accounts),
      phrases: ["check a balance", "check my balance", "account balance"],
      words: ["balance", "balances"],
      need: ["balance", "balances"],
      weight: 1
    }
  ];

  const TYPOS = [
    [/\bescro+w?s?\b/g, "escrow"],
    [/\bescroww+s?\b/g, "escrow"],
    [/\bfamly\b/g, "family"],
    [/\bfamiliy\b/g, "family"],
    [/\bfamili?es\b/g, "family"],
    [/\brecieve\b/g, "receive"],
    [/\bfullfil+ment\b/g, "fulfillment"],
    [/\bcondtion\b/g, "condition"],
    [/\ballownce\b/g, "allowance"],
    [/\binheritence\b/g, "inheritance"],
    [/\bwed+ing\b/g, "wedding"],
    [/\bfreelancr\b/g, "freelancer"],
    [/\bfreelencer\b/g, "freelancer"],
    [/\bpartenr\b/g, "partner"],
    [/\bpaymnet\b/g, "payment"],
    [/\bcheques?\b/g, "check"],
    [/\btrust[\s-]?lines?\b/g, "trust line"],
    [/\bmulti[\s-]?sigs?\b/g, "multi sign"],
    [/\bmulti[\s-]?signs?\b/g, "multi sign"],
    [/\bxpr\b/g, "xrp"],
    [/\bcrypto[\s-]?condtions?\b/g, "crypto condition"],
    [/\bcanel\b/g, "cancel"],
    [/\bfinsih\b/g, "finish"]
  ];

  const DEFAULT_FALLBACK_IDS = ["escrow-time", "payment", "checks"];

  function get(id) {
    for (let i = 0; i < INTENTS.length; i++) if (INTENTS[i].id === id) return INTENTS[i];
    return null;
  }

  function normalizeTypos(text) {
    let s = String(text || "").toLowerCase();
    TYPOS.forEach(function (pair) { s = s.replace(pair[0], pair[1]); });
    return s;
  }

  window.Qu1puIntentMap = {
    INTENTS: INTENTS,
    DOCS: D,
    TYPOS: TYPOS,
    DEFAULT_FALLBACK_IDS: DEFAULT_FALLBACK_IDS,
    ADVICE: ADVICE,
    SIGN: SIGN,
    get: get,
    normalizeTypos: normalizeTypos
  };
})();
