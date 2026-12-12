# DRC-20: the fungible token standard of Doginals

**This repository is the specification DRC-20 never had.** DRC-20 (`p: "drc-20"`) is Dogecoin's port of BRC-20: JSON inscriptions that deploy, mint and transfer fungible tokens, with balances computed by an indexer. It has run on mainnet since block 4,609,720. Nobody wrote the rules down, wallets and indexers copied each other, and the copies drifted.

Status: **Draft 0.2, DRC-20 v1.1.** `spec.md` describes the ledger that exists, plus the 1–3, 5 and 6 byte tick namespaces (v1.1), which change no existing balance. `docs/SST.md` is a **proposal** to fix the two-step transfer, and [docs/PROPOSAL.md](docs/PROPOSAL.md) is the short version for indexer operators. The reference code and vectors pass (`npm test`); no production indexer has adopted the proposal.

---

## Start here

| You are… | Read |
| --- | --- |
| Wanting the rules | [spec.md](spec.md) |
| Wanting to know what v1.1 changes and why | [docs/V1.1.md](docs/V1.1.md) |
| Asking why the new lengths start at 6,495,900, and what "cursed" means | [spec §3.3–3.4](spec.md#33-activation-height-6495900), [docs/GENESIS-VS-CUTOFF.md](docs/GENESIS-VS-CUTOFF.md) (the argument for history, superseded) |
| Building or fixing an indexer | [spec.md](spec.md), [CONFORMANCE.md](CONFORMANCE.md), [docs/INDEXER-AGREEMENT.md](docs/INDEXER-AGREEMENT.md), `reference/`, `vectors/` |
| Building a wallet | [docs/WALLETS.md](docs/WALLETS.md) |
| Asking "why is sending DRC-20 so painful, and can it be fixed?" | [docs/SST.md](docs/SST.md) |
| An indexer or marketplace operator deciding whether to apply the one-step `send` | [docs/PROPOSAL.md](docs/PROPOSAL.md) |
| Posting about it | [docs/ANNOUNCE.md](docs/ANNOUNCE.md) |
| Coming from BRC-20 | [docs/BRC-20.md](docs/BRC-20.md), [docs/ROADMAP.md](docs/ROADMAP.md) |
| Running another DRC-20 indexer (thedoginalsexplorer and others) | [docs/FOR-THEDOGINALSEXPLORER.md](docs/FOR-THEDOGINALSEXPLORER.md) |
| Proposing a rule change (person or AI) | [docs/CHANGE-RULES.md](docs/CHANGE-RULES.md), [AGENTS.md](AGENTS.md) |

## The problem in one paragraph

To send a DRC-20 token you must first **inscribe a transfer** (two transactions: commit and reveal) that locks part of your balance, and then **send that inscription** (a third). Worse, the person who inscribes decides who *holds* the inscription, so anyone can lock your balance by inscribing a transfer to you ([vector `SC-003`](vectors/conformance.json)). Bitcoin's BRC-20 has the same design and is debating *Single-Step Transfer*: a signature in the inscription names the sender, so one transaction both debits and credits. That cannot be copied to Dogecoin directly, because Dogecoin has no SegWit or Taproot and its signatures do not cover inscription data. [docs/SST.md](docs/SST.md) works through what does carry over.

## Should DRC-20 be revived?

Maintainer view, open for discussion.

- **For new fungible tokens: no. Use Dunes** (UTXO-native, one step) or Treats (compact `OP_RETURN`). They do not carry this protocol's two-step baggage and they have no ledger-drift history.
- **For the DRC-20 that already exists: yes, cheaply.** There are real balances and tickers people care about, and the pain is mostly one screen. Three cheap steps, in order: (1) write the rules down and agree on them (this repository); (2) hide the two steps in wallets (Option A in [docs/SST.md](docs/SST.md), days of work, no one's permission needed); (3) only then, if the indexers that matter will take it, add `send` (Option C).
- **What blocks revival is not SST.** It is that there is no authoritative indexer and wallets pick whichever source answers. A DRC-20 token that shows a different balance in two wallets will not be revived by a better send button. Fix agreement first ([docs/INDEXER-AGREEMENT.md](docs/INDEXER-AGREEMENT.md)).
- **If the indexers that matter will not agree, stop at step 2** and let new launches go elsewhere. A standard with one indexer is a database.

## Layout

```text
spec.md                  DRC-20 v1.1: the deployed v1 rules plus 1-3, 5, 6 byte ticks
AGENTS.md                rules AI tools must not get wrong
docs/V1.1.md             v1 vs v1.1, implications, decision log
docs/GENESIS-VS-CUTOFF.md  the argument for counting history (superseded by the 6,495,900 activation)
docs/CHANGE-RULES.md     the bar any DRC-20 change must clear
docs/ROADMAP.md          BRC-20 work, taken, adapted or left
docs/FOR-THEDOGINALSEXPLORER.md   plain-language note for another indexer
scripts/non4-report.mjs  squatting and lookalike counts from a public indexer API
docs/SST.md              single-step transfer for Dogecoin (DRAFT proposal)
docs/INDEXER-AGREEMENT.md   where implementations differ, state digest, rollout process
docs/BRC-20.md           mapping and differences
docs/WALLETS.md          what a wallet should do
reference/drc20.mjs      executable ledger (JS, BigInt), plus the DRAFT send op
reference/drc20.test.mjs runs vectors/conformance.json
vectors/conformance.json parse vectors, scenarios (including the griefing lock)
```

```sh
npm test
```

Node 18 or newer, no dependencies.

## Provenance and licence

The v1 rules are those of [wonky-dogeord](https://github.com/tylordius/wonky-dogeord) (CC0-1.0), as ported and tested in dogex. The model is Domo's [brc-20 experiment](https://domo-2.gitbook.io/brc-20-experiment). Text and code here: MIT (see [LICENSE](LICENSE)).

Nothing here is investment advice. DRC-20 tokens are ledger entries computed by software that can disagree with other software.
