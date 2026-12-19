# Changelog

## Unreleased: docs only, no rule changes

- spec, README and INDEXER-AGREEMENT now point to thedoginalsexplorer's published spec and cite the BRC-20 proposals it cites (UniSat bp04, BestInSlot 001).
- INDEXER-AGREEMENT §1b gains a missed difference: the first move of a transfer inscription to an output with no address (burned here, returned to the sender there).
- Charset status refreshed: on 18 Dec 2026 one post-activation tick (`$USDT`, nothing minted) fails the v1.1 charset.
- DRC2.0 described as an optional, separate proposal; DRC-20 rules do not depend on it.
- Removed references to private implementations, and the draft announcement thread. The thedoginalsexplorer note is rewritten as a neutral alignment page.

## 0.3.0 (draft): activation height and cursed tokens

- **Activation height 6,495,900** for 1–3, 5 and 6 byte ticks, the height thedoginalsexplorer.com went live with. Replaces "all of history" (0.2.0). New refusal `NotActivated`. 4-byte ticks count from the start, unchanged.
- **One key space across lengths**: every tick keys by its lowercase bytes, unpadded, as thedoginalsexplorer's canonical tick. After activation `KA` names the 4-byte Kelvin `Ka` token; validity is judged by the length as inscribed. Replaces "never the same token" (0.2.0). The one 4-byte difference from v1: ticks that differ only by trailing NULs after lowercasing.
- **Cursed tokens** (spec §3.4): new-length operations below activation are kept as a separate record, any characters, frozen at activation, never in the ledger and reserving no tick. Ordinals' cursed inscriptions are the model.
- Still asked of thedoginalsexplorer: the `A–Z a–z 0–9 -` charset from 6,495,900, and keeping 4-byte ticks that contain `|`.
- Vectors `SC-008` to `SC-010` moved past activation, `SC-010` now expects one Kelvin token, new `SC-012` (activation and the cursed record). 48 tests.
- `docs/GENESIS-VS-CUTOFF.md` kept as the record of the argument for history, marked superseded.

## 0.2.0 (draft): DRC-20 v1.1

- **1–3, 5 and 6 byte ticks** in `A–Z a–z 0–9 -`, applied to all history. No v1 balance changes: every v1 indexer refuses them, and their keys cannot collide with v1 keys. 4-byte ticks are unchanged and still allow any characters.
- New refusal `InvalidTickChar`. Unpadded keys for the new lengths, so `abc` and `abc\0` stay two tokens.
- Vectors `SC-008` to `SC-011`, including lookalike ticks deployed on mainnet. 37 tests.
- `docs/CHANGE-RULES.md`: the bar for any DRC-20 change, with the 1–6 byte proposal as a worked example. `AGENTS.md` for AI tools; a pull request checklist.
- `docs/INDEXER-AGREEMENT.md §1b`: thedoginalsexplorer's published rules compared line by line. `docs/BRC-20.md §4`: how BRC-20 added 5- and 6-byte ticks.
- `docs/ROADMAP.md`: which Bitcoin BRC-20 work carries over to Dogecoin, and in what order.
- JSON is pinned to serde_json 1.x behaviour: lone surrogate escapes, f64 overflow and nesting deeper than 127 make a body not an operation; duplicate keys keep the last value. The JS reference had accepted all three. Vectors `P-017` to `P-025`, checked against serde_json itself.
- A 4-byte tick and a tick of another length are never one token (Kelvin sign `K` lowercases to ASCII `k`). Vector in `SC-010`.
- Spec §9: parser differences, unsigned reveal envelopes (committed lock), lookalikes across lengths.
- `docs/V1.1.md`: wonky era vs v1.1 comparison, implications for holders, deployers, indexers and wallets, and decisions D1–D9 with the rejected options.
- `docs/FOR-THEDOGINALSEXPLORER.md`: why v1.1 counts history, from that indexer's own data, and what we ask it to change. `npm run report` reproduces the numbers.

## 0.1.0 (draft)

- First written specification of DRC-20 v1: the rules of the deployed ledger (wonky-dogeord), including the 4-byte tick, the 40-byte body floor and the number grammar.
- Reference ledger and 31 tests, including the balance-locking scenario (`SC-003`).
- DRAFT proposal for single-step transfer on Dogecoin (`docs/SST.md`), with a reference of the ledger half and vectors.
- Indexer-agreement analysis: existing implementations already differ on tick length, number grammar and settlement.
