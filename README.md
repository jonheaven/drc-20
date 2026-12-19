# DRC-20: the fungible token standard of Doginals

DRC-20 (`p: "drc-20"`) is Dogecoin's port of BRC-20: JSON inscriptions that deploy, mint and transfer fungible tokens, with balances computed by an indexer. It has run on mainnet since block 4,609,720. For years nobody wrote the rules down; wallets and indexers copied each other, and the copies drifted.

This repository writes down the rules of **wonky-dogeord**, the indexer the early ecosystem minted and traded against, and checks them with an executable reference ledger and conformance vectors that any indexer can run. thedoginalsexplorer.com publishes the rules of its own indexer at [thedoginalsexplorer/drc-20](https://github.com/thedoginalsexplorer/drc-20). The two agree on the 1–6 byte ticks and their activation height (6,495,900); every remaining difference is listed in [docs/INDEXER-AGREEMENT.md §1b](docs/INDEXER-AGREEMENT.md#1b-thedoginalsexplorer).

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
| Coming from BRC-20 | [docs/BRC-20.md](docs/BRC-20.md), [docs/ROADMAP.md](docs/ROADMAP.md) |
| Comparing with thedoginalsexplorer's rules | [docs/INDEXER-AGREEMENT.md §1b](docs/INDEXER-AGREEMENT.md#1b-thedoginalsexplorer), [docs/FOR-THEDOGINALSEXPLORER.md](docs/FOR-THEDOGINALSEXPLORER.md) |
| Proposing a rule change (person or AI) | [docs/CHANGE-RULES.md](docs/CHANGE-RULES.md), [AGENTS.md](AGENTS.md) |

## The problem in one paragraph

To send a DRC-20 token you must first **inscribe a transfer** (two transactions: commit and reveal) that locks part of your balance, and then **send that inscription** (a third). Worse, the person who inscribes decides who *holds* the inscription, so anyone can lock your balance by inscribing a transfer to you ([vector `SC-003`](vectors/conformance.json)). Bitcoin's BRC-20 has the same design and is debating *Single-Step Transfer*: a signature in the inscription names the sender, so one transaction both debits and credits. That cannot be copied to Dogecoin directly, because Dogecoin has no SegWit or Taproot and its signatures do not cover inscription data. [docs/SST.md](docs/SST.md) works through what does carry over.

## What this repository is for

- **Keep existing DRC-20 usable and fair.** There are real balances and tickers people care about. In order: (1) write the rules down and get indexers to agree on them (this repository); (2) hide the two steps in wallets (Option A in [docs/SST.md](docs/SST.md), no one's permission needed); (3) only if the indexers that matter will take it, add a one-step `send` (Option C).
- **Agreement comes before features.** A token that shows a different balance in two wallets will not be fixed by a better send button. [docs/INDEXER-AGREEMENT.md](docs/INDEXER-AGREEMENT.md) defines a state digest so two indexers can prove they agree with one hash.
- **A standard with one indexer is a database.** Nothing here changes a balance unless the indexers people use adopt it from the same height.

## Layout

```text
spec.md                  DRC-20 v1.1: the deployed v1 rules plus 1-3, 5, 6 byte ticks
AGENTS.md                rules AI tools must not get wrong
docs/V1.1.md             v1 vs v1.1, implications, decision log
docs/GENESIS-VS-CUTOFF.md  the argument for counting history (superseded by the 6,495,900 activation)
docs/CHANGE-RULES.md     the bar any DRC-20 change must clear
docs/ROADMAP.md          BRC-20 work, taken, adapted or left
docs/FOR-THEDOGINALSEXPLORER.md   what this spec asks of thedoginalsexplorer's indexer, with code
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

The v1 rules are those of [wonky-dogeord](https://github.com/tylordius/wonky-dogeord) (CC0-1.0). The model is Domo's [brc-20 experiment](https://domo-2.gitbook.io/brc-20-experiment). Text and code here: MIT (see [LICENSE](LICENSE)).

Nothing here is investment advice. DRC-20 tokens are ledger entries computed by software that can disagree with other software.
