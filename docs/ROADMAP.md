# Roadmap: what Bitcoin's BRC-20 learned, done the Dogecoin way

BRC-20 has had two more years of users, money and mistakes than DRC-20. This page goes through what it built and decides, for each item, whether DRC-20 takes it, adapts it or leaves it. Every item that changes rules goes through [CHANGE-RULES.md](CHANGE-RULES.md).

## Order of work

Agreement first. A better send button does not help if two wallets show two balances.

| # | Item | BRC-20 | DRC-20 decision | State |
| --- | --- | --- | --- | --- |
| 1 | **Longer ticks** | 5-byte self-mint (UniSat bp04), 6-byte with charset and pre-deploy (Best in Slot 001) | **Adapted.** 1–3, 5, 6 bytes in `A–Z a–z 0–9 -`, from block 6,495,900 (earlier ones cursed), public mint | Done in v1.1 ([spec §3](../spec.md#3-ticks)) |
| 2 | **Indexer consensus hashes** | OPI: indexers publish a per-block hash of BRC-20 state and compare | **Take.** Chained digest over consensus keys, published every 10,000 blocks, `GET /drc20/status` on every serving indexer | Digest specified ([INDEXER-AGREEMENT.md §3](INDEXER-AGREEMENT.md#3-compare-ledgers-with-one-hash)); waiting on the dogex `drc20-archive` replay for `checkpoints/mainnet.json` |
| 3 | **Settle the 4-byte differences** with thedoginalsexplorer | — | **Do.** Number grammar, chained bodies, non-string `lim`/`dec`, no-address outputs, `\|` ticks. Replay both rule sets, compare digests, agree per row | Rows listed in [INDEXER-AGREEMENT.md §1b](INDEXER-AGREEMENT.md#1b-thedoginalsexplorer) |
| 4 | **One-approval send in wallets** | Wallets bundle inscribe + send | **Take.** Commit, reveal, send from one approval, committed lock | Wallet work, no rule change ([WALLETS.md §2](WALLETS.md#2-bundle-the-send-option-a)) |
| 5 | **Single-step transfer** | Signed key in the reveal script; live on Fractal | **Adapted.** `send` in `OP_RETURN`, authorised by the `SIGHASH_ALL` signature of a P2PKH input. Kind A: activation height, 30 days notice | DRAFT ([SST.md](SST.md)) |
| 6 | **Burns** | Transfer inscription sent to an `OP_RETURN` output burns | **Write down, do not invent.** v1 already credits a non-address output to `hash160(script)`, which no key can spend. Name it, add a vector, agree it with other indexers | Not started |
| 7 | **Self-mint** | 5-byte, mints are children of the deploy | **Leave.** Needs a parent/child index that Doginals indexers share. Revisit when two indexers serve the same one | — |
| 8 | **Pre-deploy snipe protection** | `predeploy` hash commitment, 3-block delay | **Leave for now.** One-minute blocks give a front-runner one block. A new op would be kind A for a namespace that already exists | — |
| 9 | **Programmable module (BRC2.0)** | EVM execution on BRC-20 balances | **Adopted as a companion spec: [DRC2.0](https://github.com/jonheaven/drc2.0).** The BRC2.0 engine ported to Dogecoin, with deposits and withdrawals on the DRC-20 v1.1 ledger, Express one-transaction calls (`0xD4`) and Dogecoin precompiles. Kind A from block 6,500,000: deposits and withdrawals change DRC-20 balances there | RC ([drc2.0 spec](https://github.com/jonheaven/drc2.0/blob/main/spec.md)) |
| 10 | **Cursed and jubilee rules** | Bitcoin inscription numbering history | **Not applicable.** Dogecoin has no cursed inscriptions; the offset-0 rule plays the nearest role | — |

## What "the Dogecoin way" means here

- **Cheap and boring to verify.** A rule that two teams can implement from the text and get the same digest beats a clever one.
- **No Bitcoin crutches.** No Taproot, no witness signatures, no parent/child we do not index. If a Bitcoin idea needs one, find the Dogecoin primitive (an `OP_RETURN`, a `SIGHASH_ALL` input, a P2PKH key) or leave it.
- **Grandfather people, not mistakes.** Deploys inscribed in good faith count. Lookalikes and implementation artifacts do not.
- **New fungible tokens have better homes.** Dunes and Treats are UTXO-native and one-step. DRC-20 work exists to keep what people already hold usable and fair.
